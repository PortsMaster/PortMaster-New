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
| D-Pad / Left Stick | Move touch cursor |
| A | Tap / Hold (jump / backflip) |
| Select + Start | Quit |

## Compile

The shared runtime includes a [Steam compatibility stub](https://github.com/wild1walker/portmaster-unity/blob/2c02e5b16d94983d487a4ebecb9241661e8ec7c2/runtime/host/steamstub.c) that answers as a PC without a running Steam client. Initialization fails and the stub declines requests to restart through Steam.

Built from [PortMaster Unity](https://github.com/wild1walker/portmaster-unity) commit `2c02e5b16d94983d487a4ebecb9241661e8ec7c2` with `patches/alto-runtime.patch` applied (`GLIBC_2.30` target).
