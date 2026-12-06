#!/bin/bash
# PORTMASTER: altosadventure.zip, Alto's Adventure.sh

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

GAMEDIR="/$directory/ports/altosadventure"
cd "$GAMEDIR"

> "$GAMEDIR/log.txt" && exec > >(tee "$GAMEDIR/log.txt") 2>&1

export SDL_GAMECONTROLLERCONFIG="$sdl_controllerconfig"

if [ ! -f player/.ready ]; then
  bash setup/install || { pm_message "Alto's Adventure setup failed. See log.txt."; sleep 5; exit 1; }
fi

[ "${DEVICE_CPU:-}" = "h700" ] && export UA_SOC_MODEL=H700 UA_SOC_MANUFACTURER=Allwinner
export UA_MAX_DT=0.05
export UA_POINTER=touch
export UA_POINTER_BUTTONS=a:left

BINARY="alto.aarch64"
chmod +x "$GAMEDIR/$BINARY"
pm_platform_helper "$GAMEDIR/$BINARY"
$GPTOKEYB2 "$BINARY" -c "./altosadventure.ini" &
"$GAMEDIR/$BINARY" "$GAMEDIR/player"

pm_finish
