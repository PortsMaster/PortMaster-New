-- Port of SaveManager / GameData / UserData. Files live in LÖVE's save folder
-- (%APPDATA%/LOVE/GuessWord on Windows) as JSON.
local json = require("src.lib.json")

local Save = {}

local SAVE_FILE = "save.json"
local USER_FILE = "userdata.json"

Save.difficulty = { normal = 0, easy = 1, hard = 2 }

Save.game = nil   -- { version, seed, score, levelNb, tryLeft, openedChars = {"a", ...}, diff }
Save.user = nil   -- { culture = "" | "ru", record }

local function read(file)
    if not love.filesystem.getInfo(file) then return nil end
    local ok, data = pcall(function() return json.decode(love.filesystem.read(file)) end)
    if ok and type(data) == "table" then return data end
    return nil
end

local function write(file, data)
    return love.filesystem.write(file, json.encode(data))
end

function Save.load()
    Save.game = read(SAVE_FILE)
    if Save.game then Save.game.openedChars = Save.game.openedChars or {} end
    Save.user = read(USER_FILE) or { culture = "", record = 0 }
end

-- GameData.IsNewGame
function Save.isNewGame(game) return game.tryLeft <= 0 end

function Save.isOpened(game, letter)
    for _, c in ipairs(game.openedChars) do
        if c == letter then return true end
    end
    return false
end

function Save.newGame(diff)
    Save.game = {
        version = 0,
        seed = love.math.random(1, 2 ^ 31 - 1),
        score = 0,
        levelNb = 0,
        tryLeft = 0,
        openedChars = {},
        diff = diff,
    }
    Save.saveGame()
end

function Save.saveGame()
    if not Save.game then return false end
    return write(SAVE_FILE, Save.game)
end

function Save.saveUser()
    return write(USER_FILE, Save.user)
end

function Save.deleteGame()
    love.filesystem.remove(SAVE_FILE)
    Save.game = nil
end

return Save
