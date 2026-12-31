-- Port of screen.py + tools/hires.py. Works on an 8192-byte Apple II hires page (table, 1-based),
-- then render() converts it to a 280x192 ImageData in one of the five palettes.
local bit = require("bit")
local font = require("font")                 -- font[i] = { width, { row bytes... } }, i = ascii - 31

local S = {}
S.__index = S

local WHITE_BYTE = 0x7F
local band, bor, bxor, bnot, lshift = bit.band, bit.bor, bit.bxor, bit.bnot, bit.lshift

local ROW = {}
for y = 0, 191 do ROW[y] = (y % 8) * 0x400 + (math.floor(y / 8) % 8) * 0x80 + math.floor(y / 64) * 0x28 end
S.row_addr = ROW

-- ---------- assets ----------
local cache = {}
local function load_asset(name)
  if not cache[name] then
    local data = love.filesystem.read("assets/" .. name)
    assert(data, "missing asset " .. name .. " (run extract_assets.py then export_lua.py)")
    local t = {}
    for i = 1, #data do t[i] = data:byte(i) end
    cache[name] = t
  end
  return cache[name]
end

function S.new()
  local s = setmetatable({}, S)
  s.buf = {}
  for i = 1, 8192 do s.buf[i] = WHITE_BYTE end
  return s
end

-- ---------- primitives ----------
function S:px(x, y, on)
  if x >= 0 and x < 280 and y >= 0 and y < 192 then
    local i = ROW[y] + math.floor(x / 7) + 1
    local m = lshift(1, x % 7)
    if on then self.buf[i] = bor(self.buf[i], m) else self.buf[i] = band(self.buf[i], bnot(m)) end
  end
end

function S:fill(x0, y0, x1, y1, on)
  for y = y0, y1 do for x = x0, x1 do self:px(x, y, on) end end
end

function S:rrect(x0, y0, x1, y1, on, r)
  r = r or 5
  for y = y0, y1 do
    for x = x0, x1 do
      local dx = math.max(x0 + r - x, x - (x1 - r), 0)
      local dy = math.max(y0 + r - y, y - (y1 - r), 0)
      if dx * dx + dy * dy <= r * r + 1 then self:px(x, y, on) end
    end
  end
end

function S:invert(x0, y0, x1, y1)
  for y = y0, y1 do
    for x = x0, x1 do
      local i = ROW[y] + math.floor(x / 7) + 1
      self.buf[i] = bxor(self.buf[i], lshift(1, x % 7))
    end
  end
end

function S:paste(name, y0, y1, c0, c1)
  local src = load_asset(name)
  for y = y0, y1 do
    local a = ROW[y]
    for c = c0, c1 do self.buf[a + c + 1] = src[a + c + 1] end
  end
end

-- ---------- text ----------
S.GAP = 1

function S:glyph(ch)
  local i = ch:byte() - 0x20 + 1
  local g = font[i]
  if g and g[1] ~= 0 then return g end
  return font[("?"):byte() - 0x20 + 1]
end

function S:width(str)
  local w = 0
  for i = 1, #str do w = w + self:glyph(str:sub(i, i))[1] + S.GAP end
  return w
end

function S:text(x, y, str, on)
  for i = 1, #str do
    local g = self:glyph(str:sub(i, i))
    local w, rows = g[1], g[2]
    for r = 1, #rows do
      local bits = rows[r]
      for k = 0, w - 1 do
        if band(bit.rshift(bits, k), 1) == 1 then self:px(x + k, y + r - 1, on) end
      end
    end
    x = x + w + S.GAP
  end
  return x
end

