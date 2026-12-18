-- Walk-around hunting minigame using the Apple II hunting sprites and the DOS release's rules (see hunting_code/DOS_NOTES.md).
-- Hunter walks every 9 iterations, bullets step every 4 (2x the vector), animals step every <period> iterations; 100 iterations/s.
-- play(game, bullets, flags, skill) -> pounds, bullets_left, kills   (runs inside the game coroutine)
local U = require("util")
local band, bor, lshift, rshift = U.band, U.bor, U.lshift, U.rshift
local floor = math.floor
local H = {}
local ITER_HZ, HUNT_TICKS = 100.0, 564.2
local SX, SY = 280 / 320.0, 192 / 200.0
local TOP = 11

-- ---- sprites from the language-card image of disk 1 (tracks 6-8, loaded at $D100): {w, h, rows-string}, 7 px/byte, bit0 = left ----
local B = 0xD100
local ANIMAL = {
  bear = { { 0xD11E, 4, 14 }, { 0xD158, 4, 14 }, { 0xD192, 4, 14 } },
  buffalo = { { 0xD1CC, 4, 17 }, { 0xD212, 4, 17 }, { 0xD258, 4, 17 } },
  deer = { { 0xD29E, 4, 18 }, { 0xD2E8, 4, 18 }, { 0xD332, 4, 18 } },
  rabbit = { { 0xD37C, 3, 10 }, { 0xD39C, 3, 10 }, { 0xD3BC, 3, 10 } },
  squirrel = { { 0xD3DC, 3, 8 }, { 0xD3F6, 3, 8 }, { 0xD410, 3, 8 } } }
