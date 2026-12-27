-- LOVE 11.x front end for the Carmen Sandiego port.
-- Input: raw joystick buttons / hats / axes (and keyboard) are bound to 8 actions by a first-run wizard
-- (re-run from START > Controls). Bindings and the detective's progress live in the LOVE save folder.
local UI = require("ui")
local world = require("world")
local Sound = require("sound")

local app, imgdata, img, canvas
local blink_t = 0

local ACTIONS = { "up", "down", "left", "right", "a", "b", "x", "menu" }
local LABELS = {
  up = "UP", down = "DOWN", left = "LEFT", right = "RIGHT",
  a = "A  (confirm)", b = "B  (back / delete)", x = "PALETTE", menu = "START  (options)",
}

-- keyboard defaults (always active, so the game is playable on a PC without the wizard)
local KEYMAP = {
  up = "up", down = "down", left = "left", right = "right",
  z = "a", ["return"] = "a", space = "a", kpenter = "a",
  x = "b", backspace = "b",
  c = "x", tab = "x",
  escape = "menu", f1 = "menu",
}

local bindings = {}          -- ["btn:3"] = "a", ["hat:u"] = "up", ["axis:1:-"] = "up", ["key:q"] = "b"
local have_cfg = false
local wiz = nil              -- { i = 1, tmp = {}, used = {}, cool = 0 }
local axis_state = {}

-- ---------- persistence ----------
local function read_kv(file)
  local t = {}
  local data = love.filesystem.read(file)
  if not data then return nil end
  for line in data:gmatch("[^\r\n]+") do
    local k, v = line:match("^([^=]+)=(.*)$")
    if k then t[k] = v end
  end
  return t
end

