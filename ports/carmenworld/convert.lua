-- First-launch builder: makes the game data from the player's own disk images, inside LOVE.
local bit = require("bit")
local band, bor, bxor, rsh, lsh = bit.band, bit.bor, bit.bxor, bit.rshift, bit.lshift
local fs = love.filesystem
local function u8(s, o) return s:byte(o + 1) or 0 end          -- 0-based byte
local function sl(s, a, b) return s:sub(a + 1, b) end          -- Python s[a:b]

-- ProDOS on a DOS-order image
local FIRST, SECOND = {[0]=0,13,11,9,7,5,3,1}, {[0]=14,12,10,8,6,4,2,15}
local function blk(d, b)
  local t, k = math.floor(b / 8), b % 8
  local a, c = (t*16 + FIRST[k])*256, (t*16 + SECOND[k])*256
  return sl(d, a, a+256) .. sl(d, c, c+256)
end

local function volume(d)
  local files, b, seen = {}, 2, {}
  while b ~= 0 and not seen[b] do
    seen[b] = true
    local x = blk(d, b)
    for i = (b == 2 and 1 or 0), 12 do
      local o = 4 + i*39
      local st, nl = rsh(u8(x, o), 4), band(u8(x, o), 15)
      if st == 1 or st == 2 then
        files[sl(x, o+1, o+1+nl):upper()] = { st = st, key = u8(x, o+17) + u8(x, o+18)*256,
          eof = u8(x, o+21) + u8(x, o+22)*256 + u8(x, o+23)*65536 }
      end
    end
    b = u8(x, 2) + u8(x, 3)*256
  end
  return function(name)
    local f = assert(files[name], "file missing from disk: " .. name)
    if f.st == 1 then return sl(blk(d, f.key), 0, f.eof) end
    local idx, out = blk(d, f.key), {}
    for i = 0, math.ceil(f.eof / 512) - 1 do
      local n = u8(idx, i) + u8(idx, 256+i)*256
      out[#out+1] = n ~= 0 and blk(d, n) or string.rep("\0", 512)
    end
    return sl(table.concat(out), 0, f.eof)
  end, files
end

local function find_disks()
  local d1, d2
  for _, dir in ipairs({"disks", ""}) do
    local items = fs.getDirectoryItems(dir); table.sort(items)
    for _, n in ipairs(items) do
      local l = n:lower()
      if l:match("%.dsk$") or l:match("%.po$") or l:match("%.do$") then
        local d = fs.read(dir == "" and n or dir .. "/" .. n)
        local ok, get, files = pcall(volume, d)
        if ok then
          if not d1 and files.N and files.C and files.K then d1 = get end
          if not d2 and files["DATA.S2"] then d2 = get end
        end
      end
    end
  end
  return d1, d2
end

-- serializer
local function utf(s)
  return (s:gsub("[\128-\255]", function(c) local b = c:byte(); return string.char(192 + math.floor(b/64), 128 + b % 64) end))
end
local function lval(v)
  if type(v) == "number" then return tostring(v) end
  if type(v) == "string" then
    return '"' .. utf(v):gsub('[%c"\\]', function(c) return string.format("\\%03d", c:byte()) end) .. '"'
  end
  local out, n = {}, #v
  for i = 1, n do out[#out+1] = lval(v[i]) end
  for k, x in pairs(v) do
    if type(k) == "string" then out[#out+1] = "[" .. lval(k) .. "]=" .. lval(x) end
  end
  return "{" .. table.concat(out, ",") .. "}"
end

-- text and tables
local function cstrings(d, off, n)
  local out, p = {}, off + 1
  for i = 1, n do
    local e = assert(d:find("\0", p, true), "bad text table")
    out[i] = d:sub(p, e-1); p = e + 1
  end
  return out
end

local function decode_text(t, words)
  local lines, cur = {}, {}
  for i = 0, #t - 1 do
    local b = u8(t, i)
    if b == 0 then lines[#lines+1] = table.concat(cur); cur = {}
    elseif b >= 128 then
      cur[#cur+1] = words[b - 127]
      local n = u8(t, i+1)
      if n ~= 0 and n ~= 33 and n ~= 44 and n ~= 46 and n ~= 58 then cur[#cur+1] = " " end
    else cur[#cur+1] = string.char(b) end
  end
  if #cur > 0 then lines[#lines+1] = table.concat(cur) end
  return lines
end

local function city_chunks(d2)
  local d, offs, out = d2("DATA.S2"), {}, {}
  for i = 0, 29 do offs[i] = u8(d, i*3) + u8(d, i*3+1)*256 + u8(d, i*3+2)*65536 end
  offs[30] = #d
  for i = 0, 29 do
    local ch = sl(d, offs[i], offs[i+1])
    local tl = u8(ch, 0) + u8(ch, 1)*256
    out[i+1] = { text = sl(ch, 2, tl), pic = sl(ch, tl, #ch) }
  end
  return out
end

local UIK = "flash:1b identified:1c male_report:1d female_report:1e track:20 apprehend_by:23 bravo:4a retired:4b "
  .. "attention:4c thanks:4d apprehended:4e had_loot:4f returned_to:50 thank_you:51 noted:52 interpol_here:53 "
  .. "trailed:54 correctly:55 wrong_warrant:56 false_arrest:57 caught_up:58 no_warrant:59 gotaway:5a bad_news:5b "
  .. "slipped:5c next_case:5d until_promo:5f promoted:60 henchman:2a right_track:2b suspect_went:2d too_close:2f "
  .. "warrant_issued:3e suspects_follow:3f"

local function world(d1, chunks)
  local C, N, I, J, K = d1("C"), d1("N"), d1("I"), d1("J"), d1("K")
  local cities, crooks = cstrings(C, 0x911, 30), cstrings(C, 0xA0F, 10)
  local tw, UI = cstrings(C, 0xB7C, 23), cstrings(C, 0xE00, 128)
  local W, words, loot = cstrings(K, 0, 41), cstrings(C, 0x5BD, 128), cstrings(I, 0, 90)
  local function t(i) return tw[i+1] end
  local nets = {}
  for n = 0, 7 do
    local b, net = sl(J, n*256, (n+1)*256), {}
    for c = 0, 29 do
      local list = {}
      for x = u8(b, 0xD8+c), u8(b, 0xD9+c) - 1 do list[#list+1] = cities[u8(b, x) + 1] end
      net[cities[c+1]] = list
    end
    nets[n+1] = net
  end
  local cl = {}
  for i = 0, 29 do
    local lines, clues, p = decode_text(chunks[i+1].text, words), {}, 4
    for cat = 0, 11 do
      for _ = 1, u8(N, 0x2D74 + i*12 + cat) do
        clues[#clues+1] = { cat = cat, text = lines[p] }; p = p + 1
      end
    end
    local o = 0x2C0A + i*3
    local x = u8(N, o)*7 + u8(N, o+1)
    cl[i+1] = { name = cities[i+1], x_px = x, y = u8(N, o+2), dist_x = math.floor(x/2),
      description = { lines[1], lines[2], lines[3] }, clues = clues, loot = { loot[i*3+1], loot[i*3+2], loot[i*3+3] } }
  end
  local cats = { {"hobby",2,{3,0,3,0,0,3}}, {"hair",8,{1,1,1,1}}, {"feature",12,{0,3,3,0,3}},
                 {"auto",17,{3,3,0,3}}, {"food",21,{1,1}} }
  local trait, ln = {}, 8
  for _, c in ipairs(cats) do
    local m = {}
    for v, cnt in ipairs(c[3]) do
      local list = {}
      for k = 1, cnt do list[k] = W[ln + k] end
      m[t(c[2] + v - 1)] = list
      ln = ln + cnt
    end
    trait[c[1]] = m
  end
  local rows = {}
  for i = 0, 9 do
    local function r(k) return u8(N, 0x2CDB + i*6 + k) end
    rows[i+1] = { name = crooks[i+1], sex = t(r(0)), hobby = t(2+r(1)), hair = t(8+r(2)),
                  feature = t(12+r(3)), auto = t(17+r(4)), food = t(21+r(5)) }
  end
  local ui = {}
  for k, h in UIK:gmatch("([%a_]+):(%x+)") do ui[k] = UI[tonumber(h, 16) + 1]:gsub("\141", "\n") end
  return {
    note = "Generated on this device from your own disk images. In text, # = he/she, @ = his/her, ^ = him/her.",
    cities = cl, networks = nets, crooks = rows, trait_clues = trait,
    trait_order = {"hobby","hair","feature","auto","food"},
    ranks = cstrings(C, 0xA93, 6), days = cstrings(C, 0xAD5, 7),
    promotion_arrests = {1,5,12,20}, carmen_min_rank = 4, carmen_min_arrests = 29,
    no_info_lines = {W[1],W[2],W[3],W[4]}, hideout_decoys = {W[5],W[6],W[7],W[8]}, ui = ui }
end

local function world_lua(w)
  local out = {"-- generated on this device from your own disk images", "local W = {}"}
  for k, v in pairs(w) do
    if k == "cities" then
      out[#out+1] = "W.cities = {}"
      for i, c in ipairs(v) do out[#out+1] = "do local function f() return " .. lval(c) .. " end W.cities[" .. i .. "] = f() end" end
    else
      out[#out+1] = "do local function f() return " .. lval(v) .. " end W[" .. lval(k) .. "] = f() end"
    end
  end
  out[#out+1] = "return W"
  return table.concat(out, "\n") .. "\n"
end

-- pictures
local function row_addr(y) return (y%8)*1024 + (math.floor(y/8)%8)*128 + math.floor(y/64)*40 end

local function picture(data, ptr, step, y0, y1, c0, c1)
  local buf = {}
  for i = 0, 8191 do buf[i] = 0 end
  local esc = u8(data, ptr); ptr = ptr + 1
  local function pass(ys)
    local col, row = c0, ys
    local function put(v)
      buf[row_addr(row) + col] = v
      row = row + step
      if row <= y1 then return true end
      if col == c1 then return false end
      col, row = col + 1, ys
      return true
    end
    while true do
      local b = u8(data, ptr)
      if b ~= esc then
        ptr = ptr + 1
        if not put(b) then return end
      else
        local v, n = u8(data, ptr+1), u8(data, ptr+2)
        ptr = ptr + 3
        for _ = 1, n == 0 and 256 or n do
          if not put(v) then return end
        end
      end
    end
  end
  pass(y0)
  if step ~= 1 then pass(y0 + 1) end
  local out = {}
  for i = 0, 8191 do out[i+1] = string.char(buf[i]) end
  return table.concat(out)
end

local function font(d1)
  local d, out = d1("D"), {}
  for i = 0, 111 do
    local p = u8(d, i) + u8(d, 112+i)*256
    local w, rows = 0, {}
    if p ~= 0 then
      local o = p - 0xB900
      w = u8(d, o)
      local bpr = math.floor((w+6)/7)
      for r = 0, u8(d, o+1) - 1 do
        local v = 0
        for k = 0, bpr-1 do v = bor(v, lsh(u8(d, o+2+r*bpr+k), 7*k)) end
        rows[r+1] = v
      end
    end
    out[i+1] = {w, rows}
  end
  return out
end

fs.createDirectory("assets")
local function write(name, s) assert(fs.write(name, s)) end

return function(say)
  local d1, d2 = find_disks()
  assert(d1 and d2, "Could not find both disk images in the 'disks' folder.")
  say("1/4 reading text and tables")
  local chunks = city_chunks(d2)
  local w = world_lua(world(d1, chunks))
  say("2/4 pictures and font")
  write("font.lua", "return " .. lval(font(d1)) .. "\n")
  local N, O = d1("N"), d1("O")
  for i, o in pairs({[1]=0xA60, [2]=0, [3]=0x630, [4]=0x168}) do
    local function tab(a) return u8(N, a - 0x6000 + i) end
    write("assets/static" .. i .. ".hires",
      picture(O, o, tab(0x8B97), tab(0x8BA9), tab(0x8BAF), tab(0x8BB5), tab(0x8BBB)))
  end
  for i, c in ipairs(chunks) do
    write(string.format("assets/city%02d.hires", i-1), picture(c.pic, 1, u8(c.pic, 0), 38, 187, 1, 19))
  end
  say("3/4 sound (takes a little while)")
  local record = require("cpu6502")
  local lines = {"return {"}
  local function song(key, entry, a, y)
    lines[#lines+1] = "  [" .. key .. '] = "' .. table.concat(record(N, entry, a, y), ",") .. '",'
    say("3/4 sound " .. #lines - 1 .. "/13")
  end
  for i = 0, 11 do song(tostring(i), 0x8A07, i, 0) end
  song('"tick"', 0x769D, 3, 10)
  lines[#lines+1] = "}"
  write("songs.lua", table.concat(lines, "\n") .. "\n")
  say("4/4 finishing")
  write("world.lua", w)          -- last = done
end
