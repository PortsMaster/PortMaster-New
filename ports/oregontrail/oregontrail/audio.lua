-- Music for the MECC runtime. Tune files (MS*.BIN / TS.BIN): byte0 = tune count, then 16-bit offsets (tune n at word n);
-- each tune is (pitch,duration) byte pairs ending at a byte >= $80. Pitch table recovered from the runtime image.
local U = require("util")
local M = {}
local CYC, CLOCK, RATE, DUR_CYC = 24.0, 1023000.0, 22050, 36.0
M.RATE = RATE
function M.pitch_table(img)
  local t = {}
  for i = 0, 63 do t[i] = { img:byte(0x7FC8 - 0x3400 + 2 * i + 1), img:byte(0x7FC8 - 0x3400 + 2 * i + 2) } end
  return t
end
function M.parse_tune(data, n, tbl, tempo)
  tempo = tempo or 1.0
  if not data or n <= 0 or n > data:byte(1) then return {} end
  local p = data:byte(2 * n + 1) + data:byte(2 * n + 2) * 256
  local notes = {}
  while p + 1 < #data and data:byte(p + 1) < 0x80 do
    local pitch, dur = data:byte(p + 1), data:byte(p + 2); p = p + 2
    local w = tbl[pitch]
    local w0, w1 = w and w[1] or 0, w and w[2] or 0
    local f = (w0 + w1 ~= 0) and CLOCK / (CYC * (w0 + w1)) or 0.0         -- 0 => rest
    notes[#notes + 1] = { f, dur * 256 * DUR_CYC / CLOCK * tempo }
  end
  return notes
end
local patterns = {}
local function pattern(f, rate, amp)
  local key = string.format("%.2f|%d|%d", f, rate, amp)
  local p = patterns[key]
  if p then return p end
  local period = rate / f
  local best = 1
  for m = 1, 23 do
    if math.abs(m * period - U.round(m * period)) < 0.05 then best = m; break end    -- choose M cycles so M*period is almost an integer
  end
  local total = math.max(2, U.round(best * period))
  p = { n = total }
  for i = 0, total - 1 do p[i + 1] = (((i * best / total) % 1.0) < 0.5) and amp or -amp end
  patterns[key] = p
  return p
end
-- notes -> array of signed 16-bit sample values (1-based), count
function M.synth(notes, rate, volume)
  rate = rate or RATE; volume = volume or 0.25
  local amp = math.floor(volume * 32767)
  local out, total = {}, 0
  for _, note in ipairs(notes) do
    local f, d = note[1], note[2]
    local n = math.floor(rate * d)
    if f <= 0 then
      for i = 1, n do out[total + i] = 0 end
    else
      local p = pattern(f, rate, amp); local len = p.n
      for i = 1, n do out[total + i] = p[(i - 1) % len + 1] end
      local fade = math.min(math.floor(n / 2), math.floor(rate * 0.004))
      for i = 0, fade - 1 do
        local v = i / fade
        out[total + 1 + i] = U.int(out[total + 1 + i] * v)
        out[total + n - i] = U.int(out[total + n - i] * v)
      end
    end
    total = total + n
  end
  return out, total
end
-- Audio: plays through a backend {prepare(samples,n), play(obj,sustain), busy(), stop()}; with no backend it only records requests.
local Audio = {}
Audio.__index = Audio
function Audio.new(backend) return setmetatable({ log = {}, backend = backend, current = nil }, Audio) end
function Audio:play(obj, key, sustain)
  self.log[#self.log + 1] = key
  if not self.backend or not obj then self.current = key; return end
  if sustain and self.current == key and self:playing() then return end
  self.backend.play(obj, sustain); self.current = key
end
function Audio:playing() return self.backend ~= nil and self.backend.busy() end
function Audio:stop() if self.backend then self.backend.stop() end; self.current = nil end
M.Audio = Audio
return M
