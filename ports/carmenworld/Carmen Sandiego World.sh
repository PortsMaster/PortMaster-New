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

GAMEDIR=/$directory/ports/carmenworld
mkdir -p "$GAMEDIR/conf" "$GAMEDIR/disks"
cd "$GAMEDIR"

> "$GAMEDIR/log.txt" && exec > >(tee "$GAMEDIR/log.txt") 2>&1

export XDG_DATA_HOME="$GAMEDIR/conf"
export CARMEN_PM=1

CONVPID=""

source $controlfolder/runtimes/"love_11.5"/love.txt

pm_platform_helper "$LOVE_BINARY"

# hotkey exit only (no -c: the game reads the pad itself).
# gptokeyb, not gptokeyb2: on dArkOS gptokeyb2 does not kill love on Start+Select.
$GPTOKEYB "$LOVE_BINARY" &

$LOVE_RUN "$GAMEDIR"

[ -n "$CONVPID" ] && kill "$CONVPID" 2>/dev/null

pm_finish
