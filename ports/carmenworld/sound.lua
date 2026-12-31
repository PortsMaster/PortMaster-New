-- Apple II speaker sound: the game's own songs, recorded as speaker-toggle times (see songs.lua).
-- Song ids (from the game's call sites): 6 = arrest scene, 10 = right warrant, 11 = wrong warrant/thief gets away,
-- 0 = case solved fanfare, 5 = henchman message, 1/2/3/4/8/9 = other scenes (not used yet).
local M = {}
local RATE = 44100
local CLOCK = 1022727
local VOL = 0.22
local songs = require("songs")
-- songs["tick"]: the per-hour click (routine $769D with Y=10, A=3)
local bank = {}

local LISTS = {
  arrest  = { 6 },
  win     = { 10, 0 },
  lose    = { 11 },
  henchman = { 5 },
}

local function toggles(id)
  local t, acc = {}, 0
  for d in songs[id]:gmatch("%d+") do acc = acc + tonumber(d); t[#t + 1] = acc end
  return t
end

local HOUR = 247000   -- cycles between the game's per-hour clock ticks while time passes

local function build_pos(pos)
  local n = math.floor(pos[#pos] / CLOCK * RATE) + math.floor(RATE * 0.1)
  local sd = love.sound.newSoundData(n, RATE, 16, 1)
  local level, k = VOL, 1
  local nxt = math.floor(pos[1] / CLOCK * RATE)
  for i = 0, n - 1 do
    while nxt and i >= nxt do
      level = -level
      k = k + 1
      nxt = pos[k] and math.floor(pos[k] / CLOCK * RATE) or nil
    end
    sd:setSample(i, level)
  end
  return love.audio.newSource(sd, "static")
end

local function build(ids)
  local pos, off = {}, 0
  for _, id in ipairs(ids) do
    local t = toggles(id)
    for _, c in ipairs(t) do pos[#pos + 1] = off + c end
    off = off + t[#t] + CLOCK * 0.4       -- 0.4 s pause between songs
  end
  return build_pos(pos)
end

-- one click per elapsed hour, as in the original while the clock runs (flights)
local function build_hours(n)
  local t, pos = toggles("tick"), {}
  for h = 0, n - 1 do
    for _, c in ipairs(t) do pos[#pos + 1] = h * HOUR + c end
  end
  return build_pos(pos)
end

function M.hours_len(n) return n * HOUR / CLOCK end

function M.play(name, arg)
  if not (love.audio and love.sound) then return end
  if name == "stop" then love.audio.stop() return end
  if name == "setvol" then love.audio.setVolume(math.max(0, math.min(1, arg or 1))) return end
  local key, src = name, nil
  if name == "flight" then
    local n = math.max(1, math.min(24, math.floor(arg or 1)))
    key = "flight" .. n
    if not bank[key] then bank[key] = build_hours(n) end
  else
    local ids = LISTS[name]
    if not ids then return end
    if not bank[key] then bank[key] = build(ids) end
  end
  src = bank[key]
  src:stop()
  src:play()
end

return M
