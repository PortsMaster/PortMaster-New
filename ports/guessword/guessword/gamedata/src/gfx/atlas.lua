-- Single source of UI sprites (port of TextureAtlasManager).
-- Frames come from assets/images/atlas.json (free-tex-packer output).
local json = require("src.lib.json")
local sprites = require("src.gfx.sprite")

local Atlas = {}

local IMAGE = "assets/images/atlas.png"
local DATA = "assets/images/atlas.json"

-- Nine-slice centers, relative to each frame's top-left corner.
local centers = {
    bg_panel         = { x = 10, y = 10, w = 44, h = 44 },
    button_bg        = { x = 10, y = 10, w = 44, h = 44 },
    button_sel       = { x = 29, y = 29, w = 6,  h = 5 },
    panel_white      = { x = 8,  y = 8,  w = 16, h = 16 },
    rich_panel_white = { x = 33, y = 0,  w = 64, h = 96 },
}

local image
local frames = {}

-- The MonoGame content pipeline keyed out magenta (255,0,255); do the same here.
local function loadImage(path)
    local data = love.image.newImageData(path)
    data:mapPixel(function(_, _, r, g, b, a)
        if r == 1 and g == 0 and b == 1 then return 0, 0, 0, 0 end
        return r, g, b, a
    end)
    local img = love.graphics.newImage(data)
    img:setFilter("nearest", "nearest")
    return img
end

function Atlas.load()
    image = loadImage(IMAGE)
    local data = json.decode(love.filesystem.read(DATA))
    for name, f in pairs(data.frames) do
        frames[name] = { x = f.frame.x, y = f.frame.y, w = f.frame.w, h = f.frame.h }
    end
end

function Atlas.frame(name)
    return assert(frames[name], "atlas: no frame " .. tostring(name))
end

function Atlas.sprite(name)
    local f = Atlas.frame(name)
    return sprites.Sprite(image, f.x, f.y, f.w, f.h)
end

function Atlas.nineSlice(name, center)
    local f = Atlas.frame(name)
    return sprites.NineSlice(image, f.x, f.y, f.w, f.h, center or centers[name])
end

-- Named sprites, as in TextureAtlasManager.
function Atlas.bgPanel()    return Atlas.nineSlice("bg_panel") end
function Atlas.btnDef()     return Atlas.nineSlice("button_bg") end
function Atlas.btnSel()     return Atlas.nineSlice("button_sel") end
function Atlas.panel()      return Atlas.nineSlice("panel_white") end
function Atlas.richPanel()  return Atlas.nineSlice("rich_panel_white") end
function Atlas.logo()       return Atlas.sprite("banner") end
function Atlas.btnPlay()    return Atlas.sprite("btn_play") end
function Atlas.btnPlaySel() return Atlas.sprite("btn_play_sel") end
function Atlas.btnHome()    return Atlas.sprite("btn_home") end
function Atlas.btnHomeSel() return Atlas.sprite("btn_home_sel") end

return Atlas
