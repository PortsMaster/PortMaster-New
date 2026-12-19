-- Oregon Trail (Apple II) native runtime: the original BASIC runs on applesoft.lua; MECC's & commands, the hi-res screen,
-- the text engine, music and hunting are implemented here. All blocking (keys, pacing) is done by yielding the coroutine.
local U = require("util")
local band, bor, lshift, rshift, bnot = U.band, U.bor, U.lshift, U.rshift, U.bnot
local int, floor, min, max = U.int, math.floor, math.min, math.max
local Apple = require("applesoft")
local Disk = require("disk")
local Font = require("otfont")
local varimg = require("varimg")
local audio = require("audio")
local ime = require("ime")
local hunt = require("hunt")
local AppleError, Stop = Apple.AppleError, Apple.Stop

-- ---------------------------------------------------------------- image codec helpers
-- RLE image data (column-major). data: string, p: 0-based offset. Returns a 0-based table of bytes and its length.
local function unrle(data, p)
  local out, n = {}, 0
  p = p or 0
  local len = #data
  while p < len do
    local op = data:byte(p + 1)
    if op == 0xC0 then break end
    local cnt = band(op, 0x3F) + 1
    if op < 0x40 then
      for i = 1, cnt do out[n] = data:byte(p + 1 + i) or 0; n = n + 1 end
      p = p + 1 + cnt
    elseif op < 0x80 then
      local b = data:byte(p + 2) or 0
      for _ = 1, cnt do out[n] = b; n = n + 1 end
      p = p + 2
    else
      local b1, b2 = data:byte(p + 2) or 0, data:byte(p + 3) or 0
      for _ = 1, cnt do out[n] = b1; out[n + 1] = b2; n = n + 2 end
      p = p + 3
    end
  end
  return out, n
end
-- Image-set table: 16-bit entries (low 14 bits = offset, top bits = flags); the table ends where the lowest image offset begins.
-- Returns entries 0-based {off, flags} and the count.
local function parse_imageset(data)
  local ents, n, endp, i = {}, 0, #data, 0
  while 2 * i + 1 < #data and 2 * i < endp do
    local w = data:byte(2 * i + 1) + data:byte(2 * i + 2) * 256
    local off = band(w, 0x3FFF)
    if i >= 1 and off >= 2 then endp = min(endp, off) end
    ents[i] = { off, rshift(w, 14) }; i = i + 1
  end
  return ents, i
end

-- ---------------------------------------------------------------- hi-res screen: 40 byte-columns x 192 rows, column-major
local Screen = {}
Screen.__index = Screen
function Screen.new() local s = setmetatable({ scr = {}, ver = 0 }, Screen); s:clear(0); return s end
function Screen:clear(v) local t = self.scr; v = v or 0; for i = 0, 7679 do t[i] = v end; self.ver = self.ver + 1 end
function Screen:setpix(x, y, on, pal)
  if x < 0 or x >= 280 or y < 0 or y >= 192 then return end
  local i = floor(x / 7) * 192 + y
  local b = x % 7
  local t = self.scr
  local v = t[i]
  if on then v = bor(v, lshift(1, b)) else v = band(v, bnot(lshift(1, b)), 0xFF) end
  if pal ~= nil then v = bor(band(v, 0x7F), lshift(pal, 7)) end
  t[i] = v; self.ver = self.ver + 1
end
function Screen:fill(x1, y1, x2, y2, color)
  x1 = max(0, x1); y1 = max(0, y1); x2 = min(279, x2); y2 = min(191, y2)
  if x1 > x2 or y1 > y2 then return end
  local ev = (color == 2 or color == 3 or color == 6 or color == 7)
  local od = (color == 1 or color == 3 or color == 5 or color == 7)
  local pal = (color >= 4) and 1 or 0
  local t = self.scr
  for c = floor(x1 / 7), floor(x2 / 7) do
    local M, P = 0, 0
    for k = 0, 6 do
      local x = c * 7 + k
      if x1 <= x and x <= x2 then
        M = bor(M, lshift(1, k))
        if (x % 2 == 1 and od) or (x % 2 == 0 and ev) then P = bor(P, lshift(1, k)) end
      end
    end
    local keep = band(bnot(M), 0x7F)
    local base = c * 192
    local hi = lshift(pal, 7)
    for y = y1, y2 do t[base + y] = bor(band(bor(band(t[base + y], keep), P), 0x7F), hi) end
  end
  self.ver = self.ver + 1
