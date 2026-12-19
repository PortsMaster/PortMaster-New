-- Port of UI/Controls: Panel, PanelLabel, TextObject, HeaderObject, ColoredRect.
local Class = require("src.lib.class")
local Element = require("src.ui.element")
local Assets = require("src.assets")

local M = {}

-- Panel: a sprite stretched over the element, tinted gray by default.
local Panel = Class(Element)
M.Panel = Panel

function Panel:init(sprite, w, h)
    Element.init(self, w, h)
    self.sprite = sprite
    self.color = Assets.colors.gray65
end

function Panel:draw()
    self.sprite:draw(self.x, self.y, self.w, self.h, self.color)
end

-- PanelLabel: sprite background with centered black text.
local PanelLabel = Class(Element)
M.PanelLabel = PanelLabel

function PanelLabel:init(sprite, font, w, h)
    Element.init(self, w, h)
    self.sprite = sprite
    self.font = font
    self.text = ""
    self.bgColor = Assets.colors.white
    self.fontColor = Assets.colors.black
end

function PanelLabel:draw()
    self.sprite:draw(self.x, self.y, self.w, self.h, self.bgColor)
    local tw, th = Assets.measure(self.font, self.text)
    love.graphics.setColor(self.fontColor)
    love.graphics.setFont(self.font)
    love.graphics.print(self.text, math.floor(self.x + (self.w - tw) / 2), math.floor(self.y + (self.h - th) / 2))
end

-- TextObject: plain white text; its size follows the text.
local Text = Class(Element)
M.Text = Text

function Text:init(font)
    Element.init(self, 1, 1)
    self.font = font
    self.text = ""
    self.color = Assets.colors.white
end

function Text:setText(text) self.text = text end
function Text:getWidth() return (Assets.measure(self.font, self.text)) end
function Text:getHeight() return select(2, Assets.measure(self.font, self.text)) end
-- Text never takes mouse hits (its C# bounding box was 1x1).
function Text:contains() return false end

function Text:draw()
    love.graphics.setColor(self.color)
    love.graphics.setFont(self.font)
    love.graphics.print(self.text, self.x, self.y)
end

-- HeaderObject: text on a nine-slice plate that grows around it.
local Header = Class(Text)
M.Header = Header

local HEADER_PAD = 20

function Header:init(sprite, font)
    Text.init(self, font)
    self.sprite = sprite
    self.color = Assets.colors.header
end

function Header:draw()
    local s = self.sprite
    local tw, th = Assets.measure(self.font, self.text)
    self.sprite:draw(
        math.floor(self.x - s.left - HEADER_PAD),
        math.floor(self.y - s.top - HEADER_PAD),
        tw + s.left + s.right + HEADER_PAD * 2,
        th + s.top + s.bottom + HEADER_PAD * 2,
        Assets.colors.white)
    Text.draw(self)
end

-- ColoredRect: a filled rectangle that also draws its children; hidden when disabled.
local ColoredRect = Class(Element)
M.ColoredRect = ColoredRect

function ColoredRect:init(color, w, h)
    Element.init(self, w, h)
    self.color = color
end

function ColoredRect:draw()
    if not self.enabled then return end
    love.graphics.setColor(self.color)
    love.graphics.rectangle("fill", self.x, self.y, self.w, self.h)
    Element.draw(self)
end

return M
