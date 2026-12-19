-- Port of SplashV2State: main menu, difficulty and language sub-menus.
local Class = require("src.lib.class")
local Assets = require("src.assets")
local Atlas = require("src.gfx.atlas")
local I18n = require("src.i18n")
local Save = require("src.save")
local Levels = require("src.levels")
local menu = require("src.menu.menu")

local Splash = Class()

function Splash:init(game)
    self.game = game
end

function Splash:load()
    I18n.setLanguage(Save.user.culture)

    local style = {
        font = Assets.fonts.menu,
        btnDef = Atlas.btnDef(),
        btnSel = Atlas.btnSel(),
    }
    local ui = menu.UI(style, self.game.width, self.game.height)
    self.ui = ui

    local progress = ""
    local save = Save.game
    if save then
        progress = string.format("%d/%d", save.levelNb, Levels(save.seed):count())
    end

    local main = ui:add(menu.MainMenu(progress, Save.user.record))
    local newGame = ui:add(menu.SubMenu("diff_header"))
    local settings = ui:add(menu.SubMenu("select_language"))
    ui:open(main)

    local t = I18n.t

    -- Main menu
    if save then
        main:newButton(function() return t("menu_contunue") end).onClick = function()
            self.game:switch(require("src.states.gameplay")(self.game, Save.game))
        end
    end
    main:newButton(function() return t("menu_new_game") end).onClick = function() ui:open(newGame) end
    main:newButton(function() return t("menu_settings") end).onClick = function() ui:open(settings) end
    main:newButton(function() return t("menu_quit") end).onClick = function() love.event.quit() end

    -- New game
    local function startNew(diff)
        Save.newGame(diff)
        self.game:switch(require("src.states.gameplay")(self.game, Save.game))
    end
    newGame:newButton(function() return t("diff_easy") end).onClick = function() startNew(Save.difficulty.easy) end
    newGame:newButton(function() return t("diff_normal") end):select().onClick = function() startNew(Save.difficulty.normal) end
    newGame:newButton(function() return t("diff_hard") end).onClick = function() startNew(Save.difficulty.hard) end

    -- Settings
    local function setLanguage(culture)
        I18n.setLanguage(culture)
        ui:refreshText()
        Save.user.culture = culture
        Save.saveUser()
        ui:close()
    end
    settings:newButton(function() return "English" end).onClick = function() setLanguage("") end
    settings:newButton(function() return "Russian (Русский)" end).onClick = function() setLanguage("ru") end
end

function Splash:input(cmd)
    self.ui:input(cmd)
end

function Splash:update(dt) end

function Splash:draw()
    love.graphics.clear(Assets.colors.menuBg)
    self.ui:draw()
end

return Splash
