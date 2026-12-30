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

GAMEDIR=/$directory/ports/fs2open
CONFDIR="$GAMEDIR/conf/"

cd $GAMEDIR

# Enable logging (standard and a game has a separate engine log)
> "$GAMEDIR/log.txt" && exec > >(tee "$GAMEDIR/log.txt") 2>&1
GAME_LOG="$GAMEDIR/conf/data/fs2_open.log"

# Create a conf folder
mkdir -p "$GAMEDIR/conf"

export LD_LIBRARY_PATH="$GAMEDIR/libs.${DEVICE_ARCH}:$LD_LIBRARY_PATH"
export SDL_GAMECONTROLLERCONFIG="$sdl_controllerconfig"
export FSO_PREFERENCES_PATH="$GAMEDIR/conf/"
$ESUDO chmod +x "$GAMEDIR/fs2open.aarch64"

# Forcing lower resolution for a better performance, set to your liking.
RENDER_RES="640x480"

# Hide cursor under certain compositor setups
export SDL3SHIM_HIDE_CURSOR=1

# Disable touch screen under Rocknix
if [ "$CFW_NAME" = "ROCKNIX" ]; then
  export SDL_TOUCH_MOUSE_EVENTS=0
  swaymsg input type:touch events disabled 2>/dev/null
  swaymsg seat '*' hide_cursor 0 2>/dev/null
  trap 'swaymsg seat "*" hide_cursor 1000 2>/dev/null' EXIT
fi

# Force GLES version for panfrost
export MESA_GLES_VERSION_OVERRIDE=3.2
export MESA_GLSL_VERSION_OVERRIDE=320

# Set controls
$GPTOKEYB2 "fs2open" -c "controls.ini" &

# And finally run the game
pm_platform_helper "$GAMEDIR/fs2open.aarch64"

rm -f "$GAME_LOG"

# Add -vulkan to force vulkan renderer
./fs2open.aarch64 -render_res $RENDER_RES -software_cursor -shadow_quality 0

pm_finish
