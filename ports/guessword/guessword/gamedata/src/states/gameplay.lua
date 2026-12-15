-- Port of GameplayState: the letter grid, the hidden word and the end screens.
local Class = require("src.lib.class")
local Assets = require("src.assets")
local Atlas = require("src.gfx.atlas")
local I18n = require("src.i18n")
local Save = require("src.save")
local Levels = require("src.levels")
local Element = require("src.ui.element")
local Button = require("src.ui.button")
local controls = require("src.ui.controls")
local EndScreen = require("src.ui.end_screen")

local GRID_WIDTH = 7
local GRID_SPACE = 6
local LETTERS = 26

local Gameplay = Class()

function Gameplay:init(game, save)
    self.game = game
    local diff = save.diff
    self.maxTry = (diff == Save.difficulty.easy and 15) or (diff == Save.difficulty.hard and 7) or 10
    if Save.isNewGame(save) then save.tryLeft = self.maxTry end
    self.save = save
    self.objects = {}
end

function Gameplay:add(obj)
    self.objects[#self.objects + 1] = obj
    return obj
end

function Gameplay:load()
    local W, H = self.game.width, self.game.height
    local fonts = Assets.fonts
    self.levels = Levels(self.save.seed)

    self:add(controls.Panel(Atlas.bgPanel(), W, 40))
    local panelOffset = 150
    self:add(controls.Panel(Atlas.bgPanel(), W, H - panelOffset)):setPosition(0, panelOffset)

    self.tryText = self:add(controls.Text(fonts.menu))
    self.scoreText = self:add(controls.Text(fonts.menu))
    self.scoreText:setPosition(10, 10)
    self.wordText = self:add(controls.Text(fonts.letters))
    self.wordText:setPosition(0, 60)

    self.grid = self:add(self:createLetters())

    self.winScreen = self:add(self:createEndScreen("level_complete", true))
    self.gameOverScreen = self:add(self:createEndScreen("game_over", false))
    self.gameCompleteScreen = self:add(self:createEndScreen("game_complete", false))

    self:reset()
end

-- Building ------------------------------------------------------------------

function Gameplay:hookButton(button)
    button.onEvent = function(b, event) self:onButtonEvent(b, event) end
end

function Gameplay:iconButton(kind)
    local b
    if kind == "play" then
        b = Button(Atlas.btnPlay(), Atlas.btnPlaySel(), Assets.fonts.menu, 64, 64)
    else
        b = Button(Atlas.btnHome(), Atlas.btnHomeSel(), Assets.fonts.menu, 64, 64)
    end
    self:hookButton(b)
    return b
end

function Gameplay:createLetters()
    local grid = Element(1, 1)
    grid:setPosition(75, 180)
    grid.onEvent = function(g, event) self:onCanvasEvent(g, event) end

    local bg, sel = Atlas.btnDef(), Atlas.btnSel()
    self.letterButtons = {}

    for i = 0, LETTERS - 1 do
        local x, y = i % GRID_WIDTH, math.floor(i / GRID_WIDTH)
        local b = Button(bg, sel, Assets.fonts.letters, 64, 64)
        b:setPosition(x * (b.w + GRID_SPACE), y * (b.h + GRID_SPACE))
        b:setText(string.char(65 + i))
        b.letter = string.char(97 + i)
        b.onClick = function(btn) self:onLetterClick(btn) end
        self:hookButton(b)
        self.letterButtons[i + 1] = b
    end

    local back = self:iconButton("home")
    back:setPosition(LETTERS % GRID_WIDTH * (back.w + GRID_SPACE) + 32,
        math.floor(LETTERS / GRID_WIDTH) * (back.h + GRID_SPACE))
    back.onClick = function() self:openMainMenu(true) end
    self.letterButtons[LETTERS + 1] = back

    grid:addChildren(self.letterButtons)
    return grid
end

function Gameplay:createEndScreen(headerKey, withPlay)
    local buttons = {}
    if withPlay then
        local play = self:iconButton("play")
        play.onClick = function() self:reset() end
        buttons[#buttons + 1] = play
    end
    local home = self:iconButton("home")
    home.onClick = function() self:openMainMenu(false) end
    buttons[#buttons + 1] = home

    local screen = EndScreen(I18n.t(headerKey), buttons, self.game.width, self.game.height)
    screen.onEvent = function(s, event) self:onCanvasEvent(s, event) end
    screen.enabled = false
    return screen
end

-- Grid navigation (port of LinkButtons) -------------------------------------

function Gameplay:linkButtons()
    local buttons = self.letterButtons
    local count = #buttons
    local yMax = math.ceil(count / GRID_WIDTH)

    local function get(x, y)
        local index = GRID_WIDTH * y + x
        if index < 0 or index >= count or x < 0 or x >= GRID_WIDTH then return nil end
        local b = buttons[index + 1]
        return b.enabled and b or nil
    end

    -- Nearest enabled button on another row, searching outward from column sx.
    local function vertical(sx, fromY, toY, step)
        for y = fromY, toY, step do
            for i = 0, GRID_WIDTH - 1 do
                local b = get(sx - i, y) or get(sx + i, y)
                if b then return b end
            end
        end
        return nil
    end

    -- Nearest enabled button in another column: same row first, then outward rows.
    local function horizontal(sx, sy, fromX, toX, step)
        for x = fromX, toX, step do
            local b = get(x, sy)
            if b then return b end
        end
        for x = fromX, toX, step do
            for i = 0, yMax - 1 do
                local b = get(x, sy - i) or get(x, sy + i)
                if b then return b end
            end
        end
        return nil
    end

    for i = 0, count - 1 do
        local b = buttons[i + 1]
        if b.enabled then
            local sx, sy = i % GRID_WIDTH, math.floor(i / GRID_WIDTH)
            b:setLink("up", sy > 0 and vertical(sx, sy - 1, 0, -1) or nil)
            b:setLink("down", sy < yMax - 1 and vertical(sx, sy + 1, yMax - 1, 1) or nil)
            b:setLink("left", sx > 0 and horizontal(sx, sy, sx - 1, 0, -1) or nil)
            b:setLink("right", sx < GRID_WIDTH - 1 and horizontal(sx, sy, sx + 1, GRID_WIDTH - 1, 1) or nil)
        end
    end
end

-- Game flow -----------------------------------------------------------------

function Gameplay:reset()
    for _, b in ipairs(self.letterButtons) do b.enabled = true end
    self.word = self.levels:word(self.save.levelNb)

    if not Save.isNewGame(self.save) then
        for i = 1, LETTERS do
            local b = self.letterButtons[i]
            if Save.isOpened(self.save, b.letter) then b.enabled = false end
        end
    end

    self:linkButtons()
    self:updateWord()
    self:setScore(self.save.score)
    self:setTryCount(self.save.tryLeft)

    self.winScreen.enabled = false
    self.gameOverScreen.enabled = false
    self:setActiveScreen(self.grid)
end

function Gameplay:setScore(v)
    self.scoreText:setText(I18n.t("score", v))
end

function Gameplay:setTryCount(n)
    self.tryText:setText(I18n.t("tries_left", n))
    self.tryText:setPosition(self.game.width - self.tryText:getWidth() - 10, 10)
end

function Gameplay:updateWord()
    local parts = {}
    for i = 1, #self.word do
        local c = self.word:sub(i, i)
        parts[i] = Save.isOpened(self.save, c) and c or "_"
    end
    self.wordText:setText(table.concat(parts, " "))
    self.wordText:setPosition(math.floor((self.game.width - self.wordText:getWidth()) / 2), self.wordText.y)
end

function Gameplay:onLetterClick(button)
    button.enabled = false
    local nextButton
    for _, dir in ipairs({ "right", "left", "up", "down" }) do
        local n = button:neighbour(dir)
        if n.enabled then nextButton = n break end
    end
    self:linkButtons()
    self:selectButton(nextButton)
    self:checkLetter(button.letter)
end

function Gameplay:checkLetter(letter)
    local save = self.save
    table.insert(save.openedChars, letter)
    if not self.word:find(letter, 1, true) then
        save.tryLeft = save.tryLeft - 1
        self:setTryCount(save.tryLeft)
    end
    self:updateWord()

    local hidden = 0
    for i = 1, #self.word do
        if not Save.isOpened(save, self.word:sub(i, i)) then hidden = hidden + 1 end
    end

    if hidden == 0 then
        self:win()
    elseif save.tryLeft <= 0 then
        self:gameOver()
    end
end

function Gameplay:win()
    local save = self.save
    local tryLeft = save.tryLeft
    local points
    if save.diff == Save.difficulty.easy then
        points = math.floor(tryLeft / 2) + tryLeft % 2
    elseif save.diff == Save.difficulty.hard then
        points = tryLeft * 2
    else
        points = tryLeft
    end
    local newScore = save.score + points
    self:setScore(newScore)

    -- Prepare the next level
    save.score = newScore
    save.levelNb = save.levelNb + 1
    save.tryLeft = self.maxTry
    save.openedChars = {}
    Save.saveGame()

    local user = Save.user
    local scoreText = tostring(newScore)
    if newScore > user.record then
        scoreText = newScore .. " " .. I18n.t("new_record")
        user.record = newScore
        Save.saveUser()
    end

    local progress = string.format("%d/%d", save.levelNb, self.levels:count())
    if save.levelNb < self.levels:count() then
        self.winScreen:setData(self.word, scoreText, user.record, progress)
        self:setActiveScreen(self.winScreen)
    else
        self.gameCompleteScreen:setData(self.word, scoreText, user.record, progress)
        Save.deleteGame()
        self:setActiveScreen(self.gameCompleteScreen)
    end
end

function Gameplay:gameOver()
    local save = self.save
    self.gameOverScreen:setData(self.word, tostring(save.score), Save.user.record,
        string.format("%d/%d", save.levelNb, self.levels:count()))
    Save.deleteGame()
    self:setActiveScreen(self.gameOverScreen)
end

function Gameplay:openMainMenu(withSave)
    if withSave then Save.saveGame() end
    self.game:switch(require("src.states.splash")(self.game))
end

-- Selection and input -------------------------------------------------------

function Gameplay:setActiveScreen(canvas)
    self.canvas = canvas
    canvas.enabled = true
    self:selectButton(canvas:firstButton())
end

function Gameplay:selectButton(element)
    if element and element.isButton then
        if element ~= self.current then
            if self.current then self.current:unselect() end
            self.current = element
            element:select()
        end
    else
        if self.current then self.current:unselect() end
        self.current = nil
    end
end

function Gameplay:onCanvasEvent(canvas, event)
    if event ~= "click" then
        self:selectButton(canvas:firstButton())
    end
end

function Gameplay:onButtonEvent(button, event)
    if event == "click" then
        button:click()
    else
        self:selectButton(button:neighbour(event))
    end
end

function Gameplay:input(cmd)
    local target = self.current or self.canvas
    if cmd == "up" or cmd == "down" or cmd == "left" or cmd == "right" then
        target:sendEvent(cmd)
    elseif cmd == "accept" then
        target:sendEvent("click")
    elseif cmd == "back" then
        self:openMainMenu(self.canvas == self.grid)
    elseif type(cmd) == "table" then
        local element = self.canvas:elementAt(cmd.x, cmd.y)
        self:selectButton(element)
        if cmd.type == "mousepress" and element then element:sendEvent("click") end
    end
end

function Gameplay:update(dt) end

function Gameplay:draw()
    love.graphics.clear(0, 0, 0, 1)
    for _, obj in ipairs(self.objects) do obj:draw() end
end

return Gameplay
