## Notes

Thanks to adamgryu for creating A Short Hike!

## Installation

1. Extract the ZIP into your ports directory using PortMaster or place `A Short Hike.sh` and `ashorthike/` in your ports folder.
2. Copy the Steam Linux depot 1055543 game files (current public branch manifest `149383706910377774`: `AShortHike_Data`, or the entire depot folder) into `ashorthike/gamedata/`. Note: the `beta` branch manifest may fail assembly hash checks.
3. Launch A Short Hike—the PortMaster patcher screen will show first-time conversion progress (2–5 minutes). On ROCKNIX/Panfrost, the very first launch after conversion also warms the Mesa shader cache for 1–2 minutes before the title screen appears. If setup fails, see `ashorthike/patchlog.txt` (or `ashorthike/log.txt` for runtime).

The archive contains the launcher, setup helpers, donor Unity 2021.3.45f2 ARM64 runtime package, and ARM64 host components. You only supply the Steam game files. No existing PC save is required or imported.

## Controls

The port uses the standard muOS controller mapping with Xbox glyphs. Use the bottom face button to confirm and Start + Select to exit.

## Performance

The initial settings are threaded rendering, a 240-pixel render width, shadows off, and a 30 fps target (cap `UA_FRAME_RATE=30` and `MALLOC_ARENA_MAX=2` are set by default). To override the launch settings, create an optional `ashorthike/port.env` with shell exports. The game may label the custom width as `??? (240)`. Keep zram/swap enabled on 1 GB handhelds, and avoid raising Pixel Width or enabling Shadows on Mali-G31 Panfrost if frame times drop below 30 fps.

The installed port has been exercised on the RG35XX H running muOS and ROCKNIX (Mainline/Panfrost). See the licenses directory for runtime components.

## Compile

The ARM64 host, converter, and Mono bridge are built from [portmaster-unity](https://github.com/wild1walker/portmaster-unity). The package includes those binaries. The included setup script converts the supplied files on the handheld on first launch. The `licenses/Mono-source.txt` file identifies the Mono and dependency revisions used for the included runtime.