local DEAD = { deer = { 0xD45E, 4, 20 }, bear = { 0xD4B0, 4, 14 }, buffalo = { 0xD4EA, 4, 17 }, rabbit = { 0xD57A, 3, 10 }, squirrel = { 0xD59A, 3, 8 } }
local TREES = { { 0xD5B4, 6, 39 }, { 0xD6A0, 6, 37 }, { 0xD780, 6, 39 }, { 0xD86C, 6, 40 }, { 0xD95E, 6, 36 }, { 0xDA38, 6, 40 } }
local BRUSH = { { 0xDB2A, 6, 12 }, { 0xDB74, 6, 14 }, { 0xDBCA, 6, 14 } }
local OTHER = { { 0xDC20, 6, 27 }, { 0xDCC4, 6, 31 }, { 0xDD80, 6, 26 }, { 0xDE1E, 6, 23 }, { 0xDEAA, 6, 20 }, { 0xDF24, 6, 33 } }
local HUNTER_BASE = 0xF7A2
local function get(lc, a, w, h) local p = a - B; return { w, h, lc:sub(p + 3, p + 2 + w * h) } end
local function flip(s)
  local w, h, data = s[1], s[2], s[3]
  local out = {}
  for r = 0, h - 1 do
    local bits = {}
    for k = 0, w * 7 - 1 do bits[#bits + 1] = band(rshift(data:byte(r * w + floor(k / 7) + 1), k % 7), 1) end
    local n = #bits
    for c = 0, w - 1 do
      local v = 0
      for k = 0, 6 do v = bor(v, lshift(bits[n - (c * 7 + k)], k)) end          -- reversed bit order
      out[#out + 1] = string.char(v)
    end
  end
  return { w, h, table.concat(out) }
end
local function mapl(list, f) local o = {}; for i, v in ipairs(list) do o[i] = f(v) end; return o end
local function build_sprites(d1)
  local lc = d1:sub(6 * 4096 + 1, 9 * 4096)
  local sp = { animal = {}, animal_left = {}, dead = {}, dead_left = {} }
  for n, frames in pairs(ANIMAL) do
    sp.animal[n] = mapl(frames, function(f) return get(lc, f[1], f[2], f[3]) end)
    sp.animal_left[n] = mapl(sp.animal[n], flip)
  end
  for n, d in pairs(DEAD) do sp.dead[n] = get(lc, d[1], d[2], d[3]); sp.dead_left[n] = flip(sp.dead[n]) end
  local function pick(list) return mapl(list, function(t) return get(lc, t[1], t[2], t[3]) end) end
  sp.trees, sp.brush, sp.other = pick(TREES), pick(BRUSH), pick(OTHER)
  sp.hunter = {}
  local p = HUNTER_BASE - B
  for _ = 1, 15 do
    local w, h = lc:byte(p + 1), lc:byte(p + 2)
    sp.hunter[#sp.hunter + 1] = { w, h, lc:sub(p + 3, p + 2 + w * h) }; p = p + 2 + w * h
  end
  sp.hunter_flip = mapl(sp.hunter, flip)
  local POSE = { [0] = { 4, false }, { 3, true }, { 2, true }, { 1, true }, { 0, false }, { 1, false }, { 2, false }, { 3, false } }
  local base = { [0] = 0, 3, 6, 9, 12 }
  function sp.hunter_sprite(dirn, frame)
    local pose = POSE[dirn]
    local idx = base[pose[1]] + frame % 3
    return (pose[2] and sp.hunter_flip or sp.hunter)[idx + 1]
  end
  return sp
end

-- ---- rules ----
-- DOS type table: {period_base, period_rand, pounds_base, pounds_rand, apple sprite, name}
local TYPES = { { 8, 4, 100, 40, "deer", "deer" }, { 8, 10, 200, 200, "bear", "bear" }, { 10, 4, 1700, 300, "buffalo", "buffalo" },
  { 6, 4, 120, 30, "deer", "deer" }, { 4, 4, 2, 8, "rabbit", "rabbit" }, { 4, 4, 3, 4, "squirrel", "squirrel" } }
-- direction index: 0=S 1=SE 2=E 3=NE 4=N 5=NW 6=W 7=SW   (arrays below are indexed dir+1)
local DIRS = { { 0, 1 }, { 1, 1 }, { 1, 0 }, { 1, -1 }, { 0, -1 }, { -1, -1 }, { -1, 0 }, { -1, 1 } }
local VEC = { { 0, 4 }, { 4, 2 }, { 4, 0 }, { 4, -2 }, { 0, -4 }, { -4, -2 }, { -4, 0 }, { -4, 2 } }
local MUZZLE = { { 5, 26 }, { 22, 12 }, { 22, 7 }, { 23, 0 }, { 16, -1 }, { 0, -1 }, { 0, 6 }, { 0, 11 } }
local KEYPAD = { [50] = 0, [51] = 1, [54] = 2, [57] = 3, [56] = 4, [55] = 5, [52] = 6, [49] = 7 }
local ARROW = { [10] = { 0, 1 }, [21] = { 1, 0 }, [11] = { 0, -1 }, [8] = { -1, 0 } }
local function dir_index(dx, dy) for i, d in ipairs(DIRS) do if d[1] == dx and d[2] == dy then return i - 1 end end end
local function overlap(a, b)                                   -- inclusive-edge AABB test, rects are {x,y,w,h}
  return not (b[1] + b[3] < a[1] or a[1] + a[3] < b[1] or b[2] + b[4] < a[2] or a[2] + a[4] < b[2])
end
local function text(game, s, x, y)
  for i = 1, #s do local c = s:byte(i); game:draw_char(x, y, c, false); x = x + game:advance(c) end
end

local Hunt = {}
Hunt.__index = Hunt
Hunt.SPAWN_P = 0.03
function Hunt.new(game, bullets, flags)
  local self = setmetatable({}, Hunt)
  self.g = game; self.r = game.it.rnd
  if not game.sprites then game.sprites = build_sprites(game.disks[1].d) end
  self.sp = game.sprites; self.bullets = bullets; self.pounds = 0; self.kills = {}; self.msg = ""; self.msg_t = 0
  self.elig = { flags[1] ~= 0, flags[2] ~= 0, flags[3] ~= 0, true, true, true }
  local hw, hh = self.sp.hunter[1][1] * 7, self.sp.hunter[1][2]
  self.hw, self.hh = hw, hh; self.hx, self.hy = 130.0, 78.0; self.dir = 2; self.walking = false; self.frame = 0; self.arrows = {}
  self.bullet = nil; self.iter = 0; self.slots = {}; self.timers = { 1, 1 }; self.dead = {}; self.obst = {}
  local woods, late, early = flags[1] ~= 0, flags[2] ~= 0, flags[3] ~= 0
  local leafy, pines = { self.sp.trees[1], self.sp.trees[2], self.sp.trees[3] }, { self.sp.trees[4], self.sp.trees[5], self.sp.trees[6] }
  local pool = {}
  local function add(list, times) for _ = 1, times do for _, s in ipairs(list) do pool[#pool + 1] = s end end end
  if woods and early then self.theme = "forest"; add(leafy, 2); add(self.sp.brush, 1)
  elseif woods then self.theme = "mountains"; add(pines, 2); add({ leafy[1] }, 1); add(self.sp.brush, 1)
  elseif early then self.theme = "plains"; add(self.sp.brush, 3); add({ leafy[1] }, 1)
  else self.theme = "desert"; add(self.sp.other, 2); add(self.sp.brush, 1) end
  local n = (self.theme ~= "plains") and self.r.randint(4, 7) or self.r.randint(5, 8)
  local tries = 0
  while #self.obst < n and tries < 200 do
    tries = tries + 1
    local s = self.r.choice(pool); local w, h = s[1] * 7, s[2]
    local x, y = 14 * self.r.randint(0, floor((279 - w) / 14)), self.r.randint(TOP + 1, 191 - h)   -- even byte columns: the art's true colors
    local rect = { x, y, w, h }
    local ok = not overlap(rect, { self.hx - 6, self.hy - 6, hw + 12, hh + 12 })
    if ok then for _, o in ipairs(self.obst) do if overlap(rect, o) then ok = false; break end end end
    if ok then self.obst[#self.obst + 1] = { x, y, w, h, s } end
  end
  self.base = nil
  return self
end
function Hunt:carcass_rects()
  local out = {}
  for _, d in ipairs(self.dead) do
    local spr = (d[4] and self.sp.dead_left or self.sp.dead)[d[3]]
    out[#out + 1] = { floor(d[1]), floor(d[2]), spr[1] * 7, spr[2] }
  end
  return out
end
function Hunt:blocked(x, y, w, h)
  if x < 0 or x + w > 279 or y < TOP + 1 or y + h > 191 then return true end
  local rect = { x, y, w, h }
  for _, o in ipairs(self.obst) do if overlap(rect, o) then return true end end
  for _, c in ipairs(self:carcass_rects()) do if overlap(rect, c) then return true end end
  return false
end
function Hunt:key(k)
  k = band(k, 0x7f)
  if KEYPAD[k] then self.dir = KEYPAD[k]
  elseif ARROW[k] then
    local keep = {}
    for _, e in ipairs(self.arrows) do if self.iter - e[2] < 40 then keep[#keep + 1] = e end end
    local d = ARROW[k]
    keep[#keep + 1] = { d, self.iter }; self.arrows = keep
    if #keep >= 2 and (keep[#keep - 1][1][1] ~= d[1] or keep[#keep - 1][1][2] ~= d[2]) then
      local pd = keep[#keep - 1][1]
      local cx, cy = pd[1] + d[1], pd[2] + d[2]
      if dir_index(cx, cy) then d = { cx, cy } end
    end
    self.dir = dir_index(d[1], d[2])
  elseif k == 44 or k == 60 then self.dir = (self.dir - 1) % 8
  elseif k == 46 or k == 62 then self.dir = (self.dir + 1) % 8
  elseif k == 13 then self.walking = not self.walking
  elseif k == 32 and self.bullet == nil and self.bullets > 0 then
    self.bullets = self.bullets - 1
    local m, v = MUZZLE[self.dir + 1], VEC[self.dir + 1]
    self.bullet = { self.hx + m[1] * SX, self.hy + m[2] * SY, 2 * v[1] * SX, 2 * v[2] * SY }
  elseif k == 27 then return true end
  return false
end
function Hunt:carried()                       -- HUNT.LIB halves the weight shot (unless under 3) and you can only carry 100 lb back
  local L = self.pounds
  L = U.int(L / ((L >= 3) and 2 or 1))
  return math.min(100, L)
end
local function arect(a) return { a.x, a.y, a.w, a.h } end
function Hunt:spawn(i)
  if self.r.random() > ((i == 1) and Hunt.SPAWN_P or Hunt.SPAWN_P * 0.5) then return end
  local t
  for _ = 1, 20 do
    local c = self.r.randrange(6) + 1
    if self.elig[c] then t = c; break end
  end
  if not t then return end
  local ty = TYPES[t]
  local pb, pr, wb, wr, sname, name = ty[1], ty[2], ty[3], ty[4], ty[5], ty[6]
  local fr = self.sp.animal[sname][1]; local w, h = fr[1] * 7, fr[2]
  local left = self.r.random() < 0.5
  local y = self.r.randint(TOP + 2, 190 - h)
  local a = { t = t, sname = sname, name = name, x = left and (-w + 1.0) or 278.0, y = y + 0.0, dx = 4 * SX * (left and 1 or -1),
    dy = (self.r.randint(0, 4) - 2) * SY, period = pb + self.r.randint(0, pr - 1), lbs = wb + self.r.randint(0, wr - 1), w = w, h = h, frame = 0 }
  local ar = arect(a)
  for _, o in ipairs(self.obst) do if overlap(ar, o) then return end end
  for s = 1, 2 do local b = self.slots[s]; if b and overlap(ar, arect(b)) then return end end
  a.stuck = 0; self.slots[i] = a; self.timers[i] = a.period
end
function Hunt:step()
  self.iter = self.iter + 1
  if self.iter % 9 == 0 and self.walking then
    local v = VEC[self.dir + 1]; local nx, ny = self.hx + v[1] * SX, self.hy + v[2] * SY
    if self:blocked(nx, ny, self.hw, self.hh) then self.walking = false
    else self.hx, self.hy = nx, ny; self.frame = (self.frame + 1) % 3 end
  end
  if self.iter % 4 == 0 and self.bullet then
    local b = self.bullet
    b[1] = b[1] + b[3]; b[2] = b[2] + b[4]
    local br = { b[1], b[2], 2, 2 }
    local hit, hi
    for s = 1, 2 do local a = self.slots[s]; if a and overlap(br, arect(a)) then hit, hi = a, s; break end end
    if hit then
      self.slots[hi] = nil
      local before = self:carried(); self.pounds = self.pounds + hit.lbs; self.kills[#self.kills + 1] = hit.name
      self.dead[#self.dead + 1] = { hit.x, hit.y, hit.sname, hit.dx < 0 }
      self.msg = string.format("You shot a %s!  (+%d lb of meat)", hit.name, self:carried() - before); self.msg_t = 70; self.bullet = nil
    else
      local gone = b[1] < 0 or b[1] > 278 or b[2] < TOP or b[2] > 191
      if not gone then for _, o in ipairs(self.obst) do if overlap(br, o) then gone = true; break end end end
      if gone then self.bullet = nil end
    end
  end
  for i = 1, 2 do                                                           -- animal slots
    self.timers[i] = self.timers[i] - 1
    if self.timers[i] <= 0 then
      local a = self.slots[i]
      if a then
        local nx, ny = a.x + a.dx, a.y + a.dy
        a.frame = (a.frame + 1) % 3
        if ny < TOP + 1 or ny > 191 - a.h then a.dy = -a.dy; ny = math.min(math.max(ny, TOP + 1), 191 - a.h) end   -- bounce off the top/bottom edge
        local cand = { nx, ny, a.w, a.h }
        local blocked = false
        for _, o in ipairs(self.obst) do if overlap(cand, o) then blocked = true; break end end
        if not blocked then for s = 1, 2 do local b = self.slots[s]; if b and b ~= a and overlap(cand, arect(b)) then blocked = true; break end end end
        if blocked then
          a.dx = -a.dx; a.dy = (self.r.randint(0, 4) - 2) * SY; a.stuck = (a.stuck or 0) + 1        -- turn around instead of pressing against it
          nx, ny = a.x, a.y
          if a.stuck > 6 then self.slots[i] = nil end                                              -- boxed in: it runs off
        else a.stuck = 0 end
        if self.slots[i] then a.x, a.y = nx, ny end
        if self.slots[i] and (a.x < -a.w - 4 or a.x > 284) then self.slots[i] = nil end
        self.timers[i] = self.slots[i] and a.period or 1
      else
        self:spawn(i)
        self.timers[i] = self.slots[i] and self.slots[i].period or 8
      end
    end
  end
  if self.msg_t > 0 then self.msg_t = self.msg_t - 1 end
end
function Hunt:draw()
  local g = self.g; local s = g.scr
  if not self.base then
    s:clear()
    local sorted = {}
    for _, o in ipairs(self.obst) do sorted[#sorted + 1] = o end
    table.sort(sorted, function(a, b) return a[2] + a[4] < b[2] + b[4] end)
    for _, o in ipairs(sorted) do g:draw_sprite(o[1], o[2], o[5][1], o[5][2], o[5][3], "or") end
    self.base = {}
    for i = 0, 7679 do self.base[i] = s.scr[i] end
  end
  local t, base = s.scr, self.base
  for i = 0, 7679 do t[i] = base[i] end
  for _, d in ipairs(self.dead) do
    local spr = (d[4] and self.sp.dead_left or self.sp.dead)[d[3]]
    g:draw_sprite(floor(d[1]), floor(d[2]), spr[1], spr[2], spr[3], "or")
  end
  local items = {}
  for i = 1, 2 do
    local a = self.slots[i]
    if a then
      local fr = (a.dx < 0 and self.sp.animal_left or self.sp.animal)[a.sname][a.frame + 1]
      items[#items + 1] = { a.y + a.h, floor(a.x), floor(a.y), fr }
    end
  end
  items[#items + 1] = { self.hy + self.hh, floor(self.hx), floor(self.hy), self.sp.hunter_sprite(self.dir, self.walking and self.frame or 0) }
  table.sort(items, function(a, b) return a[1] < b[1] end)
  for _, it in ipairs(items) do g:draw_sprite(it[2], it[3], it[4][1], it[4][2], it[4][3], "or") end
  if self.bullet then local bx, by = floor(self.bullet[1]), floor(self.bullet[2]); s:fill(bx, by, bx + 1, by + 1, 3) end
  s:fill(0, 0, 279, TOP - 1, 0)
  local left = math.max(0, U.int((HUNT_TICKS * 7 - self.iter) / ITER_HZ + 0.99))
  text(g, "Bullets: " .. self.bullets, 3, 1); text(g, "Meat: " .. self:carried() .. " lb", 104, 1); text(g, "Time: " .. left, 215, 1)
  if self.msg_t > 0 then s:fill(40, 176, 239, 191, 0); text(g, self.msg, 60, 182) end
  s.ver = s.ver + 1
end
function H.play(game, bullets, flags)
  local h = Hunt.new(game, bullets, flags)
  local end_wait, acc = 0, 0.0
  local last = U.now()
  h:draw()
  while h.iter / 7.0 < HUNT_TICKS do
    if game.quit then break end
    while #game.keys > 0 do
      if h:key(table.remove(game.keys, 1)) then return h.pounds, h.bullets, h.kills end
    end
    local now = U.now()
    acc = acc + math.min(now - last, 0.2); last = now
    local stepped = false
    while acc >= 0.04 do
      for _ = 1, 4 do h:step() end
      acc = acc - 0.04; stepped = true
      if h.bullets <= 0 and h.bullet == nil then end_wait = end_wait + 1 end
    end
    if stepped then h:draw() end
    if end_wait > 40 then break end
    game:yield()
  end
  return h.pounds, h.bullets, h.kills
end
H.build_sprites = build_sprites
return H