local function split(s, sep)
  local t, pos = {}, 1
  while true do
    local a, b = string.find(s, sep, pos, true)
    if not a then t[#t + 1] = s:sub(pos) break end
    t[#t + 1] = s:sub(pos, a - 1)
    pos = b + 1
  end
  return t
end
S.split = split

function S:wrap(str, maxw)
  local lines = {}
  for _, para in ipairs(split(str, "\n")) do
    local cur = ""
    for _, word in ipairs(split(para, " ")) do
      local t = (cur ~= "") and (cur .. " " .. word) or word
      if cur ~= "" and self:width(t) > maxw then lines[#lines + 1] = cur; cur = word
      else cur = t end
    end
    lines[#lines + 1] = cur
  end
  return lines
end

-- ---------- game screens ----------
local SMALL = {
  a = { ".###.", "#...#", "#####", "#...#", "#...#" },
  m = { "#...#", "##.##", "#.#.#", "#...#", "#...#" },
  p = { "####.", "#...#", "####.", "#....", "#...." },
}

function S:smallcaps(x, y, str, on)
  for i = 1, #str do
    local g = SMALL[str:sub(i, i):lower()]
    if g then
      for r = 1, 5 do
        for k = 1, 5 do
          if g[r]:sub(k, k) == "#" then self:px(x + k - 1, y + r - 1, on) end
        end
      end
      x = x + 6
    end
  end
end

function S:frame(title, clock)
  self:paste("static1.hires", 3, 34, 1, 19)
  self:fill(15, 7, 98, 30, true)
  local oldgap = S.GAP
  if self:width(title) - S.GAP > 82 then S.GAP = 0 end      -- long names (Rio de Janeiro) pack tighter to stay in the box
  local w = self:width(title) - S.GAP
  self:text(15 + math.floor((84 - w) / 2), 13, title, false)
  S.GAP = oldgap
  local day, tm = clock:match("^(%S+)%s+(.*)$")
  self:text(107, 6, day, false)
  local num, ap = tm:match("^(%d+)%s*(%a+)$")
  if num then
    self:text(107, 17, num, false)
    self:smallcaps(107 + self:width(num) + 1, 20, ap, false)   -- original shows AM/PM in small capitals
  else
    self:text(107, 17, tm, false)
  end
  self:rrect(144, 4, 277, 137, false)
  self:rrect(144, 142, 277, 189, false)
end

function S:city(i) self:paste(string.format("city%02d.hires", i), 38, 187, 1, 19) end

-- returns number of pages
function S:paper(str, page)
  self:rrect(7, 38, 139, 187, false, 8)
  self:paste("static2.hires", 151, 187, 1, 19)
  self:fill(21, 42, 125, 160, true)
  local lines = self:wrap(str, 100)
  local per = 11
  for n = 0, per - 1 do
    local line = lines[page * per + n + 1]
    if line then self:text(24, 44 + 10 * n, line, false) end
  end
  return math.floor((#lines + per - 1) / per)
end

function S:right_text(str)
  local lines = self:wrap(str, 118)
  for n = 0, math.min(#lines, 13) - 1 do self:text(150, 7 + 10 * n, lines[n + 1], true) end
end

function S:menu(items, sel)
  for n = 0, #items - 1 do
    local it = items[n + 1]
    local y = 146 + 10 * n
    local w = self:width(it)
    local x = 144 + math.floor((134 - w) / 2)
    if n == sel then
      self:fill(x - 3, y - 1, x + w + 2, y + 9, true)
      self:text(x, y, it, false)
    else
      self:text(x, y, it, true)
    end
  end
end

S.ROW_Y = { 22, 32, 43, 54, 65, 76 }

function S:computer(sel, entries, box_lines, box_sel)
  self:rrect(144, 4, 277, 137, false)
  self:paste("static4.hires", 12, 137, 21, 38)
  self:invert(150, 17, 189, 27)
  if sel < 6 then
    local c = S.ROW_Y[sel + 1]
    self:invert(150, c - 5, 189, c + 5)
  else
    self:invert(166, 102, 251, 113)
  end
  if not box_lines then
    for i = 1, 6 do
      local e = entries[i]
      if e and e ~= "" then self:text(197, S.ROW_Y[i] - 5, e, false) end
    end
  else
    local fit = {}
    for _, l in ipairs(box_lines) do
      local sp = l:find(" ", 1, true)
      local lastch = l:sub(-1)
      if self:width(l) <= 72 then fit[#fit + 1] = l
      elseif sp and lastch ~= ":" and self:width(l:sub(1, 1) .. ". " .. l:sub(sp + 1)) <= 72 then
        fit[#fit + 1] = l:sub(1, 1) .. ". " .. l:sub(sp + 1)
      elseif sp and lastch ~= ":" and self:width(l:match("(%S+)$")) <= 72 then
        fit[#fit + 1] = l:match("(%S+)$")
      else
        for _, w in ipairs(self:wrap(l, 72)) do fit[#fit + 1] = w end
      end
    end
    if box_sel then box_sel = box_sel + (#fit - #box_lines) end
    for n = 0, math.min(#fit, 7) - 1 do
      local y = 17 + 10 * n
      if n == box_sel then
        self:fill(195, y - 1, 267, y + 8, false)
        self:text(197, y, fit[n + 1], true)
      else
        self:text(197, y, fit[n + 1], false)
      end
    end
  end
end

S.KEYS = { "ABCDEFG", "HIJKLMN", "OPQRSTU", "VWXYZ.-" }
S.KEYS_LOW = { "abcdefg", "hijklmn", "opqrstu", "vwxyz.-" }
S.BOTTOM = { "abc", "Spc", "Del", "OK" }

function S:keyboard(name, r, c, lower, blink)
  self:text(150, 7, "Enter your name:", true)
  self:text(150, 19, name .. (blink and "_" or " "), true)
  local rows = lower and S.KEYS_LOW or S.KEYS
  for ri = 0, 3 do
    for ci = 0, 6 do
      local ch = rows[ri + 1]:sub(ci + 1, ci + 1)
      local x, y = 150 + ci * 16, 40 + ri * 12
      if ri == r and ci == c then
        self:fill(x - 2, y - 1, x + 10, y + 9, true)
        self:text(x, y, ch, false)
      else
        self:text(x, y, ch, true)
      end
    end
  end
  for ci = 0, 3 do
    local lab = S.BOTTOM[ci + 1]
    if ci == 0 then lab = lower and "ABC" or "abc" end
    local x, y = 150 + ci * 29, 40 + 4 * 12 + 4
    if r == 4 and c == ci then
      self:fill(x - 2, y - 1, x + self:width(lab) + 1, y + 9, true)
      self:text(x, y, lab, false)
    else
      self:text(x, y, lab, true)
    end
  end
end

function S:yn(y, x, choice)
  self:fill(x - 1, y - 1, x + 9, y + 9, true)
  self:text(x, y, choice and "Y" or "N", false)
end

-- ---------- palettes ----------
local C = {
  [0] = { 0, 0, 0 },          -- black
  [1] = { 255, 255, 255 },    -- white
  [2] = { 255, 68, 253 },     -- violet
  [3] = { 20, 245, 60 },      -- green
  [4] = { 20, 207, 253 },     -- blue
  [5] = { 255, 106, 60 },     -- orange
}
local MONO = { green = { 51, 255, 51 }, amber = { 255, 176, 0 }, bw = { 255, 255, 255 } }

local function color_idx(x, hi)
  if hi == 0 then return (x % 2 == 0) and 2 or 3 end
  return (x % 2 == 0) and 4 or 5
end

-- fills an ImageData (280x192) from the page. mode: color | clean | green | amber | bw
function S:render(img, mode)
  local buf = self.buf
  local bits, hb, out = {}, {}, {}
  local mono = MONO[mode]
  for y = 0, 191 do
    local a = ROW[y] + 1
    for i = 0, 39 do
      local b = buf[a + i]
      local hi = bit.rshift(b, 7)
      for k = 0, 6 do
        local x = i * 7 + k
        bits[x] = band(bit.rshift(b, k), 1)
        hb[x] = hi
      end
    end
    if mono then
      for x = 0, 279 do
        local c = bits[x] == 1 and mono or C[0]
        img:setPixel(x, y, c[1] / 255, c[2] / 255, c[3] / 255, 1)
      end
    else
      for x = 0, 279 do
        if bits[x] == 0 then out[x] = 0
        else
          local l = (x > 0) and bits[x - 1] or 0
          local r = (x < 279) and bits[x + 1] or 0
          out[x] = (l == 1 or r == 1) and 1 or color_idx(x, hb[x])
        end
      end
      if mode == "clean" then
        local fixed = {}
        for x = 1, 278 do
          if bits[x] == 0 and bits[x - 1] == 1 and bits[x + 1] == 1 and out[x - 1] == out[x + 1] and out[x - 1] ~= 1 then
            fixed[x] = out[x - 1]
          end
        end
        for x, v in pairs(fixed) do out[x] = v end
      end
      for x = 0, 279 do
        local c = C[out[x]]
        img:setPixel(x, y, c[1] / 255, c[2] / 255, c[3] / 255, 1)
      end
    end
  end
end

return S
