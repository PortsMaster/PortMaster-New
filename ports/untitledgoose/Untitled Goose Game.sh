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

# Untitled Goose Game on Unity's 64-bit Android player and Mono for aarch64 (portmaster-unity's ua_host)

GAMEDIR="/$directory/ports/untitledgoose"
cd $GAMEDIR
> "$GAMEDIR/log.txt" && exec > >(tee "$GAMEDIR/log.txt") 2>&1
echo "Untitled Goose Game: $CFW_NAME on $DEVICE_NAME ($DEVICE_ARCH), ${DISPLAY_WIDTH}x${DISPLAY_HEIGHT}, RAM $(awk '/MemTotal/{print int($2/1024)" MB"}' /proc/meminfo)"

# ---- first launch: build the game from your copy (PortMaster's patcher shows the progress)
if [ ! -f "$GAMEDIR/.setup_done" ]; then
  if [ -f "$GAMEDIR/setup/patchscript" ] && [ -f "$controlfolder/utils/patcher.txt" ]; then
    export GAMEDIR DEVICE_ARCH controlfolder
    chmod +x "$GAMEDIR/setup/patchscript"
    export PATCHER_FILE="$GAMEDIR/setup/patchscript"
    export PATCHER_GAME="Untitled Goose Game"
    export PATCHER_TIME="5 to 10 minutes, once"
    [ -f "$GAMEDIR/setup/questions.lua" ] && export PATCHER_QUESTIONS="$GAMEDIR/setup/questions.lua"
    source "$controlfolder/utils/patcher.txt"
    cd "$GAMEDIR"   # the patcher runs in this shell and may leave another working directory
  fi
  if [ ! -f "$GAMEDIR/.setup_done" ]; then
    if [ -f "$GAMEDIR/setup/patchscript" ]; then
      pm_show_error "Untitled Goose Game is not set up yet: put the macOS build of Untitled Goose Game (Unity 2018.4.1f1): the installed .app or the macOS installers (.pkg) in ports/untitledgoose/gamedata and launch again (ports/untitledgoose/README.md; log: ports/untitledgoose/patchlog.txt)."
    else    # (no setup to run: the port's folder without its setup/, e.g. deleted, or copied without it)
      pm_show_error "Untitled Goose Game is not set up and its setup files are missing. Install the port again (unzip it over your ports folder), put the macOS build of Untitled Goose Game (Unity 2018.4.1f1): the installed .app or the macOS installers (.pkg) in ports/untitledgoose/gamedata if it is not there any more, and launch again."
    fi
    pm_finish
    exit 1
  fi
fi

export SDL_GAMECONTROLLERCONFIG="$sdl_controllerconfig"
# audio: SDL's own choice (a 64-bit program reaches the system's sound server or ALSA itself)
export UA_FPS=0   # no frame statistics in log.txt (ua_host logs them every 5 s by default)
# ua_host's speed layers (docs/runtime.md; port.env can change them)
export UA_JIT_WARM=1
export UA_GL_ARENA=1
export UA_GLES_POOL=1
export UA_PRESENT_SYNC=end
# the game's options (port.env), and the setup's answers that apply when the game runs
[ -f "$GAMEDIR/port.env" ] && source "$GAMEDIR/port.env"
[ -f "$GAMEDIR/answers.env" ] && source "$GAMEDIR/answers.env"
# handhelds without sticks (PortMaster's ANALOG_STICKS=0): the d-pad moves the goose
if [ "${ANALOG_STICKS:-2}" = 0 ]; then
  case "${UA_DPAD_STICK:-}" in auto|auto,both) export UA_DPAD_STICK=${UA_DPAD_STICK/auto/1} ;; esac
fi
chmod +x "$GAMEDIR/ua_host"

$GPTOKEYB2 "ua_host" &
pm_platform_helper "$GAMEDIR/ua_host"

./ua_host "$GAMEDIR"
echo "game exited ($?)"

pm_finish
