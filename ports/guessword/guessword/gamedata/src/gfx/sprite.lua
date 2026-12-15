local Class = require("src.lib.class")

-- A region of a texture, stretched into the target rectangle.
local Sprite = Class()

function Sprite:init(image, x, y, w, h)
    self.image = image
    self.w, self.h = w, h
    self.quad = love.graphics.newQuad(x, y, w, h, image:getDimensions())
end

-- color is {r, g, b, a}; nil means white.
function Sprite:draw(tx, ty, tw, th, color)
    love.graphics.setColor(color or { 1, 1, 1, 1 })
    love.graphics.draw(self.image, self.quad, tx, ty, 0, tw / self.w, th / self.h)
end

-- Nine-slice sprite. `center` is relative to the frame's top-left corner,
-- so the same values work for a standalone image and for an atlas frame.
local NineSlice = Class(Sprite)

function NineSlice:init(image, x, y, w, h, center)
    Sprite.init(self, image, x, y, w, h)

    self.left = center.x
    self.top = center.y
    self.right = w - center.x - center.w
    self.bottom = h - center.y - center.h

    local cw, ch = center.w, center.h
    local xs = { x, x + self.left, x + self.left + cw }
    local ys = { y, y + self.top, y + self.top + ch }
    local ws = { self.left, cw, self.right }
    local hs = { self.top, ch, self.bottom }

    local iw, ih = image:getDimensions()
    self.slices = {}
    for row = 1, 3 do
        for col = 1, 3 do
            self.slices[#self.slices + 1] = {
                quad = love.graphics.newQuad(xs[col], ys[row], ws[col], hs[row], iw, ih),
                col = col, row = row, w = ws[col], h = hs[row],
            }
        end
    end
end

function NineSlice:draw(tx, ty, tw, th, color)
    love.graphics.setColor(color or { 1, 1, 1, 1 })

    local cw = tw - self.left - self.right
    local ch = th - self.top - self.bottom
    local txs = { tx, tx + self.left, tx + self.left + cw }
    local tys = { ty, ty + self.top, ty + self.top + ch }
    local tws = { self.left, cw, self.right }
    local ths = { self.top, ch, self.bottom }

    for _, s in ipairs(self.slices) do
        if s.w > 0 and s.h > 0 then
            local dw, dh = tws[s.col], ths[s.row]
            love.graphics.draw(self.image, s.quad, txs[s.col], tys[s.row], 0, dw / s.w, dh / s.h)
        end
    end
end

return { Sprite = Sprite, NineSlice = NineSlice }
