## Notes

Zuma Deluxe is PopCap's marble-shooting puzzle game. Match three or more balls before the chain reaches the skull. Thanks to [alula](https://github.com/alula/CircleShootApp) for the reconstruction and [PopLib](https://github.com/teampopwork/PopLib) for the framework.

Game files are not included. Copy the complete `fonts`, `images`, `levels`, `music`, `properties` and `sounds` folders from your own Zuma Deluxe PC installation into `ports/zuma/`.

Pause using **Menu** on screen. Save with **Menu > Back To Main Menu**. Keep `zuma/conf/` when updating. A crash on exit has been reported on R36S and remains under investigation; report problems with `zuma/log.txt`.

Version 0.1.4 keeps the whole cursor on screen at every edge and on square or widescreen displays. Version 0.1.1 fixed the invisible cursor and unresponsive controls on RG CubeXX / Knulli Scarab. Hold X or L1 for precise aiming.

## Controls

| Button | Action |
| --- | --- |
| D-pad / Left stick / Right stick | Move cursor and aim |
| A / R1 | Shoot / select |
| B | Swap ball |
| X / L1 (hold) | Slow cursor |
| Start | Enter |
| Select | Escape |
| Start + Select | Emergency exit |

Use the on-screen keyboard to enter a name.

## Compile

Sources and build requirements: [SaMeiers/zuma36s v0.1.4](https://github.com/SaMeiers/zuma36s/tree/v0.1.4).

```bash
git clone --branch v0.1.4 https://github.com/SaMeiers/zuma36s.git
cd zuma36s
export ZUMA_SYSROOT=/absolute/path/to/bullseye-arm64-sysroot
export ZUMA_WORK="$HOME/zuma36s-build"
bash scripts/build-r36s.sh
bash scripts/build-sdl3-shim.sh
```

Outputs: `build/r36s/zuma.aarch64` and `build/r36s/libs.aarch64/libSDL3.so.0`. Game files are not required to compile.

This product includes portions of the PopCap Games Framework, © 2005-2009 PopCap Games, Inc. All rights reserved. (http://popcapframework.sourceforge.net/).
