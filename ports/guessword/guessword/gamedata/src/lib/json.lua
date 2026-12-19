-- Small JSON encoder/decoder: enough for atlas.json and the save files.
local json = {}

-- Encode ----------------------------------------------------------------

local escapes = { ['"'] = '\\"', ['\\'] = '\\\\', ['\b'] = '\\b', ['\f'] = '\\f',
                  ['\n'] = '\\n', ['\r'] = '\\r', ['\t'] = '\\t' }

local function isArray(t)
    local n = 0
    for _ in pairs(t) do n = n + 1 end
    for i = 1, n do
        if t[i] == nil then return false end
    end
    return true
end

local function encode(v, out)
    local tv = type(v)
    if tv == "nil" then
        out[#out + 1] = "null"
    elseif tv == "boolean" or tv == "number" then
        out[#out + 1] = tostring(v)
    elseif tv == "string" then
        out[#out + 1] = '"' .. v:gsub('[%c"\\]', function(c)
            return escapes[c] or string.format("\\u%04x", c:byte())
        end) .. '"'
    elseif tv == "table" then
        if next(v) ~= nil and isArray(v) or next(v) == nil then
            out[#out + 1] = "["
            for i, item in ipairs(v) do
                if i > 1 then out[#out + 1] = "," end
                encode(item, out)
            end
            out[#out + 1] = "]"
        else
            out[#out + 1] = "{"
            local first = true
            for k, item in pairs(v) do
                if not first then out[#out + 1] = "," end
                first = false
                encode(tostring(k), out)
                out[#out + 1] = ":"
                encode(item, out)
            end
            out[#out + 1] = "}"
        end
    else
        error("json: cannot encode " .. tv)
    end
end

function json.encode(v)
    local out = {}
    encode(v, out)
    return table.concat(out)
end

-- Decode ----------------------------------------------------------------

local function decodeError(str, i, msg)
    error(string.format("json: %s at position %d", msg, i), 0)
end

local function skip(str, i)
    return str:find("[^ \t\r\n]", i) or #str + 1
end

local decodeValue

local function codepointToUtf8(n)
    if n < 0x80 then return string.char(n) end
    if n < 0x800 then return string.char(0xC0 + math.floor(n / 0x40), 0x80 + n % 0x40) end
    return string.char(0xE0 + math.floor(n / 0x1000), 0x80 + math.floor(n / 0x40) % 0x40, 0x80 + n % 0x40)
end

local function decodeString(str, i)
    local out, j = {}, i + 1
    while true do
        local c = str:sub(j, j)
        if c == "" then decodeError(str, j, "unterminated string") end
        if c == '"' then return table.concat(out), j + 1 end
        if c == "\\" then
            local e = str:sub(j + 1, j + 1)
            local map = { b = "\b", f = "\f", n = "\n", r = "\r", t = "\t" }
            if e == "u" then
                out[#out + 1] = codepointToUtf8(tonumber(str:sub(j + 2, j + 5), 16))
                j = j + 6
            else
                out[#out + 1] = map[e] or e
                j = j + 2
            end
        else
            out[#out + 1] = c
            j = j + 1
        end
    end
end

function decodeValue(str, i)
    i = skip(str, i)
    local c = str:sub(i, i)
    if c == "{" then
        local obj = {}
        i = skip(str, i + 1)
        if str:sub(i, i) == "}" then return obj, i + 1 end
        while true do
            local key
            key, i = decodeString(str, skip(str, i))
            i = skip(str, i)
            if str:sub(i, i) ~= ":" then decodeError(str, i, "expected ':'") end
            obj[key], i = decodeValue(str, i + 1)
            i = skip(str, i)
            local d = str:sub(i, i)
            if d == "}" then return obj, i + 1 end
            if d ~= "," then decodeError(str, i, "expected ',' or '}'") end
            i = i + 1
        end
    elseif c == "[" then
        local arr = {}
        i = skip(str, i + 1)
        if str:sub(i, i) == "]" then return arr, i + 1 end
        while true do
            arr[#arr + 1], i = decodeValue(str, i)
            i = skip(str, i)
            local d = str:sub(i, i)
            if d == "]" then return arr, i + 1 end
            if d ~= "," then decodeError(str, i, "expected ',' or ']'") end
            i = i + 1
        end
    elseif c == '"' then
        return decodeString(str, i)
    elseif str:sub(i, i + 3) == "true" then
        return true, i + 4
    elseif str:sub(i, i + 4) == "false" then
        return false, i + 5
    elseif str:sub(i, i + 3) == "null" then
        return nil, i + 4
    else
        local num = str:match("^-?%d+%.?%d*[eE]?[-+]?%d*", i)
        if not num or num == "" then decodeError(str, i, "unexpected character") end
        return tonumber(num), i + #num
    end
end

function json.decode(str)
    local value = decodeValue(str, 1)
    return value
end

return json
