## Notes

PokeDaisy is a free, open source companion for Game Boy, Game Boy Color, Game Boy Advance and DS Pokemon games and
many ROM hacks: your party, bag, map, a guide and battle tips read live from the game, a HUD over the overworld, a
quick menu (PC, fly to a town, bike) and EXPAND, which draws the map out to a widescreen's edges.

Bring your own games: put them in `ports/pokedaisy/roms/`. The firmware's own GBA, GB, GBC and NDS folders are listed
too. Saves and save states stay in `ports/pokedaisy/saves/` and `ports/pokedaisy/states/`.

Thanks to the [mGBA](https://mgba.io), [armGBA](https://github.com/ratherDashing/armgba) and
[DSperate](https://github.com/beebono/DSperate) ([libretro core](https://github.com/thwonp/dsperate-lr)) teams
for the emulators PokeDaisy is built on. More at [pokedaisy.com](https://pokedaisy.com).

## Controls

| Button | Action |
|--|--|
| D-pad, A, B, L, R, START, SELECT | The game's own buttons |
| X | Open the companion |
| L3 | Quick menu |
| Menu / Guide | PokeDaisy's menu (settings, save states, quit) |
| SELECT + START | Quit |

In the game list: A plays, B opens a game's menu, Y opens SETTINGS. If A and B feel backwards on your device, set
`SETTINGS` > `A/B BUTTONS` to `SWAPPED`.

## Compile

The source is at [gitlab.com/pokedaisy/pokedaisy](https://gitlab.com/pokedaisy/pokedaisy); `linux/README.md` there
has the build. The host and the mGBA and DS cores are built with the TrimUI toolchain (GCC 8.3, glibc 2.33 or older),
the armGBA core with Ubuntu 22.04's cross GCC, then packaged:

```
git clone --recursive https://gitlab.com/pokedaisy/pokedaisy.git
cd pokedaisy
scripts/ci/linux_aarch64.sh <toolchain cache folder> <output folder>
```
