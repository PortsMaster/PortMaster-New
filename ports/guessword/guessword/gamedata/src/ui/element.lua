local Class = require("src.lib.class")

-- Port of BaseUIElement. Children hold absolute positions; moving a parent moves them.
local Element = Class()

function Element:init(w, h)
    self.x, self.y = 0, 0
    self.w, self.h = w or 1, h or 1
    self.enabled = true
    self.children = {}
    self.isButton = false
    -- Event handler: function(sender, event), event is "click", "up", "down", "left", "right".
    self.onEvent = nil
end

function Element:getWidth() return self.w end
function Element:getHeight() return self.h end

function Element:setPosition(x, y)
    local dx, dy = x - self.x, y - self.y
    self.x, self.y = x, y
    for _, child in ipairs(self.children) do
        child:setPosition(child.x + dx, child.y + dy)
    end
end

function Element:addChild(child)
    child.parent = self
    child:setPosition(child.x + self.x, child.y + self.y)
    self.children[#self.children + 1] = child
end

function Element:addChildren(list)
    for _, child in ipairs(list) do self:addChild(child) end
end

function Element:sendEvent(event)
    if self.onEvent then self.onEvent(self, event) end
end

function Element:firstButton()
    for _, child in ipairs(self.children) do
        if child.isButton and child.enabled then return child end
    end
    return nil
end

function Element:contains(px, py)
    return px >= self.x and px < self.x + self:getWidth()
       and py >= self.y and py < self.y + self:getHeight()
end

-- Topmost enabled element under the point; self when no child is hit.
function Element:elementAt(px, py)
    if #self.children == 0 then return self end
    for i = #self.children, 1, -1 do
        local child = self.children[i]
        if child.enabled and child:contains(px, py) then
            return child:elementAt(px, py)
        end
    end
    return self
end

function Element:select() end
function Element:unselect() end

function Element:draw()
    for _, child in ipairs(self.children) do
        if child.enabled then child:draw() end
    end
end

return Element
