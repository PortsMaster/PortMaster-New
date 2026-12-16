-- Parse an Applesoft variable-memory snapshot (VAR.BIN + PT.BIN) into Lua values.
local M = {}
local function fp(b0, b1, b2, b3, b4)                                   -- 5-byte Applesoft float
  if b0 == 0 then return 0.0 end
  local sign = (b1 >= 128) and -1 or 1
  local m = (b1 % 128 + 128) * 16777216 + b2 * 65536 + b3 * 256 + b4
  return sign * m / 2 ^ 31 * 2 ^ (b0 - 129)
end
local function s16(hi, lo) local v = hi * 256 + lo; if v >= 32768 then v = v - 65536 end; return v end
local function name_of(b0, b1)
  local n = string.char(b0 % 128) .. ((b1 % 128 ~= 0) and string.char(b1 % 128) or "")
  local h0, h1 = b0 >= 128, b1 >= 128
  local kind
  if h1 and not h0 then kind = "str" elseif h1 and h0 then kind = "int" elseif h0 then kind = "fn" else kind = "real" end
  return n, kind
end
local SUF = { str = "$", int = "%", real = "", fn = "()" }
-- var: string, base: load address, ptrs: {vartab,arytab,strend,fretop,frespc,memsize}
function M.load(var, base, ptrs)
  local vartab, arytab, strend = ptrs[1], ptrs[2], ptrs[3]
  local function by(a) return var:byte(a - base + 1) end
  local function getstr(l, p)
    if l == 0 then return "" end
    local out = {}
    for i = 0, l - 1 do out[#out + 1] = string.char(by(p + i) % 128) end
    return table.concat(out)
  end
  local V, A = {}, {}
  local a = vartab
  while a < arytab do
    local n, kind = name_of(by(a), by(a + 1))
    if kind == "real" then V[n .. SUF[kind]] = fp(by(a + 2), by(a + 3), by(a + 4), by(a + 5), by(a + 6))
    elseif kind == "int" then V[n .. SUF[kind]] = s16(by(a + 2), by(a + 3)) + 0.0
    elseif kind == "str" then V[n .. SUF[kind]] = getstr(by(a + 2), by(a + 3) + by(a + 4) * 256) end
    a = a + 7
  end
  a = arytab
  while a < strend do
    local n, kind = name_of(by(a), by(a + 1))
    local size = by(a + 2) + by(a + 3) * 256
    local nd = by(a + 4)
    local dims = {}
    for i = 0, nd - 1 do dims[#dims + 1] = by(a + 5 + 2 * i) * 256 + by(a + 6 + 2 * i) end
    local p = a + 5 + 2 * nd
    local cnt = 1
    for _, d in ipairs(dims) do cnt = cnt * d end
    local vals = {}
    for i = 1, cnt do
      if kind == "real" then vals[i] = fp(by(p), by(p + 1), by(p + 2), by(p + 3), by(p + 4)); p = p + 5
      elseif kind == "int" then vals[i] = s16(by(p), by(p + 1)) + 0.0; p = p + 2
      else
        local l = by(p); local ptr = by(p + 1) + by(p + 2) * 256
        vals[i] = (l ~= 0) and getstr(l, ptr) or ""; p = p + 3
      end
    end
    A[n .. SUF[kind]] = { dims, vals }
    if size == 0 then break end
    a = a + size
  end
  return V, A
end
return M
