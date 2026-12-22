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
  # ZIP extraction may drop the executable bit required by PortMaster's patcher.
  chmod +x "$GAMEDIR/setup/install" 2>/dev/null || true
  # setup/install unpacks a GOG installer with PortMaster's own 7-Zip.
  export controlfolder
  export PATCHER_FILE="$GAMEDIR/setup/install"
  export PATCHER_GAME="A Short Hike"
  export PATCHER_TIME="2 to 5 minutes, once"
  source "$controlfolder/utils/patcher.txt"
  cd "$GAMEDIR"
  if [ ! -f "$GAMEDIR/player/.ready" ]; then
    # Show the precise setup error emitted to patchlog.txt by setup/install.
    setup_err=$(sed -n 's/^PATCH_FAIL_MSG://p' "$GAMEDIR/patchlog.txt" 2>/dev/null | tail -n 1)
    pm_show_error "A Short Hike setup failed: ${setup_err:-Put the GOG Linux installer or the Steam Linux depot in ports/ashorthike/gamedata and update PortMaster.} (log: ports/ashorthike/patchlog.txt)."
    pm_finish
    exit 1
  fi
fi

export SDL_GAMECONTROLLERCONFIG="$sdl_controllerconfig"
# The Unity audio bridge uses XDG_RUNTIME_DIR to locate PulseAudio and PipeWire sockets.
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
default_pixel_width=240
# Supply Android SoC properties to the Unity host on Allwinner H700 devices.
if [ "${DEVICE_CPU:-}" = h700 ]; then
  export UA_SOC_MODEL=H700 UA_SOC_MANUFACTURER=Allwinner
  # The 480-pixel preset was benchmarked on a 640-wide H700 with the Mali driver.
  # Panfrost retains the conservative 240-pixel default.
  if [ "${GPU_DRIVER:-}" = mali ] && [ "${DISPLAY_WIDTH:-}" = 640 ]; then
    default_pixel_width=480
  fi
fi
# Unity uses these on first launch; existing saved graphics settings keep their values.
export UA_PREFS_DEFAULTS="TARGET_FPS_=30 PIXWIDTH_=$default_pixel_width FPS_=0 vsync=0 base_level=0 saved_effects=0 shadows_settings=0"
export UA_QUALITY='msaa=0,pixel_lights=1,anisotropic=1,soft_particles=0'
# Square and similarly narrow screens can clip the game's 16:9 menus.
# Letterbox them to the game's original aspect; leave screens of 4:3 or wider native.
if [[ ${DISPLAY_WIDTH:-} =~ ^[1-9][0-9]*$ && ${DISPLAY_HEIGHT:-} =~ ^[1-9][0-9]*$ ]] &&
   (( DISPLAY_WIDTH * 3 < DISPLAY_HEIGHT * 4 )); then
  export UA_ASPECT=16:9
fi
# Apply the player's optional, documented settings after the automatic defaults.
[ ! -f "$GAMEDIR/port.env" ] || source "$GAMEDIR/port.env"

# Offer the optional launch presets using PortMaster's gamepad-picker.
source "$GAMEDIR/launch-options"
case $? in
  # B cancels the launch and restores the PortMaster frontend.
  1) pm_finish; exit 0 ;;
  0) ;;
  # Continue with current settings if the picker fails.
  *) echo "Launch picker unavailable; using the current settings." ;;
esac

BINARY="hike.aarch64"
# ZIP extraction may drop the executable bit on the native host.
chmod +x "$GAMEDIR/$BINARY" 2>/dev/null || true
pm_message "Starting A Short Hike (first launch may take 1-2 minutes)..."
$GPTOKEYB2 "$BINARY" &
pm_platform_helper "$GAMEDIR/$BINARY"
"$GAMEDIR/$BINARY" "$GAMEDIR/player"

pm_finish
