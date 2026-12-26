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

GAMEDIR="/$directory/ports/xhex"

mkdir -p "$GAMEDIR/conf/love/xhex"
cd "$GAMEDIR"

> "$GAMEDIR/log.txt" && exec > >(tee "$GAMEDIR/log.txt") 2>&1

export SDL_GAMECONTROLLERCONFIG="$sdl_controllerconfig"

source "$controlfolder/runtimes/love_11.5/love.txt"

# the game reads the gamepad itself, gptokeyb2 is only for the exit hotkey
$GPTOKEYB2 "$LOVE_GPTK" &
pm_platform_helper "$LOVE_BINARY"

# saves go to conf/love/xhex, also when the frontend starts us without HOME
XDG_DATA_HOME="$GAMEDIR/conf" $LOVE_RUN "$GAMEDIR/xhex.love"

pm_finish
