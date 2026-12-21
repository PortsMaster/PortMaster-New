# Freedom Planet (64-bit / Box64 Port)

## Overview
This is a 64-bit (`aarch64`) port of Freedom Planet using **Box64** and **gl4es**, designed for 64-bit handheld firmwares (such as TrimUI Smart Pro / Smart Pro S, CrossMix, muOS, Knulli, ROCKNIX, and ArkOS).

## Installation
1. Obtain the **Linux v1.21.5** build (`25 July 2017`, dynamically linked with SDL2) of Freedom Planet via Steam Console (`steam://nav/console`) or SteamCMD:
   ```text
   download_depot 248310 248312 898757058428446419
   ```
   *(Note: Newer Steam builds with statically linked SDL2 are not supported by this KMSDRM patch).*
2. Copy the following game files from `depot_248312` into `ports/freedomplanet/gamedata/`:
   - `Assets.dat`
   - `Data/` (folder)
   - `bin64/` (folder containing `Chowdren` and `libsteam_api.so`)
3. Launch **Freedom Planet** from the Ports menu on your handheld.

## First-Run Auto-Patcher
On the first launch, `Freedom Planet.sh` automatically creates a backup (`bin64/Chowdren.bak`) and patches `bin64/Chowdren` to:
- Bypass legacy desktop GLEW extension checks;
- Remove conflicting `SDL_GL_SetAttribute` flags for KMSDRM;
- Set native fullscreen resolution (`SDL_WINDOW_FULLSCREEN`) matching your device's screen (`$DISPLAY_WIDTH` x `$DISPLAY_HEIGHT`);
- Prevent the engine from resetting the window back to `426x240`.

## Controls
- **D-Pad / Left Stick:** Move
- **A / B / X / Y:** Jump, Attack, Special, Guard (configurable in-game)
- **Start:** Pause / Menu
- **Select + Start (or Menu + Start):** Exit game