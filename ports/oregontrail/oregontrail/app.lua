-- Platform-independent application logic: input events -> game input, button setup, and driving the game coroutine.
-- Events:  {'down'|'up', BUTTON}  {'key', NAME}  {'text', str}  {'raw', id, down}  {'quit'}
local U = require("util")
local controls = require("controls")
local bindings = require("bindings")
local DIRS = { UP = true, DOWN = true, LEFT = true, RIGHT = true }
local App = {}
App.__index = App
function App.new(game, bind, log, force_setup)
  local self = setmetatable({}, App)
  self.game = game; self.bind = bind; self.log = log or function() end
  self.held = {}; self.pad_mode = true; self.done = false; self.error = nil; self.npress = 0; self.setup = nil
  if force_setup or bind:empty() then self:start_setup() end
  return self
end
-- ---- button setup ----
function App:start_setup() self.held = {}; self.setup = bindings.Setup.new(U.now()); self.log("button setup started") end
function App:setup_step(now)
  local st = self.setup
  st:tick(now)
  if st.aborted then
    self.log("button setup: no input received - using the default key/pad mapping"); self.setup = nil
  elseif st.finished then
    self.bind.map = st:result()
    local ok = self.bind:save()
    self.log(ok and "button setup saved" or "button setup: could not save (using it for this session only)"); self.setup = nil
  elseif st.redo then self.setup = bindings.Setup.new(now) end
end
function App:raw(id, down)
  local now = U.now()
  if self.setup then self.setup:feed(id, down, now); return end
  local b = self.bind:lookup(id)
  if b then self:button(b, down, now) end
end
function App:button(b, down, now)
  if down and self.held.SELECT then                                                  -- SELECT combos: Y palette, X key-help strip, LEFT/RIGHT music speed
    if b == "Y" and self.cycle_palette then self.cycle_palette(); return end
    if b == "X" and self.toggle_hints then self.toggle_hints(); return end
    if (b == "LEFT" or b == "RIGHT") and self.adjust_music then self.adjust_music(b == "RIGHT" and -1 or 1); return end
  end
  if down then
    if not self.held[b] then self.held[b] = { now, now }; self:press(b) end
  else self.held[b] = nil end
end
function App:press(btn)
  if self.intercept and self.intercept(btn) then return end                      -- e.g. the "continue saved game?" question
  local g = self.game
  if (g.mode == "raft" or g.mode == "hunt") and #g.keys > 3 then return end        -- don't let held-direction repeats pile up
  if self.npress < 400 and not DIRS[btn] then self.npress = self.npress + 1; self.log("press", btn, "mode", g.mode) end
  controls.route(g, btn)
end
function App:handle(ev)
  local k = ev[1]
  local now = U.now()
  if k == "quit" then self.done = true; return end
  if k == "raw" then return self:raw(ev[2], ev[3]) end
  if self.setup then return end                                                    -- setup screen is open: only raw events matter
  if k == "text" then
    if self.game.mode == "text" or self.game.mode == "choice" then
      self.pad_mode = false
      for i = 1, #ev[2] do local b = ev[2]:byte(i); if b >= 32 and b < 127 then self.game.keys[#self.game.keys + 1] = b end end
    end
    return
  end
  if not self.bind:empty() then return end                                         -- a saved button setup is in use: ignore the pre-mapped events
  if k == "down" then
    if not self.held[ev[2]] then self.held[ev[2]] = { now, now }; self:press(ev[2]) end
  elseif k == "up" then self.held[ev[2]] = nil
  elseif k == "key" then
    local m = ({ RETURN = self.pad_mode and "A" or "START", BACKSPACE = "B", SPACE = "X", TAB = "Y" })[ev[2]]
    if m then self:press(m) end
  end
end
function App:repeat_()
  local now = U.now()
  for b, st in pairs(self.held) do
    if DIRS[b] and now - st[1] > 0.40 and now - st[2] > 0.09 then st[2] = now; self:press(b) end
  end
  local h = self.held
  if h.SELECT and h.START and now - math.max(h.SELECT[1], h.START[1]) > 0.6 then self.done = true end
  if h.X and h.START and now - math.max(h.X[1], h.START[1]) > 1.0 then self:start_setup() end   -- hold START+X: redo button setup
end
-- ---- game coroutine ----
function App:start_game(program)
  self.co = coroutine.create(function() self.game:run(program or "MENU") end)
end
function App:step_game()
  if self.finished or not self.co then return end
  self.game.slice_t0 = U.now()
  local ok, err = coroutine.resume(self.co)
  if not ok then
    if type(err) ~= "table" then err = debug.traceback(self.co, tostring(err)) end
    local again, e = self.game.it:handle_error(err)
    if again then
      self.co = coroutine.create(function() self.game:resume_loop() end)
    else
      if e then
        self.error = type(e) == "table" and string.format("BASIC error %s at line %s: %s", tostring(e.code), tostring(self.game.it:cur_line()), tostring(e.msg)) or tostring(e)
        self.log(self.error)
      end
      self.finished = true; self.done = true
    end
  elseif coroutine.status(self.co) == "dead" then self.finished = true; self.done = true end
end
function App:update()
  local now = U.now()
  if self.setup then self:setup_step(now) else self:repeat_() end
  if not self.setup then self:step_game() end
end
return App
