-- Starts the game once its data exists. The data (pictures, text, font, songs) is built on this device from the
-- player's own disk images by convert.lua on first run; this screen shows its progress.
local function ready()
  return love.filesystem.getInfo("world.lua") and love.filesystem.getInfo("font.lua")
    and love.filesystem.getInfo("songs.lua") and love.filesystem.getInfo("assets/static1.hires")
end

if ready() then
  require("game")                      -- defines love.load / update / draw ...
  return
end

local lines, failed, job = {}, nil, nil

function love.load()
  love.graphics.setBackgroundColor(0, 0, 0)
  love.mouse.setVisible(false)
  job = coroutine.create(function()
    require("convert")(function(msg) lines[#lines + 1] = msg; coroutine.yield() end)
  end)
end

local drawn = false
function love.update()
  if failed or not job or not drawn then return end
  drawn = false
  local ok, err = coroutine.resume(job)
  if not ok then failed = tostring(err); print(failed)
  elseif coroutine.status(job) == "dead" then
    job = nil
    require("game")                    -- replaces love.load / update / draw
    love.load()
  end
end

function love.draw()
  drawn = true
  local w, h = love.graphics.getDimensions()
  love.graphics.setColor(1, 1, 1)
  local s = math.max(1, math.floor(w / 480))
  love.graphics.push(); love.graphics.scale(s, s)
  local y = 12
  local function say(str) love.graphics.printf(str, 12, y, w / s - 24); y = y + 16 * (1 + math.floor(#str / 55)) end
  if failed then
    say("Could not build the game data:")
    say(failed)
    say("")
    say("Put your own disk images (the game disk and the data disk, .dsk) into the 'disks' folder next to this game, then start again. Press any button to quit.")
  else
    say("Building the game data from your disk images (first start only)...")
    say("")
    for i = math.max(1, #lines - 6), #lines do say(lines[i]) end
  end
  love.graphics.pop()
end

local function quit_if_failed() if failed then love.event.quit() end end
function love.keypressed() quit_if_failed() end
function love.joystickpressed() quit_if_failed() end
