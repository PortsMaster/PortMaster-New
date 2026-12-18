-- Small shared helpers. Targets LuaJIT (LOVE 11.5); the `bit` library is LuaJIT's.
local bit = require("bit")
local U = {}
U.band, U.bor, U.bxor, U.bnot, U.lshift, U.rshift = bit.band, bit.bor, bit.bxor, bit.bnot, bit.lshift, bit.rshift
U.clock = os.clock                       -- main.lua replaces this with love.timer.getTime
function U.now() return U.clock() end
local floor, ceil = math.floor, math.ceil
function U.int(v) if v >= 0 then return floor(v) end return ceil(v) end          -- Python int(): truncate toward zero
function U.round(x)                                                              -- Python round(): half to even
  local f = floor(x); local d = x - f
  if d < 0.5 then return f elseif d > 0.5 then return f + 1 end
  if f % 2 == 0 then return f end
  return f + 1
end
U.rng = {}
function U.rng.random() return math.random() end
function U.rng.randint(a, b) return math.random(floor(a), floor(b)) end
function U.rng.randrange(n) return math.random(0, n - 1) end
function U.rng.choice(t) return t[math.random(1, #t)] end
function U.rng.seed(x) math.randomseed(x) end
function U.copy(t) local o = {}; for k, v in pairs(t) do o[k] = v end; return o end
return U
