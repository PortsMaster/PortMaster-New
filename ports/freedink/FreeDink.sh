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

GAMEDIR=/$directory/ports/freedink
BINARY=freedink.${DEVICE_ARCH}
FRONTEND=minife.${DEVICE_ARCH}

cd "$GAMEDIR"
> "$GAMEDIR/log.txt" && exec > >(tee "$GAMEDIR/log.txt") 2>&1

if [ ! -f 'dink/Dink.dat' ]; then
  pm_show_error "Game data is missing. Reinstall the port." --title "Game data missing"
  exit 1
fi

export SDL_GAMECONTROLLERCONFIG="$sdl_controllerconfig"
export SDL_SOUNDFONTS="$GAMEDIR/TimGM6mb.sf2"
export LD_LIBRARY_PATH="$GAMEDIR/libs.${DEVICE_ARCH}:$LD_LIBRARY_PATH"

SELECTION_FILE="$GAMEDIR/.minife-selection"
$GPTOKEYB2 "$FRONTEND" -c "$GAMEDIR/minife.ini" > /dev/null 2>&1 &
pm_platform_helper "$GAMEDIR/$FRONTEND"
"./$FRONTEND" "$SELECTION_FILE"
frontend_status=$?
if [ "$frontend_status" -eq 0 ]; then
  # Switch mapper targets without resetting the console or restarting services.
  pm_gptokeyb_finish
  GAME_ARGS=()
  while IFS= read -r -d '' argument; do
    GAME_ARGS+=("$argument")
  done < "$SELECTION_FILE"
  rm -f "$SELECTION_FILE"

  # pkill matches the kernel's 15-character process name.
  $GPTOKEYB2 "${BINARY:0:15}" -c "$GAMEDIR/freedink.ini" > /dev/null 2>&1 &
  pm_platform_helper "$GAMEDIR/$BINARY"
  "./$BINARY" --refdir "$GAMEDIR" --nojoy --noini "${GAME_ARGS[@]}"
else
  rm -f "$SELECTION_FILE"
  if [ "$frontend_status" -ne 1 ] && [ "$frontend_status" -ne 137 ]; then
    pm_show_error "MiniFE could not start or select an adventure. See log.txt for details." --title "FreeDink"
  fi
fi
pm_finish
