-- Handheld text/choice entry: Up/Down cycle through the allowed characters instead of typing on a keyboard.
-- Indices are 0-based (cands[idx+1]); special key codes travel through Game.keys alongside normal ASCII codes.
local M = {}
M.UP, M.DOWN, M.ACCEPT, M.BACK, M.FAST_UP, M.FAST_DOWN, M.CLASS = 256, 257, 258, 259, 260, 261, 262
function M.candidates(s)                                       -- s: set {char=true}
  local n, only_yn = 0, true
  for c in pairs(s) do n = n + 1; if not ("YESNOyesno"):find(c, 1, true) then only_yn = false end end
  if n > 0 and only_yn then return { "Y", "N", yn = true } end
  local up, lo, dg, pu, out, have = {}, {}, {}, {}, {}, {}
  for b = 65, 90 do local c = string.char(b); if s[c] then up[#up + 1] = c end end
  for b = 97, 122 do local c = string.char(b); if s[c] then lo[#lo + 1] = c end end
  for b = 48, 57 do local c = string.char(b); if s[c] then dg[#dg + 1] = c end end
  for c in (" .,'-"):gmatch(".") do if s[c] then pu[#pu + 1] = c end end
  local groups = (#up > 0 or #lo > 0) and { up, lo, dg, pu } or { dg, pu }
  for _, g in ipairs(groups) do for _, c in ipairs(g) do out[#out + 1] = c; have[c] = true end end
  local extra = {}
  for c in pairs(s) do local b = c:byte(); if b >= 32 and b < 127 and not have[c] then extra[#extra + 1] = c end end
  table.sort(extra)
  for _, c in ipairs(extra) do out[#out + 1] = c end
  if #out == 0 then out[1] = " " end
  return out
end
local function kind(c)
  if c:match("%u") then return "U" elseif c:match("%l") then return "l" elseif c:match("%d") then return "d" end
  return "p"
end
function M.classes(cands)
  local starts, prev = {}, nil
  for i, c in ipairs(cands) do
    local k = kind(c)
    if k ~= prev then starts[#starts + 1] = i - 1; prev = k end
  end
  return starts
end
function M.handle(code, cands, idx)                            -- returns new_index, action ('accept' | 'back' | nil)
  local n = #cands
  if code == M.UP then return (idx - 1) % n, nil end
  if code == M.DOWN then return (idx + 1) % n, nil end
  if code == M.FAST_UP then return (idx - 5) % n, nil end
  if code == M.FAST_DOWN then return (idx + 5) % n, nil end
  if code == M.CLASS then
    local st = M.classes(cands)
    for _, s in ipairs(st) do if s > idx then return s, nil end end
    return st[1], nil
  end
  if code == M.ACCEPT then return idx, "accept" end
  if code == M.BACK then return idx, "back" end
  return idx, nil
end
function M.label(c) if c == " " then return "SPACE" elseif c == "\1" then return "MENU" end; return c end
return M
