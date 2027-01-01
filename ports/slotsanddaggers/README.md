## Notes

Special thanks to [Friedemann Allmenröder](https://allmenroeder.com/home) for making this wonderful game!

Source: https://store.steampowered.com/app/3631290/Slots_Daggers/

Special thanks to Knifethrower for his contributions to the port as well as wild1walker for https://github.com/wild1walker/portmaster-unity which guided the creation of the port.

The port includes a small stand-in for Steam's library that reports Steam as not running, so achievements and other Steam features are unavailable. Its source is in [portmaster-unity](https://github.com/wild1walker/portmaster-unity).

#### Steam Instructions
* [Open Steam console](steam://open/console)
* Copy and paste command: download_depot 3631290 3631291 1631505040364656995

#### UI fixes
Settings > Game > Pixel UI draws descriptions, titles, the enemy's next action (gold: physical, blue: magical damage) and
health, the player's health and shield, prices, the bonuses of a spin, the game over table and the tutorial's notes in a clear pixel font. It is on by default. L1 and R1 scroll only while it is on. `port.env` has more (`SLOTS_TEXT_SIZE`).

Settings > Game > Shadows turns the shadows on or off. They are off by default, which runs faster; the machine looks a little flatter without them.

## Controls

| Button | Action |
|--|--| 
|D-pad / L-stick|Movement|
|A|Select / Action|
|B|Back|
|Start|Pause / Menu|
|L1 / R1|Scroll (If description too long)|


