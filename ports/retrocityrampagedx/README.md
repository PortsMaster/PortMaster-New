## Notes

Thanks to [Vblank Entertainment](https://www.retrocityrampage.com/) for creating
Retro City Rampage DX and shipping a Linux build!

This port requires the **Linux** version of the game, sold on
[Steam](https://store.steampowered.com/app/204630/Retro_City_Rampage_DX/)
(app 204630). Game data is not included — copy the depot files (`x86_64/`
folder, `*.bfp`, `*.bap`) into `ports/retrocityrampagedx/gamedata/` and launch
again. The first launch downloads the `weston_pkg_0.2` runtime through
PortMaster if it is not already installed.

Source, build scripts and a technical write-up live in the
[repository](https://gitlab.com/johnkneevsource/retro-city-rampage-dx-portmaster-port).

## Controls

### On Foot

|Button|Action|
|--|--|
|D-pad|Move|
|Left Joystick|Move|
|Right Joystick|Attack/Aim (optional)|
|A|Jump|
|B|Pickup/Throw|
|X|Attack/Throw/Aim|
|Y|Enter Vehicle/Take Cover|
|Select|Map|
|Start|Pause Menu|
|L1|Weapon Select Menu|
|R1|Next Weapon|
|R2|Attack/Throw|

### In Vehicle

|Button|Action|
|--|--|
|D-pad|Steer|
|Left Joystick|Steer|
|A|Forward|
|B|Brake/Reverse|
|X|Shoot/Horn|
|Y|Exit Vehicle|
|Select|Map|
|Start|Pause Menu|
|L1|Previous Radio Station|
|L2|Brake/Reverse|
|R1|Next Radio Station|
|R2|Forward|

## Licenses

* box64 (MIT) (`retrocityrampagedx/licenses/LICENSE.box64.txt`)
* steam_api stub (MIT) (`retrocityrampagedx/licenses/LICENSE.steam_api_stub.txt`)
* x86_64 libstdc++/libgcc_s (GPL-3.0 with the GCC Runtime Library Exception)
  (`retrocityrampagedx/licenses/LICENSE.gcc-libs.txt`)
* Retro City Rampage DX: © Vblank Entertainment, Inc. Game data is **not**
  included; you must own the game.

## Thanks

* [ptitSeb](https://github.com/ptitSeb) for [box64](https://github.com/ptitSeb/box64)
  and [gl4es](https://github.com/ptitSeb/gl4es), which run the x86_64 Linux
  build and its OpenGL on aarch64 handhelds.
* [binarycounter](https://github.com/binarycounter) for
  [Westonpack](https://github.com/binarycounter/Westonpack), and for the
  MIT-licensed Steam stub from the Papers, Please port that this port's
  stub is adapted from.
* The PortMaster team and community for gptokeyb2 and the `weston_pkg`
  runtime, for the ports of FTL and Papers, Please whose architecture this
  port follows, and for the testers who green-lit every supported CFW.
