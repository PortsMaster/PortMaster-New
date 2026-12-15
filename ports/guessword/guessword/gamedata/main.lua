-- Guess Word, LÖVE edition (port of the MonoGame GuessWordGame).
local Assets = require("src.assets")
local Atlas = require("src.gfx.atlas")
local Input = require("src.input")
local Save = require("src.save")

-- The game is drawn at a fixed design resolution, then scaled with letterboxing.
local game = {
    width = 640,
    height = 480,
    state = nil,
    canvas = nil,
    scale = 1, offsetX = 0, offsetY = 0,
}

function game:switch(state)
    self.state = state
    Input.clear()
    state:load()
end

local function updateScale()
    local ww, wh = love.graphics.getDimensions()
    game.scale = math.min(ww / game.width, wh / game.height)
    game.offsetX = math.floor((ww - game.width * game.scale) / 2)
    game.offsetY = math.floor((wh - game.height * game.scale) / 2)
end

-- Window pixels -> design-resolution coordinates (ConvertToRenderScreen).
local function toGame(x, y)
    return (x - game.offsetX) / game.scale, (y - game.offsetY) / game.scale
end

local smoke
-- PortMaster (muOS etc.) runs on Linux without a desktop: no focus, no mouse cursor.
local handheld = false

function love.load(args)
    love.graphics.setDefaultFilter("nearest", "nearest")
    handheld = love.system.getOS() == "Linux" and os.getenv("PM_HANDHELD") == "1"
    if handheld then love.mouse.setVisible(false) end
    Assets.load()
    Atlas.load()

    for _, a in ipairs(args or {}) do
        if a == "--smoke" then smoke = require("tools.smoke") end
    end
    if smoke then
        smoke.setup(game, function(cmd) game.state:input(cmd) end)
    else
        Save.load()
    end

    game.canvas = love.graphics.newCanvas(game.width, game.height)
    updateScale()
    game:switch(require("src.states.splash")(game))
end

function love.resize()
    updateScale()
end

function love.update(dt)
    if smoke then smoke.update() end
    if not smoke and not handheld and not love.window.hasFocus() then
        Input.clear()
        return
    end
    Input.update(dt)
    -- Commands queued before a state switch are not handed to the new state.
    local state = game.state
    Input.flush(function(cmd)
        if game.state == state then state:input(cmd) end
    end)
    game.state:update(dt)
end

function love.draw()
    love.graphics.setCanvas(game.canvas)
    love.graphics.setColor(1, 1, 1, 1)
    game.state:draw()
    love.graphics.setCanvas()

    love.graphics.clear(0, 0, 0, 1)
    love.graphics.setColor(1, 1, 1, 1)
    love.graphics.draw(game.canvas, game.offsetX, game.offsetY, 0, game.scale, game.scale)
end

function love.keypressed(key)
    Input.keypressed(key)
end

function love.gamepadpressed(joystick, button)
    Input.gamepadpressed(joystick, button)
end

function love.mousemoved(x, y)
    Input.mousemoved(toGame(x, y))
end

function love.mousepressed(x, y, button)
    local gx, gy = toGame(x, y)
    Input.mousepressed(gx, gy, button)
end
