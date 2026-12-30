## Notes

0RBE is an original orbital chain shooter by M.A. Vélez-Guerrero ([@mandresve](https://github.com/mandresve/0rbe/)), made for the Trimui Brick and Brick Pro and packaged for PortMaster by the author. Thanks to the PortMaster team and testers for the tooling.

Four game modes: *Journey* across six sectors (a boss every 10 levels; mirrors, portals and EM fields), *Endless*, a new *Daily Orbit* every day and *Time Attack* (two minutes to score all you can). The first Journey level is a guided tutorial that teaches every mechanic.

It is a small native program: it draws everything (orbs, skies, black holes, its own typeface), generates its sound effects in real time and plays its own soundtrack (tracker modules composed in code and built into the program), through the system SDL2 library. No libraries, images, audio files or fonts are bundled.

The first launch asks for the language (English, Español, Italiano, Français, Deutsch, Português, Nederlands); it can be changed later in Settings. It adapts to 4:3, 16:9 and 1:1 screens: the playfield is the same on all of them and the sky and the HUD fill the rest; other shapes get thin black bars.

0RBE is freeware, distributed through PortMaster with the author's permission. See `0rbe/licenses/LICENSE.0rbe.txt`.

## Controls

| Button | Action |
|--|--|
| D-Pad | Move the crosshair; menus |
| Left / Right Stick | Move the crosshair (where present) |
| L1 / R1 (hold) | Move the crosshair faster |
| A / R2 | Shoot; confirm |
| B / L2 | Swap the next orb; back |
| Y | Fire the Nova orb (when it's ready) |
| X (hold) | Precise aim |
| X (tap) | Use the equipped capsule (Journey) |
| Select | Aim guide on / off (Relaxed) |
| L1 + R1 · L3 / R3 | Center the crosshair |
| Start / Menu | Pause |
| Start + Select (hold 1 s) | Exit |

Everything can be played with the D-Pad alone.

## Journey supplies

Browse six shop tabs with L1/R1. X opens capsules and Y cycles through cores with powers.
Press A to review a purchase. Adjust capsule quantity with left/right, up to three in stock per type.
Press A again to pay or B to cancel. Owned items equip immediately for free.
Shield unlocks at level 31 and Overcharge at 41. Equip one capsule with X in the shop or on the level card;
it stays equipped while you have it. Tap X during play to use it (or press X in pause).
Glacier rewards gap matches and Pulsar rewards cascades in Journey. When either effect triggers or a
capsule is spent, the run keeps its stars and has a separate best score. Twin Star retains Rapid Fire.

## Saves

Progress and settings are kept in `ports/0rbe/conf/save.dat` (sealed: edited saves are rejected); the log is `ports/0rbe/log.txt`. Release builds log only errors; to send a full log with a report, add the line
`export ORBE_LOG=1` after `cd "$GAMEDIR"` in `0RBE.sh`.

## Compile

0RBE is closed source. The included `orbe.aarch64` is built by the author in the `ghcr.io/loveretro/tg5040-toolchain` image (GCC 8.3, glibc 2.17). It needs only `libSDL2-2.0.so.0` (SDL 2.0.18 or newer), `libm` and `libc`.
