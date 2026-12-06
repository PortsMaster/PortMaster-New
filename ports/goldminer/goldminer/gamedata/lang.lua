local i18n = { languages = {'en', 'zh'} }
local fontSets = {}
local preferenceFile = 'language.txt'

local STR = {
    en = {
        language_name = 'English',
        menu_language = 'Language',
        menu_back = 'Back',
        save_error = 'Could not save language',
        menu_start = 'Start Game',
        menu_score = 'High Score',
        hs_title = 'High Score:',
        hs_new = 'New High Score:',
        hs_at_level = ' at Level %d',
        goal_first = 'Your First Goal is',
        goal_next = 'Your Next Goal is',
        goal_made = 'You made it to\nthe next Level!',
        over = "You didn't reach the goal!",
        shop_hint_pad = 'Use Left/Right to select an item.\nPress A/B/Start to buy it.\nPress Select to leave the shop.',
        shop_hint_key = 'Use Left/Right to select an item.\nPress Enter to buy it.\nPress Space to leave the shop.',
        shop_thanks = 'Thank you for your patronage!\nGood luck!',
        shop_sad = '  :(',
        shop_poor = 'You need more money\nfor this item. :(',
        hud_money = 'Money',
        hud_goal = 'Goal',
        hud_time = 'Time: ',
        hud_level = 'Level: ',
        hud_skip_pad = 'Select to finish early',
        hud_skip_key = 'Space to finish early',
        hud_strength = 'Strength!',
        desc_Dynamite = 'Dynamite\nPress Up to blow up the item on the hook.\nThe empty hook reels back at normal speed.',
        desc_StrengthDrink = 'Strength Drink\nReel in hooked items faster next level.',
        desc_LuckyClover = 'Lucky Clover\nNext level, the chance of finding dynamite\nor strength in a bag rises from 20% to 40%.',
        desc_RockCollectorsBook = "Rock Collector's Book\nTriple the value of rocks next level.",
        desc_GemPolish = 'Gem Polish\nDiamonds are worth 50% more next level.',
    },
    zh = {
        language_name = '简体中文',
        menu_language = '语言设置',
        menu_back = '返回',
        save_error = '无法保存语言',
        menu_start = '开始游戏',
        menu_score = '最高分',
        hs_title = '最高分：',
        hs_new = '新的最高分：',
        hs_at_level = '  第%d关',
        goal_first = '你的第一个目标是',
        goal_next = '你的下一个目标是',
        goal_made = '过关了！\n进入下一关',
        over = '你没有达到目标！',
        shop_hint_pad = '按左右键选择商品，按 A、B 或\nStart 购买。按 Select 离开商店。',
        shop_hint_key = '按左右键选择商品，按回车键购买。\n按空格键离开商店。',
        shop_thanks = '谢谢惠顾！\n祝你好运！',
        shop_sad = '  :(',
        shop_poor = '钱不够，买不了这件商品。\n:(',
        hud_money = '金钱',
        hud_goal = '目标',
        hud_time = '时间 ',
        hud_level = '关卡 ',
        hud_skip_pad = '按 Select 键提前过关',
        hud_skip_key = '按空格键提前过关',
        hud_strength = '力量提升！',
        desc_Dynamite = '炸药\n按上键炸毁钩上的物品，\n空钩以正常速度收回。',
        desc_StrengthDrink = '力量饮料\n下一关拉回物品的速度更快。',
        desc_LuckyClover = '幸运四叶草\n下一关，福袋开出炸药或力量奖励的概率\n从 20% 提高到 40%。',
        desc_RockCollectorsBook = '岩石收藏指南\n下一关石头的价值变为原来的三倍。',
        desc_GemPolish = '宝石抛光剂\n下一关钻石价值提高 50%。',
    },
}

function i18n.text(key, language)
    local strings = STR[language or i18n.current] or STR.en
    return strings[key] or STR.en[key] or key
end

local function apply(language)
    i18n.current = language
    i18n.fonts = fontSets[language] or fontSets.en
end

function i18n.load(title, game, info, defaultLanguage)
    -- The language picker always shows each name in its native script.
    title:setFallbacks(love.graphics.newFont('fonts/han-title-16.ttf', 16))
    local shop = love.graphics.newFont('fonts/han-shop-12.ttf', 12)
    shop:setLineHeight(13 / shop:getHeight())
    fontSets.en = {hud = game, dialogue = game, description = info}
    fontSets.zh = {
        hud = love.graphics.newFont('fonts/han-small-10.ttf', 10),
        dialogue = shop, description = shop
    }
    local saved
    if love.filesystem.getInfo(preferenceFile, 'file') then
        saved = (love.filesystem.read(preferenceFile) or ''):match('^%s*(%S+)%s*$')
    end
    apply(STR[saved] and saved or (STR[defaultLanguage] and defaultLanguage or 'en'))
end

function i18n.select(language)
    if not STR[language] or not love.filesystem.write(preferenceFile, language) then return false end
    apply(language)
    return true
end

return i18n
