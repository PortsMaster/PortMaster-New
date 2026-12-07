## Notes

Thanks to [Delphine Software International](https://en.wikipedia.org/wiki/Delphine_Software_International) for giving Moto Racer both fast Superbike circuits and rolling Motocross tracks.

From your legally purchased GOG copy of Moto Racer, copy the `data/` folder and music files `02.wav` through `13.wav` into `ports/motoracer/gamedata/`. Game files are not included. The port requires an aarch64 device with OpenGL ES 3.1 or later.

After a Championship stage, select **Save** on the results page and choose a slot. The next launch resumes from that slot through the Championship menu.

Races fill the display without stretching: taller displays show more above and below, and wider displays show more to each side. The race HUD follows the expanded edges. Menus and other fixed artwork are centered at their original 4:3 proportions with black space around them where needed.

### Launcher settings

The installed `ports/Moto Racer.sh` sets these values directly. To change one, edit its `export` line in the script and launch the game normally. Values supplied in the environment before launching are overwritten by the script.

- `export MRACER_HUD_SCALE=1.5` sets the race HUD to 1.5x. Use a value from `1.0` to `2.0`. This does not resize menus or the minimap.
- `export MRACER_NO_BIKE_LOD=1` keeps bikes at full detail at all visible distances. Set it to `0` to restore distance-based bike detail. Full detail can reduce frame rates.

## Controls

| Button | Action |
|--|--|
| A | Confirm / Accelerate |
| B | Back / Accelerate |
| X | Wheelie/Stunts: hold for a wheelie; press during an eligible Motocross jump to perform a stunt |
| Y | Brake |
| L1 | Previous page / Gear down (manual) or camera (automatic) |
| R1 | Next page / Toggle ghost on an eligible Time Attack track / Gear up (manual) or rear view (automatic) |
| L2 | Brake |
| R2 | Accelerate |
| D-Pad | Navigate menus / Steer and lean |
| Left Stick | Navigate menus / Steer and lean |
| Start | Confirm / Pause |
| Select | Back / Camera |
| Select + Start | PortMaster emergency exit |

Press Down on the D-Pad or tilt the Left Stick down as an alternative to X for Wheelie/Stunts.

## Compile

The corresponding source is distributed separately as `motoracer-source.zip` under the GNU GPL version 3 or later (`GPL-3.0-or-later`). Original game data is not included.

1. Extract the source archive and build the Ubuntu 22.04 aarch64 image. The Dockerfile downloads, verifies, and builds SDL2 2.26.2 from source. Run on a Docker host configured to execute `linux/arm64` images.

```bash
unzip motoracer-source.zip
cd motoracer-source
docker build --platform linux/arm64 -t motoracer-builder:ubuntu2204 -f docker/Dockerfile.aarch64-ubuntu2204 .
```

2. Build the native Release executable for ARMv8-A.

```bash
docker run --rm --platform linux/arm64 -v "$PWD:/work" motoracer-builder:ubuntu2204 sh -ec '
  cmake --preset aarch64 -DMOTORACER_BUILD_GAME=ON -DBUILD_TESTING=OFF -DCMAKE_SKIP_RPATH=ON
  cmake --build --preset aarch64
'
```
