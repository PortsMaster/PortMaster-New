-- Port of Engine/TodoUI/Base: TodoButton, BaseMenu, UIController,
-- plus the game's MainMenu and SubMenu.
local Class = require("src.lib.class")
local Assets = require("src.assets")
local I18n = require("src.i18n")
local Atlas = require("src.gfx.atlas")
local controls = require("src.ui.controls")

local M = {}

local BTN_W, BTN_H = 240, 64

-- TodoButton ----------------------------------------------------------------

local MenuButton = Class()
M.MenuButton = MenuButton

function MenuButton:init(menu, getText)
    self.menu = menu
    self.getText = getText
    self.x, self.y = 0, 0
    self.w, self.h = BTN_W, BTN_H
    self.selected = false
    self.onClick = nil
    self:refreshText()
end

function MenuButton:refreshText()
    self.text = self.getText and self.getText() or ""
end

function MenuButton:contains(px, py)
    return px >= self.x and px < self.x + self.w and py >= self.y and py < self.y + self.h
end

function MenuButton:select()
    if self.menu.selected then self.menu.selected:unselect() end
    self.menu.selected = self
    self.selected = true
    return self
end

function MenuButton:unselect()
    self.selected = false
    self.menu.selected = nil
end

function MenuButton:click()
    if self.onClick then self.onClick() end
end

function MenuButton:draw(style)
    local color, fontColor, oy = Assets.colors.gray65, Assets.colors.fontUnselected, 0
    if self.selected then
        color, fontColor, oy = Assets.colors.white, Assets.colors.fontSelected, -3
    end
    local sprite = self.selected and style.btnSel or style.btnDef
    sprite:draw(self.x, self.y + oy, self.w, self.h, color)

    if self.text ~= "" then
        local tw, th = Assets.measure(style.font, self.text)
        love.graphics.setColor(fontColor)
        love.graphics.setFont(style.font)
        love.graphics.print(self.text, self.x + math.floor((self.w - tw) / 2), self.y + oy + math.floor((self.h - th) / 2))
    end
end

-- BaseMenu ------------------------------------------------------------------

local Menu = Class()
M.Menu = Menu

function Menu:init()
    self.buttons = {}
    self.selected = nil
    self.prev = nil
    self.padX, self.padY = 10, 10
end

function Menu:load(ui) end

function Menu:newButton(getText)
    local button = MenuButton(self, getText)
    self:addButton(button)
    return button
end

