POSTAL 2 (2003) is a first-person open-world shooter: the Postal Dude runs a week of errands in Paradise, Arizona.

This port is built using [zaman-ua/postal2rust](https://github.com/zaman-ua/postal2rust), a handheld fork of [lukaisimcard/postal2rust](https://github.com/lukaisimcard/postal2rust): a native engine that loads the game's maps, meshes, textures and sounds and runs its own compiled UnrealScript.

> [!IMPORTANT]
> This port does **not** include any copyrighted game assets. You must supply your own copy of the game files from Steam or GOG.

## Install

1. Buy *POSTAL 2* on Steam or GOG.
2. Copy the contents of the installed game folder (`System`, `Maps`, `Textures`, `Sounds`, `Music`, `StaticMeshes`, `Animations` ...) into `ports/postal2rust/gamedata` on your device.

Saves and settings are in `ports/postal2rust/conf/postal2rust`.

## Controls

| Button | Action |
|--|--|
| Left stick | Move |
| Right stick | Look |
| R2 / L2 | Fire / alt-fire |
| A | Jump, confirm in menus |
| B | Unzip, back in menus |
| X | Use item |
| Y | Hands |
| L1 / R1 | Previous / next weapon |
| D-pad | Throw, inventory; select in menus |
| Start | Menu |
| Select | Map |
| L3 / R3 | Crouch / kick |
| Start + Select | Quit |

## Notes

Work in progress: the whole game can be played, but expect differences from the original. Needs 2 GB of RAM.

Thanks to [Running With Scissors](https://www.gopostal.com/) for POSTAL 2 and to lukaisimcard for the original Postal2Rust engine.

## Licenses

Postal2Rust is released under MIT OR Apache-2.0. Original game assets are proprietary property and are never distributed with this port.
