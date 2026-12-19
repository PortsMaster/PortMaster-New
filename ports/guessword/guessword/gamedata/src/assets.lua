-- Fonts and colors (port of AssName / DefStyle).
local Assets = {}

-- MonoGame SpriteFont sizes are points at 96 DPI; LÖVE sizes are pixels.
local function pt(size) return math.floor(size * 96 / 72 + 0.5) end

local FONT = "assets/fonts/LiberationSans-Regular.ttf"

local function hex(s)
    return { tonumber(s:sub(2, 3), 16) / 255, tonumber(s:sub(4, 5), 16) / 255, tonumber(s:sub(6, 7), 16) / 255, 1 }
end

Assets.colors = {
    white = { 1, 1, 1, 1 },
    black = { 0, 0, 0, 1 },
    gray65 = { 0.65, 0.65, 0.65, 1 },                         -- AssName.Color65
    header = { 45 / 255, 35 / 255, 11 / 255, 1 },             -- AssName.HeaderColor
    menuBg = hex("#120E04"),                                   -- DefStyle.BgColor
    fontSelected = { 250 / 255, 250 / 255, 210 / 255, 1 },     -- LightGoldenrodYellow
    fontUnselected = { 0.9, 0.9, 0.9, 1 },
    overlay = { 0, 0, 0, 0.4 },                                -- EndScreen backdrop
    debug = { 0, 0.5, 0, 1 },
}

function Assets.load()
    Assets.fonts = {
        menu = love.graphics.newFont(FONT, pt(18)),    -- fonts/menuFont
        letters = love.graphics.newFont(FONT, pt(32)), -- fonts/letters
        debug = love.graphics.newFont(FONT, pt(8)),    -- fonts/dbgFont
    }
end

-- Width of the widest line and total height, like SpriteFont.MeasureString.
function Assets.measure(font, text)
    local w, lines = 0, 0
    for line in (text .. "\n"):gmatch("(.-)\n") do
        w = math.max(w, font:getWidth(line))
        lines = lines + 1
    end
    return w, lines * font:getHeight()
end

return Assets