function Menu:addButton(button)
    self.padY = self.padY + 10
    button.x, button.y = self.padX, self.padY
    self.buttons[#self.buttons + 1] = button
    self.padY = self.padY + button.h
    if #self.buttons == 1 then button:select() end
end

local function indexOf(list, item)
    for i, v in ipairs(list) do
        if v == item then return i end
    end
    return nil
end

function Menu:nextButton()
    if #self.buttons == 0 then return end
    local i = (indexOf(self.buttons, self.selected) or 0) + 1
    if i > #self.buttons then i = 1 end
    self.buttons[i]:select()
end

function Menu:prevButton()
    if #self.buttons == 0 then return end
    local i = indexOf(self.buttons, self.selected)
    if not i then i = 1 else
        i = i - 1
        if i < 1 then i = #self.buttons end
    end
    self.buttons[i]:select()
end

function Menu:buttonAt(px, py)
    local hit
    for _, b in ipairs(self.buttons) do
        if b:contains(px, py) then hit = b end
    end
    return hit
end

function Menu:input(cmd)
    if cmd == "down" or cmd == "right" then
        self:nextButton()
    elseif cmd == "up" or cmd == "left" then
        self:prevButton()
    elseif cmd == "accept" then
        if self.selected then self.selected:click() end
    elseif type(cmd) == "table" then
        if self.selected then self.selected:unselect() end
        local b = self:buttonAt(cmd.x, cmd.y)
        if b then
            b:select()
            if cmd.type == "mousepress" then b:click() end
        end
    end
end

function Menu:refreshText()
    for _, b in ipairs(self.buttons) do b:refreshText() end
end

function Menu:draw(style)
    for _, b in ipairs(self.buttons) do b:draw(style) end
end

-- UIController --------------------------------------------------------------

local UI = Class()
M.UI = UI

function UI:init(style, w, h)
    self.style = style
    self.w, self.h = w, h
    self.menus = {}
    self.current = nil
end

function UI:add(menu)
    menu.ui = self
    menu:load(self)
    self.menus[#self.menus + 1] = menu
    return menu
end

function UI:open(menu)
    menu.prev = self.current
    self.current = menu
end

function UI:close()
    if self.current and self.current.prev then
        self.current = self.current.prev
    end
end

function UI:input(cmd)
    if not self.current then return end
    if cmd == "back" then
        self:close()
        return
    end
    self.current:input(cmd)
end

function UI:refreshText()
    for _, menu in ipairs(self.menus) do menu:refreshText() end
end

function UI:draw()
    if self.current then self.current:draw(self.style) end
end

-- MainMenu ------------------------------------------------------------------

local MainMenu = Class(Menu)
M.MainMenu = MainMenu

function MainMenu:init(progress, record)
    Menu.init(self)
    self.progress = progress
    self.record = record
end

function MainMenu:load(ui)
    local offset = 10
    self.padY = offset

    local frame = Atlas.frame("banner")
    local w, h = frame.w * 2, frame.h * 2
    self.logo = controls.Panel(Atlas.logo(), w, h)
    self.logo:setPosition(math.floor((ui.w - w) / 2), self.padY)
    self.logo.color = Assets.colors.white

    self.padY = self.padY + h + 10
    local top = self.padY

    local labelW, labelH = 230, 32
    if self.progress ~= "" then
        self.padY = self.padY + offset
        self.progressLabel = controls.PanelLabel(Atlas.panel(), ui.style.font, labelW, labelH)
        self.progressLabel:setPosition(ui.w / 2 + offset, self.padY)
        self.padY = self.padY + labelH
    end
    self.padY = self.padY + offset
    self.recordLabel = controls.PanelLabel(Atlas.panel(), ui.style.font, labelW, labelH)
    self.recordLabel:setPosition(ui.w / 2 + offset, self.padY)

    self:refreshText()

    self.padY = top
    self.padX = self.logo.x
end

function MainMenu:refreshText()
    Menu.refreshText(self)
    if self.progressLabel then self.progressLabel.text = I18n.t("progress", self.progress) end
    if self.recordLabel then self.recordLabel.text = I18n.t("record", self.record) end
end

function MainMenu:draw(style)
    self.logo:draw()
    if self.progressLabel then self.progressLabel:draw() end
    self.recordLabel:draw()
    Menu.draw(self, style)
end

-- SubMenu -------------------------------------------------------------------

local SubMenu = Class(Menu)
M.SubMenu = SubMenu

function SubMenu:init(headerKey)
    Menu.init(self)
    self.headerKey = headerKey
end

function SubMenu:load(ui)
    local w, h = 300, 96
    self.padY = 30

    self.header = controls.PanelLabel(Atlas.richPanel(), ui.style.font, w, h)
    self.header:setPosition(math.floor((ui.w - w) / 2), self.padY)

    self.backButton = MenuButton(self, function() return I18n.t("menu_back") end)
    self.backButton.onClick = function() ui:close() end
    self.backButton.x = math.floor((ui.w - self.backButton.w) / 2)
    self.backButton.y = ui.h - self.backButton.h - 10

    self:refreshText()

    self.padY = self.header.y + h
    self.padX = math.floor((ui.w - BTN_W) / 2)
end

-- The Back button always stays last.
function SubMenu:addButton(button)
    local i = indexOf(self.buttons, self.backButton)
    if i then table.remove(self.buttons, i) end
    Menu.addButton(self, button)
    self.buttons[#self.buttons + 1] = self.backButton
end

function SubMenu:refreshText()
    Menu.refreshText(self)
    if self.backButton then self.backButton:refreshText() end
    if self.header then self.header.text = I18n.t(self.headerKey) end
end

function SubMenu:draw(style)
    self.header:draw()
    Menu.draw(self, style)
end

return M
