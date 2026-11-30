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

GAMEDIR=/$directory/ports/ignitionreloaded
BINARY=ignrld.${DEVICE_ARCH}
cd "$GAMEDIR" || exit 1

> "$GAMEDIR/log.txt" && exec > >(tee "$GAMEDIR/log.txt") 2>&1

has_data() {
  local asset
  for asset; do
    [[ -f "$asset" ]] && return 0
  done
  return 1
}

# Match the game's case-insensitive lookup for the palette and a required patch texture.
if ! (shopt -s nocaseglob; has_data gamedata/[s]ys.col && has_data gamedata/[g]eneral/[s]moke.tfx); then
  pm_show_error "Copy your patched Steam Ignition data to ports/ignitionreloaded/gamedata. See README.md." --title "Game data missing" --type warning
  pm_finish
  exit 1
fi

mkdir -p saves && chmod +x "$BINARY" || { pm_finish; exit 1; }
export SDL_GAMECONTROLLERCONFIG="$sdl_controllerconfig"
# Use SDL's native GLES loader, not inherited desktop GL overrides.
unset SDL_VIDEO_GL_DRIVER SDL_VIDEO_EGL_DRIVER

$GPTOKEYB2 "$BINARY" > /dev/null 2>&1 &
pm_platform_helper "$GAMEDIR/$BINARY"
"./$BINARY" --data-root "$GAMEDIR/gamedata" --save-root "$GAMEDIR/saves"
status=$?
pm_finish
exit "$status"