local function write_kv(file, t, order)
  local out = {}
  for _, k in ipairs(order) do if t[k] ~= nil then out[#out + 1] = k .. "=" .. tostring(t[k]) end end
  love.filesystem.write(file, table.concat(out, "\n") .. "\n")
end

local function load_controls()
  local t = read_kv("controls.cfg")
  if not t then return false end
  bindings = {}
  local n = 0
  for action, id in pairs(t) do bindings[id] = action; n = n + 1 end
  return n > 0
end

local function save_controls(map)       -- map: id -> action
  local t = {}
  for id, action in pairs(map) do t[action] = id end
  write_kv("controls.cfg", t, ACTIONS)
end

local function read_rows(file)
  local out = {}
  local data = love.filesystem.read(file)
  if not data then return out end
  for line in data:gmatch("[^\r\n]+") do
    local n, r, a = line:match("^(.-)|(%d+)|(%d+)$")
    if n and n ~= "" then out[#out + 1] = { name = n, rank = tonumber(r), arrests = tonumber(a) } end
  end
  return out
end

local function on_store(kind, rows)
  local out = {}
  for _, r in ipairs(rows) do out[#out + 1] = r.name .. "|" .. r.rank .. "|" .. r.arrests end
  love.filesystem.write(kind .. ".cfg", table.concat(out, "\n") .. (#out > 0 and "\n" or ""))
end

local function on_save(st)
  write_kv("save.cfg", st, { "name", "rank", "arrests", "palette", "sound", "volume" })
end

-- ---------- wizard ----------
local function wiz_prompt()
  local a = ACTIONS[wiz.i]
  app.km_label = LABELS[a]
  app.km_text = "Press a button for:\n\n" .. LABELS[a] .. "\n\n(" .. wiz.i .. " of " .. #ACTIONS .. ")" ..
    (wiz.msg and ("\n\n" .. wiz.msg) or "") ..
    (wiz.last and ("\n\nlast input: " .. wiz.last) or "")
  app.dirty = true
end

local function start_wizard()
  wiz = { i = 1, tmp = {}, used = {}, cool = 0.4 }
  app.km_return = (app.mode ~= "keymap") and app.mode or (app.km_return or "city")
  app.mode = "keymap"
  wiz_prompt()
end

local function finish_wizard(save)
  if save then
    bindings = {}
    for id, action in pairs(wiz.tmp) do bindings[id] = action end
    save_controls(wiz.tmp)
    have_cfg = true
  end
  wiz = nil
  app.mode = app.km_return or "city"
  app.dirty = true
end

local function wizard_input(id)
  if wiz.cool > 0 then return end
  if id == "key:escape" then finish_wizard(false) return end
  if wiz.used[id] then wiz.msg = "Already used - pick another."; wiz_prompt() return end
  wiz.tmp[id] = ACTIONS[wiz.i]
  wiz.used[id] = true
  wiz.msg = nil
  wiz.i = wiz.i + 1
  wiz.cool = 0.35
  if wiz.i > #ACTIONS then finish_wizard(true) else wiz_prompt() end
end

-- ---------- input plumbing ----------
local function after_handle()
  local r = app.request
  app.request = nil
  if r == "quit" then love.event.quit()
  elseif r == "keymap" then start_wizard() end
end

local function press(btn)
  if app.mode == "bye" and btn == "a" then love.event.quit() return end
  app:handle(btn)
  after_handle()
end

local VOLKEYS = { volumeup = 1, volumedown = -1 }

local function raw(id)
  if wiz then wiz.last = id; wizard_input(id); if wiz then wiz_prompt() end return end
  local b = bindings[id]
  if not b and id:sub(1, 4) == "key:" then b = KEYMAP[id:sub(5)] end
  if b then press(b) end
end

function love.keypressed(key)
  if VOLKEYS[key] then                 -- hardware volume keys: change game volume, never bind them
    if app and not wiz then app:set_volume(math.max(1, math.min(4, app.volume + VOLKEYS[key]))); app.dirty = true end
    return
  end
  raw("key:" .. key)
end
function love.joystickpressed(_, button) raw("btn:" .. button) end

function love.joystickhat(_, _, dir)
  if dir == "u" or dir == "d" or dir == "l" or dir == "r" then raw("hat:" .. dir) end
end

function love.joystickaxis(joy, axis, value)
  local key = tostring(axis)
  local st = axis_state[key]
  if st == nil then                                  -- first event: learn the rest position, never fire
    axis_state[key] = (math.abs(value) > 0.9) and (value > 0 and 2 or -2) or 0
    return
  end
  if st == 2 or st == -2 then                        -- resting at an extreme (a trigger): ignore until it moves
    if math.abs(value) < 0.9 then axis_state[key] = 0 end
    return
  end
  local new = st
  if value > 0.6 then new = 1 elseif value < -0.6 then new = -1 elseif math.abs(value) < 0.3 then new = 0 end
  if new ~= st then
    axis_state[key] = new
    if new ~= 0 then raw("axis:" .. key .. ":" .. (new > 0 and "+" or "-")) end
  end
end

-- Standard-gamepad events are only used until the player has bound buttons (avoids doubled presses).
local PADMAP = { dpup = "up", dpdown = "down", dpleft = "left", dpright = "right", a = "a", b = "b", x = "x", y = "x", start = "menu" }
function love.gamepadpressed(_, button)
  if have_cfg or wiz then return end
  local b = PADMAP[button]
  if b then press(b) end
end

-- ---------- drawing ----------
local function redraw()
  local screen = app:draw()
  screen:render(imgdata, UI.PALETTES[app.palette])
  if img then img:replacePixels(imgdata) else
    img = love.graphics.newImage(imgdata)
    img:setFilter("nearest", "nearest")
  end
  app.dirty = false
end

function love.load()
  math.randomseed(os.time()); math.random(); math.random()
  love.graphics.setDefaultFilter("nearest", "nearest")
  love.mouse.setVisible(false)
  imgdata = love.image.newImageData(280, 192)
  canvas = love.graphics.newCanvas(560, 384)
  canvas:setFilter("linear", "linear")

  have_cfg = load_controls()
  local sv = read_kv("save.cfg")
  local opts = { ask_name = true }
  if sv and sv.name and sv.name ~= "" then
    opts = { ask_name = false, name = sv.name, rank = tonumber(sv.rank) or 0,
             arrests = tonumber(sv.arrests) or 0, palette = tonumber(sv.palette) or 1 }
  end
  opts.on_save = on_save
  opts.on_store = on_store
  opts.roster, opts.hall = read_rows("roster.cfg"), read_rows("hall.cfg")
  opts.on_sfx = Sound.play
  opts.sound = not (sv and sv.sound == "0")
  opts.volume = sv and tonumber(sv.volume) or 4
  app = UI.new(world, opts)
  Sound.play("setvol", app.volume / 4)
  if not have_cfg then start_wizard() end
  redraw()
end

function love.update(dt)
  if wiz and wiz.cool > 0 then wiz.cool = wiz.cool - dt end
  app:update(dt)
  if app.mode == "name" or app.mode == "yn" then
    blink_t = blink_t + dt
    if blink_t >= 0.5 then
      blink_t = blink_t - 0.5
      app.blink = not app.blink
      app.dirty = true
    end
  end
  if app.dirty then redraw() end
end

function love.draw()
  local w, h = love.graphics.getDimensions()
  love.graphics.setCanvas(canvas)
  love.graphics.clear(0, 0, 0, 1)
  love.graphics.setColor(1, 1, 1, 1)
  love.graphics.draw(img, 0, 0, 0, 2, 2)
  love.graphics.setCanvas()
  local bw = math.min(w, h * 4 / 3)               -- show as 4:3 like the original monitor
  local bh = bw * 3 / 4
  love.graphics.clear(0, 0, 0, 1)
  love.graphics.setColor(1, 1, 1, 1)
  love.graphics.draw(canvas, (w - bw) / 2, (h - bh) / 2, 0, bw / 560, bh / 384)
end
