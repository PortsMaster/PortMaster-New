## Notes

Thanks to adamgryu for creating A Short Hike! Thanks to Knifethrower for contributing GOG Linux support, the startup graphics settings fix, and dArkOS and AmberELEC testing.

## Requirements

- 64-bit ARM (aarch64), glibc 2.30 or newer, and at least 1 GB RAM.
- Free storage for first-time conversion, after copying the game files: about 1.2 GB with the GOG installer, or 900 MB with the Steam files. Most of it is freed again after setup.

## Installation

You need the Linux version of the game, from either [GOG](https://www.gog.com/en/game/a_short_hike) or Steam.

1. Extract the ZIP into your ports directory using PortMaster or place `A Short Hike.sh` and `ashorthike/` in your ports folder.
2. Add the game files, from one of the two stores:

   **GOG:** download the Linux installer, `a_short_hike_1_10_1_patched_85630.sh`, and copy it into `ashorthike/gamedata/` as it is. The port unpacks it on first launch. Other versions may fail assembly hash checks.

   **Steam:** in the Steam desktop client, signed in to an account that owns the game, open `steam://open/console` and enter:
   ```text
   download_depot 1055540 1055543 149383706910377774
   ```
   When the download finishes, open `steamapps/content/app_1055540/depot_1055543` in your Steam installation. Copy `AShortHike_Data` into `ashorthike/gamedata/`. If `MonoBleedingEdge` is beside `AShortHike_Data`, copy it there as well. Other manifests, including the beta, may fail assembly hash checks.
3. Launch A Short Hike—the PortMaster patcher screen will show first-time conversion progress (2–5 minutes). On ROCKNIX/Panfrost, the very first launch after conversion also warms the Mesa shader cache for 1–2 minutes before the title screen appears. If setup fails, see `ashorthike/patchlog.txt` (or `ashorthike/log.txt` for runtime).

The archive contains the launcher, setup helpers, donor Unity 2021.3.45f2 ARM64 runtime package, and ARM64 host components. You only supply the game files. No existing PC save is required or imported.

After first-time setup has completed and the game launches successfully, you may remove the GOG installer (about 224 MiB) or the original Steam files (about 294 MiB) from `ashorthike/gamedata/`. Keep a copy on your computer in case the port needs to be reinstalled or repatched. Keep `ashorthike/player/`, which contains the installed game and its save data.

## Custom translations

A tester confirmed that Korean works with the GOG Linux version. Supply
your own translation CSV.

1. Finish first-time setup and exit the game.
2. Extract the CSV from the translation ZIP. For Korean, rename
   `_LANG_Custom.yarn_lines.csv` to `LANG_Korean.yarn_lines.csv`.
3. Copy it to `ashorthike/player/`, restart the game and select **Korean**
   in the language menu.

Other translations use `LANG_Name.yarn_lines.csv`. Use letters A–Z, a–z
and digits for the name.

If you installed an earlier build without translation support, back up
the entire port folder, including your saves, and run a fresh conversion
in a clean installation. After that, you can add translations by copying
the CSV and restarting the game.

## Steam integration

The specified Steam Linux build has been tested running with the original executable and no running Steam client. The Unity host includes a Steam API stub that answers as a PC without Steam running. Initialization fails ("Steam is not running"), a restart through Steam is declined, and Steam features are unavailable. The stub supplies no user identity, ownership, or DLC. Source: [portmaster-unity/runtime/host/steamstub.c](https://github.com/wild1walker/portmaster-unity/blob/2c02e5b16d94983d487a4ebecb9241661e8ec7c2/runtime/host/steamstub.c).

## Controls

The port uses the standard muOS controller mapping with Xbox glyphs. Use the bottom face button to confirm and Start + Select to exit.

## Performance

The initial settings are threaded rendering, shadows off, and a 30 fps target (`UA_FRAME_RATE=30` and `MALLOC_ARENA_MAX=2`). On 640-pixel-wide H700 handhelds using the proprietary Mali driver, such as the RG35XX H running muOS, the initial render width is 480 pixels (Medium Rare). Other hardware, including RK3326 and H700 with Panfrost, starts at a conservative 240 pixels. The game may label this custom width as `??? (240)`. Existing player graphics settings are preserved. To override the launch settings, create an optional `ashorthike/port.env` with shell exports. Keep zram/swap enabled on 1 GB handhelds, and avoid raising Pixel Width or enabling Shadows on Mali-G31 Panfrost if frame times drop below 30 fps.

The installed port has been exercised on the RG35XX H running muOS and ROCKNIX (Mainline/Panfrost). See the licenses directory for runtime components.

Screens narrower than 4:3 automatically use a 16:9 viewport with black bars above and below, matching the aspect assumed by the original game menus. A 720×720 screen uses an approximately 720×404 viewport. Native 4:3 and wider screens use the full display. Players who prefer a larger gameplay area on a square screen can set `export UA_ASPECT=4:3` in `ashorthike/port.env`, though some long menus may clip. To force 16:9 on any display, set `export UA_ASPECT=16:9`, or use `export UA_ASPECT=` for the native aspect.

## Launch options

The gamepad-navigable [gamepad-picker](https://github.com/Cebion/gamepad-picker) by Cebion appears before every launch as a single settings screen. Use the D-pad to move between options and left/right (or A) to change a value. Select **Launch Game** to start. On the first launch, the picker uses the automatic aspect and current game settings. After selecting **Launch Game**, the picker remembers your aspect, frame rate and resolution for the next launch. Available choices:

- Aspect: automatic, native fullscreen, 4:3 or 16:9.
- Frame rate: 30 FPS, 60 FPS, VSync (display refresh), or No VSync (Unlimited). Unlimited disables EGL VSync and uses the framebuffer mailbox mode, with an effectively uncapped 1000 FPS target because Unity Android requires a positive value. Screen tearing may occur.
- Resolution: Native, 240×135, 384×216, 480×270, 640×360, or 960×540. Native uses the viewport width, and the other values are the game's internal pixel resolutions. Aspect controls the displayed viewport. The last selected resolution is shown directly.

The selected frame rate, VSync setting and any explicit render resolution update only their corresponding game preferences. The game's shadows, effects, other settings and save data are preserved. Press B to cancel without saving changes. If the picker fails to start, the port uses its normal defaults. The settings-screen changes to gamepad-picker are included as a patch in `ashorthike/source/gamepad-picker-settings.patch`, based on upstream commit `8aa4351`.

## Compile

The ARM64 host, converter, and Mono bridge are built from [portmaster-unity](https://github.com/wild1walker/portmaster-unity). The package includes those binaries. The included setup script converts the supplied files on the handheld on first launch. The `licenses/Mono-source.txt` file identifies the Mono and dependency revisions used for the included runtime.
