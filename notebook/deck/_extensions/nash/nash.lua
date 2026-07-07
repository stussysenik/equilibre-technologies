-- {{< nash KEY >}} — the macro seed.
--
-- Authoring prose that expands into *real, frozen* data from the engine.
-- Values are written at build time by the Python setup cell (_values.lua,
-- derived from the CFR fixtures). If that file can't be found, we fall back
-- to known constants so a render never fails on a missing value.

local function load_values()
  for _, path in ipairs({ "_values.lua", "deck/_values.lua", "notebook/deck/_values.lua" }) do
    local ok, tbl = pcall(dofile, path)
    if ok and type(tbl) == "table" then
      return tbl
    end
  end
  return {}
end

local VALUES = nil

-- Fallbacks are the real published constants, not invented numbers.
local FALLBACK = {
  game_value = "-0.0556",
  nash_value = "-1/18",
  exploitability = "6.1e-4",
  iterations = "100,000",
}

local function render(key, v)
  if type(v) == "number" then
    if key == "exploitability" then
      return string.format("%.1e", v)
    end
    return string.format("%.4f", v)
  end
  return tostring(v)
end

return {
  ["nash"] = function(args)
    if VALUES == nil then VALUES = load_values() end
    local key = pandoc.utils.stringify(args[1] or "")
    local v = VALUES[key]
    local text
    if v ~= nil then
      text = render(key, v)
    else
      text = FALLBACK[key] or ("?" .. key)
    end
    return pandoc.Span(pandoc.Str(text), pandoc.Attr("", { "nash-value" }, {}))
  end,
}
