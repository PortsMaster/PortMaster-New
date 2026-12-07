## Notes

Thanks to [Unique Development Studios AB](https://store.steampowered.com/search/?developer=Unique%20Development%20Studios%20AB) for Ignition, whose miniature-car races combine shortcuts, jumps and track hazards.

Ignition Reloaded is a native C++ reconstruction. Launch **Ignition Reloaded** directly.

Requires ARM64 and native OpenGL ES 3.1 or newer.

Ignition is available on [Steam](https://store.steampowered.com/app/577990/Ignition/)
and [GOG](https://www.gog.com/en/game/ignition). Copy the original game data into
`ports/ignitionreloaded/gamedata`. Keep `game.gog` if loose `DEFAULT.PSQ` or `TEST.PFM`
is absent. Original executables are not used or packaged. The setup has been
verified with Steam data; the GOG installation has not been tested.

From the original game-data directory (`ignition` on Steam), copy these directories with all their contents:

```text
BALTAZAR/
CARS/
FONTS/
GENERAL/
LEVELS/
```

Copy the same directory's `*.PIC`, `*.DAT` and `*.COL` files directly into `gamedata/`.

To enable **GFX OPTIONS → 3DFX PATCH**, optionally copy the original **3dfx Release 3 patch**'s `general/` and `levels/` directories
into `gamedata/`, preserving all subdirectories and `.tfx` files. On Linux these
may sit beside the installation's uppercase `GENERAL/` and `LEVELS/` directories. The game
reads them as one logical tree, preferring lowercase patch paths and falling
back to original files missing from the patch. No renaming or data changes are needed.

Saves are in `ports/ignitionreloaded/saves/`. Player-name entry requires a keyboard.

## Controls

| Button | Built-in RG353 pad | Other mapped controllers |
|--|--|--|
| D-pad | Menu navigation; left/right steer | Menu navigation; left/right steer |
| Left stick left/right | Progressive steering | Progressive steering |
| Right stick | Camera orbit, when available | Camera orbit, when available |
| R1 | Accelerate | Gear up |
| L1 | Brake / reverse | Gear down |
| R2 | Gear up | Accelerate |
| L2 | Gear down | Brake / reverse |
| A | Boost; confirm / yes | Boost; confirm / yes |
| B | Rear view; back / cancel | Rear view; back / cancel |
| X (Controller selected) | Additional gear up | Additional gear up |
| Y (Controller selected) | Additional gear down | Additional gear down |
| Start | Pause / resume | Pause / resume |
| Select | Back / cancel | Back / cancel |
| Start + Select | Quit to frontend | Quit to frontend |

## Network play

Open **Multiplayer → Network** to host or join a LAN race with other
Ignition Reloaded players on Windows or PortMaster.

## In-game benchmark

Choose **Single Player → Benchmark** to measure frame rate over a lap.

## Compile

The Reloaded source is currently private. In an authorized Windows checkout,
place [Zig 0.14.1](https://ziglang.org/download/) in `build/deps/zig/`. With
Python 3.10 or newer, run:

```bash
python -m pip install --target build/deps/python-tools cmake==3.31.6 ninja==1.11.1.4
python tools/portmaster.py build
```

The ARM64 executable is `build/portmaster/reloaded/bin/ignition-reloaded`.
