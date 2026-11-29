## Notes

Thanks to [Ska Studios](https://ska-studios.com/games/charlie-murder/) for creating this game — a colorful, chaotic punk-rock beat-em-up where four-player co-op and a genuinely great soundtrack carry you through waves of undead enemies.

Thanks to [JohnnyonFlame](https://github.com/JohnnyonFlame) for the FNA/Mono patching tooling and workflow (FNAPatches, MMLoader, ASTC texture repacking) that this port's setup process is built on.

Thanks to the PortMaster team for the tools and infrastructure that make ports like this possible.

## Button colours

During the first setup you are asked whether your device uses Nintendo-style buttons (for example the R36S, with the yellow B button at the bottom) or the standard Xbox layout. The Nintendo colours are applied to your own game files as a small binary patch (xdelta). No original game files are included in this port.

## Controls

| Key | Action |
|--|--|
| A | Grab / Cancel |
| B | Jump / Accept |
| X | Heavy Attack |
| Y | Normal Attack |
| L1 | Use Cooldown Item |
| R1 | Use Health Item |
| L2 | Block |
| R2 | Anar-Chi |
| L3 | Defib Left |
| R3 | Defib Right |
| D-Pad Up | Not Twitter |
| D-Pad Down | Camera |
| D-Pad Left | Releveler |
| D-Pad Right | Email |
| Select | Inventory |
| Start | Pause / Confirm |

## Language

The game language is chosen during the first setup.

To change it later, edit the file `lang.txt` in the port folder (`ports/charliemurder/lang.txt`) and replace its content with one of the following codes. The file must contain only this one line.

| Language   | Code          |
|------------|---------------|
| English    | `en_US.UTF-8` (or delete `lang.txt`) |
| Deutsch    | `de_DE.UTF-8` |
| Français   | `fr_FR.UTF-8` |
| Italiano   | `it_IT.UTF-8` |
| Español    | `es_ES.UTF-8` |
| Português  | `pt_PT.UTF-8` |
| Русский    | `ru_RU.UTF-8` |
| 日本語      | `ja_JP.UTF-8` |

If `lang.txt` does not exist, create it with exactly that name. The change takes effect at the next start of the game, no new setup is required.

When you update an existing installation, a short setup runs once (no texture conversion) and asks the questions again. The language answer is applied right away. The button colour answer only has an effect on a fresh installation, because the textures are already converted by then. You can also change the language at any time by editing `lang.txt` as described above.
