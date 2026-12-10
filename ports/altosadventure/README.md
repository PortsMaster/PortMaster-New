## Notes

Experimental bring-your-own-copy port of Alto's Adventure using [PortMaster Unity](https://github.com/wild1walker/portmaster-unity).

Thanks to Snowman and Noodlecake for creating the game and to wild1walker and the PortMaster Unity contributors for the runtime.

Supply your own legally obtained Google Play copy (`base.apk` and `split_config.arm64_v8a.apk`, tested with 1.8.34 / version code 500200) in `altosadventure/gamedata/`.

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
