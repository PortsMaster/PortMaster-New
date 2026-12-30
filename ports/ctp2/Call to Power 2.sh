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

GAMEDIR=/$directory/ports/ctp2
BINARY="ctp2.$DEVICE_ARCH"
cd "$GAMEDIR"

# Logging
> "$GAMEDIR/log.txt" && exec > >(tee "$GAMEDIR/log.txt") 2>&1

export LD_LIBRARY_PATH="$GAMEDIR/libs.$DEVICE_ARCH:$LD_LIBRARY_PATH"
export SDL_GAMECONTROLLERCONFIG="$sdl_controllerconfig"
export TEXTINPUTINTERACTIVE=Y

if [[ ! -d ctp2_data || ! -d ctp2_program || ! -d Scenarios ]]; then
    pm_message "Copy ctp2_data, ctp2_program and Scenarios into ports/ctp2 first."
    sleep 5
    exit 1
fi

if [[ -f data.tar.gz ]]; then
    pm_message "Installing Call to Power II updates..."
    if (set -o pipefail; gzip -dc data.tar.gz | tar --no-same-owner -xf -); then
        $ESUDO rm -f data.tar.gz
    else
        pm_message "Could not extract data.tar.gz. Check free space."
        sleep 5
        exit 1
    fi
fi

[[ -d ctp2_program/ctp/music && ! -d music ]] && cp -r ctp2_program/ctp/music .
$ESUDO chmod +x "$BINARY"
$GPTOKEYB "$BINARY" -c "./ctp2.gptk.$ANALOG_STICKS" &
pm_platform_helper "$GAMEDIR/$BINARY"
"./$BINARY"
pm_finish
