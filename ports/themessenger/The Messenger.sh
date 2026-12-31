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

GAMEDIR="/$directory/ports/themessenger"
cd $GAMEDIR
> "$GAMEDIR/log.txt" && exec > >(tee "$GAMEDIR/log.txt") 2>&1
echo "The Messenger: $CFW_NAME on $DEVICE_NAME, ${DISPLAY_WIDTH}x${DISPLAY_HEIGHT}, RAM $(awk '/MemTotal/{print int($2/1024)" MB"}' /proc/meminfo)"

# First launch: the setup builds the game from the player's copy in gamedata/ (PortMaster's patcher shows it)
if [ ! -f "$GAMEDIR/.setup_done" ]; then
  export GAMEDIR DEVICE_ARCH controlfolder
  chmod +x "$GAMEDIR/setup/patchscript"
  export PATCHER_FILE="$GAMEDIR/setup/patchscript"
  export PATCHER_GAME="The Messenger"
  export PATCHER_TIME="about 20 minutes, up to an hour with ASTC textures, once"
  source "$controlfolder/utils/patcher.txt"
  cd $GAMEDIR
  if [ ! -f "$GAMEDIR/.setup_done" ]; then
    pm_message "The Messenger is not set up yet: put the Windows (Steam) game folder or its .zip in ports/themessenger/gamedata and launch again (log: ports/themessenger/patchlog.txt)."
    sleep 8
    pm_finish
    exit 1
  fi
fi

# The built-in pad reaches the game as an Android gamepad
export SDL_GAMECONTROLLERCONFIG="$sdl_controllerconfig"
# A line of frame statistics every 10 s in log.txt
export UA_FPS=10
# ua_host's speed layers: the learnt JIT list, the GPU program cache, one buffer for dynamic geometry
export UA_JIT_WARM=read
export UA_GL_PROGCACHE=1
export UA_GL_ARENA=1
export UA_GLES_POOL=1
export UA_PRESENT_SYNC=end
# The game's runtime options (pad name, 16:9 picture, 1 GB memory settings)
source "$GAMEDIR/port.env"
chmod +x "$GAMEDIR/ua_host"

# Once per build: a silent, off-screen 90 s run in a throwaway data folder learns the JIT list and GPU programs
learn_stamp="$(cksum < "$GAMEDIR/ua_host" | cut -d' ' -f1) $(cksum < "$0" | cut -d' ' -f1) $(stat -c %Y "$GAMEDIR/.setup_done")"
if [ "$(cat "$GAMEDIR/data/learn.stamp" 2>/dev/null)" != "$learn_stamp" ]; then
  mkdir -p "$GAMEDIR/data" && echo "$learn_stamp" > "$GAMEDIR/data/learn.stamp"
  pm_message "The Messenger runs by itself for about 2 minutes, silently, to learn how it runs on this handheld (once after each update)."
  L="$GAMEDIR/.learn"
  # learn_run <1: off screen | 0: on screen>: one run, stopped after 150 s; sets learn_rc
  learn_run() {
    rm -rf "$L"; mkdir -p "$L/data"
    ( export UA_DATA_DIR="$L/data" UA_JIT_WARM=learn UA_LEARN_SECS=90 ANDROID_SLES_OUTPUT=none
      [ "$1" = 1 ] && export UA_EGL_PBUFFER=1
      exec setsid ./ua_host "$GAMEDIR" ) >> "$GAMEDIR/learn.log" 2>&1 < /dev/null &
    learn_pid=$!; t=0
    while kill -0 "$learn_pid" 2>/dev/null && [ "$t" -lt 150 ]; do sleep 1; t=$((t + 1)); done
    if kill -0 "$learn_pid" 2>/dev/null; then
      kill -TERM -- "-$learn_pid" 2>/dev/null; sleep 5; kill -KILL -- "-$learn_pid" 2>/dev/null
      wait "$learn_pid" 2>/dev/null; learn_rc=killed
    else
      wait "$learn_pid" 2>/dev/null; learn_rc=$?
    fi
  }
  : > "$GAMEDIR/learn.log"
  # Off screen keeps the message up; a driver without pbuffers gets one try on screen
  learn_run 1
  [ "$learn_rc" != 0 ] && learn_run 0
  if [ "$learn_rc" = 0 ]; then
    [ -s "$L/data/jitwarm.txt" ] && mv -f "$L/data/jitwarm.txt" "$GAMEDIR/data/jitwarm.txt"
    for c in UnityShaderCache ua_progcache; do
      [ -d "$L/data/cache/$c" ] || continue
      mkdir -p "$GAMEDIR/data/cache/$c"
      for f in "$L/data/cache/$c"/*; do [ -f "$f" ] && mv -f "$f" "$GAMEDIR/data/cache/$c/"; done
    done
  fi
  echo "learning run: $learn_rc after $t s (log: learn.log)"
  rm -rf "$L"
fi

$GPTOKEYB2 "ua_host" -c "$GAMEDIR/themessenger.ini" &
pm_platform_helper "$GAMEDIR/ua_host"
./ua_host "$GAMEDIR"

pm_finish
