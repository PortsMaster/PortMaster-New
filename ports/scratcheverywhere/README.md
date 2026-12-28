## Notes

[Scratch Everywhere!](https://github.com/ScratchEverywhere/ScratchEverywhere) plays Scratch 3 projects natively. Copy `.sb3` files into `ports/scratcheverywhere/scratch-everywhere/` and pick one from the main menu. Settings are kept in `ports/scratcheverywhere/conf/`.

Thanks to the Scratch Everywhere! contributors.

## Controls

| Button | Action |
|--|--|
| D-pad / left stick | arrow keys |
| A, B, X, Y | a, b, x, y |
| L1 / R1 | l / r |
| R2 | f |
| Start / Select | 1 / 0 |
| L2 | mouse mode on/off |
| Mouse mode: D-pad / R2 | move the pointer / click |
| Select + Start | quit |

Every button can be mapped to another Scratch key per project in the project's settings menu. The analog sticks also work as joysticks in projects that read them.

## Compile

Built in a Debian bullseye arm64 chroot from upstream commit 1a280b66 with `SE_RENDERER/WINDOWING/AUDIO_ENGINE=sdl2`, SDL2 linked against the CFW's shared libSDL2 (`CATALOG_SDL2_REQ_TYPE=SHARED`), `SE_HAS_MOUSE=OFF SE_HAS_TOUCH=OFF` (on-screen pointer) and the patches in tools-src/patches: D-pad sends arrow keys by default, the controls menu records the button pressed, L2 mouse mode.
