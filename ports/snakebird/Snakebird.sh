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

GAMEDIR="/$directory/ports/snakebird"
BINARY=ua_host
READY="$GAMEDIR/.setup_done"

cd "$GAMEDIR" || exit 1

> "$GAMEDIR/log.txt" && exec > >(tee "$GAMEDIR/log.txt") 2>&1

if [ "$DEVICE_ARCH" != aarch64 ]; then
  pm_show_error "Snakebird needs a 64-bit ARM (aarch64) system."
  exit 1
fi

# First launch: build the game from the player's own copy
if [ ! -f "$READY" ] && [ -f "$GAMEDIR/setup/patchscript" ]; then
  export GAMEDIR DEVICE_ARCH controlfolder
  export PATCHER_FILE="$GAMEDIR/setup/patchscript"
  export PATCHER_GAME="Snakebird"
  export PATCHER_TIME="about 2 to 5 minutes"
  chmod +x "$PATCHER_FILE"
  if [ ! -f "$controlfolder/utils/patcher.txt" ]; then
    pm_show_error "This port needs the latest version of PortMaster. Please update PortMaster, then launch again."
    exit 1
  fi
  source "$controlfolder/utils/patcher.txt"
  cd "$GAMEDIR"
fi

if [ ! -f "$READY" ]; then
  pm_show_error "Snakebird is not set up. Put the Steam macOS version (Snakebird.app or a zip of it) in ports/snakebird/gamedata, then launch again. If you did, see ports/snakebird/patchlog.txt."
  exit 1
fi

# The setup's files are not needed to play
rm -rf "$GAMEDIR/setup" "$GAMEDIR/donor" "$GAMEDIR/gamedata/.setup"

export SDL_GAMECONTROLLERCONFIG="$sdl_controllerconfig"
source "$GAMEDIR/port.env"

# ua_host opens libEGL.so.1: where the firmware names another EGL for SDL, use that one for both
if [[ "$SDL_VIDEO_EGL_DRIVER" == libEGL* ]]; then
  for dir in /usr/lib/aarch64-linux-gnu /lib/aarch64-linux-gnu /usr/lib /lib; do
    [ -e "$dir/$SDL_VIDEO_EGL_DRIVER" ] || continue
    mkdir -p /tmp/snakebird-egl
    ln -sf "$(readlink -f "$dir/$SDL_VIDEO_EGL_DRIVER")" /tmp/snakebird-egl/libEGL.so.1
    export LD_LIBRARY_PATH="/tmp/snakebird-egl:$LD_LIBRARY_PATH"
    break
  done
fi

chmod +x "$GAMEDIR/$BINARY"

# The game keeps its saves in SavesDir and does not make the folder itself
mkdir -p "$GAMEDIR/SavesDir"

$GPTOKEYB2 "$BINARY" > /dev/null 2>&1 &
pm_platform_helper "$GAMEDIR/$BINARY"

./$BINARY "$GAMEDIR"

pm_finish
