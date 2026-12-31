-- Port of carmen_engine.py. City / crook / spot ids are 0-based like the Python; Lua arrays are 1-based,
-- so world.cities[id + 1], world.crooks[id + 1].
local E = {}
E.SPOTS = { "Hotel", "Library", "Sport Club" }

local function randrange(n) return math.random(0, n - 1) end
local function choice(t) return t[math.random(#t)] end
local function lstrip_nl(s) return (s:gsub("^\n+", "")) end
local function strip_nl(s) return (s:gsub("^\n+", ""):gsub("\n+$", "")) end
local function contains(t, v) for _, x in ipairs(t) do if x == v then return true end end return false end
local function index_of(t, v) for i, x in ipairs(t) do if x == v then return i - 1 end end return nil end

local Game = {}
Game.__index = Game
E.Game = Game

function E.new(world, name, rank, arrests)
  local g = setmetatable({}, Game)
  g.w = world
  g.name = name or "Detective"
  g.rank = rank or 0
  g.arrests = arrests or 0
  g.names = {}
  for i, c in ipairs(world.cities) do g.names[i - 1] = c.name end
  g.last_crook = -1
  g.over = nil
  return g
end

function Game:city_id(name)
  for i = 0, 29 do if self.names[i] == name then return i end end
  error("unknown city " .. tostring(name))
end

function Game:crook_data(id) return self.w.crooks[id + 1] end
function Game:city_data(id) return self.w.cities[id + 1] end

function Game:sub(text)
  local male = self:crook_data(self.crook).sex == "Male"
  text = text:gsub("#", male and "he" or "she")
  text = text:gsub("@", male and "his" or "her")
  text = text:gsub("%^", male and "him" or "her")
  return text
end

function Game:he()
  return self:crook_data(self.crook).sex == "Male" and "He " or "She "
end

-- case: optional table {crook=name|id, network=0..7, trail={names}, day=, hour=, loot_index=0..2, loot=}
function Game:new_case(case)
  case = case or {}
  local w = self.w
  self.over = nil
  if case.crook ~= nil then
    if type(case.crook) == "number" then self.crook = case.crook
    else
      for i, c in ipairs(w.crooks) do if c.name == case.crook then self.crook = i - 1 end end
    end
  elseif self.rank >= w.carmen_min_rank and self.arrests >= w.carmen_min_arrests then
    self.crook = 0
  else
    local c
    repeat c = randrange(10) until c ~= 0 and c ~= self.last_crook
    self.crook = c
  end
  self.last_crook = self.crook
  self.network = case.network or randrange(8)
  local net = {}
  for k, v in pairs(w.networks[self.network + 1]) do
    local list = {}
    for _, n in ipairs(v) do list[#list + 1] = self:city_id(n) end
    net[self:city_id(k)] = list
  end
  self.net = net
  local length = self.rank + 4
  if case.trail then
    self.trail = {}
    for i, c in ipairs(case.trail) do self.trail[i] = self:city_id(c) end
  else
    local trail
    while true do
      local hide = randrange(30)
      trail = { hide }
      local cur, ok = hide, true
      for _ = 1, length - 1 do
        local cands = {}
        for _, n in ipairs(net[cur]) do if not contains(trail, n) then cands[#cands + 1] = n end end
        if #cands == 0 then ok = false break end
        cur = choice(cands)
        trail[#trail + 1] = cur
      end
      if ok then break end
    end
    self.trail = {}                                  -- reverse: trail[1] = start, trail[#trail] = hideout
    for i = #trail, 1, -1 do self.trail[#self.trail + 1] = trail[i] end
  end
  self.hideout = self.trail[#self.trail]
  self.city = self.trail[1]
  self.ptr = 2                                       -- Python ptr 1 (0-based index) -> Lua index 2
  local loot_i = case.loot_index or randrange(3)
  self.loot = case.loot or self:city_data(self.city).loot[loot_i + 1]
  self.day = case.day or randrange(7)
  self.hour = case.hour or (randrange(10) + 8)
  self.deadline = { (self.day - 1) % 7, self.hour }
  self.warrant = nil
  self.fresh = false
  self.entered = {}
  self:arrive_setup()
  return self:briefing()
end

function Game:deadline_text()
  local d, h = self.deadline[1], self.deadline[2]
  return string.format("%s %d %s", self.w.days[d + 1], (h - 1) % 12 + 1, h < 12 and "am" or "pm")
end

function Game:clock_text()
  local h = self.hour
  return string.format("%s %d %s", self.w.days[self.day + 1], (h - 1) % 12 + 1, h < 12 and "am" or "pm")
end

function Game:briefing()
  local u, c = self.w.ui, self:crook_data(self.crook)
  local sexline = (c.sex == "Male") and u.male_report or u.female_report
  local track = lstrip_nl(u.track):gsub("  ", "\n")
  return strip_nl(u.flash) .. self.names[self.city] .. "\n\n" .. lstrip_nl(u.identified) .. self.loot .. ".\n\n"
    .. lstrip_nl(sexline) .. " suspect reported at the scene.\n\n"
    .. track .. self.names[self.city] .. " to " .. self.names[self.hideout] .. " hideout and arrest "
    .. ((c.sex == "Male") and "him" or "her") .. ".\n\n"
    .. u.apprehend_by .. self:deadline_text() .. "."
end

-- ---------- clock ----------
-- returns the "lost" text if the deadline passed, else nil
function Game:_tick1()
  if self.over then return nil end
  self.hour = self.hour + 1
  if self.day == self.deadline[1] and self.hour == self.deadline[2] then
    self.over = "lost"
    return self:lose_text()
  end
  if self.hour == 24 then
    self.hour = 0
    self.day = (self.day + 1) % 7
  end
  if self.hour == 22 then
    while self.hour ~= 7 do
      local lost = self:_tick1()
      if lost then return lost end
    end
  end
  return nil
end

function Game:tick(n)
  for _ = 1, n do
    local lost = self:_tick1()
    if lost then return lost end
  end
  return nil
end

function Game:lose_text()
  local u = self.w.ui
  return u.bad_news .. self:crook_data(self.crook).name .. u.slipped .. u.gotaway
end

-- ---------- arrival ----------
function Game:arrive_setup()
  self.spot_trait = {}                               -- keys 0..2
  self.visits = 0
  self.dest_lines = {}
  self.at_hideout = (self.ptr <= #self.trail and self.trail[self.ptr] == self.hideout and self.city == self.hideout)
  self.thief_spot = nil
  if self.at_hideout then
    self.thief_spot = randrange(3)
    return
  end
  local c = self:crook_data(self.crook)
  local order = self.w.trait_order
  for s = 2, 0, -1 do
    if randrange(2) == 1 then
      for _ = 1, 100 do
        local k = randrange(5)
        local lines = self.w.trait_clues[order[k + 1]][c[order[k + 1]]]
        if lines and #lines > 0 then
          self.spot_trait[s] = choice(lines)
          break
        end
      end
    end
  end
  if self.ptr <= #self.trail then
    local clues = self:city_data(self.trail[self.ptr]).clues
    local used = {}
    for s = 0, 2 do
      for _ = 1, 200 do
        local pick = clues[randrange(#clues) + 1]
        if not used[pick.cat] then
          used[pick.cat] = true
          self.dest_lines[s] = pick.text
          break
        end
      end
    end
  end
end

function Game:description() return choice(self:city_data(self.city).description) end

-- ---------- actions ----------
function Game:connections()
  local out = {}
  for i, n in ipairs(self.net[self.city]) do out[i] = self.names[n] end
  return out
end

function Game:flight_hours(dest)
  local a, b = self:city_data(self.city), self:city_data(dest)
  return math.floor(math.max(math.abs(a.dist_x - b.dist_x), math.abs(a.y - b.y)) / 4) + 1
end

-- returns { lost = bool, text = string }
function Game:fly(dest_name)
  local dest = self:city_id(dest_name)
  if not contains(self.net[self.city], dest) then error("no flight to " .. dest_name) end
  local lost = self:tick(self:flight_hours(dest))
  if lost then return { lost = true, text = lost } end
  self.fresh = false
  if self.ptr <= #self.trail and dest == self.trail[self.ptr] and dest ~= self.hideout then
    self.ptr = self.ptr + 1
    self.fresh = true
  end
  self.city = dest
  self:arrive_setup()
  return { lost = false, text = self:description() }
end

function Game:on_trail() return self.city == self.trail[self.ptr - 1] end

-- spot 0..2 -> { text, done = nil|"won"|"lost", lost }
function Game:investigate(spot)
  local w = self.w
  local out = { text = "", done = nil, lost = false }
  if self.at_hideout then
    if spot == self.thief_spot and self.visits > 0 then
      local a = self:arrest()
      return a
    end
    if spot == self.thief_spot then
      local others = {}
      for s = 0, 2 do if s ~= spot then others[#others + 1] = s end end
      self.thief_spot = choice(others)
    end
    out.text = choice(w.hideout_decoys)
    out.sfx = "henchman"                -- original plays song 5 after the henchman flavour scene
  elseif not self:on_trail() then
    out.text = choice(w.no_info_lines)
  else
    if self.fresh and self.ptr ~= 2 then self.fresh = false end
    local t = self:he() .. self:sub(self.dest_lines[spot]) .. "."
    if self.spot_trait[spot] then t = t .. "  " .. self:he() .. self:sub(self.spot_trait[spot]) .. "." end
    out.text = out.text .. t
  end
  self.visits = self.visits + 1
  local lost = self:tick(math.min(self.visits, 3))
  if lost then
    out.lost = true
    out.done = "lost"
    out.text = out.text .. "\n" .. lost
  end
  return out
end

-- ---------- Interpol computer ----------
-- traits: table sex/hobby/hair/feature/auto/food -> word (missing = any). Returns list of names.
function Game:compute(traits)
  self.entered = traits
  local res = {}
  for i, c in ipairs(self.w.crooks) do
    local ok = true
    for k, v in pairs(traits) do if c[k] ~= v then ok = false break end end
    if ok then res[#res + 1] = i - 1 end
  end
  if #res == 1 then self.warrant = res[1] end
  local names = {}
  for i, id in ipairs(res) do names[i] = self:crook_data(id).name end
  return names
end

-- ---------- capture ----------
function Game:arrest()
  local u, w = self.w.ui, self.w
  local c = self:crook_data(self.crook)
  local city = self.names[self.hideout]
  if self.warrant == self.crook then
    self.over = "won"
    local t = u.attention .. self.name .. ".\n" .. u.thanks .. city .. u.apprehended .. c.name .. ".\n"
      .. self:he() .. "had the loot, " .. self.loot .. u.returned_to .. city .. ".\n" .. u.thank_you
    if self.crook == 0 then
      self.rank = self.rank + 1
      self.arrests = self.arrests + 1
      return { text = u.bravo .. u.retired, done = "won", promoted = true, retired = true }
    end
    self.arrests = self.arrests + 1
    local promo = false
    local thr = w.promotion_arrests
    if self.rank < #thr and self.arrests >= thr[self.rank + 1] then
      self.rank = self.rank + 1
      promo = true
      t = t .. u.promoted .. w.ranks[self.rank + 1]
    else
      if self.rank < #thr then
        t = t .. string.format("\n%d more case(s)%s", thr[self.rank + 1] - self.arrests, u.until_promo)
      end
      t = t .. u.noted
    end
    return { text = t, done = "won", promoted = promo, retired = false }
  end
  self.over = "lost"
  local t
  if self.warrant == nil then
    t = u.interpol_here .. u.caught_up .. c.name .. u.no_warrant .. u.gotaway
  else
    t = u.interpol_here .. u.trailed .. c.name .. u.correctly .. u.wrong_warrant
      .. self:crook_data(self.warrant).name .. "." .. u.false_arrest
  end
  return { text = t, done = "lost", promoted = false, retired = false }
end

return E
