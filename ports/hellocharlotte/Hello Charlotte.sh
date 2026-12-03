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

unset PM_FUNCS_VERSION DEVICE_INFO_VERSION
source "$controlfolder/control.txt"
[ -f "${controlfolder}/mod_${CFW_NAME}.txt" ] && source "${controlfolder}/mod_${CFW_NAME}.txt"
get_controls

GAMEDIR=/$directory/ports/hellocharlotte
BINARY=mkxp-z.${DEVICE_ARCH}

cd "$GAMEDIR"

> "$GAMEDIR/log.txt" && exec > >(tee "$GAMEDIR/log.txt") 2>&1

$ESUDO chmod +x "$GAMEDIR/$BINARY" "$GAMEDIR/cabextract.${DEVICE_ARCH}"

if [ -f "$GAMEDIR/gamedata/HC_EP1.exe" ] && [ ! -f "$GAMEDIR/Game.rgss3a" ] && [ ! -d "$GAMEDIR/Data" ]; then
  pm_message "Extracting HC_EP1.exe, this may take a few minutes..." --title "Please wait"
fi

if ! bash "$GAMEDIR/install-game.sh" "$DEVICE_ARCH"; then
  pm_show_error "Game extraction failed. See log.txt; HC_EP1.exe was kept." --title "Extraction failed"
  exit 1
fi

if [ ! -f "$GAMEDIR/Game.rgss3a" ] && [ ! -d "$GAMEDIR/Data" ]; then
  pm_show_error "Game files not found. Copy them into $GAMEDIR first, see README.md." --title "Game files missing"
  exit 1
fi

if [ ! -d "$GAMEDIR/stdlib" ]; then
  gunzip -c "$GAMEDIR/stdlib.tar.gz" | tar --no-same-owner -xf - -C "$GAMEDIR"
fi

export LD_LIBRARY_PATH="$GAMEDIR/libs.${DEVICE_ARCH}:$LD_LIBRARY_PATH"
export SDL_GAMECONTROLLERCONFIG="$sdl_controllerconfig"

$GPTOKEYB2 "$BINARY" > /dev/null 2>&1 &

pm_platform_helper "$GAMEDIR/$BINARY"

./"$BINARY"

pm_finish