end
-- Draw a column-major image (w byte-columns x h rows, 0-based table `cols`) at PIXEL x; pixels are shifted by x%7 like the original
-- engine, so colour phase follows the true pixel position.
function Screen:blit(x, y, w, h, cols)
  if w < 1 then return end
  local s = x % 7
  local c0 = (x - s) / 7
  local scr = self.scr
  if s == 0 then
    for c = 0, w - 1 do
      local cc = c0 + c
      if cc >= 0 and cc < 40 then
        for r = 0, h - 1 do
          local yy = y + r
          if yy >= 0 and yy < 192 then scr[cc * 192 + yy] = cols[c * h + r] or 0 end
        end
      end
    end
    self.ver = self.ver + 1
    return
  end
  for r = 0, h - 1 do
    local yy = y + r
    if yy >= 0 and yy < 192 then
      for j = 0, w do
        local cc = c0 + j
        if cc >= 0 and cc < 40 then
          local cur = (j < w) and (cols[j * h + r] or 0) or nil
          local prv = (j >= 1) and (cols[(j - 1) * h + r] or 0) or nil
          local vj = cur and band(cur, 0x7F) or 0
          local vp = prv and band(prv, 0x7F) or 0
          local new = bor(band(lshift(vj, s), 0x7F), rshift(vp, 7 - s))
          local n_cur = cur and (7 - s) or 0
          local n_prev = prv and s or 0
          local pal
          if cur and n_cur >= n_prev then pal = rshift(cur, 7) else pal = rshift(prv, 7) end
          local mask = 0x7F
          if j == 0 then mask = band(lshift(0x7F, s), 0x7F) end
          if j == w then mask = lshift(1, s) - 1 end
          local i = cc * 192 + yy
          scr[i] = bor(band(scr[i], bnot(mask), 0x7F), band(new, mask), lshift(pal, 7))
        end
      end
    end
  end
  self.ver = self.ver + 1
end

-- ---------------------------------------------------------------- Game
local Game = {}
Game.__index = Game
Game.MIN_SHOW = 0.45            -- seconds a 'press a key' screen stays up before a button is accepted
Game.DEFAULT_TRAVEL_DELAY = 0.8
local DIG_CANDS = { "1", "2", "3", "4", "5", " " }
local AMP = {}                  -- & command handlers: function(game, it, args); args[i] = {value, ref}

