## Notes

Experimental bring-your-own-copy port of Alto's Odyssey using [PortMaster Unity](https://github.com/wild1walker/portmaster-unity).

## Setup

Install your own [Google Play copy of Alto's Odyssey](https://play.google.com/store/apps/details?id=com.noodlecake.altosodyssey) on an ARM64 Android device. Export an `.apks` backup with all its split APKs, send it to your computer with LocalSend, and copy it to `altosodyssey/gamedata/`. You can also copy the base APK and its matching `split_config.arm64_v8a.apk` into that folder. Launch the port to import the files.

If setup reports only `armeabi-v7a`, re-export the game from an Android device that receives the ARM64 split. The export must contain `arm64-v8a` native libraries.

Tested with Google Play version 1.0.45 (version code 110).

Tested on Anbernic RG35XX H (muOS 2606.0 Andromeda, 640x480) with working Wwise audio via the `libaaudio.so` SDL2 shim and `UA_MAX_DT=0.05`.

## Controls

| Button | Action |
| --- | --- |
| D-Pad / Left Stick | Navigate menus |
| A | Confirm / jump / hold to backflip |
| B | Toggle wingsuit (when charged / icon shown) |
| Start | Pause / resume |
| A (Photo Mode) | Take photo |
| B (Photo Mode) | Close photo preview / resume the run |
| A (Wingsuit) | Hold to pull up / loop; release to dive |
| Y | Toggle touch cursor for touch-only screens |
| D-Pad / Left Stick (cursor) | Move cursor |
| A (cursor) | Tap / hold |
| Select + Start | Quit |

## Wingsuit

Once unlocked and your scarf is fully charged (wingsuit icon lit), press B during gameplay to toggle the wingsuit on or off without using the touch cursor. Hold A to pull up/loop and release to dive.

## Photos

Photos are saved automatically as PNG files in the port's `altosodyssey/photos/` directory when the photo preview appears. You can copy them from the handheld's storage. Press B to return from the preview to the camera, then B again to resume gameplay.

## Compile

The shared runtime includes a [Steam compatibility stub](https://github.com/wild1walker/portmaster-unity/blob/2c02e5b16d94983d487a4ebecb9241661e8ec7c2/runtime/host/steamstub.c) that answers as a PC without a running Steam client. Initialization fails and the stub declines requests to restart through Steam.

Built from [PortMaster Unity](https://github.com/wild1walker/portmaster-unity) commit `2c02e5b16d94983d487a4ebecb9241661e8ec7c2` with `patches/alto-runtime.patch` and `patches/photo-mode-controller.patch` applied (`GLIBC_2.30` target). The controller patch uses Unity IL2CPP to detect the active camera screen, handle Photo Mode shutter and back buttons, save captured PNGs, and toggle the wingsuit directly during gameplay (`UA_ODYSSEY_WINGSUIT_KEY`).
