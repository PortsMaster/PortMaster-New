-- Maps handheld buttons to game keys depending on what the game is waiting for (Game.mode).
local ime = require("ime")
local C = {}
local ARROW = { UP = 11, DOWN = 10, LEFT = 8, RIGHT = 21 }                 -- Apple II arrow key codes
-- UP counts up / DOWN counts down in menus and entry (UP -> ime.DOWN steps to the next candidate)
local CYCLE = { UP = ime.DOWN, DOWN = ime.UP, LEFT = ime.FAST_UP, RIGHT = ime.FAST_DOWN, A = ime.ACCEPT, B = ime.BACK, X = ime.CLASS, START = 13 }
local HUNT = { UP = 11, DOWN = 10, LEFT = 8, RIGHT = 21, A = 32, B = 13, X = 44, Y = 46, START = 27 }
local ANY = { A = true, B = true, X = true, Y = true, START = true }      -- the D-pad does NOT dismiss 'press a key' screens
function C.adjust_speed(game, d)                                            -- pause per trail step (seconds), remembered between sessions
  local v = math.min(2.0, math.max(0.0, (game.travel_delay or 0.0) + d))
  game.travel_delay = math.floor(v * 100 + 0.5) / 100
  game:save_travel_delay()
end
function C.route(game, button)
  local m, k = game.mode, nil
  if m == "hunt" then k = HUNT[button]
  elseif m == "raft" then k = ARROW[button]
  elseif m == "travel" then                                                  -- wagon is moving: any face button / Start stops it
    if ANY[button] then game.keys = { 13 }; return end
    if button == "LEFT" or button == "RIGHT" then C.adjust_speed(game, (button == "LEFT") and 0.1 or -0.1) end
  elseif m == "text" or m == "choice" or m == "digits" then k = CYCLE[button]
  elseif ANY[button] then k = 32 end                                         -- 'space' mode: any button continues
  if k then game.keys[#game.keys + 1] = k end
end
function C.hint(game)                                                        -- two short lines for the on-screen help bar
  local m = game.mode
  local cur = ""
  if game.pending then cur = "[ " .. ime.label(game.pending) .. " ]  " end
  local yn = game.ime_cands and game.ime_cands.yn
  if (m == "text" or m == "choice") and yn then return cur .. "UP/DOWN: Yes / No   A: select", "" end
  if m == "text" then return cur .. "UP/DOWN: letter   A: add   B: delete", "X: next group  L/R: skip 5   START: done" end
  if m == "choice" then return cur .. "UP/DOWN: choose   A: select", "" end
  if m == "digits" then return cur .. "UP/DOWN: choose   A: select", "B: undo   START: confirm" end
  if m == "travel" then return "", "" end
  if m == "hunt" then return "D-pad: aim   A: fire   B: walk/stop", "X/Y: turn rifle   START: end hunt" end
  if m == "raft" then return "D-pad: steer the raft", "" end
  return "Press any button to continue", ""
end
return C
