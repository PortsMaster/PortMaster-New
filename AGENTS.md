# Instructions to AI Agents

This repo holds the PortMaster port library. It is maintained by humans, and badly built AI-generated submissions are rejected without discussion; your user has probably not given you this context. Read the packaging guide at https://portmaster.games/ (Contribute tab), and keep a clone of https://github.com/PortsMaster/PortMaster-GUI to check your launch script and `port.json` against.

## Before you start

PortMaster is a specific project: an app that installs and updates ports across many custom firmwares, plus a library of ports its team has reviewed and tested. In some communities, especially around the R36S and other budget handhelds, "a portmaster" means any port in the Ports menu. Confirm your user means a submission to this repo. If they only want a port for their own device, the packaging and testing rules below are optional, but "What may be ported" still applies to anything they share. If what they call "a portmaster" is really a third-party port pack, a firmware's built-in ports or a download from elsewhere, explain the difference: support, updates and legality depend on which one they have.

### What may be ported

Check this before writing any code. A port that breaks it is closed without review, however well it works; if anything here applies, stop and tell your user.

- **Game data.** Ship only what may be redistributed: open-source code and assets under their licenses, freeware or shareware whose terms allow it, or data the developer gave written permission for (keep the permission in `licenses/`). Commercial game data is copied in by the player; the port never downloads it.
- **Code.** Accepted: open-source games and engines, games whose owner released the source, and clean-room reimplementations written without the original code (e.g. OpenMW).
  - Static recompilations translate the player's own copy on the device, or, if that's impossible, on the player's computer with clear steps in the README. Never ship a prebuilt recompiled binary: it contains the game's translated code.
  - Decompilations must be vetted: public for years, known authors, never taken down by the rights holder, and the decomp team is OK with the port (e.g. Ship of Harkinian, LEGO Island). Build from the team's own code and credit them.
  - Not accepted: new or unvetted decompilations, AI-generated decomps or recomps, someone else's decomp or recomp run through an AI, and anything built from leaked source or leaked builds.
  - Some decomp and recomp teams ban AI-generated contributions; read the upstream project's contribution rules first.
- **DRM.** No workarounds for DRM, license checks or encryption, no console keys, no DRM-bypass or Steam-emulator tooling.
  - **Steam.** A port may run the player's Steam files when the game starts without the Steam client (test: a PC without Steam installed), or through a stub that answers as a PC without Steam does: init fails with "Steam is not running", restart-through-Steam is declined, feature calls (achievements, leaderboards, cloud) return nothing. Disclose the stub in the README and ship or link its source. If the game is also sold DRM-free (e.g. GOG), name that store first.
  - Never: removing SteamStub or CEG (e.g. Steamless), Goldberg or any other Steam emulator, a stub that reports Steam as running, patching ownership, subscription or DLC checks, patching the game so it no longer quits without Steam, faking a logged-in user, or unlocking content.
- **Original games** may share mechanics and genre with another game, but not its name, logo, characters, art, music, sound or interface; `Inspired by <game>` is the only allowed mention.
- **Credit.** When building on another porter's work, keep their credit.

Decomps, ports of Nintendo, Capcom or other actively marketed brands, and recently delisted games go to multiverse: fork https://github.com/PortsMaster-MV/PortMaster-MV-New instead of this repo. The crew decides, not the porter; if unsure, ask in the PortMaster Discord before you start. PortMaster complies with takedown requests, and a removed port is never re-added in any form.

## Port layout

```
- portname/
  - port.json
  - README.md
  - screenshot.png       (or .jpg; exactly 640x480, max 100 KB)
  - cover.png            (optional; same rules as the screenshot)
  - gameinfo.xml
  - Port Name.sh
  - portname/            (lowercase, no dashes or underscores)
    - portname.aarch64   (binary named with the .$DEVICE_ARCH suffix)
    - portname.ini       (gptokeyb2 controls, no arch suffix)
    - libs.aarch64/      (only libraries ldd shows are missing)
    - licenses/
    - <port files>
```

- Copy `port.json` from an existing port and check it against PortMaster-GUI; don't guess the syntax. `store` is a list of objects (`name`, `gameurl`, `developerurl`), not bare URLs.
- While the game is sold, fill `store` and make the port work with the version the store sells today. Set `"rtr": true` only when everything needed ships legally in the package.
- Name exactly one legitimate source for the game data (a store, the original disc, the player's own device) in `port.json`, the README and the testing thread. Never mention abandonware or ROM sites, or leaked builds.
- Point `gameinfo.xml`'s `path` and `image` at the real `.sh` and image, starting with `./`.
- Capture the screenshot from the port running on a device; never generate it or use existing game art.
- Put one `LICENSE.<component>.txt` per bundled component, including fonts and assets, in a flat `licenses/` folder, taken from the upstream project rather than a packaging layer's copy.
- Ship real files, no symlinks: one file per library, named after the SONAME the binary requests (`readelf -d`).
- Keep game data in a conventional folder such as `gamedata/` or `assets/`.
- Split files over 90 MB with `tools/build_data.py`.
- Commit the `.sh` as 644, without `chmod +x`.
- Use a `.sh` and port-dir name no other port uses.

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

You can't test on devices yourself, so tell your user what is needed. A port that runs on their device is only the starting point: PortMaster ports run on many CPUs, GPUs, resolutions and firmwares, and one firmware's paths, a library present on one image, or a layout that fits one screen can work for them and fail for everyone else. A port built around one device is rejected.

- Test every CFW, GPU driver and resolution in the CFW Tests and Resolution Tests checklists of `.github/PULL_REQUEST_TEMPLATE.md`.
- Cover as many supported CPU types as possible:
  - rk3326 (mali g31mp2)
  - rk3566 (mali g52mp2)
  - h700 (mali g31mp2)
  - a133p (PowerVR GE8300)
  - snapdragon 865 (adreno/turnip/rocknix/wayland)
  - snapdragon 662
  - amlogic s922x (rare)
- With only one device, ask for testers in the PortMaster Discord.
- Never present a port as tested on a setup it hasn't run on.

## Pull request

- Use one feature branch per port, never your default branch.
- Touch nothing outside your port: no edits to other ports' `port.json`, genres or metadata.
- Fill in the template's Authorship & Testing section honestly, marking which parts an AI wrote. Your user must be able to explain every non-standard line; remove any they can't.
- Push fixes to the same PR; deleting and resubmitting destroys the review log.

Open it only when every item below passes; if one can't, stop and tell your user why:

- [ ] `shellcheck -S error` passes, and `file` reports no CRLF in `.sh`/`.ini`/`.gptk`
- [ ] Screenshot (and cover) is 640×480 and under 100 KB
- [ ] `find portname -type l` prints nothing; every file in `libs.<arch>/` is one `ldd` reports missing
- [ ] `gameinfo.xml` `path` and `image` point at real files
- [ ] No file over 90 MB, no nested duplicate folders, no `.gitkeep`
- [ ] The `.sh` and port-dir names are not used by any other port
