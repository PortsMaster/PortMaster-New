-- Port of ui.py: button-only state machine. buttons: up down left right a b x
local Engine = require("engine")
local Screen = require("screen")

local UI = {}
UI.__index = UI
UI.PALETTES = { "color", "clean", "green", "amber", "bw" }

local TRAITS = { { "sex", "SEX" }, { "hobby", "HOBBY" }, { "hair", "HAIR" }, { "feature", "FEAT." }, { "auto", "AUTO" }, { "food", "FOOD" } }
local CITY_MENU = { "See Connections", "Depart by Plane", "Investigate", "Visit Interpol" }

function UI.new(world, opts)
  opts = opts or {}
  local a = setmetatable({}, UI)
  a.w = world
  a.g = Engine.new(world, opts.name or "Detective", opts.rank, opts.arrests)
  a.on_save = opts.on_save
  a.on_store = opts.on_store
  a.roster, a.hall = opts.roster or {}, opts.hall or {}   -- {name, rank, arrests}
  a.rsel, a.hsel, a.del_confirm = 0, 0, false
  a.on_sfx = opts.on_sfx
  a.sound = (opts.sound ~= false)
  a.volume = math.max(1, math.min(4, opts.volume or 4))   -- 1..4 = 25..100 %
  a.anim = nil
  a.request, a.sys_sel, a.prev_mode = nil, 0, "city"
  a.case = opts.case
  a.brief = a.g:new_case(a.case)
  a.palette = opts.palette or 1                   -- index into PALETTES
  a.kr, a.kc, a.lower, a.typed = 0, 0, false, ""
  a.yes = true
  a.mode = opts.ask_name and "name" or "brief"   -- keymap | sys | name | yn | brief | city | connections | depart | investigate | interpol | computer | text | over | bye
  a.sel = 0
  a.text = ""
  a.after = "city"
  a.page, a.pages = 0, 1
  a.arrived = false
  a.vals, a.csel, a.choosing, a.osel, a.result = {}, 0, false, 0, nil
  a.blink = true
  a.dirty = true
  if not opts.ask_name then a:roster_sync() end
  return a
end

local function mod(a, n) return a % n end

function UI:save()
  self:roster_sync()
  if self.on_save then self.on_save({ name = self.g.name, rank = self.g.rank, arrests = self.g.arrests, palette = self.palette, sound = self.sound and 1 or 0, volume = self.volume }) end
end

function UI:sfx(name, arg)
  if self.on_sfx and (self.sound or name == "stop") then self.on_sfx(name, arg) end
end

local SYS = { "Resume", "Palette", "Sound", "Volume", "Roster", "Hall of Fame", "Controls", "New Detective", "Quit" }
local ROSTER_MAX = 8

function UI:roster_find(name)
  for i, r in ipairs(self.roster) do if r.name:lower() == name:lower() then return i end end
end

function UI:roster_sync()
  local g = self.g
  if self.retired or not g.name or g.name == "" then return end
  local i = self:roster_find(g.name)
  if i then self.roster[i].rank, self.roster[i].arrests = g.rank, g.arrests
  elseif #self.roster < ROSTER_MAX then self.roster[#self.roster + 1] = { name = g.name, rank = g.rank, arrests = g.arrests } end
  if self.on_store then self.on_store("roster", self.roster) end
end

