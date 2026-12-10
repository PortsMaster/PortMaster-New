## Notes

Thanks to [herb](https://github.com/negspect) for making Skull Head World, a game whose entire soundtrack is improvised live by its own synth engine.

This port does not include the game: you need the Android build of skullheadworld (Unity 2022.3.8f1): its APK with its .obb files if it has any, or the .xapk, .apks or .aab it came as. Copy it into
`ports/skullheadworld/gamedata/`, then start Skull Head World from the Ports menu. The first launch installs
the game's own Android build from your copy (a few minutes, once); nothing is downloaded and
nothing of the game is converted. After that, once per build, the game runs by itself for up to
2 minutes, silently (a second game window you do not touch, then the real start): it learns how
it runs on your handheld. That is normal. It needs a 64-bit (aarch64) handheld with OpenGL ES 3.

The game runs on the Unity player inside its own APK, through
[portmaster-unity](https://github.com/wild1walker/portmaster-unity)'s `ua_host` (its apk
route): the APK's 64-bit (arm64-v8a) player with `ua_host64`. The game's Java code (Google
Play services, ads, purchases) does not run. Saves and settings are in `ports/skullheadworld/data/`;
the game's options are in `ports/skullheadworld/port.env`.

## Controls

| Button | Action |
|--|--|
| D-pad | Move |
| Left stick | Move, full analog range (devices with a stick) |
| Right stick | Mirrors the left stick (accessibility) |
| A / B / X / Y | Action: start the game, select menu items, pause |
| Start | Settings menu (the game's own options, including vsync) |
| Start + Select | Quit (PortMaster hotkey) |

## Compile

The port folder is made by portmaster-unity's `pmu port new` from the port's settings,
`port.toml`. On Linux or macOS with git and Docker (pmu runs in Docker: setup-rs/tools/pmu.sh):

```bash
git clone --recurse-submodules https://github.com/wild1walker/portmaster-unity.git
cd portmaster-unity
runtime/build.sh                                            # ua_host64, the runtime (Docker)
setup-rs/tools/build_pmu.sh tools/port/out/pmu               # the setup's tools, pmu, aarch64 (Docker)
setup-rs/tools/pmu.sh port new skullheadworld --out <port folder>   # reads <port folder>/port.toml
setup-rs/tools/pmu.sh port package <port folder>   # -> <port folder>/out/skullheadworld.zip
```
