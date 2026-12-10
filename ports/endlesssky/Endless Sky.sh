#!/bin/bash

XDG_DATA_HOME=${XDG_DATA_HOME:-$HOME/.local/share}

if [ -d "/opt/system/Tools/PortMaster/" ]; then
  controlfolder="/opt/system/Tools/PortMaster"
elif [ -d "/opt/tools/PortMaster/" ]; then
  controlfolder="/opt/tools/PortMaster"
elif [ -d "$XDG_DATA_HOME/PortMaster/" ]; then
  controlfolder="$XDG_DATA_HOME/PortMaster"
else
  controlfolder="/roms/ports/PortMaster"
fi

source $controlfolder/control.txt
[ -f "${controlfolder}/mod_${CFW_NAME}.txt" ] && source "${controlfolder}/mod_${CFW_NAME}.txt"
get_controls

GAMEDIR="/$directory/ports/endlesssky"
BINARY="endlesssky.${DEVICE_ARCH}"

cd "$GAMEDIR"
> "$GAMEDIR/log.txt" && exec > >(tee "$GAMEDIR/log.txt") 2>&1

# First start: the game data ships as a .tar.gz split in parts (PortMaster's file-count and file-size limits).
ARCHIVE_PARTS=(gamedata.tar.gz.[0-9][0-9])
if [ -f "${ARCHIVE_PARTS[0]}" ]; then
  pm_message "Extracting the game data (first start only). It takes a few minutes, and this screen stays as it is until the game starts." --title "Please wait"
  if ! (set -o pipefail; cat "${ARCHIVE_PARTS[@]}" | gunzip -c | tar -xf -); then
    pm_show_error "Could not extract the game data. Check that there is enough free space (about 400 MB), then launch again." --title "Extraction failed"
    exit 1
  fi
  $ESUDO rm -f "${ARCHIVE_PARTS[@]}"
elif [ ! -f "gamedata/credits.txt" ]; then
  pm_show_error "No game data found and gamedata.tar.gz.00 is missing. Reinstall the port." --title "Game data missing"
  exit 1
fi

mkdir -p "$GAMEDIR/conf"
export SDL_GAMECONTROLLERCONFIG="$sdl_controllerconfig"
$ESUDO chmod +x "$GAMEDIR/$BINARY"

$GPTOKEYB2 "endlesssky" -c "./endlesssky.ini" &
pm_platform_helper "$GAMEDIR/$BINARY"
./$BINARY --resources "$GAMEDIR/gamedata" --config "$GAMEDIR/conf"

pm_finish
