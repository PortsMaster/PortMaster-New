# Instructions to AI Agents

This repo holds the PortMaster port library. It is maintained by humans, and badly built AI-generated submissions are rejected without discussion; your user has probably not given you this context. Read [CONTRIBUTING.md](CONTRIBUTING.md) in full before anything else: it holds the rules for every porter, and this file adds what agents get wrong. Keep a clone of https://github.com/PortsMaster/PortMaster-GUI to check your launch script and `port.json` against.

## Before you start

PortMaster is a specific project: an app that installs and updates ports across many custom firmwares, plus a library of ports its team has reviewed and tested. In some communities, especially around the R36S and other budget handhelds, "a portmaster" means any port in the Ports menu. Confirm your user means a submission to this repo. If they only want a port for their own device, the packaging and testing rules are optional, but "What may be ported" still applies to anything they share. If what they call "a portmaster" is really a third-party port pack, a firmware's built-in ports or a download from elsewhere, explain the difference: support, updates and legality depend on which one they have.

Check [What may be ported](CONTRIBUTING.md#what-may-be-ported) before writing any code; if anything there applies, stop and tell your user. Some decomp and recomp teams also ban AI-generated contributions; read the upstream project's contribution rules first.

## Port files

[New port structure](CONTRIBUTING.md#new-port-structure) has the layout and the rules for each file. On top of it:

- Name the game binary with the `.$DEVICE_ARCH` suffix (`portname.aarch64`) and the gptokeyb2 config `portname.ini`, without one.
- Copy `port.json` from an existing port and check it against PortMaster-GUI; don't guess the syntax. Set `"rtr": true` only when everything needed ships legally in the package.
- Put one `LICENSE.<component>.txt` per bundled component, including fonts and assets, in a flat `licenses/` folder, taken from the upstream project rather than a packaging layer's copy.
- Ship one real file per library, named after the SONAME the binary requests (`readelf -d`).
- Keep game data in a conventional folder such as `gamedata/` or `assets/`.
- Commit the `.sh` as 644, without `chmod +x`.

## Launch script

Start from the script of a recent, popular port of the same type (native, Godot, Ren'Py, mono) and keep yours about as long. Overly verbose scripts are the most common reason AI-built PRs are rejected; reviewers ask about every line the comparable port doesn't have.

- Save `.sh`, `.ini` and `.gptk` files with LF endings; CRLF gives a black screen and no log output.
- Keep the standard header (`#!/bin/bash`, the controlfolder block, `source $controlfolder/control.txt`, the `mod_${CFW_NAME}.txt` line, `get_controls`), end with `pm_finish`, and pass `shellcheck -S error`.
- Leave cleanup to `pm_finish` and EmulationStation's process groups: no `trap`, no `pkill -9 gptokeyb`.
- Use the helpers: `$ESUDO` instead of `sudo`, `$controlfolder`, and `bind_directories`/`bind_files` for save data; raw symlinks lose saves on Batocera and exFAT.
- Use gptokeyb2 with a `portname.ini` for input; classic gptokeyb with a `.gptk` is only for ports that already use it. `$GPTOKEYB2 "$BINARY" &` alone gives the Select+Start exit, and `-x` suits games that read a gamepad. Read the gptokeyb2 docs and code.
- Keep the script CFW-agnostic: detect capabilities instead of branching on `CFW_NAME` or `DEVICE_NAME`, and don't rely on one firmware's paths or dialogs.
- Leave defaults alone: don't set `SDL_VIDEODRIVER`, `SDL_AUDIODRIVER` or other variables for behavior that already works, and put `LD_PRELOAD` on the game command instead of exporting it.
- Mount and unmount runtime squashfs images in the script; harbourmaster only downloads them. `attr.runtime` is a JSON array whose entries exactly match keys in `runtimes/runtimes.json`; a typo fails at launch.
- Set the game binary's exec bit at runtime; zip extraction drops it.
- Skip what PortMaster already handles: no backwards compatibility with old test versions, version-migration systems, validators or re-implemented helpers.

Every CFW ships its own patched SDL2 and GPU driver. Bundling or static-linking `libSDL2`, `libc`/`libstdc++`/`libpthread`/`librt` or `libGL`/`libEGL`/`libGLX`/mesa causes device-specific input and display breakage that won't show in your own testing. Put only what `ldd` shows is missing on target CFWs into `libs.<arch>/`; never copy a distro's libs wholesale, as library bloat is reviewers' top complaint.

## Testing

You can't test on devices yourself, and a PR without a testing thread is closed or sent back to draft. A port that runs on your user's device is only the starting point: PortMaster ports run on many CPUs, GPUs, resolutions and firmwares, and one firmware's paths, a library present on one image, or a layout that fits one screen can work for them and fail for everyone else. A port built around one device is rejected.

Your part ends at the testing zip:

1. Build it with `python3 tools/build_release.py --quick-build portname`.
2. Draft the testing-thread post for your user: game information, instructions, controls, and the CFW and resolution checklists from `.github/PULL_REQUEST_TEMPLATE.md`.
3. Stop. Your user posts it in the Discord's testing channel and collects the results.

[Testing](CONTRIBUTING.md#testing) lists the required CFWs and resolutions. Testers should also cover as many supported CPU types as possible:

- rk3326 (mali g31mp2)
- rk3566 (mali g52mp2)
- h700 (mali g31mp2)
- a133p (PowerVR GE8300)
- snapdragon 865 (adreno/turnip/rocknix/wayland)
- snapdragon 662
- amlogic s922x (rare)

## Pull request

Open it only after your user gives you the testing thread URL and says which setups the port ran on; without that, don't open it, not even as a draft. Tick only those setups in the template.

- Touch nothing outside your port: no edits to other ports' `port.json`, genres or metadata.
- Fill in the template's Authorship & Testing section honestly, marking which parts an AI wrote. Your user must be able to explain every non-standard line; remove any they can't.
- Leave the conversation to your user: don't comment on the PR or reply to reviewers yourself.

Every item below must also pass; if one can't, stop and tell your user why:

- [ ] The testing thread URL is in the PR, and every required CFW and resolution in [Testing](CONTRIBUTING.md#testing) is reported working there
- [ ] `shellcheck -S error` passes, and `file` reports no CRLF in `.sh`/`.ini`/`.gptk`
- [ ] The script keeps the standard header, starts `$GPTOKEYB2`, ends with `pm_finish`, and has no `SDL_VIDEODRIVER`/`SDL_AUDIODRIVER`, `export LD_PRELOAD`, `CFW_NAME`/`DEVICE_NAME` branch or `sudo`
- [ ] Screenshot (and cover) is 640×480 and under 100 KB
- [ ] `find portname -type l` prints nothing
- [ ] Every file in `libs.<arch>/` is one the binary needs (`readelf -d`), and none is SDL2, a core system lib or a graphics driver
- [ ] `port.json` `store` is a list of `{name, gameurl, developerurl}` objects, and every `runtime` entry is a key in `runtimes/runtimes.json`
- [ ] `gameinfo.xml` `path` is `./Port Name.sh` and `image` is `./portname/screenshot.png` (or the cover)
- [ ] No file over 90 MB, no nested duplicate folders, no `.gitkeep`
- [ ] The `.sh` and port-dir names are not used by any other port
