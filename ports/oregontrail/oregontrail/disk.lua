-- DOS 3.3 .dsk reader (DOS-order 140K images). `data` is the raw file as a Lua string.
local Disk = {}
Disk.__index = Disk
function Disk.new(data)
  assert(#data == 143360, "not a 140K .dsk")
  local self = setmetatable({ d = data, cat = {}, names = {} }, Disk)
  local t, s = 17, 15
  local seen = {}
  while t ~= 0 and not seen[t * 100 + s] do
    seen[t * 100 + s] = true
    local b = self:sec(t, s)
    for i = 0, 6 do
      local o = 11 + i * 35                                   -- 0-based offset of the catalog entry
      local e0 = b:byte(o + 1)
      if e0 ~= 0 and e0 ~= 0xff then
        local chars = {}
        for k = 3, 32 do chars[#chars + 1] = string.char(b:byte(o + k + 1) % 128) end
        local name = (table.concat(chars):gsub("%s+$", ""))
        if not self.cat[name] then self.names[#self.names + 1] = name end
        self.cat[name] = { b:byte(o + 3) % 128, e0, b:byte(o + 2) }   -- {type, track, sector}
      end
    end
    t, s = b:byte(2), b:byte(3)
  end
  return self
end
function Disk:sec(t, s) local o = (t * 16 + s) * 256; return self.d:sub(o + 1, o + 256) end
function Disk:has(name) return self.cat[name] ~= nil end
local ZERO = string.rep("\0", 256)
function Disk:readraw(name)
  local ent = self.cat[name]
  local t, s = ent[2], ent[3]
  local parts, seen = {}, {}
  while t ~= 0 and not seen[t * 100 + s] do
    seen[t * 100 + s] = true
    local l = self:sec(t, s)
    for i = 0, 121 do
      local dt, ds = l:byte(12 + i * 2 + 1), l:byte(13 + i * 2 + 1)
      if dt == 0 and ds == 0 then parts[#parts + 1] = ZERO else parts[#parts + 1] = self:sec(dt, ds) end
    end
    t, s = l:byte(2), l:byte(3)
  end
  return table.concat(parts)
end
function Disk:read(name)
  local data = self:readraw(name)
  local ft = self.cat[name][1]
  if ft == 2 then local n = data:byte(1) + data:byte(2) * 256; return data:sub(3, 2 + n) end   -- Applesoft: raw program
  if ft == 4 then local n = data:byte(3) + data:byte(4) * 256; return data:sub(5, 4 + n) end   -- Binary: payload
  return data
end
function Disk:image_dos() return self.d:sub(1, 6 * 4096) end                                    -- tracks 0-5 runtime image
return Disk
