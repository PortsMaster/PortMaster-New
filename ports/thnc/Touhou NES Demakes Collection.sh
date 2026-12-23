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

# Variables
GAMEDIR="/$directory/ports/thnc"

# CD and set permissions
cd $GAMEDIR
> "$GAMEDIR/log.txt" && exec > >(tee "$GAMEDIR/log.txt") 2>&1

# Exports
export LD_LIBRARY_PATH="/usr/lib:$LD_LIBRARY_PATH"
export SDL_GAMECONTROLLERCONFIG="$sdl_controllerconfig"
$ESUDO chmod +x $GAMEDIR/gmloadernext.aarch64
$ESUDO chmod +x $GAMEDIR/gamepad-picker.aarch64

# Game selection
export GAMEPAD_PICKER_OUTPUT="$GAMEDIR/.picker_result"
pm_platform_helper "$GAMEDIR/gamepad-picker.aarch64"
./gamepad-picker.aarch64 \
  "Touhou 1: The Highly Responsive to Prayers|th1.json" \
  "Touhou 2: The Story of Eastern Wonderland|th2.json" \
  "Touhou 3: The Phantasmagoria of Dimensional Dreams|th3.json" \
  "Touhou 4: Lotus Land Story |th4.json" \
  "Touhou 5: Mystic Square|th5.json" > /dev/null

SELECTED_JSON=$(cat "$GAMEPAD_PICKER_OUTPUT" 2>/dev/null)
rm -f "$GAMEPAD_PICKER_OUTPUT"

case "$SELECTED_JSON" in
  th1.json|th2.json|th3.json|th4.json|th5.json)
    GMLOADER_JSON="$GAMEDIR/$SELECTED_JSON"
    ;;
  *)
    pm_finish
    exit 0
    ;;
esac

echo "Launching with $GMLOADER_JSON"

# Assign configs and load the game
$GPTOKEYB "gmloadernext.aarch64" &
pm_platform_helper "$GAMEDIR/gmloadernext.aarch64"
./gmloadernext.aarch64 -c "$GMLOADER_JSON"

# Cleanup
pm_finish