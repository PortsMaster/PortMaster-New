#!/bin/bash
# PORTMASTER: slotsanddaggers.zip, Slots and Daggers.sh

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

GAMEDIR="/$directory/ports/slotsanddaggers"
BINARY=ua_host

cd "$GAMEDIR" || exit 1

> "$GAMEDIR/log.txt" && exec > >(tee "$GAMEDIR/log.txt") 2>&1

# First launch: build the game from the player's copy in gamedata/
if [ ! -f "$GAMEDIR/.setup_done" ]; then
  if [ -f "$controlfolder/utils/patcher.txt" ] && [ -f "$GAMEDIR/setup/patchscript" ]; then
    chmod +x "$GAMEDIR/setup/patchscript"
    export GAMEDIR DEVICE_ARCH controlfolder
    export PATCHER_FILE="$GAMEDIR/setup/patchscript"
    export PATCHER_GAME="Slots and Daggers"
    export PATCHER_TIME="a few minutes"
    source "$controlfolder/utils/patcher.txt"
    cd "$GAMEDIR"
  fi
  if [ ! -f "$GAMEDIR/.setup_done" ]; then
    pm_show_error "Copy the macOS version of Slots and Daggers (the .app or the .pkg installers) to ports/slotsanddaggers/gamedata and launch the game again. If it is already there, see ports/slotsanddaggers/patchlog.txt." --title "Game not set up" --type warning
    pm_finish
    exit 1
  fi
fi

export SDL_GAMECONTROLLERCONFIG="$sdl_controllerconfig"
source "$GAMEDIR/port.env"
chmod +x "$GAMEDIR/$BINARY"

$GPTOKEYB2 "$BINARY" > /dev/null 2>&1 &
pm_platform_helper "$GAMEDIR/$BINARY"

./$BINARY "$GAMEDIR"

pm_finish
