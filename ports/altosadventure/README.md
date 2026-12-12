## Notes

Experimental bring-your-own-copy port of Alto's Adventure using [PortMaster Unity](https://github.com/wild1walker/portmaster-unity).

Thanks to Snowman and Noodlecake for creating the game and to wild1walker and the PortMaster Unity contributors for the runtime.

Install Alto's Adventure on your own ARM64 Android device. [Google Play listing](https://play.google.com/store/apps/details?id=com.noodlecake.altosadventure)

Export an `.apks` backup of the installed game that includes the base APK and all its split APKs. Send the backup to your computer with LocalSend, copy it into `altosadventure/gamedata/`, and launch the port.

Tested with Google Play version 1.8.34 (version code 500200).

Tested on Anbernic RG35XX H (muOS 2606.0 Andromeda, 640x480) with working audio via the `libaaudio.so` SDL2 shim.

## Known issue

On the Powkiddy X55 running ROCKNIX with libmali, the background can scale incorrectly. The tester confirmed correct rendering with Panfrost on the same device.

## Controls

| Button | Action |
| --- | --- |
| D-Pad / Left Stick | Move touch cursor |
| A | Tap / Hold (jump / backflip) |
| Select + Start | Quit |

## Compile

Built from [PortMaster Unity](https://github.com/wild1walker/portmaster-unity) commit `2c02e5b16d94983d487a4ebecb9241661e8ec7c2` with `patches/alto-runtime.patch` applied.
