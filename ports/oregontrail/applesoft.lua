-- Minimal Applesoft BASIC interpreter that runs the original tokenized programs (no 6502). Hardware / & calls go to hooks.
-- Blocking is done with coroutines: hooks may coroutine.yield(); errors are Lua error() tables ({apple=true,...} / {stop=true})
-- and are handled by the driver (Interp:handle_error) so no pcall is ever active across a yield.
local U = require("util")
local band, bor, lshift, rshift = U.band, U.bor, U.lshift, U.rshift
local int = U.int
local floor = math.floor
local A = {}

local TOK = {}
for w in ("END FOR NEXT DATA INPUT DEL DIM READ GR TEXT PR# IN# CALL PLOT HLIN VLIN HGR2 HGR HCOLOR= HPLOT DRAW XDRAW HTAB HOME ROT= SCALE= SHLOAD TRACE NOTRACE NORMAL INVERSE FLASH COLOR= POP VTAB HIMEM: LOMEM: ONERR RESUME RECALL STORE SPEED= LET GOTO RUN IF RESTORE & GOSUB RETURN REM STOP ON WAIT LOAD SAVE DEF POKE PRINT CONT LIST CLEAR GET NEW TAB( TO FN SPC( THEN AT NOT STEP + - * / ^ AND OR > = < SGN INT ABS USR FRE SCRN( PDL POS SQR RND LOG EXP COS SIN TAN ATN PEEK LEN STR$ VAL ASC CHR$ LEFT$ RIGHT$ MID$"):gmatch("%S+") do TOK[#TOK + 1] = w end

local function AppleError(code, msg) error({ apple = true, code = code, msg = msg or tostring(code) }, 0) end
local function Stop() error({ stop = true }, 0) end
A.AppleError, A.Stop = AppleError, Stop

local function isalpha(c) return (c >= 0x41 and c <= 0x5A) or (c >= 0x61 and c <= 0x7A) end
local function isdigit(c) return c ~= nil and c >= 0x30 and c <= 0x39 end

local function lex_line(b)
  local toks, i, n = {}, 1, #b
  while i <= n do
    local c = b:byte(i)
    if c >= 0x80 then
      local kw = TOK[c - 0x80 + 1] or "?"
      i = i + 1
      if kw == "REM" then toks[#toks + 1] = { k = "R", v = b:sub(i) }; break end
      toks[#toks + 1] = { k = "K", v = kw }
      if kw == "DATA" then
        local j, q = i, false
        while j <= n and (q or b:byte(j) ~= 0x3A) do
          if b:byte(j) == 0x22 then q = not q end
          j = j + 1
        end
        toks[#toks + 1] = { k = "D", v = b:sub(i, j - 1) }; i = j
      end
    elseif c == 0x22 then
      local j = i + 1
      while j <= n and b:byte(j) ~= 0x22 do j = j + 1 end
      toks[#toks + 1] = { k = "S", v = b:sub(i + 1, j - 1) }; i = j + 1
    elseif isdigit(c) or c == 0x2E then
      local j = i
      while isdigit(b:byte(j)) do j = j + 1 end
      if b:byte(j) == 0x2E then j = j + 1; while isdigit(b:byte(j)) do j = j + 1 end end
      if b:byte(j) == 0x45 then
        local k = j + 1
        if b:byte(k) == 0x2B or b:byte(k) == 0x2D then k = k + 1 end
        if isdigit(b:byte(k)) then while isdigit(b:byte(k)) do k = k + 1 end; j = k end
      end
      toks[#toks + 1] = { k = "N", v = tonumber(b:sub(i, j - 1)) or 0.0 }; i = j
    elseif isalpha(c) and #toks > 0 and toks[#toks].k == "K" and toks[#toks].v == "&" then
      local j = i
      while j <= n and isalpha(b:byte(j)) do j = j + 1 end
      toks[#toks + 1] = { k = "C", v = b:sub(i, j - 1):upper() }; i = j
    elseif isalpha(c) then
      local j = i
      while j <= n and (isalpha(b:byte(j)) or isdigit(b:byte(j))) do j = j + 1 end
      local name = b:sub(i, j - 1):upper()
      local suf = ""
      if j <= n and (b:byte(j) == 0x24 or b:byte(j) == 0x25) then suf = string.char(b:byte(j)); j = j + 1 end
      toks[#toks + 1] = { k = "I", v = name:sub(1, 2) .. suf }; i = j
    elseif c == 0x20 then i = i + 1
    else toks[#toks + 1] = { k = "O", v = string.char(c % 128) }; i = i + 1 end
  end
  return toks
end
A.lex_line = lex_line

function A.parse_program(raw)
  local lines, p = {}, 1
  while p + 3 <= #raw do
    local nxt = raw:byte(p) + raw:byte(p + 1) * 256
    if nxt == 0 then break end
    local ln = raw:byte(p + 2) + raw:byte(p + 3) * 256
    local q = p + 4
    while q <= #raw and raw:byte(q) ~= 0 do q = q + 1 end
    lines[ln] = lex_line(raw:sub(p + 4, q - 1)); p = q + 1
  end
  return lines
end

local function fmt_num(v)
  if v == floor(v) and math.abs(v) < 1e9 then return string.format("%d", v) end
  local s = string.format("%.9G", v)
  local m, e = s:match("^(.-)E(.*)$")
  if m then
    if m:find(".", 1, true) then m = m:gsub("0+$", ""); m = m:gsub("%.$", "") end
    local sign = e:sub(1, 1)
    local digits = e:sub(2):gsub("^0+", "")
    if digits == "" then digits = "0" end
    return string.format("%sE%s%02d", m, sign, tonumber(digits))
  end
  if s:find(".", 1, true) then s = s:gsub("0+$", ""); s = s:gsub("%.$", "") end
  return s
end
A.fmt_num = fmt_num

local EOL = { k = "E", v = "" }
local Ref = {}
Ref.__index = Ref
function Ref:get() return self.it:getvar(self.key, self.idx) end
function Ref:set(v) self.it:setvar(self.key, self.idx, v) end
local function newref(it, key, idx) return setmetatable({ it = it, key = key, idx = idx }, Ref) end

local Interp = {}
Interp.__index = Interp
local S = {}                                      -- statement handlers keyed by keyword text
Interp.S = S

function Interp.new()
  local self = setmetatable({}, Interp)
  self.lines, self.order, self.oidx = {}, {}, {}
  self.vars, self.arrays, self.fns = {}, {}, {}
  self.mem = {}
  for i = 0, 65535 do self.mem[i] = 0 end
  self.stack, self.fors = {}, {}
  self.li, self.p, self.toks = 1, 1, {}
  self.ss_li, self.ss_p = 1, 1
  self.running = false
  self.amp, self.calls, self.pokes, self.peeks, self.hooks = {}, {}, {}, {}, {}
  self.out = function(ch) end
  self.rnd = U.rng
  self.steps, self.extra = 0, 0.0
  self.S = setmetatable({}, { __index = S })
  return self
end

-- ---- program ----
function Interp:reindex()
  local o = {}
  for k in pairs(self.lines) do o[#o + 1] = k end
  table.sort(o)
  self.order = o; self.oidx = {}
  for i, k in ipairs(o) do self.oidx[k] = i end
end
function Interp:set_lines(lines, merge)
  if not merge then self.lines = {} end
  for k, v in pairs(lines) do self.lines[k] = v end
  self:reindex(); self.data_ptr = nil
end
function Interp:delete_lines(a, b)
  for k in pairs(self.lines) do if a <= k and k <= b then self.lines[k] = nil end end
  self:reindex()
end
function Interp:find_line(n)
  n = int(n)
  local i = self.oidx[n]
  if not i then AppleError(90, "UNDEF STATEMENT " .. n) end
  return i
end
function Interp:cur_line() return self.order[self.li] or 0 end

-- ---- variables ----
function Interp:clear() self.vars, self.arrays, self.fns, self.fors, self.stack = {}, {}, {}, {}, {} end
local function endswith(key, ch) return key:sub(-1) == ch end
function Interp:getvar(key, idx)
  if idx == nil then
    local v = self.vars[key]
    if v == nil then if endswith(key, "$") then v = "" else v = 0.0 end end
    return v
  end
  local a = self.arrays[key]
  if not a then
    local m = {}
    for i = 1, #idx do m[i] = 10 end
    a = self:dim(key, m)
  end
  return a[2][self:aidx(a[1], idx)]
end
function Interp:setvar(key, idx, v)
  if endswith(key, "$") then
    if type(v) ~= "string" then AppleError(163, "TYPE MISMATCH") end
  else
    if type(v) == "string" then AppleError(163, "TYPE MISMATCH") end
    if endswith(key, "%") then v = floor(v) + 0.0 end
  end
  if idx == nil then self.vars[key] = v; return end
  local a = self.arrays[key]
  if not a then
    local m = {}
    for i = 1, #idx do m[i] = 10 end
    a = self:dim(key, m)
  end
  a[2][self:aidx(a[1], idx)] = v
end
function Interp:dim(key, maxes)
  if self.arrays[key] then AppleError(120, "REDIM") end
  local sizes, cnt = {}, 1
  for i, m in ipairs(maxes) do sizes[i] = int(m) + 1; cnt = cnt * sizes[i] end
  local init = endswith(key, "$") and "" or 0.0
  local vals = {}
  for i = 1, cnt do vals[i] = init end
  self.arrays[key] = { sizes, vals }
  return self.arrays[key]
end
function Interp:aidx(sizes, idx)                         -- returns a 1-based index into the value list
  if #idx ~= #sizes then AppleError(107, "BAD SUBSCRIPT") end
  local k, mult = 0, 1
  for n = 1, #sizes do
    local i = int(idx[n])
    if i < 0 or i >= sizes[n] then AppleError(107, "BAD SUBSCRIPT") end
    k = k + i * mult; mult = mult * sizes[n]
  end
  return k + 1
end

-- ---- token helpers ----
function Interp:peek_tok() return self.toks[self.p] or EOL end
function Interp:at_end() local t = self:peek_tok(); return t.k == "E" or (t.k == "O" and t.v == ":") end
function Interp:accept(k, v)
  local t = self.toks[self.p]
  if t and t.k == k and t.v == v then self.p = self.p + 1; return true end
  return false
end
function Interp:expect(k, v)
  if not self:accept(k, v) then AppleError(16, "SYNTAX: expected " .. v .. " at line " .. self:cur_line()) end
end

-- ---- expressions ----
function Interp:expr() return self:p_or() end
function Interp:p_or()
  local v = self:p_and()
  while true do
    local t = self:peek_tok()
    if t.k == "K" and t.v == "OR" then self.p = self.p + 1; local r = self:p_and(); v = (v ~= 0 or r ~= 0) and 1.0 or 0.0
    else return v end
  end
end
function Interp:p_and()
  local v = self:p_not()
  while true do
    local t = self:peek_tok()
    if t.k == "K" and t.v == "AND" then self.p = self.p + 1; local r = self:p_not(); v = (v ~= 0 and r ~= 0) and 1.0 or 0.0
    else return v end
  end
end
function Interp:p_not()
  local t = self:peek_tok()
  if t.k == "K" and t.v == "NOT" then self.p = self.p + 1; local v = self:p_not(); return (v == 0) and 1.0 or 0.0 end
  return self:p_cmp()
end
local function iscmp(t) return t.k == "K" and (t.v == "<" or t.v == ">" or t.v == "=") end
function Interp:p_cmp()
  local v = self:p_add()
  while true do
    local t = self:peek_tok()
    if iscmp(t) then
      local lt, gt, eq, cnt = false, false, false, 0
      while cnt < 2 do
        local u = self:peek_tok()
        if not iscmp(u) then break end
        if u.v == "<" then lt = true elseif u.v == ">" then gt = true else eq = true end
        cnt = cnt + 1; self.p = self.p + 1
      end
      local r = self:p_add()
      if (type(v) == "string") ~= (type(r) == "string") then AppleError(163, "TYPE MISMATCH") end
      local res = (lt and v < r) or (gt and v > r) or (eq and v == r)
      v = res and 1.0 or 0.0
    else return v end
  end
end
function Interp:p_add()
  local v = self:p_mul()
  while true do
    local t = self:peek_tok()
    if t.k == "K" and t.v == "+" then
      self.p = self.p + 1; local r = self:p_mul()
      if type(v) == "string" then
        if type(r) ~= "string" then AppleError(163) end
        v = v .. r
        if #v > 255 then AppleError(176, "STRING TOO LONG") end
      else
        if type(r) == "string" then AppleError(163) end
        v = v + r
      end
    elseif t.k == "K" and t.v == "-" then
      self.p = self.p + 1; local r = self:p_mul(); v = v - r
    else return v end
  end
end
function Interp:p_mul()
  local v = self:p_unary()
  while true do
    local t = self:peek_tok()
    if t.k == "K" and t.v == "*" then self.p = self.p + 1; v = v * self:p_unary()
    elseif t.k == "K" and t.v == "/" then
      self.p = self.p + 1; local r = self:p_unary()
      if r == 0 then AppleError(133, "DIVISION BY ZERO") end
      v = v / r
    else return v end
  end
end
function Interp:p_unary()
  local t = self:peek_tok()
  if t.k == "K" and t.v == "-" then self.p = self.p + 1; return -self:p_pow() end
  if t.k == "K" and t.v == "+" then self.p = self.p + 1; return self:p_pow() end
  return self:p_pow()
end
function Interp:p_pow()
  local v = self:p_atom()
  while true do
    local t = self:peek_tok()
    if t.k == "K" and t.v == "^" then
      self.p = self.p + 1; local r = self:p_atom()
      v = v ^ r
      if v ~= v then AppleError(53) end
      if v == math.huge or v == -math.huge then AppleError(69, "OVERFLOW") end
    else return v end
  end
end
function Interp:parse_subs()
  local idx = {}
  self:expect("O", "(")
  while true do
    idx[#idx + 1] = self:expr()
    if not self:accept("O", ",") then break end
  end
  self:expect("O", ")")
  return idx
end
function Interp:p_atom()
  local t = self:peek_tok(); local k, v = t.k, t.v
  if k == "N" or k == "S" then self.p = self.p + 1; return v end
  if k == "O" and v == "(" then self.p = self.p + 1; local r = self:expr(); self:expect("O", ")"); return r end
  if k == "I" then
    self.p = self.p + 1
    local nt = self:peek_tok()
    if nt.k == "O" and nt.v == "(" then return self:getvar(v, self:parse_subs()) end
    return self:getvar(v)
  end
  if k == "K" then
    if v == "NOT" then self.p = self.p + 1; local r = self:p_cmp(); return (r == 0) and 1.0 or 0.0 end
    if v == "-" then self.p = self.p + 1; return -self:p_atom() end
    if v == "+" then self.p = self.p + 1; return self:p_atom() end
    return self:p_func(v)
  end
  AppleError(16, "SYNTAX atom " .. tostring(v) .. " line " .. self:cur_line())
end
function Interp:arg1() self:expect("O", "("); local v = self:expr(); self:expect("O", ")"); return v end
function Interp:num(v) if type(v) == "string" then AppleError(163, "TYPE MISMATCH") end; return v end
local function val_of(s)
  local u = s:upper()
  local i = u:match("^%s*()")
  local j = i
  local c = u:sub(j, j)
  if c == "+" or c == "-" then j = j + 1 end
  local ds = j
  while u:sub(j, j):match("%d") do j = j + 1 end
  local ints = j - ds
  local fr = 0
  if u:sub(j, j) == "." then
    local k = j + 1
    while u:sub(k, k):match("%d") do k = k + 1 end
    fr = k - j - 1
    if ints > 0 or fr > 0 then j = k end
  end
  if ints == 0 and fr == 0 then return 0.0 end
  if u:sub(j, j) == "E" then
    local k = j + 1
    local c2 = u:sub(k, k)
    if c2 == "+" or c2 == "-" then k = k + 1 end
    if u:sub(k, k):match("%d") then while u:sub(k, k):match("%d") do k = k + 1 end; j = k end
  end
  return tonumber(u:sub(i, j - 1)) or 0.0
end
function Interp:p_func(f)
  self.p = self.p + 1
  if f == "FN" then
    local nm = self:peek_tok().v; self.p = self.p + 1
    local a = self:arg1()
    local fn = self.fns[nm]
    if not fn then AppleError(224, "UNDEF FN") end
    local param, toks, start = fn[1], fn[2], fn[3]
    local old = self.vars[param]; self.vars[param] = a
    local svt, svp = self.toks, self.p
    self.toks, self.p = toks, start
    local r = self:expr()
    self.toks, self.p = svt, svp
    self.vars[param] = old
    return r
  end
  if f == "USR" then local a = self:arg1(); return self.hooks.usr(self, a) + 0.0 end
  if f == "FRE" then self:arg1(); return 20000.0 end
  if f == "POS" then self:arg1(); return (self.hooks.pos and self.hooks.pos() or 0) + 0.0 end
  if f == "PDL" then self:arg1(); return 128.0 end
  if f == "SCRN(" then self:expr(); self:expect("O", ","); self:expr(); self:expect("O", ")"); return 0.0 end
  if f == "RND" then
    local a = self:num(self:arg1())
    if a < 0 then self.rnd.seed(a) end
    return self.rnd.random()
  end
  if f == "PEEK" then local a = band(int(self:num(self:arg1())), 0xFFFF); return self:peek(a) + 0.0 end
  if f == "LEFT$" or f == "RIGHT$" or f == "MID$" then
    self:expect("O", "("); local s = self:expr(); self:expect("O", ","); local n = int(self:num(self:expr())); local m
    if f == "MID$" and self:accept("O", ",") then m = int(self:num(self:expr())) end
    self:expect("O", ")")
    if type(s) ~= "string" then AppleError(163) end
    if (f == "MID$" and n < 1) or n < 0 or n > 255 then AppleError(53, "ILLEGAL QUANTITY") end
    if f == "LEFT$" then return s:sub(1, n) end
    if f == "RIGHT$" then return s:sub(math.max(0, #s - n) + 1) end
    if m == nil then return s:sub(n) end
    if m <= 0 then return "" end
    return s:sub(n, n + m - 1)
  end
  local a = self:arg1()
  if f == "LEN" then if type(a) ~= "string" then AppleError(163) end; return #a + 0.0 end
  if f == "STR$" then return fmt_num(self:num(a)) end
  if f == "CHR$" then return string.char(band(int(self:num(a)), 0xFF)) end
  if f == "ASC" then
    if type(a) ~= "string" then AppleError(163) end
    if #a == 0 then AppleError(53) end
    return a:byte(1) + 0.0
  end
  if f == "VAL" then if type(a) ~= "string" then AppleError(163) end; return val_of(a) end
  a = self:num(a)
  if f == "INT" then return floor(a) + 0.0 end
  if f == "ABS" then return math.abs(a) end
  if f == "SGN" then return (a > 0 and 1.0) or (a < 0 and -1.0) or 0.0 end
  if f == "SQR" then if a < 0 then AppleError(53) end; return math.sqrt(a) end
  if f == "LOG" then if a <= 0 then AppleError(53) end; return math.log(a) end
  if f == "EXP" then local r = math.exp(a); if r == math.huge then AppleError(69, "OVERFLOW") end; return r end
  if f == "SIN" then return math.sin(a) end
  if f == "COS" then return math.cos(a) end
  if f == "TAN" then return math.tan(a) end
  if f == "ATN" then return math.atan(a) end
  AppleError(16, "SYNTAX func " .. f)
end

-- ---- memory ----
function Interp:peek(a) local h = self.peeks[a]; if h then return h(a) end; return self.mem[a] end
function Interp:poke(a, v)
  v = band(int(v), 0xFF)
  local h = self.pokes[a]
  if h then h(a, v) end
  self.mem[a] = v
end
function Interp:addr(v) v = int(v); if v < 0 then return v + 65536 end; return v end

-- ---- ampersand arguments: list of {value, ref}; {nil,nil} = empty slot, {"AT"} = AT separator ----
function Interp:parse_amp_args()
  local out = {}
  if self:at_end() then return out end
  self:accept("O", ",")
  if self:at_end() then return out end
  while true do
    if self:accept("O", ",") then
      out[#out + 1] = {}
    else
      local t = self:peek_tok()
      if t.k == "K" and t.v == "AT" then
        self.p = self.p + 1; out[#out + 1] = { "AT" }
      elseif t.k == "E" or (t.k == "O" and t.v == ":") then
        break
      else
        local ref, save = nil, self.p
        if t.k == "I" then
          self.p = self.p + 1
          local idx
          local nt = self:peek_tok()
          if nt.k == "O" and nt.v == "(" then idx = self:parse_subs() end
          nt = self:peek_tok()
          if (nt.k == "O" and (nt.v == "," or nt.v == ":")) or (nt.k == "K" and nt.v == "AT") or nt.k == "E" then ref = newref(self, t.v, idx) end
          self.p = save
        end
        out[#out + 1] = { self:expr(), ref }
        local nt = self:peek_tok()
        if not (nt.k == "K" and nt.v == "AT") then
          if not self:accept("O", ",") then break end
          local t2 = self:peek_tok()
          if t2.k == "E" or (t2.k == "O" and t2.v == ":") then out[#out + 1] = {}; break end
        end
      end
    end
  end
  return out
end

-- ---- statements ----
function Interp:goto_line(n)
  self.li = self:find_line(n); self.p = 1; self.toks = self.lines[self.order[self.li]]; self.jumped = true
end
function Interp:expr_line()
  local t = self:peek_tok()
  if t.k == "N" then self.p = self.p + 1; return t.v end
  return self:expr()
end
function Interp:step()
  local t = self.toks[self.p] or EOL
  local k, v = t.k, t.v
  self.ss_li, self.ss_p = self.li, self.p
  if k == "E" then return end
  if k == "R" then self.p = #self.toks + 1; return end
  if k == "O" and v == ":" then self.p = self.p + 1; return end
  if k == "I" or (k == "K" and v == "LET") then
    if k == "K" then self.p = self.p + 1 end
    self:assign(); return
  end
  if k ~= "K" then AppleError(16, "SYNTAX stmt " .. tostring(v) .. " line " .. self:cur_line()) end
  self.p = self.p + 1
  local h = self.S[v]
  if not h then AppleError(16, "UNIMPL stmt " .. v .. " line " .. self:cur_line()) end
  h(self)
end
function Interp:assign()
  local t = self:peek_tok(); self.p = self.p + 1
  local idx
  local nt = self:peek_tok()
  if nt.k == "O" and nt.v == "(" then idx = self:parse_subs() end
  self:expect("K", "=")
  local v = self:expr()
  self:setvar(t.v, idx, v)
end

function S.END(self) Stop() end
S.STOP = S.END
function S.REM(self) end
function S.DATA(self) self.p = self.p + 1 end
local function hook(name) return function(self) local h = self.hooks[name]; if h then h() end end end
S.NORMAL, S.INVERSE, S.FLASH, S.TEXT, S.HOME, S.HGR, S.HGR2 =
  hook("normal"), hook("inverse"), hook("flash"), hook("text"), hook("home"), hook("hgr"), hook("hgr2")
S.HGR2 = hook("hgr2")
function S.HTAB(self) local n = int(self:expr()); local h = self.hooks.htab; if h then h(n) end end
function S.VTAB(self) local n = int(self:expr()); local h = self.hooks.vtab; if h then h(n) end end
S["LOMEM:"] = function(self) self:expr(); self.vars, self.arrays, self.fns = {}, {}, {} end      -- LOMEM: also CLEARs variables
S["HIMEM:"] = function(self) self:expr() end
S["SPEED="] = function(self) self:expr() end
function S.TRACE(self) end
function S.NOTRACE(self) end
S["PR#"] = function(self) self:expr() end
S["IN#"] = function(self) self:expr() end
function S.CLEAR(self) self.vars, self.arrays, self.fns = {}, {}, {} end
function S.POKE(self) local a = self:addr(self:expr()); self:expect("O", ","); local v = self:expr(); self:poke(a, v) end
function S.CALL(self)
  local a = self:addr(self:expr()); local h = self.calls[a]
  if not h then AppleError(16, string.format("UNIMPL CALL %d ($%04X) line %s", a, a, self:cur_line())) end
  h(self)
end
function S.DIM(self)
  while true do
    local t = self:peek_tok(); self.p = self.p + 1
    self:expect("O", "(")
    local m = {}
    while true do
      m[#m + 1] = self:expr()
      if not self:accept("O", ",") then break end
    end
    self:expect("O", ")")
    self:dim(t.v, m)
    if not self:accept("O", ",") then break end
  end
end
function S.DEF(self)
  self:expect("K", "FN"); local nm = self:peek_tok().v; self.p = self.p + 1
  self:expect("O", "("); local param = self:peek_tok().v; self.p = self.p + 1; self:expect("O", ")"); self:expect("K", "=")
  self.fns[nm] = { param, self.toks, self.p }
  while self.p <= #self.toks do
    local t = self.toks[self.p]
    if t.k == "O" and t.v == ":" then break end
    self.p = self.p + 1
  end
end
function S.GOTO(self) self:goto_line(self:expr_line()) end
function S.GOSUB(self)
  local n = self:expr_line()
  self.stack[#self.stack + 1] = { self.li, self.p, #self.fors }
  self:goto_line(n)
end
local function trim_fors(self, nf) for i = #self.fors, nf + 1, -1 do self.fors[i] = nil end end
function S.RETURN(self)
  if #self.stack == 0 then AppleError(22, "RETURN WITHOUT GOSUB") end
  local fr = table.remove(self.stack)
  trim_fors(self, fr[3])
  self.li, self.p = fr[1], fr[2]; self.toks = self.lines[self.order[self.li]]; self.jumped = true
end
function S.POP(self)
  if #self.stack == 0 then AppleError(22) end
  local fr = table.remove(self.stack); trim_fors(self, fr[3])
end
function S.IF(self)
  local c = self:expr()
  if type(c) == "string" then AppleError(163) end
  if c ~= 0 then
    if self:accept("K", "THEN") then
      if self:peek_tok().k == "N" then self:goto_line(self:expr_line()) end
    elseif self:accept("K", "GOTO") then self:goto_line(self:expr_line())
    else AppleError(16, "IF without THEN line " .. self:cur_line()) end
  else
    self.p = #self.toks + 1
  end
end
S["ON"] = function(self)
  local n = int(self:num(self:expr())); local kind = self:peek_tok().v; self.p = self.p + 1
  if kind ~= "GOTO" and kind ~= "GOSUB" then AppleError(16, "ON syntax") end
  local tg = {}
  while true do
    tg[#tg + 1] = self:expr_line()
    if not self:accept("O", ",") then break end
  end
  if n < 0 then AppleError(53) end
  if n >= 1 and n <= #tg then
    if kind == "GOSUB" then self.stack[#self.stack + 1] = { self.li, self.p, #self.fors } end
    self:goto_line(tg[n])
  end
end
function S.ONERR(self) self:expect("K", "GOTO"); self.onerr = int(self:expr_line()); self.mem[216] = 0x80 end
function S.RESUME(self)
  self.li, self.p = self.err_li, self.err_p; self.toks = self.lines[self.order[self.li]]; self.jumped = true
  self.stack = self.stack_err
end
function S.FOR(self)
  local t = self:peek_tok(); self.p = self.p + 1; local key = t.v
  self:expect("K", "="); local start = self:num(self:expr())
  self:expect("K", "TO"); local lim = self:num(self:expr()); local step = 1.0
  if self:accept("K", "STEP") then step = self:num(self:expr()) end
  self:setvar(key, nil, start)
  local top = self.stack[#self.stack]
  local base = top and top[3] or 0
  for i = base + 1, #self.fors do
    if self.fors[i][1] == key then for j = #self.fors, i, -1 do self.fors[j] = nil end; break end
  end
  self.fors[#self.fors + 1] = { key, lim, step, self.li, self.p }
end
function S.NEXT(self)
  while true do
    local key
    if self:peek_tok().k == "I" then key = self:peek_tok().v; self.p = self.p + 1 end
    local top = self.stack[#self.stack]
    local base = top and top[3] or 0
    if #self.fors <= base then AppleError(0, "NEXT WITHOUT FOR") end
    local f
    if key == nil then f = self.fors[#self.fors]
    else
      local found
      for i = base + 1, #self.fors do if self.fors[i][1] == key then found = i end end
      if not found then AppleError(0, "NEXT WITHOUT FOR") end
      for j = #self.fors, found + 1, -1 do self.fors[j] = nil end
      f = self.fors[found]
    end
    local fk, lim, step, li, p = f[1], f[2], f[3], f[4], f[5]
    local v = self:getvar(fk) + step; self:setvar(fk, nil, v)
    if (step >= 0 and v <= lim) or (step < 0 and v >= lim) then
      self.li, self.p = li, p; self.toks = self.lines[self.order[li]]; self.jumped = true; return
    end
    self.fors[#self.fors] = nil
    if not self:accept("O", ",") then return end
  end
end
function S.READ(self)
  while true do
    local t = self:peek_tok(); self.p = self.p + 1
    local idx
    local nt = self:peek_tok()
    if nt.k == "O" and nt.v == "(" then idx = self:parse_subs() end
    local val = self:next_data(endswith(t.v, "$"))
    self:setvar(t.v, idx, val)
    if not self:accept("O", ",") then break end
  end
end
function Interp:split_data(txt)
  local items, cur, q, quoted = {}, "", false, false
  local function push() items[#items + 1] = quoted and cur or (cur:match("^%s*(.-)%s*$")) end
  for i = 1, #txt do
    local ch = txt:sub(i, i)
    if ch == '"' then q = not q; quoted = true
    elseif ch == "," and not q then push(); cur = ""; quoted = false
    else cur = cur .. ch end
  end
  push()
  return items
end
function Interp:next_data(isstr)
  if not self.data_ptr then self.data_ptr = { 1, 1, 1, nil } end
  while true do
    local dp = self.data_ptr
    local li, ti, si, items = dp[1], dp[2], dp[3], dp[4]
    if items == nil then
      local found = false
      while li <= #self.order do
        local toks = self.lines[self.order[li]]
        while ti <= #toks do
          local tk = toks[ti]
          if tk.k == "K" and tk.v == "DATA" then
            local nx = toks[ti + 1]
            local txt = (nx and nx.k == "D") and nx.v or ""
            items = self:split_data(txt); self.data_ptr = { li, ti + 2, 1, items }; found = true; break
          end
          ti = ti + 1
        end
        if found then break end
        li = li + 1; ti = 1
      end
      if not found then AppleError(42, "OUT OF DATA") end
    elseif si <= #items then
      dp[3] = si + 1
      local s = items[si]
      if isstr then return s end
      local str = s:match("^%s*(.-)%s*$")
      if str == "" then return 0.0 end
      local n = tonumber(str)
      if n == nil then AppleError(163, "DATA type: " .. s) end
      return n
    else
      self.data_ptr = { li, ti, 1, nil }
    end
  end
end
function S.RESTORE(self) self.data_ptr = nil end
function S.GET(self)
  local t = self:peek_tok(); self.p = self.p + 1
  local ch = self.hooks.getkey(self)
  local c = string.char(ch % 128)
  if endswith(t.v, "$") then self:setvar(t.v, nil, c)
  else
    local n = tonumber(c)
    if not (n and c:match("%d")) then AppleError(254, "BAD RESPONSE") end
    self:setvar(t.v, nil, n + 0.0)
  end
end
function S.WAIT(self)
  self:expr(); self:expect("O", ","); self:expr()
  if self:accept("O", ",") then self:expr() end
end
function Interp:write(s) local out = self.out; for i = 1, #s do out(s:byte(i)) end end
function S.PRINT(self)
  local nl = true
  while not self:at_end() do
    local t = self:peek_tok()
    nl = true
    if t.k == "O" and t.v == ";" then self.p = self.p + 1; nl = false
    elseif t.k == "O" and t.v == "," then
      self.p = self.p + 1; nl = false
      if self.hooks.comma then self.hooks.comma() else self.out(32) end
    elseif t.k == "K" and t.v == "TAB(" then
      self.p = self.p + 1; local n = int(self:expr()); self:expect("O", ")")
      if self.hooks.tab then self.hooks.tab(n) else self:write(string.rep(" ", math.max(0, n))) end
      nl = false
    elseif t.k == "K" and t.v == "SPC(" then
      self.p = self.p + 1; local n = int(self:expr()); self:expect("O", ")")
      self:write(string.rep(" ", math.max(0, n))); nl = false
    else
      local v = self:expr()
      self:write(type(v) == "string" and v or fmt_num(v)); nl = true
    end
  end
  if nl then self.out(13) end
end
S["&"] = function(self)
  local t = self:peek_tok()
  if t.k == "K" and t.v == "&" then self.p = self.p + 1; return end      -- '& &' : machine-code extension dropped
  if t.k ~= "C" then AppleError(16, "SYNTAX & line " .. self:cur_line()) end
  local cmd = t.v; self.p = self.p + 1
  local args = self:parse_amp_args()
  local h = self.amp[cmd]
  if not h then AppleError(16, "UNIMPL &" .. cmd .. " line " .. self:cur_line()) end
  h(self, args)
end

-- ---- pacing: throttle to an Apple II-like speed (statements/s plus `extra` seconds charged by slow commands) ----
function Interp:pace()
  local now = U.now()
  if not self.t0 then self.t0 = now - self.steps / self.rate - self.extra end
  local due = self.t0 + self.steps / self.rate + self.extra
  while now < due do
    coroutine.yield()
    now = U.now()
  end
  if now > due + 0.3 then self.t0 = self.t0 + (now - due) end            -- we were waiting for input: don't burst to catch up
end

-- ---- run loop (run inside a coroutine; call handle_error() when it dies with an error) ----
function Interp:begin(start)
  self.running = true; self.jumped = false
  if start == nil then self.li = 1 else self.li = self:find_line(start) end
  self.p = 1; self.toks = self.lines[self.order[self.li]]
end
function Interp:loop()
  while self.running do
    if self.p > #self.toks then
      self.li = self.li + 1
      if self.li > #self.order then self.running = false; break end
      self.toks = self.lines[self.order[self.li]]; self.p = 1
      if self.pending_run then local pr = self.pending_run; self.pending_run = nil; pr() end
    else
      self.jumped = false
      self.steps = self.steps + 1
      if self.rate and band(self.steps, 7) == 0 then self:pace() end
      if band(self.steps, 15) == 0 and self.hooks.tick then self.hooks.tick() end
      self.in_step = true; self:step(); self.in_step = false     -- in_step: a yield/quit inside step() means the statement is unfinished (save/resume reruns it)
      if self.pending_run then
        local pr = self.pending_run; self.pending_run = nil; pr()
      elseif not self.jumped then
        local t = self.toks[self.p]
        if t and t.k == "O" and t.v == ":" then self.p = self.p + 1 end
      end
    end
  end
end
-- Returns true when the error was an ONERR-handled BASIC error and the loop can be restarted.
function Interp:handle_error(e)
  self.in_step = false
  if type(e) ~= "table" then self.running = false; return false, e end
  if e.stop then self.running = false; return false end
  if e.apple then
    if self.onerr == nil or self.mem[216] == 0 then self.running = false; self.error = e; return false, e end
    local ln = self:cur_line()
    self.mem[222] = band(e.code, 0xFF); self.mem[218] = band(ln, 0xFF); self.mem[219] = rshift(ln, 8)
    self.err_li, self.err_p = self.ss_li, self.ss_p
    self.stack_err = {}
    for i, fr in ipairs(self.stack) do self.stack_err[i] = fr end
    self.err_detail = e.msg
    self:goto_line(self.onerr)
    return true
  end
  self.running = false
  return false, e
end

A.Interp = Interp
return A
