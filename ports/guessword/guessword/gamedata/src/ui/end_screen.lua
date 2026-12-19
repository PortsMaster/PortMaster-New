local Class = require("src.lib.class")
local Assets = require("src.assets")
local I18n = require("src.i18n")
local Atlas = require("src.gfx.atlas")
local controls = require("src.ui.controls")

local WORD_SMALL_SPACING = 30

-- Port of UI/EndScreen: dark overlay with header, result lines and buttons.
local EndScreen = Class(controls.ColoredRect)

function EndScreen:init(headerText, buttons, w, h)
    controls.ColoredRect.init(self, Assets.colors.overlay, w, h)
    local fonts = Assets.fonts

    -- Buttons loop around in both directions.
    if #buttons > 1 then
        local first, last = buttons[1], buttons[#buttons]
        first:setLink("left", last); first:setLink("up", last)
        last:setLink("right", first); last:setLink("down", first)
        for i = 1, #buttons - 1 do
            buttons[i]:setLink("right", buttons[i + 1]); buttons[i]:setLink("down", buttons[i + 1])
            buttons[i + 1]:setLink("left", buttons[i]); buttons[i + 1]:setLink("up", buttons[i])
        end
    end

    local header = controls.Header(Atlas.richPanel(), fonts.letters)
    header:setText(headerText)

    local offsetY = 100
    local offsetX = math.floor(w / 2) + 40

    header:setPosition((w - header:getWidth()) / 2, offsetY)
    offsetY = offsetY + header:getHeight() + 30

    local bgPanel = controls.Panel(Atlas.bgPanel(), w, 270)
    bgPanel:setPosition(0, math.floor(header.y + header:getHeight() / 2))

    -- Lines end where the "{0}" of their template ends, so values line up.
    local function line(key, y)
        local t = controls.Text(fonts.menu)
        t.key = key
        t:setText(I18n.t(key))
        t:setPosition(offsetX - t:getWidth(), y)
        return t
    end

    self.wordText = line("word", offsetY)
    offsetY = offsetY + WORD_SMALL_SPACING + 10

    local space = 10
    local rowWidth = -space
    for _, b in ipairs(buttons) do rowWidth = rowWidth + b.w + space end
    local startX = math.floor((w - rowWidth) / 2)
    for i, b in ipairs(buttons) do
        b:setPosition(startX + (i - 1) * (b.w + space), offsetY)
    end
    offsetY = offsetY + space + buttons[1].h

    self.scoreText = line("score", offsetY)
    offsetY = offsetY + WORD_SMALL_SPACING
    self.recordText = line("record", offsetY)
    offsetY = offsetY + WORD_SMALL_SPACING
    self.progressText = line("progress", offsetY)

    self:addChild(bgPanel)
    self:addChild(header)
    self:addChildren(buttons)
    self:addChildren({ self.wordText, self.scoreText, self.recordText, self.progressText })
end

function EndScreen:setData(word, score, record, progress)
    self.wordText:setText(I18n.t("word", word))
    self.scoreText:setText(I18n.t("score", score))
    self.recordText:setText(I18n.t("record", record))
    self.progressText:setText(I18n.t("progress", progress))
end

return EndScreen