local function V(a, i) local e = a[i]; return e and e[1] end
local function ref(a, i) local e = a[i]; return e and e[2] end
local function nums(a, from, to)                                   -- integer args that are present (skips empty slots and AT)
  local out = {}
  for i = from, to or #a do
    local v = V(a, i)
    if v ~= nil and v ~= "AT" and type(v) == "number" then out[#out + 1] = int(v) end
  end
  return out
end

function Game.new(d1data, d2data, opts)
  opts = opts or {}
  local self = setmetatable({}, Game)
  self.disks = { Disk.new(d1data) }
  if d2data then self.disks[2] = Disk.new(d2data) end
  self.side = 0
  self.it = Apple.Interp.new(); self.scr = Screen.new(); self.font = Font.new(self.disks[1]:image_dos())
  self.keys = {}; self.unimpl = {}
  self.inverse = false
  self:te_init()
  self.quit = false; self.mode = "space"; self.pending = nil; self.ime_cands = {}; self.ime_idx = 0
  self.sets = {}; self.curset = nil; self.fontset = {}
  self.travel_delay = 0.0; self.hcolor = 3; self.files = {}; self.takes = {}; self.saved = {}; self.dpb = {}
  self.speed = 1.0; self.show_cursor = true; self.slice_t0 = 0; self.music_tempo = 1.0
  self.fs = opts.fs or { read = function() return nil end, write = function() return false end }
  local it = self.it
  it.out = function(code) self:cout(code) end
  it.hooks.usr = function(it_, a) return self:usr(it_, a) end
  it.hooks.getkey = function(it_) return self:getkey() end
  it.hooks.home = function() self:home() end
  it.hooks.inverse = function() self.inverse = true end
  it.hooks.normal = function() self.inverse = false end
  it.hooks.tab = function(n) it:write(string.rep(" ", max(0, n))) end
  it.hooks.comma = function() self:cout(32) end
  it.hooks.tick = function() if U.now() - self.slice_t0 > 0.012 then coroutine.yield() end end
  it.peeks[0xC000] = function() if self.keys[1] then return bor(self.keys[1], 0x80) end; return 0 end
  it.pokes[0xC010] = function() if self.keys[1] then table.remove(self.keys, 1) end end
  it.calls[0xFC58] = function() self:home() end
  it.calls[54915] = function() end; it.calls[2208] = function() end
  local COSTS = { IMAGE = 0.015, BOX = 0.008, TAKE = 0.010, PUT = 0.010, DUN = 0.40, RFL = 0.10, APP = 0.15, RNH = 0.30, UIM = 0.010 }
  for name, fn in pairs(AMP) do
    local cost = COSTS[name]
    it.amp[name] = function(it_, a)
      local r = fn(self, it_, a)
      if cost and it_.rate then it_.extra = it_.extra + cost / self.speed end
      return r
    end
  end
  self.audio = audio.Audio.new(opts.audio_backend); self.ptable = audio.pitch_table(self.disks[1]:image_dos())
  local img = self.disks[1].d
  for i = 0, 0x6000 - 1 do it.mem[0x3400 + i] = img:byte(i + 1) end                -- runtime image (tracks 0-5)
  local lc = img:sub(6 * 4096 + 1, 9 * 4096)                                        -- language card image (tracks 6-8) loads at $D100
  for i = 0, 0x2000 - 1 do it.mem[0xE000 + i] = lc:byte(0xF00 + i + 1) or 0 end
  it.mem[0xE6] = 0x20
  it.mem[975] = (os.getenv("OREGON_SOUND") == "0") and 0 or 1                       -- sound flag (menu option 4 toggles it)
  it.S["HCOLOR="] = function(it_) self.hcolor = int(it_:expr()) end
  it.S["HPLOT"] = function(it_) self:s_hplot() end
  require("savestate").remember_boot(self)
  return self
end

-- ---- disk side helpers ----
function Game:disk() return self.disks[min(self.side, #self.disks - 1) + 1] end
function Game:findfile(name)
  local d = self:disk()
  if d:has(name) then return d end
  for _, dd in ipairs(self.disks) do if dd:has(name) then return dd end end
  AppleError(6, "FILE NOT FOUND " .. name)
end
function Game:getfile(name) return self:findfile(name):read(name) end

-- ---- coroutine helpers ----
function Game:yield() coroutine.yield() end
function Game:sleep(t)
  local e = U.now() + t
  while U.now() < e and not self.quit do coroutine.yield() end
end
function Game:check_quit() if self.quit then Stop() end end

-- ---- travel delay / music tempo settings ----
function Game:load_settings()
  local function num(path, lo, hi, def)
    local s = self.fs.read(path)
    local n = s and tonumber(s:match("%S+"))
    if n then return min(hi, max(lo, n)) end
    return def
  end
  local cur = self.fs.read("cursor.txt")                            -- 'off' hides the highlighted letter box at the prompt
  self.show_cursor = not (cur ~= nil and cur:lower():match("^%s*off") ~= nil)
  self.music_tempo = num("music_tempo.txt", 0.3, 3.0, 0.8)
  self.travel_delay = num("travel_delay.txt", 0.0, 2.0, Game.DEFAULT_TRAVEL_DELAY)
end
function Game:save_travel_delay() self.fs.write("travel_delay.txt", tostring(self.travel_delay)) end

-- ---- input ----
-- USR(n): n=0 nothing; n=1 clear the key strobe; n&4 wait until a key is pressed; otherwise poll (key|128 if one is waiting, else 0).
function Game:usr(it, a)
  self:flush()
  local n = int(a)
  if n == 0 then return 0 end
  if n == 1 then self.keys = {}; return 0 end
  local prog = it.vars["PN$"] or ""
  if n == 5 then self.mode = "digits" elseif n == 3 then self.mode = (prog == "FLOAT") and "raft" or "travel" else self.mode = "space" end
  local block = band(n, 4) ~= 0
  if n == 3 and self.mode == "travel" then
    local d = self.travel_delay                                   -- slows the wagon; a button press ends the pause at once
    if d > 0 then
      local e = U.now() + d
      while U.now() < e and #self.keys == 0 and not self.quit do coroutine.yield() end
      if it.rate then it.extra = it.extra + d end
    end
  end
  while true do
    if n == 5 then self:cycle_keys(DIG_CANDS)
    elseif self.keys[1] and self.keys[1] >= 256 then table.remove(self.keys, 1) end
    if self.keys[1] then self.audio:stop(); self.pending = nil; self:restore_cursor(); return bor(table.remove(self.keys, 1), 0x80) end
    self:check_quit()
    coroutine.yield()
    if not block then return 0 end
  end
end
function Game:cycle_keys(cands)                                   -- digit/choice cycling for polled key reads (USR(5))
  if self.ccands ~= cands then self.ccands = cands; self.cidx = self.resume_cidx or 0; self.resume_cidx = nil end
  while self.keys[1] and self.keys[1] >= 256 do
    local code = table.remove(self.keys, 1)
    local idx, act = ime.handle(code, cands, self.cidx)
    self.cidx = idx
    if act == "accept" then table.insert(self.keys, 1, cands[idx + 1]:byte())
    elseif act == "back" then table.insert(self.keys, 1, 8) end
  end
  local pend = cands[self.cidx + 1]
  if cands == DIG_CANDS and self.cspot and #self.buf == 0 and pend ~= self.drawn then
    -- the BASIC program printed CHR$(127) (a block that looks like a checker) as its cursor: show the chosen digit in that spot instead
    self.dspot = self.cspot; self.drawn = pend
    self:pending_draw(pend, self.dspot)
  end
  self.pending = pend; self.ime_cands = cands; self.ime_idx = self.cidx
end
function Game:restore_cursor()                                   -- put the BASIC cursor block back after the digit prompt ends
  if self.drawn == nil or not self.dspot then return end
  local px, py = self.dspot[1], self.dspot[2]
  self.scr:fill(px, py, px + 9, py + 7, 0)
  self:draw_char(px, py, 127, false)
  self.drawn = nil; self.dspot = nil
end
function Game:getkey()
  self:flush()
  if self.mode == "travel" then self.mode = "space" end
  self.keys = {}                                                   -- presses made before the screen was shown are not answers to it
  local t0 = U.now()
  while true do
    while #self.keys == 0 do self:check_quit(); coroutine.yield() end
    if U.now() - t0 < Game.MIN_SHOW then self.keys = {} else break end
  end
  local k = table.remove(self.keys, 1)
  while k >= 256 and #self.keys > 0 do k = table.remove(self.keys, 1) end
  if k < 256 then return k end
  return 32
end
function Game:getkey_raw()
  while true do
    while #self.keys == 0 do self:check_quit(); coroutine.yield() end
    local k = table.remove(self.keys, 1)
    if U.now() - (self.inp_t0 or 0) >= 0.25 then return k end
  end
end

-- ---------------------------------------------------------------- text engine
function Game:te_init()
  self.win = { [0] = { 0, 0, 279, 191 } }; self.curwin = 0; self.rx = 0; self.ry = 0
  self.hsp = 1; self.vsp = 1; self.tsp = 0; self.buf = {}          -- buf: list of {code, inverse}
end
function Game:winrect() local r = self.win[self.curwin] or self.win[0]; return r[1], r[2], r[3], r[4] end
function Game:advance(code) return self.font:get(code)[1] + self.hsp end
function Game:bufwidth() local w = 0; for i = 1, #self.buf do w = w + self:advance(self.buf[i][1]) end; return w end
function Game:lineh() return 8 + self.vsp + self.tsp end
function Game:draw_char(x, y, code, inv)
  local gl = self.font:get(code)
  local adv, sh, data = gl[1], gl[2], gl[3]
  local s = self.scr
  if inv then s:fill(x, y, x + adv + self.hsp - 1, y + 7, 3) end
  for r = 1, #data do
    local b = data[r]
    if b ~= 0 then
      for k = 0, 7 do
        if band(rshift(b, k), 1) == 1 then s:setpix(x + k, y + sh + r - 1, not inv) end
      end
    end
  end
end
function Game:flush(center)
  if #self.buf == 0 then return end
  local x1, y1, x2 = self:winrect()
  local w = self:bufwidth()
  if center then self.rx = max(0, floor(((x2 - x1 + 1) - w) / 2)) end
  local x = x1 + self.rx
  for i = 1, #self.buf do
    local c = self.buf[i]
    local os_ = self.cspot                                 -- a character printed over the old cursor block replaces it (the Apple text routine overwrote the whole cell)
    if os_ and os_[1] == x and os_[2] == y1 + self.ry then self.scr:fill(x, y1 + self.ry, x + self:advance(127) - 1, y1 + self.ry + 7, 0) end
    self:draw_char(x, y1 + self.ry, c[1], c[2])
    if c[1] == 127 then self.cspot = { x, y1 + self.ry } else self.cspot = nil end
    x = x + self:advance(c[1])
  end
  self.rx = self.rx + w; self.buf = {}
end
function Game:newline()
  local x1, y1, x2, y2 = self:winrect()
  self.rx = 0; self.ry = self.ry + self:lineh()
  if y1 + self.ry + 8 > y2 then self.ry = 0 end
end
function Game:home() self.scr:clear(); self.rx = 0; self.ry = 0 end
function Game:cout(code)
  local o = code % 128
  local x1, y1, x2, y2 = self:winrect()
  if o >= 32 then
    local inv = self.inverse
    local w = self:advance(code)
    if x1 + self.rx + self:bufwidth() + w > x2 + 1 then            -- word wrap: break at the last space in the buffer
      local sp = 0
      for i = 1, #self.buf do if self.buf[i][1] == 32 then sp = i end end
      if sp > 0 then
        local rest = {}
        for i = sp + 1, #self.buf do rest[#rest + 1] = self.buf[i] end
        for i = #self.buf, sp, -1 do self.buf[i] = nil end
        self:flush(); self:newline(); self.buf = rest
      else self:flush(); self:newline() end
      if code == 32 and #self.buf == 0 then return end
    end
    self.buf[#self.buf + 1] = { code, inv }
    return
  end
  if o == 3 then self:flush(true); return end
  self:flush()
  if o == 13 then self:newline()
  elseif o == 10 then self.ry = self.ry + self:lineh()
  elseif o == 12 then self.scr:clear(); self.rx = 0; self.ry = 0
  elseif o == 2 then self.rx = 0; self.ry = 0; self.scr:fill(x1, y1, x2, y2, 0)
  elseif o == 5 then self.scr:fill(x1 + self.rx, y1 + self.ry, x2, y1 + self.ry + self:lineh() - 1, self.inverse and 3 or 0)
  elseif o == 6 then
    local c = self.inverse and 3 or 0
    self.scr:fill(x1 + self.rx, y1 + self.ry, x2, y1 + self.ry + self:lineh() - 1, c)
    self.scr:fill(x1, y1 + self.ry + self:lineh(), x2, y2, c)
  elseif o == 8 then self.rx = max(0, self.rx - 6)
  elseif o == 9 then self.rx = self.rx + 6 end
end
function AMP.WIND(self, it, a)
  self:flush(); local v = V(a, 1)
  local n = (v ~= nil) and int(v) or 0
  self.curwin = self.win[n] and n or 0; self.rx = 0; self.ry = 0
end
function AMP.DFW(self, it, a)
  self:flush()
  local n = int(V(a, 1))
  local nm = nums(a, 3)
  local x, y, w, h = nm[1], nm[2], nm[3], nm[4]
  self.win[n] = { x, y, min(279, x + w), min(191, y + h) }
end
function AMP.CO(self, it, a)
  self:flush()
  if #a == 0 then self.rx = 0; self.ry = 0; return end
  if V(a, 1) ~= nil then self.rx = int(V(a, 1)) end
  if #a > 1 and V(a, 2) ~= nil then self.ry = int(V(a, 2)) end
end
function AMP.GCP(self, it, a)
  self:flush()
  if ref(a, 1) then ref(a, 1):set(self.rx + 0.0) end
  if ref(a, 2) then ref(a, 2):set(self.ry + 0.0) end
end
function AMP.HSP(self, it, a) self:flush(); local v = V(a, 1); self.hsp = (v ~= nil) and int(v) or 1 end
function AMP.VSP(self, it, a) self:flush(); local v = V(a, 1); self.vsp = (v ~= nil) and int(v) or 1 end
function AMP.TSP(self, it, a) self:flush(); local v = V(a, 1); self.tsp = (v ~= nil) and int(v) or 0 end
function AMP.CEL(self, it, a) self:cout(5) end
function AMP.CEW(self, it, a) self:cout(6) end

-- ---------------------------------------------------------------- graphics
function Game:s_hplot()
  local it = self.it
  local pts = {}
  local x = int(it:expr()); it:expect("O", ","); local y = int(it:expr()); pts[1] = { x, y }
  while it:accept("K", "TO") do
    local x2 = int(it:expr()); it:expect("O", ","); local y2 = int(it:expr()); pts[#pts + 1] = { x2, y2 }
  end
  if #pts == 1 then self.scr:fill(x, y, x, y, self.hcolor) end
  for i = 1, #pts - 1 do
    local a, b, c, d = pts[i][1], pts[i][2], pts[i + 1][1], pts[i + 1][2]
    local n = max(math.abs(c - a), math.abs(d - b), 1)
    local col = self.hcolor
    local snap = (col == 1 or col == 2 or col == 5 or col == 6)     -- coloured lines: a pixel on the wrong column parity would be erased
    for k = 0, n do
      local px = a + U.round((c - a) * k / n)
      local py = b + U.round((d - b) * k / n)
      if snap and (px % 2) ~= ((col == 1 or col == 5) and 1 or 0) then px = min(279, px + 1) end
      self.scr:fill(px, py, px, py, col)
    end
  end
end
function AMP.BOX(self, it, a)
  local v = {}
  for i = 1, 5 do local x = V(a, i); if x ~= nil and type(x) == "number" then v[#v + 1] = int(x) end end
  if #v < 4 then                                                    -- bare & BOX clears the CURRENT WINDOW (the fort store menu relies on this)
    local x1, y1, x2, y2 = self:winrect()
    self.scr:fill(x1, y1, x2, y2, 0)
    return
  end
  local x1 = floor(v[1] / 7) * 7
  local x2 = floor(v[3] / 7) * 7 + 6
  self.scr:fill(x1, v[2], x2, v[4], v[5] or 0)
end
function AMP.DUN(self, it, a)
  local d, n = unrle(self:getfile(V(a, 1)))
  if n == 7680 then for i = 0, 7679 do self.scr.scr[i] = d[i] end; self.scr.ver = self.scr.ver + 1 end
end
function AMP.DFT(self, it, a)
  self.fontset[int(V(a, 1))] = int(V(a, 2))
  self.curset = self.fontset[7] or self.curset
end
function AMP.UIM(self, it, a)
  local n, addr = int(V(a, 1)), int(V(a, 2))
  local data = self.sets[self.curset]
  local w, h, cols = 0, 0, {}
  if type(data) == "string" then
    local ents, cnt = parse_imageset(data)
    if n >= 0 and n < cnt and ents[n][1] ~= 0 then
      local p = ents[n][1]
      w, h = data:byte(p + 1), data:byte(p + 2)
      cols = unrle(data, p + 2)
    end
  end
  self.sets[addr] = { img = true, w = w, h = h, cols = cols }      -- unpacked frame buffer (overwrites whatever was at addr)
  if ref(a, 3) then ref(a, 3):set(max(1, w * h + 2) + 0.0) end
end
-- flagged (uncompressed, row-major, pixel-shifted) sprites: ORSPRITE.IMA mask/sprite pairs
function Game:flagged(data, n)
  local ents, cnt = parse_imageset(data)
  if n < 0 or n >= cnt or ents[n][1] == 0 or band(data:byte(2 * n + 2), 0x80) == 0 then return nil end
  local p = ents[n][1]
  local w, h = data:byte(p + 1), data:byte(p + 2)
  return w, h, data:sub(p + 3, p + 2 + w * h)
end
local function is_mask(w, h, rows)
  local ones = 0
  for i = 1, #rows do local b = band(rows:byte(i), 0x7f); while b > 0 do ones = ones + band(b, 1); b = rshift(b, 1) end end
  return ones > 0.5 * w * h * 7
end
function Game:draw_sprite(x, y, w, h, rows, mode)
  local s = self.scr
  for r = 0, h - 1 do
    local yy = y + r
    if yy >= 0 and yy < 192 then
      for k = 0, w * 7 - 1 do
        local xx = x + k
        if xx >= 0 and xx < 280 then
          local b = rows:byte(r * w + floor(k / 7) + 1) or 0
          local bit1 = band(rshift(b, k % 7), 1)
          if mode == "mask" then
            if bit1 == 0 then s:setpix(xx, yy, false) end          -- mask 0 = sprite covers: clear
          elseif bit1 == 1 then s:setpix(xx, yy, true, rshift(b, 7)) end
        end
      end
    end
  end
end
function AMP.IMAGE(self, it, a)
  local n, x, y = int(V(a, 1)), int(V(a, 2)), int(V(a, 3))
  local data = self.sets[self.curset]
  if not data then return end
  if type(data) == "table" then
    if data.w ~= 0 and data.h ~= 0 then self.scr:blit(x, y, data.w, data.h, data.cols) end
    if x == 186 and y == 32 and it:cur_line() == 3246 then          -- trail animation step: slow the scroll with the speed setting
      local d = min(0.2, self.travel_delay * 0.1)
      if d > 0 then self:sleep(d) end
    end
    return
  end
  local w, h, rows = self:flagged(data, n)
  if w then self:draw_sprite(x, y, w, h, rows, is_mask(w, h, rows) and "mask" or "or"); return end
  local ents, cnt = parse_imageset(data)
  if n >= cnt or ents[n][1] == 0 then return end
  local p = ents[n][1]
  local cols = unrle(data, p + 2)
  self.scr:blit(x, y, data:byte(p + 1), data:byte(p + 2), cols)
end
function AMP.DPB(self, it, a) self.dpb[int(V(a, 1))] = int(V(a, 2)) end
function AMP.PUTP(self, it, a)                                      -- & PUTP,slot,pair AT x,y : restore the slot's saved background, save the new one, draw mask+sprite
  local slot, pair = int(V(a, 1)), int(V(a, 2))
  local nm = nums(a, 3)
  local x, y = nm[1], nm[2]
  local data = self.sets[self.curset]
  local old = self.saved[slot]
  if old then
    local c0, y0, cols = old[1], old[2], old[3]
    for i, col in ipairs(cols) do
      if c0 + i - 1 < 40 then for j = 1, #col do self.scr.scr[(c0 + i - 1) * 192 + y0 + j - 1] = col[j] end end
    end
    self.scr.ver = self.scr.ver + 1
  end
  local mw, mh, mrows, sw, sh, srows
  if type(data) == "string" then
    mw, mh, mrows = self:flagged(data, pair)
    sw, sh, srows = self:flagged(data, pair + 1)
  end
  if not mw or not sw then self.saved[slot] = nil; return end
  local c0 = max(0, floor(x / 7)); local c1 = min(39, floor((x + mw * 7 - 1) / 7))
  local y0 = max(0, y); local y1 = min(191, y + mh - 1)
  if y1 >= y0 and c1 >= c0 then
    local cols = {}
    for c = c0, c1 do
      local col = {}
      for yy = y0, y1 do col[#col + 1] = self.scr.scr[c * 192 + yy] end
      cols[#cols + 1] = col
    end
    self.saved[slot] = { c0, y0, cols }
  else self.saved[slot] = nil end
  self:draw_sprite(x, y, mw, mh, mrows, "mask"); self:draw_sprite(x, y, sw, sh, srows, "or")
end
function AMP.TAKE(self, it, a)
  self:flush()
  local v = nums(a, 1, 5)
  local x1, y1, x2, y2, addr = v[1], v[2], v[3], v[4], v[5]
  local c1, c2 = floor(x1 / 7), min(39, floor(x2 / 7))
  local cols = {}
  for c = c1, c2 do
    local col = {}
    for yy = y1, y2 do col[#col + 1] = self.scr.scr[c * 192 + yy] or 0 end
    cols[#cols + 1] = col
  end
  self.takes[addr] = { c1, y1, cols }
end
function AMP.PUT(self, it, a)
  self:flush()
  local v = nums(a, 1, 3)
  local x, y, addr = v[1], v[2], v[3]
  local t = self.takes[addr]
  if not t then return end
  local cols = t[3]
  local c0 = floor(x / 7)
  for i, col in ipairs(cols) do
    local cc = c0 + i - 1
    if cc < 40 then
      for j = 1, #col do local idx = cc * 192 + y + j - 1; if idx >= 0 and idx <= 7679 then self.scr.scr[idx] = col[j] end end
    end
  end
  self.scr.ver = self.scr.ver + 1
end

-- ---------------------------------------------------------------- disk / program / variables
function AMP.HOOK(self, it, a) end
function AMP.UNHOOK(self, it, a) end
function AMP.SET(self, it, a) local v = V(a, 1); self.side = (v ~= nil) and (int(v) - 1) or 0 end
function AMP.CDN(self, it, a)
  local d = self:disk()
  local nm
  for _, name in ipairs(d.names) do if d.cat[name][1] == 1 then nm = name; break end end
  if ref(a, 1) and nm then ref(a, 1):set(nm) end
end
function Game:load_vars(data, addr)
  local pt = self.disks[1]:read("PT.BIN")
  local ptrs = {}
  for i = 0, 5 do ptrs[#ptrs + 1] = pt:byte(2 * i + 1) + pt:byte(2 * i + 2) * 256 end
  local Vv, Ar = varimg.load(data, addr, ptrs)
  local it = self.it
  for k, v in pairs(Vv) do it.vars[k] = v end
  for k, da in pairs(Ar) do                                         -- header dims are stored last-subscript-first
    local dims, vals = da[1], da[2]
    local rev = {}
    for i = #dims, 1, -1 do rev[#rev + 1] = dims[i] end
    it.arrays[k] = { rev, vals }
  end
end
function AMP.RFL(self, it, a)
  local name = V(a, 1)
  local addr = (V(a, 3) ~= nil) and int(V(a, 3)) or nil
  local data = self:getfile(name)
  if addr == nil then return end
  if name == "PT.BIN" then return end
  if name == "VAR.BIN" then self:load_vars(data, addr); return end
  for i = 1, #data do it.mem[band(addr + i - 1, 0xFFFF)] = data:byte(i) end
  if name:sub(-4) == ".IMA" or name:sub(-4) == ".BIN" then self.sets[addr] = data end
end
function AMP.APP(self, it, a) it:set_lines(Apple.parse_program(self:getfile(V(a, 1))), true) end
function AMP.DBL(self, it, a) it:delete_lines(int(V(a, 1)), int(V(a, 2))) end
function AMP.RNH(self, it, a)
  local name = (V(a, 1):gsub("^%s+", "")):gsub("%s+$", "")
  local d = self:findfile(name)
  if d.cat[name][1] == 4 then return end                            -- machine-code add-on (DALLESUTIL.OBJ adds &PUTP/&DPB): natively provided
  local lines = Apple.parse_program(self:getfile(name))
  it.pending_run = function()
    it:set_lines(lines); it.stack = {}; it.fors = {}; it.li = 0; it.p = 1e9; it.toks = {}
  end
end

-- ---- sequential/record text files (TOMB.SEQ, HISCORE.SEQ, OREGON1/2.SEQ), changes persisted in the save folder ----
function Game:save_path(di, name) return string.format("disk%d_%s.bin", di, (name:gsub("/", "_"))) end
function AMP.OPEN(self, it, a)
  local name = V(a, 1)
  local d = self:findfile(name)
  local di
  for i, dd in ipairs(self.disks) do if dd == d then di = i end end
  local key = di .. "|" .. name
  if not self.files[key] then
    local raw = d:readraw(name)
    local saved = self.fs.read(self:save_path(di, name))           -- Top Ten / tombstone data from an earlier session
    if saved then raw = saved end
    local t = { n = #raw }
    for i = 1, #raw do t[i - 1] = raw:byte(i) end
    self.files[key] = t
  end
  self.cur = self.files[key]; self.ptr = 0; self.curkey = key; self.curdi = di; self.curname = name; self.dirty = false
end
function AMP.TPTR(self, it, a) self.ptr = int(V(a, 1)) end
function AMP.TREED(self, it, a)
  local dv = V(a, 1)
  local delim = (type(dv) == "string" and #dv > 0) and (dv:byte(1) % 128) or 13
  local buf, p, data = {}, self.ptr, self.cur
  while p < data.n do
    local b = data[p] % 128
    if b == delim then p = p + 1; break end
    if data[p] == 0 then break end
    buf[#buf + 1] = string.char(b); p = p + 1
  end
  self.ptr = p
  local s = table.concat(buf)
  if ref(a, 2) then ref(a, 2):set(s) end
  if ref(a, 3) then ref(a, 3):set(#s + 0.0) end
end
function AMP.TWRITE(self, it, a)
  local s, data = V(a, 1), self.cur
  for i = 1, #s do
    local c = s:byte(i)
    if self.ptr < data.n then data[self.ptr] = (c ~= 13) and bor(c, 0x80) or 0x8D end
    self.ptr = self.ptr + 1; self.dirty = true
  end
end
function AMP.CLOSE(self, it, a)
  if self.dirty and self.cur then
    local parts = {}
    for i = 0, self.cur.n - 1 do parts[#parts + 1] = string.char(self.cur[i]) end
    self.fs.write(self:save_path(self.curdi, self.curname), table.concat(parts)); self.dirty = false
  end
end

-- ---------------------------------------------------------------- input prompt
function AMP.SPACE(self, it, a)
  local v = V(a, 1)
  if v ~= nil then self.rx = self.rx + int(v); return end           -- & SPACE,n : advance cursor n px
  self.mode = "space"; self:getkey()                                -- & SPACE : wait for a key
end
local function allowed(spec)
  local s, i = {}, 1
  while i <= #spec do
    local c = spec:sub(i, i)
    if c == "-" and i + 2 <= #spec then
      for b = spec:byte(i + 1), spec:byte(i + 2) do s[string.char(b)] = true end
      i = i + 3
    else s[c] = true; i = i + 1 end
  end
  return s
end
function Game:pending_draw(c, spot)
  self:flush()
  local x1, y1 = self:winrect()
  local px, py = x1 + self.rx, y1 + self.ry
  if spot then px, py = spot[1], spot[2] end
  self.scr:fill(px, py, px + 9, py + 7, 0)
  if c ~= nil and self.show_cursor then
    local g = (c == "\1") and "#" or c
    local adv = self:advance(((g ~= " ") and g or "M"):byte())
    self.scr:fill(px, py, px + adv, py + 7, 3)
    if g ~= " " then self:draw_char(px, py, g:byte(), true) end
  end
end
-- & INP,maxlen,"allowed",flag,var : line input. A keyboard types normally; on handhelds UP/DOWN cycle through the allowed characters.
function AMP.INP(self, it, a)
  local maxlen = int(V(a, 1))
  local ok = allowed(V(a, 2) or "")
  local flag = (V(a, 3) ~= nil) and int(V(a, 3)) or 0
  local cands = ime.candidates(ok)
  local idx, buf, yn_done = 0, "", false
  if self.resume_inp then buf = self.resume_inp; self.resume_inp = nil end   -- resumed from a save: the letters already typed are on screen
  if self.resume_idx then idx = self.resume_idx; self.resume_idx = nil end
  self.inp_buf = buf; self.inp_idx = idx
  self.mode = (maxlen == 1) and "choice" or "text"
  self.ime_cands = cands; self.ime_idx = idx
  self.keys = {}; self.inp_t0 = U.now()                             -- ignore presses queued before this prompt appeared
  self:flush(); self.pending = cands[1]; self:pending_draw(self.pending)
  while true do
    local k = self:getkey_raw()
    local act
    local skip = false
    if k >= 256 then
      idx, act = ime.handle(k, cands, idx); self.inp_idx = idx
      if act == "accept" then k = cands[idx + 1]:byte(); yn_done = cands.yn == true
      elseif act == "back" then k = 8
      else self.ime_idx = idx; self.pending = cands[idx + 1]; self:pending_draw(self.pending); skip = true end
    end
    if not skip then
      k = band(k, 0x7f)
      if k == 13 then
        if #buf > 0 or flag == 0 then self:pending_draw(nil); self:cout(13); break end
      elseif k == 8 or k == 127 then
        if #buf > 0 then
          local ch = buf:byte(#buf); buf = buf:sub(1, #buf - 1); self.inp_buf = buf
          local w = self:advance(ch)
          self:pending_draw(nil); self:flush()
          self.rx = max(0, self.rx - w)
          local x1, y1 = self:winrect()
          self.scr:fill(x1 + self.rx, y1 + self.ry, x1 + self.rx + w, y1 + self.ry + 7, 0)
          self:pending_draw(self.pending)
        end
      else
        local c = string.char(k)
        if ok[c] and #buf < maxlen then
          self:pending_draw(nil); buf = buf .. c; self.inp_buf = buf
          if k >= 32 then self:cout(k); self:flush() end
          if #buf == maxlen then break end
          if yn_done then self:cout(13); break end                  -- D-pad Yes/No: finish immediately
          self:pending_draw(self.pending)
        end
      end
    end
  end
  self.pending = nil; self.mode = "space"; self.inp_buf = nil; self.inp_idx = nil
  if ref(a, #a) then ref(a, #a):set(buf) end
end

-- ---------------------------------------------------------------- hunting / music
function AMP.HUNT(self, it, a)
  self:flush()
  local z = int(V(a, 1))
  local flags = {}
  for i = 2, 4 do flags[i - 1] = (V(a, i) ~= nil) and int(V(a, i)) or 1 end
  self:cout(12); self.mode = "hunt"
  local pounds, left = hunt.play(self, z, flags)
  self.mode = "space"
  if ref(a, 7) then ref(a, 7):set(pounds + 0.0) end
  if ref(a, 8) then ref(a, 8):set(left + 0.0) end
end
function AMP.PT(self, it, a)                                        -- & PT,tune[,flag] : play a tune from the music table (DFT,15); flag<>0: sustain
  local n = (V(a, 1) ~= nil) and int(V(a, 1)) or 1
  local flag = (V(a, 2) ~= nil) and int(V(a, 2)) or 0
  local data = self.sets[self.fontset[15]]
  if type(data) ~= "string" then return end
  local key = tostring(self.fontset[15]) .. ":" .. n
  if not self.audio.backend then self.audio.log[#self.audio.log + 1] = key; return end
  if flag ~= 0 and self.audio.current == key and self.audio:playing() then return end
  self.pcm_cache = self.pcm_cache or {}
  local ck = key .. "|" .. data:sub(1, 64) .. "|" .. self.music_tempo
  if not self.pcm_cache[ck] then
    local samples, cnt = audio.synth(audio.parse_tune(data, n, self.ptable, self.music_tempo))
    local be = self.audio.backend
    self.pcm_cache[ck] = be.prepare and be.prepare(samples, cnt) or samples
  end
  self.audio:play(self.pcm_cache[ck], key, flag ~= 0)
end
function AMP.PN(self, it, a) end
function AMP.IN(self, it, a) end
function AMP.QFH(self, it, a) end
function AMP.CST(self, it, a) end
function AMP.DPC(self, it, a) if #a > 0 and ref(a, #a) then ref(a, #a):set(0.0) end end

-- ---------------------------------------------------------------- program driver
-- Coroutine body: loads the named BASIC program and runs it. After an ONERR-handled error call resume_loop() in a new coroutine.
function Game:run(name)
  local it = self.it
  it:set_lines(Apple.parse_program(self:getfile(name)))
  for _, cmd in ipairs({ "AFT", "PARSE", "NOPARSE", "HT", "VT", "CHIGH", "SHIGH", "GTP" }) do
    if not it.amp[cmd] then it.amp[cmd] = function() self.unimpl[cmd] = (self.unimpl[cmd] or 0) + 1 end end
  end
  it:begin(nil); it:loop()
end
function Game:resume_loop() self.it:loop() end

Game.Screen = Screen
Game.unrle, Game.parse_imageset = unrle, parse_imageset
return Game
