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

# First start: the game data ships as one .7z (PortMaster's file-count limit), extracted with PortMaster's 7zzs.
ARCHIVE_FILE="$GAMEDIR/gamedata.7z"
if [ -f "$ARCHIVE_FILE" ]; then
  if [ ! -f "$controlfolder/7zzs.$DEVICE_ARCH" ]; then
    pm_show_error "This port needs a newer PortMaster to extract its data. Update PortMaster, then launch again." --title "Update PortMaster"
    exit 1
  fi
  pm_message "Extracting the game data (first start only). It takes a few minutes, and this screen stays as it is until the game starts." --title "Please wait"
  if ! "$controlfolder/7zzs.$DEVICE_ARCH" x -y -bd -o"$GAMEDIR" "$ARCHIVE_FILE"; then
    pm_show_error "Could not extract the game data. Check that there is enough free space (about 400 MB), then launch again." --title "Extraction failed"
    exit 1
  fi
  $ESUDO rm -f "$ARCHIVE_FILE"
elif [ ! -f "gamedata/credits.txt" ]; then
  pm_show_error "No game data found and gamedata.7z is missing. Reinstall the port." --title "Game data missing"
  exit 1
fi

mkdir -p "$GAMEDIR/conf"
export SDL_GAMECONTROLLERCONFIG="$sdl_controllerconfig"
$ESUDO chmod +x "$GAMEDIR/$BINARY"

$GPTOKEYB2 "endlesssky" &
pm_platform_helper "$GAMEDIR/$BINARY"
./$BINARY --resources "$GAMEDIR/gamedata" --config "$GAMEDIR/conf"

pm_finish
