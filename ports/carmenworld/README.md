## Notes

Thanks to Broderbund and the original creators of Where in the World is Carmen Sandiego for the game!
This port ships only an engine. It contains none of the game's art, text or music: on the first start it builds them on
the device from the player's own disk images.

## First start

1. Put your own game disk image and data disk image (.dsk files) into `carmenworld/disks/`.
2. Start the game. A progress screen shows while the data is built (this can take a minute or so).
3. After that it starts normally. The built files stay in the `carmenworld` folder; delete `world.lua` to build again.

## Controls

| Button | Action |
|---|---|
| D-pad | Move the highlight / choose letters |
| A | Confirm |
| B | Back / delete a letter |
| X | Change palette |
| Start | Options menu |
| Volume buttons | Change game volume (if the device sends them to the game) |

On the first run the game asks you to press a button for each action. Delete `conf/controls.cfg` to redo it.
The options menu has Palette, Sound, Volume, Roster, Hall of Fame, Controls, New Detective and Quit.

## Saves

Everything is kept in `carmenworld/conf/`: save.cfg, roster.cfg, hall.cfg, controls.cfg.
