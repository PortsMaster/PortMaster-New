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

GAMEDIR="/$directory/ports/zuma"
BINARY="zuma.${DEVICE_ARCH}"

cd "$GAMEDIR"

> "$GAMEDIR/log.txt" && exec > >(tee "$GAMEDIR/log.txt") 2>&1

if [ ! -f "$GAMEDIR/properties/resources.xml" ]; then
  pm_show_error "Copy the fonts, images, levels, music, properties and sounds folders from your Zuma Deluxe PC installation into ports/zuma/." --title "Zuma Deluxe"
  pm_finish
  exit 1
fi

mkdir -p "$GAMEDIR/conf"
export ZUMA_DATA_DIR="$GAMEDIR/conf"
export LD_LIBRARY_PATH="$GAMEDIR/libs.${DEVICE_ARCH}:$LD_LIBRARY_PATH"
export SDL_GAMECONTROLLERCONFIG="$sdl_controllerconfig"
export ALSOFT_CONF="$GAMEDIR/alsoft.conf"
export POPLIB_FULLSCREEN=1
export POPLIB_SOFTWARE_CURSOR=1
export POPLIB_ONSCREEN_KEYBOARD=1
# gptokeyb2 sends relative mouse motion: start the pointer centred and keep it on the image.
export SDL3SHIM_VIRTUAL_POINTER=1
# Zuma's arrow is drawn right of and below its tip: leave room so it stays on screen.
export SDL3SHIM_POINTER_MARGINS=0,0,20,21
# SDL would turn touchscreen input into mouse events that fight gptokeyb2's pointer.
export SDL_TOUCH_MOUSE_EVENTS=0

# The SDL3 shim runs on the firmware's SDL2: pass the CFW's video driver to it.
GAME_SDL_VIDEODRIVER=""
if [ -n "$SDL_VIDEODRIVER" ]; then
  export SDL3SHIM_SDL2_VIDEODRIVER="$SDL_VIDEODRIVER"
  GAME_SDL_VIDEODRIVER=sdl2
fi

$ESUDO chmod +x "$GAMEDIR/$BINARY"

# Faster pointer on large screens; reset in case the card moves to a smaller one.
if [ "${DISPLAY_WIDTH:-640}" -gt 1280 ]; then
  sed -i "s/^deadzone_scale = .*/deadzone_scale = 24/; s/^dpad_mouse_step = .*/dpad_mouse_step = 21/" "$GAMEDIR/zuma.ini"
else
  sed -i "s/^deadzone_scale = .*/deadzone_scale = 8/; s/^dpad_mouse_step = .*/dpad_mouse_step = 7/" "$GAMEDIR/zuma.ini"
fi

$GPTOKEYB2 "$BINARY" -c "$GAMEDIR/zuma.ini" &

pm_platform_helper "$GAMEDIR/$BINARY"

SDL_VIDEODRIVER="$GAME_SDL_VIDEODRIVER" ./"$BINARY"

pm_finish
