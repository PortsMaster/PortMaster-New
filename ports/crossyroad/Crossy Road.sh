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

GAMEDIR="/$directory/ports/crossyroad"
cd "$GAMEDIR"

> "$GAMEDIR/log.txt" && exec > >(tee "$GAMEDIR/log.txt") 2>&1

# First launch: the setup installs the player's APK from gamedata/
if [ ! -f .setup_done ]; then
  export GAMEDIR DEVICE_ARCH controlfolder
  export PATCHER_FILE="$GAMEDIR/setup/patchscript" PATCHER_GAME="Crossy Road" PATCHER_TIME="a few minutes, once"
  chmod +x "$PATCHER_FILE"
  source "$controlfolder/utils/patcher.txt"
  cd "$GAMEDIR"
fi

if [ ! -f .setup_done ]; then
  pm_show_error "Copy your Crossy Road APK into ports/crossyroad/gamedata and launch again (log: patchlog.txt)." --title "Crossy Road is not set up"
  pm_finish
  exit 1
fi

# The game's runtime options
source "$GAMEDIR/port.env"
export SDL_GAMECONTROLLERCONFIG="$sdl_controllerconfig"

# On a pad without sticks, make UA_DPAD_STICK=auto mean stick 1.
if [ "${ANALOG_STICKS:-2}" = 0 ]; then
  case "${UA_DPAD_STICK:-}" in auto|auto,both) export UA_DPAD_STICK=${UA_DPAD_STICK/auto/1} ;; esac
fi

chmod +x ua_host64

# gptokeyb2: exit hotkey only; the game reads the pad itself.
$GPTOKEYB2 "ua_host64" &
pm_platform_helper "$GAMEDIR/ua_host64"

./ua_host64 "$GAMEDIR"

pm_finish
