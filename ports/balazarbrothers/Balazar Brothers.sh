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

GAMEDIR=/$directory/ports/balazarbrothers

cd $GAMEDIR

> "$GAMEDIR/log.txt" && exec > >(tee "$GAMEDIR/log.txt") 2>&1

ARCHIVE_FILE="gamedata.tar.gz"
if [[ -f "$ARCHIVE_FILE" ]]; then
  pm_message "Extracting game data, this can take a few minutes..." --title "Please wait"
  [[ -d 'python/' ]] && $ESUDO rm -fR 'python/' 'balazar_brothers/'
  if ! gunzip -c "$ARCHIVE_FILE" | tar --no-same-owner -xf -; then
    pm_show_error "Could not extract $ARCHIVE_FILE. Check that there is enough free space, then launch again." --title "Extraction failed"
    exit 1
  fi
  $ESUDO rm -f "$ARCHIVE_FILE"
elif [ ! -f 'balazar_brothers/balazar_brothers' ]; then
  pm_show_error "No game data found and $ARCHIVE_FILE is missing. Reinstall the port." --title "Game data missing"
  exit 1
fi

mkdir -p "$GAMEDIR/conf/.balazar_brothers"
bind_directories ~/.balazar_brothers "$GAMEDIR/conf/.balazar_brothers"

export LD_LIBRARY_PATH="$GAMEDIR/libs.${DEVICE_ARCH}:$LD_LIBRARY_PATH"
export SDL_GAMECONTROLLERCONFIG="$sdl_controllerconfig"

if [ -f "${controlfolder}/libgl_${CFW_NAME}.txt" ]; then
  source "${controlfolder}/libgl_${CFW_NAME}.txt"
else
  source "${controlfolder}/libgl_default.txt"
fi

if [[ ":$LD_LIBRARY_PATH:" == *":$GAMEDIR/gl4es.${DEVICE_ARCH}:"* ]]; then
  export SDL_VIDEO_GL_DRIVER="$GAMEDIR/gl4es.${DEVICE_ARCH}/libGL.so.1"
  export SDL_VIDEO_EGL_DRIVER="$GAMEDIR/gl4es.${DEVICE_ARCH}/libEGL.so.1"
fi

export PYTHONHOME="$GAMEDIR/python"
export BALAZAR_HANDHELD=1

$GPTOKEYB2 "balazar" -c "./balazar.ini" &

pm_platform_helper "$GAMEDIR/balazar"

export OMNI_EVENT_MODE=key
export OMNI_CONFIRM_KEY="Right Ctrl"
export OMNI_BACKSPACE_KEY="Left Ctrl"
export OMNI_CHARSET_KEY="Return"

# sdl12-compat preloaded too: Python loads it RTLD_LOCAL, so OmniOSK's SDL_Init hook would skip it.
LD_PRELOAD="$GAMEDIR/libs.${DEVICE_ARCH}/libomni_osk.so:$GAMEDIR/libs.${DEVICE_ARCH}/libSDL-1.2.so.0${LD_PRELOAD:+:$LD_PRELOAD}" ./balazar -u -O balazar_brothers/balazar_brothers --fullscreen --screensize "${DISPLAY_WIDTH:-640}" "${DISPLAY_HEIGHT:-480}"

pm_finish
