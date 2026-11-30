## Notes

Thanks to the [Search and Rescue II team](https://github.com/SearchAndRescue2/sar2) for this open source helicopter simulator, with its 25 rescue missions and aircraft from the AS350 to the V-22 Osprey.

The game runs on the Westonpack runtime with gl4es. The terrain and textures are reduced for 1GB devices. Settings are stored in `conf/sar2/sar2.ini`.

## Controls

**Menus** (default layout):

| Button | Action |
|--|--|
| Left stick | Mouse cursor |
| A / B | Left click / right click |
| X | Slow cursor |
| D-pad | Arrow keys (focus, scroll lists) |
| Start | Escape |
| Select | Switch to the flight layout |

**Flight layout** (press Select again to go back to the menu layout):

| Button | Action |
|--|--|
| Left stick | Bank and pitch (up = nose up) |
| D-pad | Look left / right out of the window, up = front, down = back (cockpit view) |
| L2 / R2 | Heading (rudder) left / right |
| R1 / L1 | Throttle up / down (hold for gradual) |
| A | Start engines |
| B | Landing gear |
| X | Cockpit view |
| L3 (left stick click) or Guide | Rescue mode (below) |
| Y | Exterior (spot) view |
| Start | Space: continue after a crash or failed mission |
| Select | Back to the menu layout |

**Rescue mode** (click L3 or press Guide in the flight layout, again to leave; everything else keeps working):

| Button | Action |
|--|--|
| Left stick up / down | Hoist basket in / out (hold) |
| A | Open / close the door |
| B | Rescue basket view |
| X | Autopilot / auto hover |
| Y | Map |

**Two-stick devices** (picked automatically, `searchrescue2.2.ini`): the same layout, and the right stick also looks around.

## Compile

```bash
git clone https://github.com/SearchAndRescue2/sar2.git
cd sar2
git apply sar2-portmaster.patch
scons -j4
```

Dependencies on Ubuntu: `scons libsdl2-dev libopenal-dev libalut-dev libvorbis-dev libglu1-mesa-dev libxpm-dev libxmu-dev libxxf86vm-dev libsm-dev`. The patch also disables the GTK scenery editor, so GTK is not needed.

The data is reduced with `shrink-data.py` on a copy that has no symlinks:

```bash
cp -rL data data-pm
python3 shrink-data.py data-pm
tar czf gamedata.tar.gz --owner=0 --group=0 --numeric-owner --transform='s,^data-pm,data,' data-pm
```
