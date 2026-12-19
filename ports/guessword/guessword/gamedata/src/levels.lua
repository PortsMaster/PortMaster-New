-- Port of LevelReader: the word list shuffled by the save's seed.
-- The order differs from the C# version (different RNG); that is fine.
local Class = require("src.lib.class")
local words = require("src.data.words")

-- The C# LevelReader read LevelData.TestWords (2 words, a debug setting).
-- Set to true to play with that short list again.
local USE_TEST_WORDS = false

local Levels = Class()

function Levels:init(seed)
    local source = USE_TEST_WORDS and words.test or words.all
    local list = {}
    for i, w in ipairs(source) do list[i] = w end

    local rng = love.math.newRandomGenerator(seed)
    for i = #list, 2, -1 do
        local j = rng:random(1, i)
        list[i], list[j] = list[j], list[i]
    end
    self.words = list
end

function Levels:count() return #self.words end

-- nb is 0-based, like LevelNb in the save.
function Levels:word(nb)
    return self.words[nb + 1] or "overflow"
end

return Levels
