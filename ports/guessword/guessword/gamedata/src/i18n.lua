-- Port of Resources.resx / Resources.ru.resx. "" (invariant culture) means English.
local I18n = {}

local tables = {
    en = require("src.lang.en"),
    ru = require("src.lang.ru"),
}

local current = "en"

function I18n.setLanguage(name)
    current = (name == nil or name == "" or not tables[name]) and "en" or name
end

function I18n.language() return current end

-- t("score", 5) -> "Score: 5"; replaces {0}, {1}... like string.Format.
function I18n.t(key, ...)
    local s = tables[current][key] or tables.en[key] or key
    local args = { ... }
    return (s:gsub("{(%d+)}", function(i)
        local v = args[tonumber(i) + 1]
        return v ~= nil and tostring(v) or "{" .. i .. "}"
    end))
end

return I18n
