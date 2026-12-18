-- The Oregon Trail (Apple II) for LOVE 11.5 / PortMaster. Runs the ORIGINAL game programs from the player's own disk images.
local U = require("util")
U.clock = love.timer.getTime
local ffi = require("ffi")
local Game = require("game")
local App = require("app")
local bindings = require("bindings")
local controls = require("controls")
local audio = require("audio")
local band = U.band

local function log(...)
  local t = {}
  for i = 1, select("#", ...) do t[#t + 1] = tostring((select(i, ...))) end
  print(table.concat(t, " "))
  io.stdout:flush()
end
local fs = {
  read = function(p) if love.filesystem.getInfo(p) then return (love.filesystem.read(p)) end end,
  write = function(p, d) return love.filesystem.write(p, d) end,
}
local GX, GY, W, H = 20, 6, 320, 240
local app, game, fatal
local font_small, font_setup, font_hint, canvas, display_mode
local imgdata, image, ptr
local last_ver = -1
local BX, BM = {}, {}
for x = 0, 279 do BX[x] = math.floor(x / 7); BM[x] = U.lshift(1, x % 7) end
local PAL_ORDER = { "color", "clean", "green", "amber", "white", "paper" }
local MONO = { green = { 51, 255, 51 }, amber = { 255, 176, 0 }, white = { 235, 240, 255 }, paper = { 255, 244, 214 } }
local palette = "clean"                                           -- first boot: colour art without artifact fringes (SELECT+Y / F5 to change)

local function cycle_palette()
  local n = 1
  for i, p in ipairs(PAL_ORDER) do if p == palette then n = i end end
  palette = PAL_ORDER[n % #PAL_ORDER + 1]
  fs.write("palette.txt", palette); last_ver = -1
  log("palette:", palette)
end

local hints_on = true                                             -- SELECT+X (or F6) hides / shows the key-help strip; remembered in hints.txt
local toast, toast_until = nil, 0
local function show_toast(s) toast = s; toast_until = love.timer.getTime() + 2.0 end
local function toggle_hints()
  hints_on = not hints_on
  fs.write("hints.txt", hints_on and "on" or "off")
  show_toast(hints_on and "Key help: on  (SELECT+X to hide)" or "Key help: off  (SELECT+X to show)")
end
local function adjust_music(dir)                                  -- SELECT+RIGHT = faster, SELECT+LEFT = slower (applies from the next tune)
  local t = game.music_tempo + dir * 0.1
  t = math.floor(math.min(3.0, math.max(0.3, t)) * 100 + 0.5) / 100
  game.music_tempo = t
  fs.write("music_tempo.txt", tostring(t))
  show_toast(string.format("Music speed %.0f%%  (SELECT+LEFT/RIGHT)", 100 / t))
end

-- ---- save / resume (savestate.lua): the game is saved automatically on exit and offered again at the next start ----
local SaveState = require("savestate")
local pending_resume = nil                                        -- save data waiting for the "continue?" answer
local save_done = false
local function save_game()
  if save_done or not game or not app then return end
  save_done = true
  if app.finished and not app.error then fs.write("save.dat", ""); log("game finished: save cleared"); return end
  if SaveState.can_save(game, app) then
    local ok, data = pcall(SaveState.capture, game)
    if ok then fs.write("save.dat", data); log("game saved", #data) else log("save failed", tostring(data)) end
  end
end
local function answer_resume(btn)                                 -- A = continue the saved game, B = start a new one
  if not pending_resume then return false end
  if btn == "A" then
    local data = pending_resume; pending_resume = nil
    local ok, err = SaveState.restore(game, data)
    if ok then
      app.co = coroutine.create(function() game:resume_loop() end); last_ver = -1; log("resumed saved game")
    else
      log("could not resume:", tostring(err)); show_toast("Could not load the save - starting new game"); app:start_game("MENU")
    end
    return true
  elseif btn == "B" then
    pending_resume = nil; fs.write("save.dat", ""); app:start_game("MENU"); return true
  end
  return true                                                     -- swallow every other button while the question is open
end

-- violet/green/blue/orange hi-res palette
local CR = { [0] = 0, 255, 255, 20, 20, 255 }
local CG = { [0] = 0, 255, 68, 245, 207, 106 }
local CB = { [0] = 0, 255, 253, 60, 253, 60 }

-- ---------------------------------------------------------------- disks
local function find_disks()
  local Disk = require("disk")
  local found = {}
  local dir = "disks"
  for _, fn in ipairs(love.filesystem.getDirectoryItems(dir)) do
    local p = dir .. "/" .. fn
    local info = love.filesystem.getInfo(p)
    if info and info.type == "file" and info.size == 143360 then
      local data = love.filesystem.read(p)
      local ok, d = pcall(Disk.new, data)
      if ok then
        if d:has("HELLO") and d:has("OREGON TRAIL") then found[1] = found[1] or data
        elseif d:has("FLOAT") or d:has("WIN") then found[2] = found[2] or data end
      end
    end
  end
  return found
end

-- ---------------------------------------------------------------- sound
local sound = { queue = {} }
function sound.prepare(samples, n)
  if n < 1 then return nil end
  local sd = love.sound.newSoundData(n, audio.RATE, 16, 1)
  for i = 1, n do sd:setSample(i - 1, samples[i] / 32768) end
  return sd
end
function sound.play(sd, sustain)
  if sustain then sound.stop() end
  if sound.cur and sound.cur:isPlaying() then sound.queue[#sound.queue + 1] = sd
  else sound.cur = love.audio.newSource(sd); sound.cur:play() end
end
function sound.busy() return (sound.cur ~= nil and sound.cur:isPlaying()) or #sound.queue > 0 end
function sound.stop() if sound.cur then sound.cur:stop() end; sound.cur = nil; sound.queue = {} end
function sound.update()
  if #sound.queue > 0 and not (sound.cur and sound.cur:isPlaying()) then
    sound.cur = love.audio.newSource(table.remove(sound.queue, 1)); sound.cur:play()
  end
end

-- ---------------------------------------------------------------- start up
function love.load()
  love.graphics.setDefaultFilter("nearest", "nearest")
  love.mouse.setVisible(false)
  font_small = love.graphics.newFont(10); font_setup = love.graphics.newFont(11)
  imgdata = love.image.newImageData(280, 192)
  image = love.graphics.newImage(imgdata)
  canvas = love.graphics.newCanvas(280 * 3, 192 * 3)                -- game drawn 3x with nearest, then scaled smoothly to the screen
  canvas:setFilter("linear", "linear")
  local pm = fs.read("palette.txt")
  palette = (os.getenv("OREGON_PALETTE") or (pm and pm:match("%a+")) or "clean"):lower()
  local okp2 = false
  for _, p in ipairs(PAL_ORDER) do if p == palette then okp2 = true end end
  if not okp2 then palette = "clean" end
  local hs = fs.read("hints.txt")
  hints_on = not (hs and hs:lower():match("^%s*off"))
  local dm = fs.read("display.txt")
  display_mode = (os.getenv("OREGON_DISPLAY") or (dm and dm:match("%a+")) or "fill"):lower()
  local _, wh = love.graphics.getDimensions()
  font_hint = love.graphics.newFont(math.max(10, math.floor(wh * 0.03)))
  local okp, p = pcall(function() return imgdata:getFFIPointer() end)
  if okp and p then ptr = ffi.cast("uint8_t*", p) end
  local d = find_disks()
  if not (d[1] and d[2]) then
    fatal = "Need TWO Oregon Trail Apple II disk images (140 KB .dsk files)\nin the 'disks' folder next to this game.\nRecognised: side 1 " ..
      (d[1] and "yes" or "NO") .. ", side 2 " .. (d[2] and "yes" or "NO") .. "\n\nPress any key to quit."
    log(fatal)
    return
  end
  game = Game.new(d[1], d[2], { fs = fs, audio_backend = sound })
  local sp = tonumber(os.getenv("OREGON_SPEED") or "")
  if not sp then local s = fs.read("speed.txt"); sp = s and tonumber(s:match("%S+")) end
  sp = sp or 1.0
  game.speed = (sp > 0) and sp or 1.0
  game.it.rate = (sp > 0) and (1200.0 * sp) or nil                 -- ~Applesoft speed
  game:load_settings()
  local bind = bindings.Bindings.new(fs, "controls.cfg"); bind:load()
  app = App.new(game, bind, log, false)
  app.cycle_palette = cycle_palette; app.toggle_hints = toggle_hints; app.adjust_music = adjust_music
  app.intercept = answer_resume
  local sd = fs.read("save.dat")
  if sd and #sd > 64 and sd:sub(1, 8) == "OTSAVE1\n" then pending_resume = sd else app:start_game("MENU") end
  log("LOVE port started; pads:", love.joystick.getJoystickCount())
end

-- ---------------------------------------------------------------- input
local KEYS = { up = "UP", down = "DOWN", left = "LEFT", right = "RIGHT" }
local KEYBTN = { escape = "SELECT", f1 = "START", f2 = "B", f3 = "X", f4 = "Y" }
local KEYNAME = { ["return"] = "RETURN", kpenter = "RETURN", backspace = "BACKSPACE", space = "SPACE", tab = "TAB" }
local CBTN = { a = "A", b = "B", x = "X", y = "Y", start = "START", back = "SELECT", dpup = "UP", dpdown = "DOWN", dpleft = "LEFT", dpright = "RIGHT" }
local JBTN = { [0] = "A", "B", "X", "Y", [6] = "SELECT", [7] = "START" }
local stick, axseen = {}, {}
local function ev(...) if app then app:handle({ ... }) end end
local function dir(nm, on)
  if on and not stick[nm] then stick[nm] = true; ev("down", nm)
  elseif not on and stick[nm] then stick[nm] = false; ev("up", nm) end
end
function love.keypressed(key, sc, isrepeat)
  if fatal then love.event.quit(); return end
  if isrepeat then return end
  if key == "f5" then cycle_palette(); return end
  if key == "f6" then toggle_hints(); return end
  ev("raw", "key:" .. key, true)
  if KEYS[key] then ev("down", KEYS[key]) elseif KEYBTN[key] then ev("down", KEYBTN[key]) elseif KEYNAME[key] then ev("key", KEYNAME[key]) end
end
function love.keyreleased(key)
  ev("raw", "key:" .. key, false)
  if KEYS[key] then ev("up", KEYS[key]) elseif KEYBTN[key] then ev("up", KEYBTN[key]) end
end
function love.textinput(t) ev("text", t) end
function love.gamepadpressed(j, b)
  if fatal then love.event.quit(); return end
  ev("raw", "cbtn:" .. b, true); if CBTN[b] then ev("down", CBTN[b]) end
end
function love.gamepadreleased(j, b) ev("raw", "cbtn:" .. b, false); if CBTN[b] then ev("up", CBTN[b]) end end
function love.gamepadaxis(j, axis, v)
  if axis == "leftx" then dir("LEFT", v < -0.49); dir("RIGHT", v > 0.49)
  elseif axis == "lefty" then dir("UP", v < -0.49); dir("DOWN", v > 0.49) end
end
function love.joystickpressed(j, b)
  if fatal then love.event.quit(); return end
  ev("raw", "jbtn:" .. (b - 1), true)
  if not j:isGamepad() and JBTN[b - 1] then ev("down", JBTN[b - 1]) end
end
function love.joystickreleased(j, b)
  ev("raw", "jbtn:" .. (b - 1), false)
  if not j:isGamepad() and JBTN[b - 1] then ev("up", JBTN[b - 1]) end
end
function love.joystickhat(j, hat, d)
  local on = { UP = d:find("u") ~= nil, DOWN = d:find("d") ~= nil, LEFT = d:find("l") ~= nil, RIGHT = d:find("r") ~= nil }
  for nm, v in pairs(on) do
    local k = "hat" .. hat .. nm
    if v ~= (stick[k] or false) then
      stick[k] = v; ev("raw", string.format("hat:%d:%s", hat - 1, nm), v)
      if not j:isGamepad() then dir(nm, v) end
    end
  end
end
function love.joystickaxis(j, axis, v)
  local first = not axseen[axis]; axseen[axis] = true
  for _, sg in ipairs({ { "-", v < -0.49 }, { "+", v > 0.49 } }) do
    local k = "axis" .. axis .. sg[1]
    if sg[2] ~= (stick[k] or false) then
      stick[k] = sg[2]
      if not (first and sg[2]) then ev("raw", string.format("axis:%d:%s", axis - 1, sg[1]), sg[2]) end
    end
  end
  if not j:isGamepad() then
    if axis == 1 or axis == 7 then dir("LEFT", v < -0.49); dir("RIGHT", v > 0.49)
    elseif axis == 2 or axis == 8 then dir("UP", v < -0.49); dir("DOWN", v > 0.49) end
  end
end

-- ---------------------------------------------------------------- frame
function love.update(dt)
  if fatal or not app then return end
  app:update()
  sound.update()
  if app.done then save_game(); if game then game.quit = true end; love.event.quit() end
end
function love.quit() save_game(); if game then game.quit = true end end

local function render_color()
  local t = game.scr.scr
  if ptr then
    for y = 0, 191 do
      local row = y * 280
      for x = 0, 278, 2 do
        local b0, b1 = t[BX[x] * 192 + y], t[BX[x + 1] * 192 + y]
        local e, o = band(b0, BM[x]) ~= 0, band(b1, BM[x + 1]) ~= 0
        local c
        if e and o then c = 1 elseif o then c = (b0 >= 128) and 5 or 3 elseif e then c = (b0 >= 128) and 4 or 2 else c = 0 end
        local r, g, b = CR[c], CG[c], CB[c]
        local i = (row + x) * 4
        ptr[i] = r; ptr[i + 1] = g; ptr[i + 2] = b; ptr[i + 3] = 255
        ptr[i + 4] = r; ptr[i + 5] = g; ptr[i + 6] = b; ptr[i + 7] = 255
      end
    end
  else
    for y = 0, 191 do
      for x = 0, 278, 2 do
        local b0, b1 = t[BX[x] * 192 + y], t[BX[x + 1] * 192 + y]
        local e, o = band(b0, BM[x]) ~= 0, band(b1, BM[x + 1]) ~= 0
        local c
        if e and o then c = 1 elseif o then c = (b0 >= 128) and 5 or 3 elseif e then c = (b0 >= 128) and 4 or 2 else c = 0 end
        local r, g, b = CR[c] / 255, CG[c] / 255, CB[c] / 255
        imgdata:setPixel(x, y, r, g, b, 1); imgdata:setPixel(x + 1, y, r, g, b, 1)
      end
    end
  end
end

-- ---- screen palettes: color (artifact colours, as on a real Apple II), clean (colour art, white text, no fringes), green, amber ----
local rowL, rowP = {}, {}
local function render_mono(mc)
  local t = game.scr.scr
  local r, g, b = mc[1], mc[2], mc[3]
  for y = 0, 191 do
    local row = y * 280
    for x = 0, 279 do
      local i = (row + x) * 4
      if band(t[BX[x] * 192 + y], BM[x]) ~= 0 then ptr[i] = r; ptr[i + 1] = g; ptr[i + 2] = b
      else ptr[i] = 0; ptr[i + 1] = 0; ptr[i + 2] = 0 end
      ptr[i + 3] = 255
    end
  end
end
-- Per-pixel rules: two lit pixels side by side = white; a lit pixel with another lit pixel two columns away (an alternating
-- 1 0 1 0 fill) = a colour, and the gaps are filled; anything else (text strokes, single dots) = white.
local function render_clean()
  local t = game.scr.scr
  rowL[1], rowL[2], rowL[283], rowL[284] = 0, 0, 0, 0
  for y = 0, 191 do
    for x = 0, 279 do
      local v = t[BX[x] * 192 + y]
      rowL[x + 3] = (band(v, BM[x]) ~= 0) and 1 or 0
      rowP[x + 3] = (v >= 128) and 1 or 0
    end
    local row = y * 280
    for x = 0, 279 do
      local j = x + 3
      local c = 0
      if rowL[j] == 1 then
        if rowL[j - 1] == 1 or rowL[j + 1] == 1 then c = 1
        elseif rowL[j - 2] == 1 or rowL[j + 2] == 1 then
          if x % 2 == 1 then c = (rowP[j] == 1) and 5 or 3 else c = (rowP[j] == 1) and 4 or 2 end
        else c = 1 end
      elseif rowL[j - 1] == 1 and rowL[j + 1] == 1 and rowL[j - 2] == 0 and rowL[j + 2] == 0 then
        if (x - 1) % 2 == 1 then c = (rowP[j - 1] == 1) and 5 or 3 else c = (rowP[j - 1] == 1) and 4 or 2 end
      end
      local i = (row + x) * 4
      ptr[i] = CR[c]; ptr[i + 1] = CG[c]; ptr[i + 2] = CB[c]; ptr[i + 3] = 255
    end
  end
end
local function render()
  if ptr and palette == "clean" then render_clean()
  elseif ptr and MONO[palette] then render_mono(MONO[palette])
  else render_color() end
  image:replacePixels(imgdata)
end

function love.draw()
  love.graphics.clear(0, 0, 0)
  local w, h = love.graphics.getDimensions()
  local s = math.min(w / W, h / H)
  love.graphics.push()
  love.graphics.translate(math.floor((w - W * s) / 2), math.floor((h - H * s) / 2))
  love.graphics.scale(s)
  if fatal then
    love.graphics.setFont(font_setup); love.graphics.setColor(1, 1, 1); love.graphics.print(fatal, 8, 8)
  elseif app.setup then
    love.graphics.setFont(font_setup)
    local y = 4
    for _, ln in ipairs(app.setup:lines()) do
      local c = ln[2]; love.graphics.setColor(c[1] / 255, c[2] / 255, c[3] / 255)
      love.graphics.print(ln[1], 8, y); y = y + 13
    end
  elseif pending_resume then
    love.graphics.setFont(font_setup); love.graphics.setColor(1, 1, 1)
    love.graphics.print("Oregon Trail\n\nA saved game was found.\n\nA: continue where you left off\nB: start a new game", 24, 70)
  else
    love.graphics.pop(); love.graphics.push()
    if game.scr.ver ~= last_ver then
      render(); last_ver = game.scr.ver
      love.graphics.setCanvas(canvas); love.graphics.clear(0, 0, 0); love.graphics.setColor(1, 1, 1)
      love.graphics.draw(image, 0, 0, 0, 3, 3); love.graphics.setCanvas()
    end
    local bar = hints_on and math.floor(h * 0.075) or 0                -- help strip under the game (SELECT+X hides it)
    local gx, gy, gw, gh = 0, 0, w, h - bar
    if display_mode == "43" then                                       -- true Apple II 4:3 pixel shape
      gw = math.min(w, gh * 4 / 3); gx = (w - gw) / 2
    elseif display_mode == "square" then                               -- square pixels, centred
      local sc = math.min(w / 280, gh / 192); gw, gh = 280 * sc, 192 * sc; gx = (w - gw) / 2
    end                                                                -- "fill" (default): stretch to the whole width
    love.graphics.setColor(1, 1, 1)
    love.graphics.draw(canvas, gx, gy, 0, gw / (280 * 3), gh / (192 * 3))
    local fh = font_hint:getHeight()
    if hints_on then
      local l1, l2 = controls.hint(game)
      love.graphics.setFont(font_hint); love.graphics.setColor(0.8, 0.8, 0.8)
      love.graphics.print(l1, 8, h - bar + math.floor((bar - 2 * fh) / 3))
      love.graphics.print(l2, 8, h - fh - math.floor((bar - 2 * fh) / 3))
    end
    if toast and love.timer.getTime() < toast_until then
      love.graphics.setFont(font_hint)
      local tw = font_hint:getWidth(toast) + 16
      love.graphics.setColor(0, 0, 0, 0.75); love.graphics.rectangle("fill", (w - tw) / 2, h - bar - fh - 14, tw, fh + 8)
      love.graphics.setColor(1, 1, 1); love.graphics.print(toast, (w - tw) / 2 + 8, h - bar - fh - 10)
    end
    if app.error then love.graphics.setColor(1, 0.4, 0.4); love.graphics.printf(app.error, 6, 100, w - 12) end
  end
  love.graphics.pop()
end
