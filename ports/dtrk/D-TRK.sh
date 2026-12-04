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

source "$controlfolder/control.txt"
[ -f "${controlfolder}/mod_${CFW_NAME}.txt" ] && source "${controlfolder}/mod_${CFW_NAME}.txt"
get_controls

GAMEDIR="/$directory/ports/dtrk"
CONFDIR="$GAMEDIR/userdata"
mkdir -p "$CONFDIR"
cd "$GAMEDIR"

> "$GAMEDIR/log.txt" && exec > >(tee "$GAMEDIR/log.txt") 2>&1

export DTRK_DATA="$CONFDIR"

# Swap a/b and x/y from PortMaster's printed-Nintendo db to SDL's positional layout.
swap_abxy() {
  sed -E \
    -e 's/,a:/,_PM_B:/g' -e 's/,b:/,a:/g' -e 's/,_PM_B:/,b:/g' \
    -e 's/,x:/,_PM_Y:/g' -e 's/,y:/,x:/g' -e 's/,_PM_Y:/,y:/g'
}

if [ -n "${SDL_GAMECONTROLLERCONFIG_FILE:-}" ] && [ -f "$SDL_GAMECONTROLLERCONFIG_FILE" ]; then
  swap_abxy < "$SDL_GAMECONTROLLERCONFIG_FILE" > "$GAMEDIR/gamecontrollerdb.txt"
  export SDL_GAMECONTROLLERCONFIG_FILE="$GAMEDIR/gamecontrollerdb.txt"
fi
if [ -n "${SDL_GAMECONTROLLERCONFIG:-}" ]; then
  export SDL_GAMECONTROLLERCONFIG=$(printf '%s\n' "$SDL_GAMECONTROLLERCONFIG" | swap_abxy)
elif [ -z "${SDL_GAMECONTROLLERCONFIG_FILE:-}" ] && [ -n "${sdl_controllerconfig:-}" ]; then
  export SDL_GAMECONTROLLERCONFIG=$(printf '%s\n' "$sdl_controllerconfig" | swap_abxy)
fi

# Select generic /sys/class/power_supply/battery sysfs readout when AXP2202 is absent.
if [ -z "${DTRK_DEVICE:-}" ] && [ -d /sys/class/power_supply/battery ] && [ ! -d /sys/class/power_supply/axp2202-battery ]; then
  export DTRK_DEVICE=rg351v
fi

# Use native 640x480 text raster on 640x480 displays.
if [ "${DISPLAY_WIDTH:-0}" = "640" ] && [ "${DISPLAY_HEIGHT:-0}" = "480" ]; then
  export DTRK_SP_NATIVE_TEXT=1
fi

$ESUDO chmod +x "$GAMEDIR/d-trk" || exit 1

# Avoid Sway async-tearing scanout corruption on ROCKNIX libmali devices.
SWAY_TEARING_OUT=""
if [ -n "${SWAYSOCK:-}" ] && command -v swaymsg >/dev/null 2>&1 && [ -e /dev/mali0 ]; then
  SWAY_TEARING_OUT=$(swaymsg -t get_outputs 2>/dev/null | awk -F'"' '/"name":/ {n=$4} /"allow_tearing": true/ {print n; exit}')
  if [ -n "$SWAY_TEARING_OUT" ]; then
    swaymsg "output $SWAY_TEARING_OUT allow_tearing no" >/dev/null 2>&1 || true
  fi
  swaymsg "seat * hide_cursor 1000" >/dev/null 2>&1 || true
fi

$GPTOKEYB "d-trk" &
pm_platform_helper "$GAMEDIR/d-trk"
"$GAMEDIR/d-trk"

if [ -n "$SWAY_TEARING_OUT" ]; then
  swaymsg "output $SWAY_TEARING_OUT allow_tearing yes" >/dev/null 2>&1 || true
fi

pm_finish
