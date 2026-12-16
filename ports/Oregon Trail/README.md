## Notes

Thanks to Don Rawitsch, Bill Heinemann and Paul Dillenberger for creating The Oregon Trail.

Copy images of your two original Apple II disks (140 KB .dsk files, any file name) to ports/oregontrail/disks/. No game data is included.

The first launch asks you to press each button once, then shows a test page. Press Start to play. Hold Start and X for a second during the game to run the setup again.

Display: the game stretches to fill the whole screen by default. Put one word in display.txt to change it: fill (default), 43 (true Apple II 4:3 shape with side bars) or square (square pixels, smaller).

Screen colours: press SELECT+Y in game (or F5 on a keyboard) to cycle color (Apple II artifact colours), clean (colour art, plain white text), green, amber, white (P4 monitor) and paper (warm white) monitor looks. The choice is remembered in palette.txt. The letter box at text prompts can be hidden by putting `off` in cursor.txt.

Key help strip: SELECT+X (or F6) hides or shows the help text under the game; the choice is remembered in hints.txt. Music speed: SELECT+RIGHT plays tunes faster and SELECT+LEFT slower (10% per press, applies from the next tune, remembered in music_tempo.txt; the default is now a little faster than before).

Saving: the game is saved automatically when you quit (SELECT+START) and the next launch asks `A: continue / B: new game`. The save (save.dat) holds the interpreter state, screen and disk-side data; on loading, the step you were on is run again, so a hunt in progress restarts and a half-typed answer keeps its letters. Finishing or abandoning a trip through the game's own menus clears the save.

Optional files (in ports/oregontrail/conf/love/oregontrail/, or directly in the game folder): speed.txt (1.0 = Apple II pace), travel_delay.txt (seconds the wagon pauses per day, 0 to 2) and music_tempo.txt (note length multiplier).

## Controls

| Key | Action |
|--|--|
| D-Pad | Choose letters, numbers and menu items; aim in hunting; steer the raft |
| A | Select / add the shown character / fire in hunting |
| B | Delete a character / start or stop walking in hunting |
| X | Next character group / turn rifle left in hunting |
| Y | Turn rifle right in hunting |
| Start | Finish a typed entry / end the hunt |
| Any button | Stop the wagon while traveling; continue at "Press SPACE BAR" screens |
| Select + Start | Quit (saves the game) |
| Select + X | Show / hide the key help strip |
| Select + Left / Right | Slower / faster music |
| Select + Y | Next screen palette |

## Compile

Pure Lua, no compile step: run with `love oregontrail/` (LOVE 11.5). Uses PortMaster's shared love_11.5 runtime. Headless tests: `dev/test_headless.lua` (texlua / Lua 5.3 with a bit shim).
