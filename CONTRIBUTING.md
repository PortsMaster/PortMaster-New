## Contributing to PortMaster

This guide is for people adding or updating a port. For AI assistants, see [AGENTS.md](AGENTS.md).

## What may be ported

Check this before you start, not before you submit. A port that breaks any of these is closed without review, however well it works.

**Game data**
- Ship only what you may redistribute: open-source code and assets under their licences, freeware or shareware whose terms allow it, or data the developer gave written permission for (keep the permission in `licenses/`). Commercial game data is never in the package; the player copies it in.
- Never download or fetch game data. Name exactly one legitimate source (a store, the original disc, the player's own device) in `port.json`, the README and the testing thread. Never mention abandonware or ROM sites, or leaked builds.
- While the game is sold, fill `port.json`'s `store` field, and the port must work with the version the store sells today.
- No workarounds for DRM, licence checks or encryption, and no console keys.

**Steam**
- A port may run the player's Steam files when the game starts without the Steam client (test: a PC without Steam installed), or through a stub that answers as a PC without Steam does: init fails with "Steam is not running", restart-through-Steam is declined, feature calls (achievements, leaderboards, cloud) return nothing. Disclose the stub in the README and ship or link its source. If the game is also sold DRM-free (e.g. GOG), name that store first.
- Never: removing SteamStub or CEG (e.g. Steamless), Goldberg or any other Steam emulator, a stub that reports Steam as running, patching ownership, subscription or DLC checks, patching the game so it no longer quits without Steam, faking a logged-in user, or unlocking content.

**Where the code comes from**
- Accepted: open-source games and engines, games whose owner released the source, and clean-room reimplementations written without the original code (e.g. OpenMW).
- Static recompilations: only when the player's own copy is translated on the device, or, if that isn't possible, on the player's computer with clear steps in the README. Never ship a prebuilt recompiled binary: it contains the game's translated code.
- Decompilations: only vetted ones, meaning public for years, known authors, never taken down by the rights holder, and the decomp team is OK with the port (e.g. Ship of Harkinian, LEGO Island). Build from the decomp team's own code and credit them.
- Not accepted: new or unvetted decompilations, AI-generated decomps or recomps, ports made by running someone else's decomp or recomp through an AI, and anything built from leaked source code or leaked builds.
- Original games may share mechanics and genre with another game, but not its name, logo, characters, art, music, sound or interface. "Inspired by <game>" is the only allowed mention.
- When building on another porter's work, keep their credit.

**Which repo**
- Decomps, and ports of Nintendo, Capcom or other actively marketed brands, recently delisted games, or anything the crew can't agree on, go to multiverse: fork [PortMaster-MV-New](https://github.com/PortsMaster-MV/PortMaster-MV-New) instead of this repo. The crew decides, not the porter.

PortMaster complies with takedown requests; a removed port is never re-added in any form. If you're not sure your port qualifies, ask in the [PortMaster Discord](https://discord.gg/eqjK6yNQS4) before you start.

## Your first port

- Pick a technology first and find a game second. A game on an engine PortMaster already supports (an open-source SDL2 game, Godot, LÖVE, GameMaker, ...) is far easier than the one game you want most. Many porters had never played their first port.
- Base everything on a recent merged port of the same type, not on a generic template.
- Ports take time. Experienced porters help in the Discord's compile-help channel; ask specific questions there.

## AI-assisted contributions

AI assistants are fine for porting, explaining an error or drafting a README section, but you are responsible for every line you submit. Reviewers reject overly verbose, AI-generated ports without discussion.

- Have your AI assistant read [AGENTS.md](AGENTS.md) before it writes anything. It holds the rules and conventions it would otherwise guess.
- Read every line of your own script. If you can't say why a block exists, delete it and see if the port still works. Most merged ports are short.
- If your script is several times longer than a comparable merged port without a game-specific reason, the AI has probably invented problems that don't exist on this platform.
- Say in the PR template's Authorship & Testing section which parts an AI wrote. It's not a black mark; it tells reviewers how much to walk you through, and usually means a faster review.
- Answer reviewers in your own words, not by pasting your AI assistant's replies.
- Don't submit AI-generated decomps or recomps, or someone else's decomp or recomp run through an AI.
- Not sure a part of your script is needed? Ask in compile-help before submitting, not after the review flags it.

## Submitting a PR

The full repository is large, so check out only your port with `tools/pmsetup.sh`.

1. Fork [PortMaster-New](https://github.com/PortsMaster/PortMaster-New), or [PortMaster-MV-New](https://github.com/PortsMaster-MV/PortMaster-MV-New) for a multiverse port (see [Which repo](#what-may-be-ported)). In your fork's settings, disable GitHub Actions.
2. Download [`tools/pmsetup.sh`](tools/pmsetup.sh):

   ```bash
   curl -O https://raw.githubusercontent.com/PortsMaster/PortMaster-New/main/tools/pmsetup.sh
   chmod +x pmsetup.sh
   ```

3. Run it with your fork's URL, a branch name, a local folder name and the path of your port:

   ```bash
   PM_REPO=git@github.com:yourname/PortMaster-New.git ./pmsetup.sh yourportname yourportname_repo ports/yourportname/
   ```

   This clones only your port's folder plus `tools/`, `releases/` and the top-level files, and creates a branch for your port (one branch per port, never your fork's default branch). If your port needs a runtime, add the runtime's path as an extra argument.
4. Add your files to `ports/yourportname/` (see [New port structure](#new-port-structure)). Copy the launch script from a recent merged port of the same type, or from the [script templates](https://portmaster.games/contribute/porting/script-templates/).
5. Build a testing zip (see [Building zips](#building-zips)) and test it (see [Testing](#testing)).
6. Commit, push to your fork and open a PR against the upstream repo. Fill in the PR template. The PR is checked automatically for missing files and name clashes with other ports, then reviewed by the PortMaster crew. Push fixes to the same PR; don't close it and resubmit.

### Testing

PRs without documented testing are not accepted.

- Create a thread for your port in the Discord's testing channel and post the testing zip there.
- Test on the major CFWs: AmberELEC, dArkOS, muOS, ROCKNIX (Libmali and Panfrost; Adreno optional) and Knulli.
- 640x480 is required. 480x320, 720x720 and higher resolutions such as 1280x720 are optional.
- If you only have one device, ask for testers in the thread. Never list a setup as tested that the port hasn't run on.
- Respond to feedback in your testing thread.

### Files over 90 MB

GitHub rejects files over 100 MB. For any file over 90 MB, run:

```bash
python3 tools/build_data.py
```

It splits the file into 50 MB `.part` chunks for committing and adds the original file to the port's `.gitignore`. After you change the large file, run it again to update the chunks.

### Building zips

Build a testing zip of your port from the repo root:

```bash
python3 tools/build_release.py --quick-build yourportname
```

The zip ends up in `releases/`, ready to post in your testing thread.

The zip is laid out the way PortMaster installs the port, not like your `ports/` folder: `port.json`, `gameinfo.xml`, the screenshot and cover move into the port directory, and `README.md` becomes `portname/portname.md`. Your files in `ports/` aren't changed.

---------------------------------------------

The full packaging documentation is on the website: [Packaging](https://portmaster.games/contribute/porting/packaging/).

### Portname requirements

The **portname** must start with a lowercase letter (a-z) or a number (0-9).

After that it may contain lowercase letters (a-z), numbers (0-9), periods (.) and underscores (\_). New ports use a squashed name without separators, e.g. `daserbe`.

There is no length limit, but keep it short.

The name must not clash with any existing port.

### New port structure

Each port lives in its own folder under `ports/`, named after the port. It must contain a `port.json`, a `README.md`, a `gameinfo.xml`, a `screenshot.{png,jpg}`, a launch script and a port directory. A `cover.{png,jpg}` is optional.

The script name is capitalised (like `Port Name.sh`) and ends in `.sh`. The port directory has the same name as the containing folder. Some legacy ports differ; new ports must follow this convention.

Scripts and port directories must be unique across the whole project; the checks enforce this.

```
- portname/
  - port.json
  - README.md
  - gameinfo.xml
  - screenshot.png          (or .jpg)
  - cover.png               (optional, or .jpg)
  - Port Name.sh
  - portname/
    - licenses/             (one licence file per bundled component)
    - <portfiles here>
```

This creates `portname.zip`.

- **Screenshot and cover**: exactly 640x480 and at most 100 KB each. The screenshot is a real capture from the port running on a device, never generated, never existing game art. The [Screenshot Resizer](https://portmaster.games/tools/screenshot-resizer/), [PNG Compressor](https://portmaster.games/tools/png-compressor/) and [Cover Generator](https://portmaster.games/tools/cover-generator/) help.
- **Licences**: one file in `licenses/` for every bundled library, tool and asset, plus the game's own licence (or the developer's permission to distribute it for a ready-to-run port).
- **No symlinks** anywhere in the port.
- **Control mapping**: new ports use gptokeyb2 with a `.ini` file.

#### README.md

Shown on the port's page on the website. Use the [README generator](https://portmaster.games/tools/markdown-generator/).

~~~markdown
## Notes

{ADDITIONAL NOTES HERE}

Thanks to {THANKS INFO HERE} for the source code. Also thanks to {PORTER NAME} for the packaging for PortMaster.

## Controls

| Button | Action |
|--|--|
| {BUTTON} | {ACTION} |

## Compile

```shell
{BUILD STEPS, if the port ships binaries you compiled}
```
~~~

Patches the Compile section uses ship in the port, e.g. in `portname/patches/`.

#### gameinfo.xml

Used by the CFW's game list (EmulationStation). Use the [Gameinfo generator](https://portmaster.games/tools/gameinfo-generator/).

```xml
<?xml version="1.0"?>
<gameList>
  <game>
    <path>./Port Name.sh</path>
    <name>Port Name</name>
    <desc>Short description.</desc>
    <releasedate>20070101T000000</releasedate>
    <developer>Developer</developer>
    <publisher>Publisher</publisher>
    <genre>Platformer</genre>
    <image>./portname/screenshot.png</image>
  </game>
</gameList>
```

The `<image>` path includes the port directory: PortMaster moves the images into it on install.

#### port.json

Used by PortMaster itself. Use the [port.json generator](https://portmaster.games/tools/json-generator/).

Example from BoboBot:

```json
{
  "version": 4,
  "name": "bobobot.zip",
  "items": [
    "BoboBot.sh",
    "bobobot"
  ],
  "items_opt": [],
  "attr": {
    "title": "BoboBot",
    "porter": [
      "Cebion"
    ],
    "desc": "BoboBot from New Breed Software, a side-scrolling platformer. As BoboBot the robo-monkey, travel the globe and defeat eight evil bosses, gaining special weapons and abilities from each.",
    "desc_md": null,
    "inst": "Ready to run out of the box, no additional files needed.",
    "inst_md": null,
    "genres": [
      "platformer"
    ],
    "image": null,
    "rtr": true,
    "exp": false,
    "runtime": [],
    "store": [],
    "availability": "full",
    "reqs": [],
    "arch": [
      "aarch64"
    ],
    "min_glibc": "2.34"
  }
}
```

- `name` is `<portname>.zip`; `items` lists only the script and the port directory.
- `porter`: one entry per person.
- `desc` and `inst` are plain text; `inst` says how to get the game running and which files the player must supply, not the controls.
- `runtime`: the PortMaster runtime keys the script mounts (e.g. `weston_pkg_0.2`), or `[]`.
- `store`: a list of objects (`name`, `gameurl`, `developerurl`), filled while the game is sold.
- `min_glibc`: the highest `GLIBC_2.x` any shipped binary or library needs (`objdump -T`). Leave it empty only when the port ships no native code.
