-- Save / resume. The game is an Applesoft interpreter running inside a coroutine, which cannot be stored, so we store the
-- interpreter + game DATA and restart the interrupted BASIC statement on load (the screen is restored byte for byte first).
-- Format: "OTSAVE1\n" + a compact tagged serialisation (shared tables stay shared). Pure Lua 5.1/5.3, no string.pack.
local S = {}
local MAGIC = "OTSAVE1\n"
local fmt, concat, byte, sub, floor = string.format, table.concat, string.byte, string.sub, math.floor

-- ---------------------------------------------------------------- serialiser
local function serialize(root)
  local out, n = {}, 0
  local ids, nid = {}, 0
  local function put(s) n = n + 1; out[n] = s end
  local function val(v)
    local tv = type(v)
    if tv == "nil" then put("n")
    elseif tv == "boolean" then put(v and "t" or "f")
    elseif tv == "number" then
      if v ~= v then put("d0;")
      elseif v == math.huge then put("d1e999;") elseif v == -math.huge then put("d-1e999;")
      elseif v == floor(v) and v > -2 ^ 52 and v < 2 ^ 52 and not (math.type and math.type(v) == "float") then put("i" .. fmt("%d", v) .. ";")
      else
        local x = fmt("%.17g", v)
        if math.type and math.type(v) == "float" and not x:find("[%.eEn]") then x = x .. ".0" end   -- keep 1.0 a float (matters on Lua 5.3; LuaJIT has no int/float split)
        put("d" .. x .. ";")
      end
    elseif tv == "string" then put("s" .. #v .. ":"); put(v)
    elseif tv == "table" then
      local id = ids[v]
      if id then put("r" .. id .. ";"); return end
      nid = nid + 1; ids[v] = nid
      local na = #v
      put("T" .. na .. ";")
      for i = 1, na do val(v[i]) end
      for k, x in pairs(v) do
        local isarr = type(k) == "number" and k >= 1 and k <= na and k == floor(k)
        if not isarr and type(x) ~= "function" then val(k); val(x) end
      end
      put("E")
    else put("n") end                                           -- functions / userdata are never stored (callers keep them out of the root)
  end
  val(root)
  return concat(out)
end

local function deserialize(s, pos)
  local tabs, nt = {}, 0
  local function rd()
    local c = sub(s, pos, pos); pos = pos + 1
    if c == "n" then return nil
    elseif c == "t" then return true
    elseif c == "f" then return false
    elseif c == "i" or c == "d" then
      local e = s:find(";", pos, true)
      local v = tonumber(sub(s, pos, e - 1)); pos = e + 1; return v
    elseif c == "s" then
      local e = s:find(":", pos, true)
      local len = tonumber(sub(s, pos, e - 1))
      local v = sub(s, e + 1, e + len); pos = e + len + 1; return v
    elseif c == "r" then
      local e = s:find(";", pos, true)
      local v = tabs[tonumber(sub(s, pos, e - 1))]; pos = e + 1; return v
    elseif c == "T" then
      local e = s:find(";", pos, true)
      local na = tonumber(sub(s, pos, e - 1)); pos = e + 1
      local t = {}; nt = nt + 1; tabs[nt] = t
      for i = 1, na do t[i] = rd() end
      while sub(s, pos, pos) ~= "E" do
        local k = rd(); local v = rd()
        if k ~= nil then t[k] = v end
      end
      pos = pos + 1
      return t
    end
    error("savestate: bad data at " .. (pos - 1))
  end
  return rd()
end
S.serialize, S.deserialize = serialize, deserialize

-- ---------------------------------------------------------------- game <-> data
local GAME_FIELDS = { "side", "curwin", "rx", "ry", "hsp", "vsp", "tsp", "inverse", "hcolor", "curset", "ptr", "dirty", "curkey", "curdi", "curname", "mode", "inp_buf", "inp_idx", "cidx" }
local GAME_TABLES = { "win", "fontset", "files", "takes", "saved", "dpb", "sets", "cspot" }
local IT_TABLES = { "lines", "vars", "arrays", "fns", "stack", "fors", "stack_err" }
local IT_FIELDS = { "data_ptr", "onerr", "err_li", "err_p", "err_detail" }

function S.remember_boot(game)                                  -- call once right after Game.new: the baseline for the memory diff
  local m0 = {}
  for i = 0, 65535 do m0[i] = game.it.mem[i] end
  game.boot_mem = m0
end

function S.can_save(game, app)
  return game and game.it and game.it.running and not (app and (app.finished or app.error)) and game.boot_mem ~= nil
end

function S.capture(game)
  local it = game.it
  local li, p = it.li, it.p
  if it.in_step then li, p = it.ss_li, it.ss_p end               -- interrupted mid-statement: run that statement again on load
  local mem = {}
  local m0 = game.boot_mem
  for i = 0, 65535 do if it.mem[i] ~= m0[i] then mem[#mem + 1] = i; mem[#mem + 1] = it.mem[i] end end
  local scr = {}
  for i = 0, 7679 do scr[i + 1] = game.scr.scr[i] end
  local root = { v = 1, li = li, p = p, mem = mem, scr = scr, it = {}, game = {} }
  for _, k in ipairs(IT_TABLES) do root.it[k] = it[k] end
  for _, k in ipairs(IT_FIELDS) do root.it[k] = it[k] end
  for _, k in ipairs(GAME_TABLES) do root.game[k] = game[k] end
  for _, k in ipairs(GAME_FIELDS) do root.game[k] = game[k] end
  root.game.cur_key = game.curkey                                 -- game.cur is game.files[curkey]; rebuilt on load so the two stay one table
  root.game.cur = nil
  return MAGIC .. serialize(root)
end

function S.restore(game, data)
  if type(data) ~= "string" or sub(data, 1, #MAGIC) ~= MAGIC then return false, "not a save file" end
  local ok, root = pcall(deserialize, data, #MAGIC + 1)
  if not ok or type(root) ~= "table" or root.v ~= 1 then return false, "unreadable save: " .. tostring(root) end
  local it = game.it
  for _, k in ipairs(IT_TABLES) do if root.it[k] ~= nil then it[k] = root.it[k] end end
  for _, k in ipairs(IT_FIELDS) do it[k] = root.it[k] end
  it.stack, it.fors, it.vars, it.arrays, it.fns, it.lines = it.stack or {}, it.fors or {}, it.vars or {}, it.arrays or {}, it.fns or {}, it.lines or {}
  it:reindex()
  for i = 1, #root.mem, 2 do it.mem[root.mem[i]] = root.mem[i + 1] end
  it.li, it.p = root.li, root.p
  it.toks = it.lines[it.order[it.li]]
  if not it.toks then return false, "save does not match this game" end
  it.running = true; it.jumped = false; it.in_step = false; it.pending_run = nil
  for _, k in ipairs(GAME_TABLES) do if root.game[k] ~= nil then game[k] = root.game[k] end end
  for _, k in ipairs(GAME_FIELDS) do game[k] = root.game[k] end
  game.win = game.win or { [0] = { 0, 0, 279, 191 } }
  game.cur = game.curkey and game.files[game.curkey] or nil
  game.resume_inp = game.inp_buf; game.inp_buf = nil
  game.resume_idx = game.inp_idx; game.inp_idx = nil
  game.resume_cidx = game.cidx; game.ccands = nil
  game.buf = {}; game.keys = {}; game.pending = nil; game.drawn = nil; game.dspot = nil
  game.mode = game.mode or "space"
  for i = 0, 7679 do game.scr.scr[i] = root.scr[i + 1] or 0 end
  game.scr.ver = game.scr.ver + 1
  return true
end

return S
