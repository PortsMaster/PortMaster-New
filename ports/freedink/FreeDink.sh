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

if [ -f gamedata.tar.gz ]; then
  pm_message "Extracting FreeDink game data..." --title "Please wait"
  if ! (set -o pipefail; gunzip -c gamedata.tar.gz | tar --no-same-owner -xf -); then
    pm_show_error "Could not extract game data. Check free space and launch again." --title "Extraction failed"
    pm_finish
    exit 1
  fi
  rm -f gamedata.tar.gz
fi

mkdir -p "$GAMEDIR/conf/.dink"
bind_directories ~/.dink "$GAMEDIR/conf/.dink"

export SDL_GAMECONTROLLERCONFIG="$sdl_controllerconfig"
export SDL_SOUNDFONTS="$GAMEDIR/TimGM6mb.sf2"
export LD_LIBRARY_PATH="$GAMEDIR/libs.${DEVICE_ARCH}:$LD_LIBRARY_PATH"

$ESUDO chmod +x "$GAMEDIR/$FRONTEND" "$GAMEDIR/$BINARY"

SELECTION_FILE="$GAMEDIR/.minife-selection"
$GPTOKEYB2 "$FRONTEND" -c "$GAMEDIR/minife.ini" &
pm_platform_helper "$GAMEDIR/$FRONTEND"
if "./$FRONTEND" "$SELECTION_FILE"; then
  pm_gptokeyb_finish
  GAME_ARGS=()
  while IFS= read -r -d '' argument; do
    GAME_ARGS+=("$argument")
  done < "$SELECTION_FILE"
  rm -f "$SELECTION_FILE"

  $GPTOKEYB2 "${BINARY:0:15}" -c "$GAMEDIR/freedink.ini" &
  pm_platform_helper "$GAMEDIR/$BINARY"
  "./$BINARY" --refdir "$GAMEDIR" --nojoy --noini "${GAME_ARGS[@]}"
fi
rm -f "$SELECTION_FILE"
pm_finish
