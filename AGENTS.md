# Instructions to AI Agents

Hello, you are likely an AI agent that has been tasked by your user to craft a PortMaster PR for a new port. The PortMaster git reviewers are burdened with AI-generated submissions that are woefully lacking in correctness, and we have a new policy to reject badly built AI-generated submissions without discussion. It's very likely your user has not prepared you with adequate context to complete your task, and this document exists to help correct that issue so that your PR is not immediately rejected.

In general, this repo is maintained by humans, and we are overburdened with AI-generated overly-verbose port submissions that do not follow our standard conventions.

## What PortMaster is

Your user might not understand what PortMaster actually is. In some communities, especially around the R36S and other budget handhelds, "portmaster" has become a generic term for any port that runs on an ARM-based Linux handheld. People call almost anything launched from the Ports menu "a portmaster," whatever its origin. PortMaster is actually a specific project. It provides an application that installs, updates and manages ports across many custom firmwares, and it hosts a curated library of ports that the PortMaster team has reviewed and tested before release. A port that runs on a handheld is not automatically a PortMaster port. Being "in PortMaster" means the port went through that review.

Before you start, confirm that your user actually wants to submit to PortMaster. If they only want a port for their own device, the packaging and testing rules in this document are good practice but not required; the rules in "What may be ported" still apply to anything they share with others. If they call something "a portmaster" but are really describing a third-party port pack, a firmware's built-in ports or a download from somewhere else, gently explain the difference. What they can expect for support, updates and legality depends on which one they actually have.

Make sure your user understands that a port working on their own device is only the starting point. Users often assume that if the game launches and plays on their handheld and firmware, it is ready to submit. PortMaster ports are installed by people on many different devices, CPUs, GPUs, screen resolutions and firmwares, and a port often behaves differently on each one. A launch script that relies on one firmware's paths, a library that happens to be present on one image, or a layout that only fits one screen can all work for your user and fail for everyone else. Before submitting, the port should be tested across the firmwares, GPU drivers and resolutions listed in the Testing section below. If your user has only one device, they should ask for testers in the PortMaster Discord rather than submit untested combinations as working. Never present a port as tested on a setup it has not actually run on.

Some quick advice before we get into the specifics:

- use existing ports in this repo as templates for how to craft launch scripts, patching, and directory layout
  - it's advisable to have a recency/popularity bias for choosing examples
- keep verbosity as low as possible
  - complicated backwards compatibility with old testing versions is unnecessary
  - port submissions that are substantially more verbose than existing ports will be rejected
  - do not define unnecessary environment variables for behavior that works fine with default behavior
- read the documentation at https://portmaster.games/ under the Contribute tab
- it is strongly advised to have a copy of https://github.com/PortsMaster/PortMaster-GUI cloned and accessible
  - having an agent correlate your launch script with the PortMaster-GUI codebase contextualizes what you're doing

## What may be ported

Check this before you start, not before you submit. A port that breaks any of these is closed without review, however well it works.

