-- Minimal class helper: Class(parent?) returns a class table.
--   local Button = Class(Element)
--   function Button:init(...) Element.init(self, ...) end
--   local b = Button(...)
local function Class(parent)
    local cls = {}
    cls.__index = cls
    cls.super = parent

    setmetatable(cls, {
        __index = parent,
        __call = function(c, ...)
            local obj = setmetatable({}, c)
            if obj.init then obj:init(...) end
            return obj
        end,
    })

    function cls:is(other)
        local mt = getmetatable(self)
        while mt do
            if mt == other then return true end
            mt = mt.super
        end
        return false
    end

    return cls
end

return Class
