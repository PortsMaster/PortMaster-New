-- Port of InputManager + UIMapper: turns keyboard, gamepad and mouse into UI commands.
-- Commands: "up", "down", "left", "right", "accept", "back",
--           { type = "mousemove", x, y }, { type = "mousepress", x, y }
local Input = {}

local REPEAT_DELAY = 0.4      -- AssName.InputRepeatDelay
local REPEAT_INTERVAL = 0.1   -- AssName.InputRepeatInterval
local STICK_DEAD_ZONE = 0.1   -- AssName.StickDeadZone

local queue = {}
local held = {}   -- source id -> { time, first }

local function push(cmd) queue[#queue + 1] = cmd end

-- Directional inputs repeat while held: first after REPEAT_DELAY, then every REPEAT_INTERVAL.
local function repeatPress(id, down, dt, cmd)
    if not down then
        held[id] = nil
        return
    end
    local h = held[id]
    if not h then
        held[id] = { time = 0, first = true }
        push(cmd)
        return
    end
    h.time = h.time + dt
    if (h.first and h.time > REPEAT_DELAY) or (not h.first and h.time > REPEAT_INTERVAL) then
        h.time, h.first = 0, false
        push(cmd)
    end
end

local directions = {
    up = { key = "up", button = "dpup", axis = "lefty", sign = -1 },
    down = { key = "down", button = "dpdown", axis = "lefty", sign = 1 },
    left = { key = "left", button = "dpleft", axis = "leftx", sign = -1 },
    right = { key = "right", button = "dpright", axis = "leftx", sign = 1 },
}

local function stickDir(js, axis, sign)
    local x, y = js:getGamepadAxis("leftx"), js:getGamepadAxis("lefty")
    if math.sqrt(x * x + y * y) <= STICK_DEAD_ZONE then return false end
    -- Digital stick: the dominant axis wins.
    local v = js:getGamepadAxis(axis)
    local other = axis == "leftx" and y or x
    return math.abs(v) >= math.abs(other) and v * sign > 0.5
end

function Input.update(dt)
    for cmd, d in pairs(directions) do
        repeatPress("key:" .. cmd, love.keyboard.isDown(d.key), dt, cmd)
        for _, js in ipairs(love.joystick.getJoysticks()) do
            if js:isGamepad() then
                local id = js:getID()
                repeatPress("pad" .. id .. ":" .. cmd, js:isGamepadDown(d.button), dt, cmd)
                repeatPress("stick" .. id .. ":" .. cmd, stickDir(js, d.axis, d.sign), dt, cmd)
            end
        end
    end
end

function Input.keypressed(key)
    if key == "return" or key == "kpenter" then push("accept")
    elseif key == "escape" then push("back") end
end

function Input.gamepadpressed(_, button)
    if button == "a" or button == "start" then push("accept")
    elseif button == "b" or button == "back" then push("back") end
end

function Input.mousemoved(x, y)
    push({ type = "mousemove", x = x, y = y })
end

function Input.mousepressed(x, y, button)
    if button == 1 then
        push({ type = "mousepress", x = x, y = y })
        push({ type = "mousemove", x = x, y = y })
    end
end

-- Hands every queued command to fn, then clears the queue.
function Input.flush(fn)
    local cmds = queue
    queue = {}
    for _, cmd in ipairs(cmds) do fn(cmd) end
end

function Input.clear()
    queue = {}
end

return Input
