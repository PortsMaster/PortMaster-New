-- MECC proportional hi-res font from the runtime image (disk 1 tracks 0-5, base $3400, table at $6BEB).
-- glyph[code] = { advance, yshift, rows } where rows is a 1-based array of bytes, bit0 = leftmost pixel.
local Font = {}
Font.__index = Font
function Font.new(img)
  local B, tbl = 0x3400, 0x6BEB
  local function g(a) return img:byte(a - B + 1) end
  local self = setmetatable({ glyph = {} }, Font)
  self.first, self.last = g(tbl + 1), g(tbl + 2)
  for c = self.first, self.last do
    local rec = tbl + 8 + 5 * (c - self.first)
    local adv, shift, rows, lo, hi = g(rec), g(rec + 1), g(rec + 2), g(rec + 3), g(rec + 4)
    local off = lo + hi * 256
    local data = {}
    for i = 0, rows - 1 do data[#data + 1] = g(tbl + off + i) end
    self.glyph[c] = { adv, (shift ~= 0x20) and (shift % 32) or 0, data }
  end
  -- '$' and '*' use an undecoded overlay encoding (flag 0x20): build equivalents
  local srows = self.glyph[string.byte("S")][3]
  local d = { 0x0C }
  for _, r in ipairs(srows) do d[#d + 1] = require("util").bor(r, 0x0C) end
  d[#d + 1] = 0x0C
  self.glyph[string.byte("$")] = { 7, -1, d }
  self.glyph[string.byte("*")] = { 6, 1, { 0x15, 0x0E, 0x1F, 0x0E, 0x15 } }
  return self
end
local DEFAULT = { 6, 0, {} }
function Font:get(code) return self.glyph[code % 128] or DEFAULT end
return Font
