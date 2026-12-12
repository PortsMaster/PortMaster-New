## Notes

Thanks to [uprc](https://uprc.itch.io/) for creating Blackmoon Prophecy Remake, a full remake of their 2011 Final Fantasy fan game, rebuilt in RPG Maker MV with unique gear hidden in most of its dungeons.

This port runs the game natively with [PMJS](https://github.com/bbbreaddd/pmjs) by bread.

Get the game for free from [itch.io](https://uprc.itch.io/blackmoon-prophecy-remake).

Create `ports/blackmoonprophecyremake/gamedata/` if needed, then copy your game folder (the one that contains `Game.exe` and the `www` folder) into it.
Ex. `ports/blackmoonprophecyremake/gamedata/Blackmoon Prophecy Remake`

For a more minimal install, copy just the `www` folder to the `gamedata` folder.
Ex. `ports/blackmoonprophecyremake/gamedata/www`

The first boot prepares assets and can take a few minutes.
Saves are stored in `ports/blackmoonprophecyremake/saves/`. To carry on from the PC version, copy the files from the game's `www/save` folder there.

The world map and the other Mode 7 areas are drawn top-down instead of in 3D.

## Controls

| Key | Action |
|--|--|
| D-Pad / Left Stick | Movement |
| A | Confirm / Action |
| B | Cancel / Back |
| X | Dash |
| Y | Menu |
| L1 / R1 | Previous / Next page |
| Start | Menu / Pause |
| Select + Start | Exit |
| Home + A | Runtime settings |

## Compile

```bash
git clone https://github.com/bbbreaddd/pmjs.git
cd pmjs
python3 tools/dependencies.py
./build.sh --target arm64
```
