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

GAMEDIR=/$directory/ports/motoracer
BINARY=mracer.${DEVICE_ARCH}

cd $GAMEDIR

> "$GAMEDIR/log.txt" && exec > >(tee "$GAMEDIR/log.txt") 2>&1

export LD_LIBRARY_PATH="$GAMEDIR/libs.${DEVICE_ARCH}:$LD_LIBRARY_PATH"
export SDL_GAMECONTROLLERCONFIG="$sdl_controllerconfig"

# Handheld defaults: 1.5x race HUD readability and full-detail bike models.
export MRACER_HUD_SCALE=1.5
export MRACER_NO_BIKE_LOD=1

# Verify user-supplied GOG game data (case-insensitive for Windows copies).
shopt -s nocaseglob nullglob
menu=(gamedata/dat[a]/men[u].bkf)
shopt -u nocaseglob nullglob
if [ "${#menu[@]}" -ne 1 ] || [ ! -f "${menu[0]}" ]; then
  pm_show_error "Copy the contents of your legally purchased GOG Moto Racer folder into ports/motoracer/gamedata/ and launch again." --title "Game files missing" --type warning
  exit 1
fi

# Native SDL2 gamepad input; gptokeyb2 runs in kill-switch-only mode (no .ini).
$GPTOKEYB2 "$BINARY" > /dev/null 2>&1 &

pm_platform_helper "$GAMEDIR/$BINARY"

./$BINARY

pm_finish
