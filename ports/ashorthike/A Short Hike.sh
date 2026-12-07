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

GAMEDIR="/$directory/ports/ashorthike"
cd "$GAMEDIR"

> "$GAMEDIR/log.txt" && exec > >(tee "$GAMEDIR/log.txt") 2>&1

if [ ! -f "$GAMEDIR/player/.ready" ]; then
  export GAMEDIR DEVICE_ARCH CFW_NAME DEVICE_NAME controlfolder
  chmod +x "$GAMEDIR/setup/install" 2>/dev/null || true
  if [ -f "$controlfolder/utils/patcher.txt" ]; then
    export PATCHER_FILE="$GAMEDIR/setup/install"
    export PATCHER_GAME="A Short Hike"
    export PATCHER_TIME="2 to 5 minutes, once"
    source "$controlfolder/utils/patcher.txt"
    cd "$GAMEDIR"
  else
    pm_message "First-time setup in progress (2 to 5 minutes)..."
    bash "$GAMEDIR/setup/install"
  fi
  if [ ! -f "$GAMEDIR/player/.ready" ]; then
    setup_err=""
    if [ -f "$GAMEDIR/patchlog.txt" ]; then
      setup_err=$(sed -n 's/^PATCH_FAIL_MSG://p' "$GAMEDIR/patchlog.txt" | tail -n 1 || true)
    fi
    if [ -n "$setup_err" ]; then
      echo "Setup failed: $setup_err"
      pm_show_error "A Short Hike setup failed: $setup_err (log: ports/ashorthike/patchlog.txt)."
    else
      pm_show_error "A Short Hike setup failed: check ports/ashorthike/patchlog.txt and ports/ashorthike/ashorthike.md (requires AShortHike_Data from Steam Linux depot 1055543)."
    fi
    pm_finish
    exit 1
  fi
fi

export SDL_GAMECONTROLLERCONFIG="$sdl_controllerconfig"
export XDG_RUNTIME_DIR=${XDG_RUNTIME_DIR:-/run}
export MALLOC_ARENA_MAX=2
export MALLOC_TRIM_THRESHOLD_=65536
export UA_PAD_NAME='Xbox Wireless Controller'
export UA_UNITY_ARGS='-job-worker-count 2'
export UA_FPS=0
export UA_FRAME_RATE=30
export UA_GL_MEMO=0
export UA_MAX_DT=0.05
export UA_AUDIO_RATE=24000
export UA_GC_TIGHT=1
export UA_UNLOAD_ASSETS=1
export UA_PREFS_DEFAULTS='TARGET_FPS_=30 PIXWIDTH_=240 FPS_=0 vsync=0 base_level=0 saved_effects=0 shadows_settings=0'
export UA_QUALITY='msaa=0,pixel_lights=1,anisotropic=1,soft_particles=0'
[ "${DEVICE_CPU:-}" != h700 ] || export UA_SOC_MODEL=H700 UA_SOC_MANUFACTURER=Allwinner
[ ! -f "$GAMEDIR/port.env" ] || source "$GAMEDIR/port.env"

BINARY="hike.aarch64"
chmod +x "$GAMEDIR/$BINARY" 2>/dev/null || true
pm_message "Starting A Short Hike (first launch may take 1-2 minutes)..."
$GPTOKEYB2 "$BINARY" -c "./ashorthike.ini" &
pm_platform_helper "$GAMEDIR/$BINARY"
"$GAMEDIR/$BINARY" "$GAMEDIR/player"

pm_finish
