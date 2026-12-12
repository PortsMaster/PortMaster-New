## Notes

Endless Sky is a free, open-source space exploration, trading and combat game by Michael Zahniser and contributors
(https://github.com/endless-sky/endless-sky). This port is built from endless-mobile by thewierdnut
(https://github.com/thewierdnut/endless-mobile), which adds gamepad play, a UI zoom for small screens and
ETC2-compressed textures. Packaged for PortMaster by mandresve (https://github.com/mandresve/EndlessSky-ARM-Port),
who adapted it to handhelds: every screen works with the controller alone, with an on-screen keyboard, a larger
interface for 4:3 screens and help texts that name the controller's buttons. Thanks to the PortMaster team and
the testers.

Ready to run: all game data is included and is extracted on the first start (a few minutes, about 400 MB of free
space). Needs OpenGL ES 3.0 and a controller with two analog sticks.

Developed on a TrimUI Brick Pro (1024×768, 1 GB of RAM) and tested by the PortMaster community on dArkOS,
AmberELEC, muOS, Knulli and ROCKNIX, at screen sizes from 640×480 to 1920×1080; see "Compatibility" below.

## Controls

Minimum controller: D-Pad, A/B/X/Y, L1/R1, L2/R2, Start/Select and **two analog sticks** (the game has too many
actions for fewer). Every screen works with the controller alone; the first time you open a screen, a help message
explains its buttons (to see them all again: Preferences → Settings → "Reactivate first-time help").

### Everywhere

| Button | Does |
|--|--|
| D-Pad / left stick | Move the cursor between buttons, list rows and fields |
| A | Press the button or row under the cursor |
| B | Back / close the panel (in flight: board a disabled ship) |
| Start | Game menu (preferences, pilots, quit); in a text field: accept |
| Select | Star map; in a dialog: cancel |
| Right stick ↑ / ↓ | Scroll long texts and lists (descriptions, conversations, help) |

### In flight

| Button | Does |
|--|--|
| D-Pad | Thrust (up), reverse (down), turn (left / right) |
| Left stick | Point the ship; push it fully to thrust |
| L2 / R2 | Fire primary / secondary weapons |
| R1 | Select the next secondary weapon |
| Right stick ← / → | Select the next ship / the nearest hostile ship |
| A | Land on a planet or station (press again for another one) |
| B | Board the selected ship (disabled ships only) |
| X | Scan the selected ship |
| Y | Hyperspace jump to the system picked on the map |
| L3 / R3 | Stop the ship / afterburner (hold) |
| L1 (hold) | Radial menu, below |
| F1 / F2 (TrimUI Brick) | Free: give them an action in Preferences → Controls |

**Radial menu:** hold L1, push a stick towards an icon and let go of L1. It has player info, fast-forward, pause,
help, the message log, hail, cloak, fighters, turret tracking, the nearest asteroid and *Fleet orders*, a second menu
for your escorts: aim at an order with a stick and press A (B closes it). Orders go to all your escorts.

### Screens with their own controls

| Screen | Controls |
|--|--|
| **Landed** (planet) | D-Pad + A on Trading, Job Board, Shipyard, Outfitter, Spaceport…; B closes it; **L1** = player info; *Depart* takes off |
| **Conversations** | Right stick ↑ / ↓ scrolls; **L1 / R1 = page up / down**; D-Pad + A picks an answer |
| **On-screen keyboard** (names, quantities) | D-Pad / left stick + A on a key; B delete, Y space, X capitals, Start accept; **L1 hides it** (to reach what it covers, e.g. a dialog's buttons) and shows it again; A on the text field also brings it back |
| **Star map** (Select) | Left stick moves over the systems, A picks the destination, B closes; **right stick → / ←** moves between the side panel, the map and the buttons (Find, map modes) |
| **Job Board** | **D-Pad** moves through the job lists, A accepts the selected job (or offers to abort one of yours); **left stick** moves over the map, A then picks the system under it; **right stick →** reaches Find / Done (← comes back) |
| **Shipyard / Outfitter** | D-Pad chooses an item, A goes to the buttons on the right (Buy, Sell…); right stick scrolls the description; A on *Quantity* opens the keyboard; on a ship icon: A selects it, B adds it to the selection, Y picks it up to reorder |
| **Trading** | D-Pad to [buy] / [sell] and A; A on the "x 1" boxes changes the amount |
| **Player info** (L1 landed, radial menu in flight) | A on a ship selects it, A again opens its ship info; A on a column header sorts |
| **Ship info** | **Y renames the ship**; A on a weapon hardpoint, then A on another, swaps them (landed) |
| **Preferences → Controls** | A on an action, then the new button; A again keeps the old one, Start unbinds it |

**Quitting:** Start → Quit, or PortMaster's Select + Start. The game saves itself every time you take off. To go back
to the port's default buttons, delete `conf/keys.txt` in the port's folder.

**Getting started:** you begin landed on New Boston. The *Job Board* has missions, *Trading* buys cargo cheap to sell
elsewhere, the *Shipyard* and *Outfitter* upgrade your ship, and *Depart* takes off. In flight, Select opens the map to
pick a destination, Y jumps there and A lands. The player's manual explains the rest:
https://github.com/endless-sky/endless-sky/wiki/PlayersManual

## Saves and logs

Saved games, preferences and key bindings are in `ports/endlesssky/conf/`. The log is `ports/endlesssky/log.txt`
and game warnings are in `ports/endlesssky/conf/errors.txt`; please attach both when reporting a problem.

## Compatibility

The port uses the firmware's own SDL2 and OpenGL ES driver and adapts its interface to the screen size, so it
should run on any AArch64 device with OpenGL ES 3.0 and two analog sticks. Endless Sky was written for desktops:
on devices with 1 GB of RAM it leaves little memory free. The list of devices and firmwares it has actually been
tested on is in the port's repository: https://github.com/mandresve/EndlessSky-ARM-Port#tested-platforms

## Compile

Built natively for AArch64 in Docker (Ubuntu 20.04, g++-10) from endless-mobile release 64 plus the port's patches:

```
git clone https://github.com/mandresve/EndlessSky-ARM-Port && cd EndlessSky-ARM-Port
make image && make src && make build && make stage && make port
```

It uses the firmware's SDL2 (2.0.20 or newer), libGLESv2, libstdc++ and glibc (2.29 or newer); OpenAL Soft and the
image, sound and archive libraries are linked statically (licenses in `endlesssky/licenses/`). See docs/BUILD.md in
the repository.
