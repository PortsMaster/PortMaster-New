## Notes

Clayman is a claymation arcade descent where every press of the attack button cracks a window of the skyscraper you are sliding down.

Thanks to [Alhajillo Interactive](https://www.alhajillo.com/games/clayman/) for making it, and for letting this port exist.

The port ships the game's exported `clayman.pck` only. The engine comes from PortMaster's `godot_4.4` runtime, so no native binary is bundled and no build step is needed to play it.

## Credits

| | |
|--|--|
| Original concept and game | toka404, BlueFeet, Alejandro Salazar, Luizardoh |
| Godot version and handheld port | Luizardoh |
| Studio | [Alhajillo Interactive](https://www.alhajillo.com/) |

Clayman started as a game jam project by members of Alhajillo Interactive and was later brought to Godot and adapted for retro handhelds.

## Controls

| Button | Action |
|--|--|
| D-Pad / Left Stick | Move |
| A | Attack (break a block) |
| R2 | Attack (break a block) |
| B | Restart after game over |
| Y | Quit to the frontend |

## Known issues

**Rumble can get stuck.** On devices with rumble support (confirmed on the XF40H running ROCKNIX), the game can at some point leave the console's rumble motor in a frozen state: from then on it does not vibrate again, not in this game nor in any other, until the whole system is rebooted. Restarting only the port does not clear it.

The trigger has not been isolated, there is no reliable way to reproduce it on demand, and the root cause is still unknown. Pending investigation.

