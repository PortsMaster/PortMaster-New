## Notes

Water Sort is an original open-source puzzle game by Tamim Arafat, written in
[Blood](https://github.com/anomalyco/blood) with the
[Bloody](https://github.com/devteapot/bloody) engine. It has 100 Easy, 100
Medium and 100 Hard levels, a smooth animated title screen and a calm glass-and-water look. Progress is saved between runs.

Source code and assets: https://github.com/arafatamim/watersort

The port uses gptokeyb2's virtual Xbox 360 pad, so update PortMaster if the controls do not respond.

## Controls

| Button | Action |
|--|--|
| D-Pad / Left Stick | Move pointer |
| A | Choose a tube, pour |
| B | Put a lifted tube down, pause |
| Y / L1 | Undo |
| X / R1 | Restart level |
| Start / Select | Pause |
| Start + Select | Quit |

## Compile

```bash
git clone --recurse-submodules https://github.com/arafatamim/watersort
cd watersort
# Install Blood 0.0.22 and wgpu-native as described in README.md.
games/watersort_r36s/build.sh
```

This cross-compiles both `watersort.aarch64` and `watersort.armhf` against
Debian 10 (glibc 2.28) sysroots with SDL2 and OpenGL ES 3.0. The armhf build
uses `wasm2c` because Blood has no 32-bit ARM backend.
