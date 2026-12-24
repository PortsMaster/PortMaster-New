## Notes

An original FPV drone simulator by [caglaruslu](https://github.com/caglaruslu/fpv-drone-sim), written for handhelds (C, SDL2, OpenGL ES 3). A real 1000 Hz
rigid-body quadcopter model: Betaflight "Actual" rates, PID with airmode, motor lag, prop wash,
windmilling props in dives, ground effect and battery sag. Four maps (Outskirts, National Park,
Japan, Asylum at night), a 30-level campaign, races with best times, and free flight.

Any screen size works: the HUD and menus scale to the screen, wide screens see more to the sides.
On big screens the world can be drawn at a lower resolution (Settings → Render resolution).

Needs two analog sticks.

## Controls

| Button | Action |
|--|--|
| Left stick | Throttle (up/down), yaw (left/right) — Mode 2; Modes 1–4 in Settings |
| Right stick | Pitch (up/down), roll (left/right) |
| A | Arm / start the race / respawn after a crash |
| Y | Reset to the start (in a race: back to the last gate) |
| X | Camera: FPV / chase |
| L2 | Disarm |
| Start | Pause menu |
| Select + Start | Quit |

New to acro flying? Settings → Flight mode → Angle (self-level).

Settings and best times are kept in `fpvsim/conf/fpv/config.txt`.

## Compile

Source: https://github.com/caglaruslu/fpv-drone-sim (MIT). Built on the device against Debian 10 glibc
(2.27 symbols) with `portmaster/build-portable.sh`:

```sh
git clone https://github.com/caglaruslu/fpv-drone-sim.git
cd fpv-drone-sim
bash portmaster/build-portable.sh src fpvsim.aarch64
```

OpenGL ES is loaded at run time through SDL, so the binary links only to libSDL2, libm and libc.
