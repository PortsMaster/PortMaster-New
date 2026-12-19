local Class = require("src.lib.class")
local Element = require("src.ui.element")
local Assets = require("src.assets")

-- Port of UI/Controls/Button: sprite button with keyboard/gamepad neighbours.
local Button = Class(Element)

function Button:init(bgSprite, selSprite, font, w, h)
    Element.init(self, w, h)
    self.isButton = true
    self.bgSprite = bgSprite
    self.selSprite = selSprite
    self.font = font
    self.text = nil
    self.textX, self.textY = 0, 0
    self.selected = false
    self.links = {}   -- up/down/left/right -> Button
    self.onClick = nil
end

function Button:setText(text)
    self.text = text
    local tw, th = Assets.measure(self.font, text)
    self.textX = math.floor((self.w - tw) / 2)
    self.textY = math.floor((self.h - th) / 2)
end

function Button:setLink(dir, button)
    self.links[dir] = button
end

-- Next enabled button in a direction, following the chain like the C# getters.
function Button:neighbour(dir)
    if not self.links[dir] then return self end
    local button = self
    for _ = 1, 100 do
        button = button.links[dir]
        if not button then return self end
        if button.enabled then return button end
    end
    return self
end

function Button:click()
    if self.onClick then self.onClick(self) end
end

function Button:select() self.selected = true end
function Button:unselect() self.selected = false end

function Button:draw()
    local color = Assets.colors.gray65
    local fontColor = Assets.colors.fontUnselected
    local oy = 0
    if self.selected then
        color = Assets.colors.white
        fontColor = Assets.colors.fontSelected
        oy = -3
    end

    local sprite = (self.selected and self.selSprite) or self.bgSprite
    sprite:draw(self.x, self.y + oy, self.w, self.h, color)

    if self.font and self.text and #self.text > 0 then
        love.graphics.setColor(fontColor)
        love.graphics.setFont(self.font)
        love.graphics.print(self.text, self.x + self.textX, self.y + oy + self.textY)
    end
end

return Button