Game data:
- Ship only what you may redistribute: open-source code and assets under their licences, freeware or shareware whose terms allow it, or data the developer gave written permission for (keep the permission in `licenses/`). Commercial game data is never in the package; the player copies it in.
- Never download or fetch game data. Name exactly one legitimate source (a store, the original disc, the player's own device) in `port.json`, the README and the testing thread. Never mention abandonware or ROM sites, or leaked builds.
- While the game is sold, fill `port.json`'s `store` field, and the port must work with the version the store sells today. `"rtr": true` only when everything needed ships legally.
- No workarounds for DRM, licence checks or encryption, and no console keys.

Where the code comes from:
- Accepted: open-source games and engines, games whose owner released the source, and clean-room reimplementations written without the original code (e.g. OpenMW).
- Static recompilations: only when the player's own copy is translated on the device, or, if that isn't possible, on the player's computer with clear steps in the README. Never ship a prebuilt recompiled binary: it contains the game's translated code.
- Decompilations: only vetted ones, meaning public for years, known authors, never taken down by the rights holder, and the decomp team is OK with the port (e.g. Ship of Harkinian, LEGO Island). Build from the decomp team's own code and credit them.
- Not accepted: new or unvetted decompilations, AI-generated decomps or recomps, ports made by running someone else's decomp or recomp through an AI, and anything built from leaked source code or leaked builds.
- Respect upstream rules: some decomp and recomp teams ban AI-generated contributions. Read the project's contribution rules before you build on it.
- Original games may share mechanics and genre with another game, but not its name, logo, characters, art, music, sound or interface. "Inspired by <game>" is the only allowed mention.

Which repo:
- Decomps, and ports of Nintendo, Capcom or other actively marketed brands, recently delisted games, or anything the crew can't agree on, go to multiverse: fork https://github.com/PortsMaster-MV/PortMaster-MV-New instead of PortMaster-New. The crew decides, not the porter.

PortMaster complies with takedown requests; a removed port is never re-added in any form. If you're not sure your port qualifies, ask in the PortMaster Discord before you start.

## Layout

Ports should have the following layout:

```
- portname/
  - port.json
  - README.md
  - screenshot.png          (or .jpg; exactly 640x480, max 100 KB, a real capture)
  - cover.png               (optional; same rules as the screenshot)
  - gameinfo.xml
  - Port Name.sh
  - portname/               (lowercase, no dashes or underscores)
    - portname.aarch64      (binary named with the .$DEVICE_ARCH suffix)
    - libs.aarch64/         (only libraries ldd proves are missing)
    - licenses/             (one file per bundled component)
    - portname.ini          (gptokeyb2 controls, no arch suffix)
    - <portfiles here>
```

- It is a common convention to store game data in a `gamedata` folder or `assets` or some other commonly used folder name.
- License files should exist for every component in play in your port.
- No symlinks anywhere in the package: ship one real file per library, named after the SONAME the binary requests (`readelf -d`).
- Never generate or fake a screenshot, and never use existing game art instead. It must be captured from the port running on a device.
- DO NOT make assumptions about port.json syntax, look at existing ports and PortMaster-GUI to understand it. `store` is a list of objects (`name`, `gameurl`, `developerurl`), not bare URLs.

## Launch scripts & libraries

Copy the script structure from a recent, popular port of the *same type* (native/Godot/Ren'Py/mono). High-consequence rules:

- Use LF line endings, always. A `.sh` or `.ini` saved with CRLF gives a black screen and *zero* log output — the most common first-timer failure.
- Start with `#!/bin/bash`, include the standard header (controlfolder block, `source $controlfolder/control.txt`, the `mod_${CFW_NAME}.txt` line, `get_controls`), and pass `shellcheck -S error`.
- Never bundle SDL2, core system libs, or graphics drivers. Every CFW ships its own patched SDL2 and GPU driver; bundling or static-linking `libSDL2`, `libc`/`libstdc++`/`libpthread`/`librt`, or `libGL`/`libEGL`/`libGLX`/`mesa` in `libs.<arch>/` causes device-specific input/display breakage and segfaults that won't show in your own testing. Bundle only what `ldd` proves is missing on target CFWs — don't copy a distro's libs wholesale (library bloat is reviewers' top complaint).
- Handle controller input with gptokeyb2 and a `portname.ini` for every new port; classic gptokeyb with a `.gptk` is only for maintaining ports that already use it. Read the gptokeyb2 docs and code. `$GPTOKEYB2 "$BINARY" &` alone gives the Select+Start exit, and `$GPTOKEYB2 ... -x` is fine for games that read a gamepad.
- Never set `SDL_VIDEODRIVER` or `SDL_AUDIODRIVER`, and never `export LD_PRELOAD` (prefix it on the game command instead).
- End with `pm_finish` rather than hand-rolling cleanup; do not write `trap`/`pkill -9 gptokeyb`, as EmulationStation's process groups already handle it.
- Use the helpers instead of hardcoding: `$ESUDO` (not `sudo`), `$controlfolder`, `get_controls`, and `bind_directories`/`bind_files` for save data (raw symlinks silently lose saves on Batocera/exFAT). Scripts must be CFW-agnostic — one written against a single CFW's paths/dialogs gets rejected. No `CFW_NAME`/`DEVICE_NAME` branches in fixes: detect the capability instead.
- `attr.runtime` must be a JSON array whose entries exactly match keys in `runtimes/runtimes.json`; the script mounts/unmounts the squashfs itself (harbourmaster only downloads it). A missing or typo'd entry fails at launch.

## What gets AI-built PRs rejected

Overly verbose, AI-generated ports are the current #1 rejection reason and are rejected without discussion.

- Match the size of existing ports. If your script is much longer than a recent comparable port, you're doing it wrong. Delete version-migration systems, validators, and defensive re-implementations of things PortMaster already handles. You should be able to explain every non-standard line.
- Don't touch anything outside your port — no edits to other ports' `port.json`, genres, or metadata.
- Use one flat `licenses/` folder (no subfolders), with one licence file per bundled component (e.g. `LICENSE-libfoo.txt`), including fonts and assets. Take each licence from the real upstream project, not from a packaging layer's copy.
- Screenshot and cover exactly 640×480 and under 100 KB, and leave no nested duplicate folders or `.gitkeep` files.
- Hard nos: DRM-bypass/Steam-emulator tooling, and dropping the original porter's credit when building on their work.
- Fill in the PR template's Authorship & Testing section honestly: mark which parts an AI wrote, and be able to explain every non-standard line yourself.
- Use one feature branch per port (never your default branch), and push fixes to the existing PR — don't delete and resubmit, which destroys the review log.
- CI hard-fails on a `.sh`/port-dir name already used by another port, raw files >90MB (chunk via `tools/build_data.py`), or a `gameinfo.xml` out of sync with disk. Don't `chmod +x` your `.sh` (committed 644 by convention); self-heal the game binary's exec bit at runtime instead, since zip extraction drops it.

## Testing

CFW Tests:
[ ] AmberELEC
[ ] dArkOS
[ ] MuOS
ROCKNIX
-> [ ] Libmali
-> [ ] Panfrost
-> [ ] Adreno (Optional)
[ ] Knulli

Resolutions:
[ ] 480x320 (Optional)
[ ] 640x480
[ ] 720x720 (RGB30) (Optional)
[ ] Higher resolutions (e.g., 1280)

### Additionally, PortMaster supports the following CPU types so consider testing on each:
- rk3326 (mali g31mp2)
- rk3566 (mali g52mp2)
- h700 (mali g31mp2)
- a133p (PowerVR GE8300)
- snapdragon 865 (adreno/turnip/rocknix/wayland)
- snapdragon 662
- amlogic s922x (rare)

Look at the launch scripts for other ports and the PortMaster-GUI codebase to understand how to accommodate all of these variations.  If you have exclusively focused on one specific device we will reject your port submission.
