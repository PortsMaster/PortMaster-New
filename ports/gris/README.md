## Notes

Thanks to [Nomada Studio](https://nomada.studio/) for GRIS, a game told in watercolor and music, without a word of text or a way to die.

GRIS runs on Unity's own Android player, run natively on the handheld by
[portmaster-unity](https://github.com/wild1walker/portmaster-unity)'s `ua_host`. No game files come
with this port: you provide your own copy, and the first launch builds the game from it on the
handheld.

## What you need

- **the macOS version of GRIS (Unity 2017.4.10f1): GOG's installer (.pkg), or the GRIS.app from GOG
  or Steam.** The setup checks the Unity version it was built with. Steam installs the macOS version
  only on a Mac; elsewhere open `steam://open/console`, run `download_depot 683320 683323 8568589837533229382`
  and copy the `GRIS.app` it saves in `steamapps/content/app_683320/depot_683323/`.
- Unity's Android player comes with the port (`donor/`: small games built with Unity for it, whose
  APKs carry the player); nothing is downloaded, no Wi-Fi.
- About 5 GB free on the card during the setup.
- A 64-bit (aarch64) handheld with GLES 3.

## The build

GRIS runs on Unity 2017.4.40f1's 64-bit Android player (the game was made with 2017.4.10f1, which has no
64-bit player), with the game's own code on Unity's Mono for 64-bit ARM, which comes with the port.
GRIS's Steam calls get the answers of a PC where Steam is not running (`ua_host`'s stub:
[steamstub.c](https://github.com/wild1walker/portmaster-unity/blob/main/runtime/host/steamstub.c)).

## Setting it up

1. Copy the game (the `.app`, the archive it came in, or GOG's macOS installer `.pkg`) into
   `ports/gris/gamedata/`.
2. Launch GRIS from the Ports menu. The port's setup screen shows the progress: it finds
   (or unpacks) the game, unpacks Unity's player, converts the game for the handheld's GPU and
   packs it for the player (20 to 50 minutes, depending on the handheld). If it is interrupted,
   launch again: it continues where it stopped. The log is `ports/gris/patchlog.txt`.
3. When it is done the game starts. The setup uses up the game's folder in `gamedata/` (its files
   are moved into the converted game), and deletes the archives or installers you put there once
   the game is built (`keep_installers=1` in `ports/gris/setup.txt` keeps them).

### Updating from the first release

Three things are fixed since the first release:

- Faraway sounds played at full volume: in the desert, the rock creatures' steps crackled all the time. Now sounds
  fade with distance.
- The camera sat too high: when the game starts, Gris's legs and feet were cut off. Now it shows what the PC version
  shows, and the two logos before the title have their full size.
- The sound could break up in busy places such as the desert storm and not recover. This one works right after the update.

The first two are in the files the setup makes: a game that was set up before the update keeps working with the old
sound and camera until the setup runs once more:

1. Update GRIS in PortMaster.
2. Put the game in `ports/gris/gamedata/` again, as for the first setup.
3. Delete the file `ports/gris/.setup_done64` and launch GRIS. The setup runs again and asks its questions again;
   saves and the game's settings stay.

Saves and settings: `ports/gris/data/`. PortMaster's exit hotkey quits. The game's options
(pointer mode, keys, ...) are in `ports/gris/port.env`; `log.txt` is the last run's log.

## Picture

On a screen larger than 720p the game renders at 1280x720 and is scaled up to fit: on an RG552 that
takes the opening from about 33 to 48 frames a second, and even a Snapdragon 865 drops to 25 - 55 at
1080p where it holds 60 at 720p. For the screen's full size, change `1280x720` to `0x0` in the
`UA_RENDER_SIZE` line of `GRIS.sh`.

GRIS is made for 16:9. On a narrower screen the setup asks whether to keep black bars above and below
or to fill the screen: the picture is then as wide as on a 16:9 screen and shows more of the world above
and below (on a square screen a third more, with a quarter less at the sides). The menus keep their size,
and the videos keep their bars. To change it later: the game's Settings, Graphics, Resolution offers "16:9"
and "FILL SCREEN" there; choosing the other one starts the game again in that shape.

## Video

The intro and the cutscenes are 1080p videos. Where the handheld has a video decoder that
libpmhwdec can drive (Allwinner's video engine on Knulli and muOS, Rockchip's on ArkOS / dArkOS and
AmberELEC, V4L2 decoders on ROCKNIX), they play on it: on a TrimUI Smart Pro the intro goes from
about 21 to 24 pictures a second, on an RG Cube XX the CPU load during it drops by a third.
Everywhere else they play in software as before. `UM_PMHWDEC=0` in `ports/gris/port.env` turns the
hardware decoder off.

## Controls

| Button | Action |
|--|--|
| Left stick or D-pad | Walk, menus |
| A | Jump (later: double jump, glide, dive) |
| X | Heavy dress: smash, stand against the wind |
| B | Sing |
| Start | Pause menu |
| Select + Start | Quit |

## Compile

The port is packaged with [portmaster-unity](https://github.com/wild1walker/portmaster-unity): `ARCH=arm64 runtime/build.sh`
builds `ua_host`, `tools/asmpatch/build.sh` the setup's asmpatch, and
`pmunity port new` and `pmunity port package` make the port's base; its setup comes from the `mono-arm64` template.
The runtime (`ua_host` and the Mono bridge) and the setup's `pmu` (`setup-rs/tools/build_pmu.sh`) are
portmaster-unity's main at cc4422c2 with its pull requests 38 (sound markers), 39 (black bars), 41 (PowerVR) and
44 (sounds fade with distance); `ua_host` also has a change that is not in portmaster-unity yet (after a dropout the
sounds go on from where they should be by then). The setup's asmpatch and the port's base are from an earlier main
(e890d6a), the asmpatch with the port's own patches `gris-aspect` (the screen's shape) and `gris-sprite-units` (the
camera's height and the logos' size with the half-size textures). The setup's screen is the port's own (`pmpatcher`). Hardware video is
[libpmhwdec](https://github.com/Knifethrower/pmhwdec) at 6462395: `bash build.sh` and `ARCH=armhf bash build.sh`.

## Licenses

The port's code is MIT (`licenses/`). The setup tools are removed when the setup is done; their
licenses are in `licenses/` too. libpmhwdec is LGPL-2.1-or-later, its Allwinner helper `pmhwdec-cedard`
GPL-2.0-or-later, Rockchip MPP Apache-2.0 / MIT (`licenses/`). Unity is a trademark of Unity Technologies; this port is not
affiliated with Unity Technologies or the game's makers.
