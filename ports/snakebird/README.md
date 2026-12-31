## Notes

Thanks to [Noumenon Games](https://noumenongames.com/) for Snakebird, a cheerful-looking puzzle game with no mercy at all.

Source: https://store.steampowered.com/app/357300

Thanks to [wild1walker](https://github.com/wild1walker/portmaster-unity) for portmaster-unity, which runs Unity's Android player on Linux handhelds.

The port includes a small stand-in for Steam's library that reports Steam as not running, so achievements and other Steam features are unavailable. Its source is in [portmaster-unity](https://github.com/wild1walker/portmaster-unity).

### Game files

You need the macOS version of the game from Steam.

1. On any computer with Steam, open `steam://open/console` in a browser.
2. In Steam's Console tab, enter `download_depot 357300 357302`.
3. Copy the downloaded `Snakebird.app`, or a zip of it, into `ports/snakebird/gamedata`.
4. Launch the game. The first launch builds it on the handheld: keep it charging, with about 1 GB free on the card. If it is interrupted, launch again and it continues.

Saves are in `ports/snakebird/SavesDir`, in the format of the desktop version: a `main.sav` from there works here, and the other way round. Setup log: `patchlog.txt`. Game log: `log.txt`.

## Controls

| Button | Action |
|--|--|
| D-pad | Move, choose in menus and on the map |
| A | Accept |
| B | Back |
| X | Switch bird |
| L1 | Undo |
| Select | Reset the puzzle |
| Right stick | Look around |
| L2 / R2 | Zoom out / in |
| Start | Menu |
| Select + Start | Quit |

Every button can be changed in the game: Settings, Controls.

Quit from the menu to keep the puzzle in progress. Select + Start also presses Select, which resets the puzzle first.

The first level's hints show a mouse and arrow keys, as in the desktop version. The arrow keys are the d-pad.