-- Carmen caught: the detective retires to the Hall of Fame and leaves the roster
function UI:retire()
  local g = self.g
  local i = self:roster_find(g.name)
  if i then table.remove(self.roster, i) end
  self.hall[#self.hall + 1] = { name = g.name, rank = g.rank, arrests = g.arrests }
  while #self.hall > 9 do table.remove(self.hall, 1) end
  self.retired, self.retire_pending = true, true
  if self.on_store then self.on_store("roster", self.roster); self.on_store("hall", self.hall) end
end

function UI:new_detective()
  self.typed, self.kr, self.kc, self.newdet = "", 0, 0, true
  self.mode = "name"
end

function UI:set_volume(v)
  self.volume = v
  if self.on_sfx then self.on_sfx("setvol", v / 4) end
  self:save()
  self:sfx("flight", 3)                          -- a few clicks as a preview
end

function UI:handle_sys(btn)
  if btn == "up" or btn == "down" then self.sys_sel = mod(self.sys_sel + (btn == "down" and 1 or -1), #SYS)
  elseif btn == "b" then self.mode = self.prev_mode
  elseif (btn == "left" or btn == "right") and self.sys_sel == 3 then
    self:set_volume(math.max(1, math.min(4, self.volume + (btn == "right" and 1 or -1))))
  elseif btn == "a" then
    local it = self.sys_sel
    if it == 0 then self.mode = self.prev_mode
    elseif it == 1 then self.palette = self.palette % #UI.PALETTES + 1; self:save()
    elseif it == 2 then self.sound = not self.sound; self:save()
    elseif it == 3 then self:set_volume(self.volume % 4 + 1)
    elseif it == 4 then self.mode, self.rsel, self.del_confirm = "roster", 0, false
    elseif it == 5 then self.mode, self.hsel = "hall", 0
    elseif it == 6 then self.request = "keymap"; self.mode = self.prev_mode
    elseif it == 7 then self:new_detective()
    elseif it == 8 then self.request = "quit" end
  end
end

function UI:start_anim(spec, done)
  spec.t, spec.f, spec.done = 0, -1, done
  spec.dur = (spec.kind == "flight") and math.max(1.2, math.min(6.0, 0.242 * spec.hours + 0.6)) or 2.6
  self.anim, self.mode = spec, "anim"
  if spec.kind == "flight" then self:sfx("flight", spec.hours) else self:sfx("arrest") end
  self.dirty = true
end

function UI:finish_anim()
  local an = self.anim
  self.anim = nil
  self:sfx("stop")
  self.dirty = true
  if an then an.done(self) end
end

function UI:update(dt)
  local an = self.anim
  if self.mode ~= "anim" or not an then return end
  an.t = an.t + dt
  local f = math.floor(an.t * 12)
  if f ~= an.f then an.f = f; self.dirty = true end
  if an.t >= an.dur then self:finish_anim() end
end

function UI:move(btn, n) self.sel = mod(self.sel + (btn == "down" and 1 or -1), n) end

function UI:go(mode, desc)
  self.mode, self.sel = mode, 0
  if desc then self.text = self.g:description() end
  if mode == "connections" then self.text = "" end
end

function UI:restart()
  self.brief = self.g:new_case(self.case)
  self.mode, self.sel, self.after, self.page = "brief", 0, "city", 0
  self.vals, self.csel, self.result, self.choosing = {}, 0, nil, false
end

function UI:options(key)
  if key == "sex" then return { "Male", "Female" } end
  return self:trait_list(key)
end

-- world.trait_clues is a hash keyed by word (no order), so the original menu order is listed here
local ORDER = {
  hobby = { "Tennis", "Music", "Mt.Climbing", "Skydiving", "Swimming", "Croquet" },
  hair = { "Brown", "Blond", "Red", "Black" },
  feature = { "Limps", "Ring", "Tattoo", "Scar", "Jewelry" },
  auto = { "Convertible", "Limousine", "Racecar", "Motorcycle" },
  food = { "Mexican", "Seafood" },
}
function UI:trait_list(key) return ORDER[key] end

function UI:handle(btn)
  self.dirty = true
  local m, g = self.mode, self.g
  if m == "keymap" then return end                -- main.lua owns the raw-input wizard
  if btn == "menu" then
    if m ~= "sys" then self.prev_mode, self.mode, self.sys_sel = m, "sys", 0 end
    return
  end
  if m == "sys" then return self:handle_sys(btn) end
  if m == "anim" then
    if btn == "a" or btn == "b" then self:finish_anim() end
    return
  end
  if m == "roster" then return self:handle_roster(btn) end
  if m == "hall" then return self:handle_hall(btn) end
  if btn == "x" then self.palette = self.palette % #UI.PALETTES + 1; self:save() return end
  if m == "name" then return self:handle_name(btn) end
  if m == "yn" then
    if btn == "up" or btn == "down" then self.yes = not self.yes
    elseif btn == "a" then
      if self.yes then self:restart() else self.mode = "bye" end
    end
    return
  end
  if m == "brief" then
    if btn == "a" then
      self:draw()                                   -- computes self.pages
      if self.page + 1 < self.pages then self.page = self.page + 1
      else self:go("city", true) end
    end
  elseif m == "city" then
    if btn == "up" or btn == "down" then self:move(btn, 4)
    elseif btn == "a" then
      self:go(({ "connections", "depart", "investigate", "interpol" })[self.sel + 1])
    end
  elseif m == "connections" then
    if btn == "a" or btn == "b" then self:go("city") end
  elseif m == "depart" or m == "investigate" or m == "interpol" then
    local n = (m == "depart") and #g:connections() or (m == "investigate") and 3 or 2
    if btn == "up" or btn == "down" then self:move(btn, n)
    elseif btn == "b" then self:go("city")
    elseif btn == "a" then self:choose(m) end
  elseif m == "computer" then
    self:handle_computer(btn)
  elseif m == "text" then
    if btn == "a" then self:go(self.after, self.after == "city" and self.arrived) end
  elseif m == "over" then
    if btn == "a" then
      if self.retire_pending then self.mode, self.hsel = "hall", 0
      else self.mode, self.yes = "yn", true end
    end
  end
end

function UI:choose(m)
  local g = self.g
  if m == "depart" then
    local dest = g:connections()[self.sel + 1]
    local from, hours = g.city, g:flight_hours(g:city_id(dest))
    local r = g:fly(dest)
    self.arrived = not r.lost
    self.text = r.text
    if r.lost then
      self:save()
      self:sfx("lose")
      self.mode, self.after = "text", "over"
    else
      self.after = "city"
      self:start_anim({ kind = "flight", from = from, to = g.city, hours = hours },
        function(ui) ui.mode, ui.sel = "city", 0 end)
    end
  elseif m == "investigate" then
    local r = g:investigate(self.sel)
    self.text, self.arrived = r.text, false
    self.mode = "text"
    self.after = r.done and "over" or "investigate"
    if r.retired then self:retire() end
    if r.done then self:save() end
    if r.done == "lost" then self:sfx("lose") end
    if r.sfx then self:sfx(r.sfx) end
    if r.done == "won" then
      self:start_anim({ kind = "arrest" }, function(ui) ui.mode = "text"; ui:sfx("win") end)
    end
  elseif m == "interpol" then
    if self.sel == 0 then self.mode, self.csel = "computer", 0
    else self.text, self.mode, self.after = "Case saved.", "text", "city" end
  end
end

function UI:handle_roster(btn)
  local n = #self.roster
  if btn == "x" then
    if n == 0 then return end
    if self.del_confirm then
      local r = table.remove(self.roster, self.rsel + 1)
      self.del_confirm = false
      self.rsel = math.max(0, math.min(self.rsel, #self.roster - 1))
      if self.on_store then self.on_store("roster", self.roster) end
      if r.name:lower() == self.g.name:lower() then self.retired = true; self:new_detective() end
    else self.del_confirm = true end
    return
  end
  self.del_confirm = false
  if btn == "up" or btn == "down" then
    if n > 0 then self.rsel = mod(self.rsel + (btn == "down" and 1 or -1), n) end
  elseif btn == "b" then self.mode = "sys"
  elseif btn == "a" and n > 0 then
    local r = self.roster[self.rsel + 1]
    self.g.name, self.g.rank, self.g.arrests = r.name, r.rank, r.arrests
    self.retired, self.retire_pending = false, false
    self:restart(); self:save()
  end
end

function UI:handle_hall(btn)
  if btn ~= "a" and btn ~= "b" then return end
  if self.retire_pending then
    self.retire_pending = false
    self:new_detective()
  else self.mode = "sys" end
end

function UI:handle_name(btn)
  local rows = self.lower and Screen.KEYS_LOW or Screen.KEYS
  if btn == "left" then self.kc = mod(self.kc - 1, self.kr == 4 and 4 or 7)
  elseif btn == "right" then self.kc = mod(self.kc + 1, self.kr == 4 and 4 or 7)
  elseif btn == "up" then self.kr = mod(self.kr - 1, 5)
  elseif btn == "down" then self.kr = mod(self.kr + 1, 5) end
  if self.kr == 4 and self.kc > 3 then self.kc = 3 end
  if btn == "b" then self.typed = self.typed:sub(1, -2) end
  if btn == "a" then
    if self.kr < 4 then
      if #self.typed < 15 then self.typed = self.typed .. rows[self.kr + 1]:sub(self.kc + 1, self.kc + 1) end
    else
      local act = ({ "case", " ", "del", "ok" })[self.kc + 1]
      if act == "case" then self.lower = not self.lower
      elseif act == " " then if #self.typed < 15 then self.typed = self.typed .. " " end
      elseif act == "del" then self.typed = self.typed:sub(1, -2)
      elseif act == "ok" and self.typed:match("%S") then
        local nm = self.typed:match("^%s*(.-)%s*$")
        local i = self:roster_find(nm)
        if not i and #self.roster >= ROSTER_MAX then
          self.text = "No room for more detectives.  Delete one in Options > Roster."
          self.mode, self.after = "text", "name"
          return
        end
        self.g.name = nm
        self.retired, self.retire_pending, self.newdet = false, false, false
        if i then self.g.rank, self.g.arrests = self.roster[i].rank, self.roster[i].arrests
        else self.g.rank, self.g.arrests = 0, 0 end
        self:restart()
        self:save()
      end
    end
  end
end

function UI:handle_computer(btn)
  if self.result then
    if btn == "a" or btn == "b" then self.result = nil end
    return
  end
  if self.choosing then
    local key = TRAITS[self.csel + 1][1]
    local n = #self:options(key) + 1
    if btn == "up" or btn == "down" then self.osel = mod(self.osel + (btn == "down" and 1 or -1), n)
    elseif btn == "b" then self.choosing = false
    elseif btn == "a" then
      if self.osel == 0 then self.vals[key] = nil else self.vals[key] = self:options(key)[self.osel] end
      self.choosing = false
    end
    return
  end
  if btn == "up" or btn == "down" then self.csel = mod(self.csel + (btn == "down" and 1 or -1), 7)
  elseif btn == "b" then self:go("city")
  elseif btn == "a" then
    if self.csel < 6 then
      self.choosing, self.osel = true, 0
      local key = TRAITS[self.csel + 1][1]
      local cur = self.vals[key]
      if cur then
        for i, v in ipairs(self:options(key)) do if v == cur then self.osel = i end end
      end
    else
      local names = self.g:compute(self.vals)
      if #names == 1 then self.result = { "Warrant issued for arrest of:", names[1] }
      elseif #names > 0 then
        self.result = { "Suspects:" }
        for _, n in ipairs(names) do self.result[#self.result + 1] = n end
      else self.result = { "No suspect matches." } end
    end
  end
end

-- returns a Screen
function UI:draw()
  local s, g = Screen.new(), self.g
  local m = self.mode
  if m == "keymap" then
    s:frame("CONTROLS", g:clock_text()); s:paper("", 0)
    s:right_text(self.km_text or ""); s:menu({ self.km_label or "" }, nil)
    return s
  end
  if m == "anim" then
    local an = self.anim
    if an.kind == "flight" then
      local p = math.min(1, an.t / an.dur)
      local A, B = self.w.cities[an.from + 1], self.w.cities[an.to + 1]
      s:frame(g.names[p < 0.5 and an.from or an.to], g:clock_text())
      s:fill(0, 36, 279, 191, false)
      s:text(150, 44, "Flying to " .. g.names[an.to], true)
      s:paste("static3.hires", 104, 185, 7, 32)
      local px, py = A.x_px + (B.x_px - A.x_px) * p, A.y + (B.y - A.y) * p
      for i = 0, 40 do
        local q = (i / 40) * p
        if i % 2 == 0 then s:px(math.floor(A.x_px + (B.x_px - A.x_px) * q), math.floor(A.y + (B.y - A.y) * q), true) end
      end
      s:fill(A.x_px - 1, A.y - 1, A.x_px + 1, A.y + 1, true)
      s:fill(B.x_px - 1, B.y - 1, B.x_px + 1, B.y + 1, true)
      px, py = math.floor(px), math.floor(py)
      s:fill(px - 3, py - 1, px + 3, py + 1, true)       -- little plane: body + wings
      s:fill(px - 1, py - 3, px + 1, py + 3, true)
      s:fill(px - 1, py - 1, px + 1, py + 1, false)
      return s
    end
    s:frame(g.names[g.city], g:clock_text()); s:city(g.city)
    if an.f % 2 == 0 then s:invert(7, 38, 56, 187) else s:invert(90, 38, 139, 187) end
    s:right_text((an.f % 4 < 2 and "*** ARREST ***" or "") .. "\n\n" .. g:crook_data(g.crook).name .. "\nis in custody!")
    return s
  end
  if m == "sys" then
    s:frame("OPTIONS", g:clock_text()); s:paper("", 0)
    s:right_text("Detective " .. g.name .. "\nRank: " .. self.w.ranks[math.min(g.rank, #self.w.ranks - 1) + 1] .. "\nArrests: " .. g.arrests)
    local items = {}
    for i, it in ipairs(SYS) do items[i] = (it == "Palette") and ("Palette: " .. UI.PALETTES[self.palette])
      or (it == "Sound") and ("Sound: " .. (self.sound and "on" or "off"))
      or (it == "Volume") and ("Volume: " .. (self.volume * 25) .. "%") or it end
    local start = math.max(0, math.min(self.sys_sel - 3, #items - 4))
    local vis = {}
    for i = start + 1, math.min(start + 4, #items) do vis[#vis + 1] = items[i] end
    s:menu(vis, self.sys_sel - start)
    return s
  end
  if m == "roster" or m == "hall" then
    local hall = (m == "hall")
    local rows = hall and self.hall or self.roster
    s:frame("HEADQUARTERS", g:clock_text())
    s:fill(0, 36, 279, 191, false)
    local title = hall and "ACME DETECTIVE AGENCY HALL OF FAME" or "ACME DETECTIVE AGENCY ROSTER"
    s:text(math.max(0, math.floor((280 - s:width(title)) / 2)), 42, title, true)
    s:text(8, 58, "Name", true); s:text(118, 58, "Rank", true); s:text(224, 58, "# Cases", true)
    s:fill(6, 68, 273, 68, true)
    local sel = hall and self.hsel or self.rsel
    local ranks = self.w.ranks
    for i, r in ipairs(rows) do
      local y = 74 + (i - 1) * 10
      s:text(8, y, r.name, true)
      s:text(118, y, ranks[math.min(r.rank, #ranks - 1) + 1], true)
      s:text(224, y, tostring(r.arrests), true)
      if not hall and i == sel + 1 then s:invert(4, y - 1, 275, y + 8) end
    end
    if #rows == 0 then s:text(8, 74, hall and "No retired detectives yet." or "No detectives on file.", true) end
    local note = hall and (self.retire_pending and "Press A to continue" or "Press B to go back")
      or (self.del_confirm and "Press X again to delete" or "A: switch   X: delete   B: back")
    s:text(math.max(0, math.floor((280 - s:width(note)) / 2)), 178, note, true)
    return s
  end
  if m == "name" then
    s:frame("HEADQUARTERS", g:clock_text()); s:paper("", 0)
    s:keyboard(self.typed, self.kr, self.kc, self.lower, self.blink)
    s:menu({ "Who are you?" }, nil)
    return s
  end
  if m == "yn" then
    s:frame(g.names[g.city], g:clock_text()); s:city(g.city)
    local q = "Ready for your next case, " .. g.name .. "? "
    local lines = s:wrap(q, 118)
    s:right_text(table.concat(lines, "\n"))
    if self.blink then s:yn(7 + 10 * (#lines - 1), 150 + s:width(lines[#lines]), self.yes) end
    return s
  end
  if m == "bye" then
    s:frame("HEADQUARTERS", g:clock_text()); s:right_text("Goodbye, " .. g.name .. ".")
    return s
  end
  if m == "brief" then
    s:frame("HEADQUARTERS", g:clock_text())
    self.pages = s:paper(self.brief, self.page)
    s:menu({ "Press A" }, 0)
    return s
  end
  s:frame(g.names[g.city], g:clock_text()); s:city(g.city)
  if m == "city" then
    s:right_text(self.text); s:menu(CITY_MENU, self.sel)
  elseif m == "connections" then
    s:right_text("Flights from here:\n" .. table.concat(g:connections(), "\n")); s:menu({ "OK" }, 0)
  elseif m == "depart" then
    local conns = g:connections()
    local n = #conns
    local start = 0
    if n > 4 then start = math.max(0, math.min(self.sel - 3, n - 4)) end
    local vis = {}
    for i = start + 1, math.min(start + 4, n) do vis[#vis + 1] = conns[i] end
    s:right_text(self.text ~= "" and self.text or "Where to?"); s:menu(vis, self.sel - start)
  elseif m == "investigate" then
    s:right_text(self.text); s:menu(Engine.SPOTS, self.sel)
  elseif m == "interpol" then
    s:right_text(self.text); s:menu({ "Use Computer", "Save Case" }, self.sel)
  elseif m == "computer" then
    local ent = {}
    for i, t in ipairs(TRAITS) do ent[i] = self.vals[t[1]] or "" end
    if self.result then s:computer(6, ent, self.result, nil)
    elseif self.choosing then
      local key = TRAITS[self.csel + 1][1]
      local opts = { "(any)" }
      for _, o in ipairs(self:options(key)) do opts[#opts + 1] = o end
      s:computer(self.csel, ent, opts, self.osel)
    else s:computer(self.csel, ent, nil, nil) end
    s:menu({ "A: pick  B: back" }, nil)
  elseif m == "text" or m == "over" then
    s:right_text(self.text); s:menu({ "OK" }, 0)
  end
  return s
end

return UI
