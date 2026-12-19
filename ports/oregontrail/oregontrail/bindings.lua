-- Button setup: learn which raw input (keyboard key, pad button, hat direction or stick axis) is each logical button, so the game works
-- on any handheld whatever the controller mappings do. Raw ids: key:<name> cbtn:<name> jbtn:<n> hat:<h>:<DIR> axis:<n>:<+|->.
local M = {}
M.ACTIONS = { { "UP", "D-pad UP" }, { "DOWN", "D-pad DOWN" }, { "LEFT", "D-pad LEFT" }, { "RIGHT", "D-pad RIGHT" },
  { "A", "button A  (select / confirm)" }, { "B", "button B  (back / delete)" }, { "X", "button X" }, { "Y", "button Y" },
  { "START", "START  (finish / stop wagon)" }, { "SELECT", "SELECT  (optional: START skips)" } }
local VALID = {}
for _, a in ipairs(M.ACTIONS) do VALID[a[1]] = true end

local Bindings = {}
Bindings.__index = Bindings
function Bindings.new(fs, path) return setmetatable({ fs = fs, path = path or "controls.cfg", map = {} }, Bindings) end
function Bindings:load()
  local s = self.fs.read(self.path)
  if not s then return false end
  local m, distinct, seen = {}, 0, {}
  for line in s:gmatch("[^\r\n]+") do
    local id, act = line:match("^(.-)\t(%u+)$")
    if id and VALID[act] then m[id] = act; if not seen[act] then seen[act] = true; distinct = distinct + 1 end end
  end
  if distinct >= 9 then self.map = m; return true end
  return false
end
function Bindings:save()
  local out = {}
  for id, act in pairs(self.map) do out[#out + 1] = id .. "\t" .. act end
  table.sort(out)
  return self.fs.write(self.path, table.concat(out, "\n") .. "\n") and true or false
end
function Bindings:delete() self.fs.write(self.path, "") end
function Bindings:lookup(id) return self.map[id] end
function Bindings:empty() return next(self.map) == nil end
M.Bindings = Bindings

-- Asks for one press per action, then a test page where every button can be tried (START = play, SELECT = redo). Pure logic.
local Setup = {}
Setup.__index = Setup
Setup.GAP, Setup.STALE, Setup.NO_INPUT_ABORT = 0.30, 1.5, 25.0
function Setup.new(now)
  return setmetatable({ t0 = now, last = now, i = 1, map = {}, down = {}, phase = "bind", note = "", tested = {}, any_input = false,
    aborted = false, finished = false, redo = false }, Setup)
end
function Setup:action() local a = M.ACTIONS[self.i]; return a and a[1] end
function Setup:tick(now)
  if self.phase == "bind" and not self.any_input and now - self.t0 > Setup.NO_INPUT_ABORT then self.aborted = true end
end
function Setup:armed(now)
  if next(self.down) and now - self.last > Setup.STALE then self.down = {} end      -- a release was lost: don't stay stuck
  return next(self.down) == nil and now - self.last > Setup.GAP
end
function Setup:feed(id, down, now)
  if not down then self.down[id] = nil; return end
  if self.phase == "bind" and id:sub(1, 4) == "axis" and now - self.t0 < 1.0 then return end   -- resting triggers reported at start-up
  self.any_input = true
  if self.down[id] then return end
  local was_armed = self:armed(now)
  self.down[id] = true
  if self.phase == "test" then
    local b = self.map[id]
    if b then self.tested[b] = true end
    if b == "START" then self.finished = true elseif b == "SELECT" then self.redo = true end
    return
  end
  if not was_armed then return end                                                  -- the same physical press arriving from a second source
  self.last = now
  local act = self:action()
  if act == "SELECT" and self.map[id] == "START" then self.i = self.i + 1          -- START pressed again = skip the optional SELECT
  elseif self.map[id] then self.note = "Already used for " .. self.map[id] .. " - try another"; return
  else self.map[id] = act; self.i = self.i + 1; self.note = "" end
  if self.i > #M.ACTIONS then self.phase = "test" end
end
function Setup:result() local r = {}; for k, v in pairs(self.map) do r[k] = v end; return r end
local function has_value(map, v) for _, x in pairs(map) do if x == v then return true end end; return false end
-- text for the setup screen: list of {string, {r,g,b}}
function Setup:lines()
  local Y, G, D = { 255, 220, 80 }, { 120, 230, 120 }, { 150, 150, 150 }
  local out = {}
  local function add(s, c) out[#out + 1] = { s, c or { 235, 235, 235 } } end
  if self.phase == "bind" then
    add("BUTTON SETUP"); add(""); add("Press each button when asked"); add("")
    for n, a in ipairs(M.ACTIONS) do
      local mark = (n < self.i) and "[x]" or ((n == self.i) and ">>" or "   ")
      add(mark .. "  " .. a[2], (n < self.i) and G or ((n == self.i) and Y or D))
    end
    if self.note ~= "" then add(""); add(self.note, { 255, 120, 120 }) end
    if not self.any_input then add(""); add("No button pressed yet...", D) end
    return out
  end
  add("BUTTON TEST"); add(""); add("Press every button: it turns green"); add("")
  local has_sel = has_value(self.map, "SELECT")
  for _, a in ipairs(M.ACTIONS) do
    if a[1] ~= "SELECT" or has_sel then
      local label = a[2]:match("^(.-)  ") or a[2]
      add(((self.tested[a[1]]) and "[x]" or "[ ]") .. "  " .. label, self.tested[a[1]] and G or D)
    end
  end
  add(""); add("START: play the game"); add(has_sel and "SELECT: redo button setup" or "In game: hold START+X to redo")
  return out
end
M.Setup = Setup
return M
