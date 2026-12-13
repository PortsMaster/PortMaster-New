propsConfig = {
    ['Dynamite'] = {
        ['descKey'] = 'desc_Dynamite',
        effect = function(player) player:addDynamite() end,
        getPrice = function(level) return math.random(300) + 1 + level * 2 end,
        ['uiPos'] = {
            [1] = {
                ['x'] = 195,
                ['y'] = 22
            },
            [2] = {
                ['x'] = 200,
                ['y'] = 22
            },
            [3] = {
                ['x'] = 205,
                ['y'] = 22
            },
            [4] = {
                ['x'] = 210,
                ['y'] = 22
            },
            [5] = {
                ['x'] = 215,
                ['y'] = 22
            },
            [6] = {
                ['x'] = 220,
                ['y'] = 22
            },
            [7] = {
                ['x'] = 195,
                ['y'] = 12
            },
            [8] = {
                ['x'] = 200,
                ['y'] = 12
            },
            [9] = {
                ['x'] = 205,
                ['y'] = 12
            },
            [10] = {
                ['x'] = 210,
                ['y'] = 12
            },
            [11] = {
                ['x'] = 215,
                ['y'] = 12
            },
            [12] = {
                ['x'] = 220,
                ['y'] = 12
            },
        },
        --['type'] = 'Usable',
        --['effectType'] = 'RangeDestroy'
    },
    ['StrengthDrink'] = {
        ['descKey'] = 'desc_StrengthDrink',
        effect = function(player) player.hasStrengthDrink = true end,
        getPrice = function(level) return math.random(300) + 100 end,
        --['type'] = 'OnlyNextLevelEffect',
        --['effectType'] = 'StrengthenMiner'
    },
    ['LuckyClover'] = {
        ['descKey'] = 'desc_LuckyClover',
        effect = function(player) player.hasLuckyClover = true end,
        getPrice = function(level) return math.random(level * 50) + 1 + level * 2 end,
        --['type'] = 'OnlyNextLevelEffect',
        --['effectType'] = 'QuestionBagMoreWorth'
    },
    ['RockCollectorsBook'] = {
        ['descKey'] = 'desc_RockCollectorsBook',
        effect = function(player) player.hasRockCollectorsBook = true end,
        getPrice = function(level) return math.random(150) + 1 end,
        --['type'] = 'OnlyNextLevelEffect',
        --['effectType'] = 'RockWorth*3'
    },
    ['GemPolish'] = {
        ['descKey'] = 'desc_GemPolish',
        effect = function(player) player.hasGemPolish = true end,
        getPrice = function(level) return math.random(level * 100) + 201 end,
        --['type'] = 'OnlyNextLevelEffect',
        --['effectType'] = 'GemWorth*1.5'
    },
}

props = { 'Dynamite', 'StrengthDrink', 'LuckyClover', 'RockCollectorsBook', 'GemPolish' }