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
cd "$GAMEDIR" || exit 1

> "$GAMEDIR/log.txt" && exec > >(tee "$GAMEDIR/log.txt") 2>&1

export DTRK_DATA="$CONFDIR"
# PortMaster's gamecontrollerdb maps a/b/x/y to printed Nintendo labels;
# D-TRK expects SDL's positional mapping (south=B, east=A, west=Y, north=X).
export SDL_GAMECONTROLLERCONFIG=$(printf '%s\n' "$sdl_controllerconfig" | sed -E \
  -e 's/,a:/,_PM_B:/g' -e 's/,b:/,a:/g' -e 's/,_PM_B:/,b:/g' \
  -e 's/,x:/,_PM_Y:/g' -e 's/,y:/,x:/g' -e 's/,_PM_Y:/,y:/g')

# Auto-select standard Linux battery sysfs when AXP2202 is not present.
if [ -z "${DTRK_DEVICE:-}" ] && [ -d /sys/class/power_supply/battery ] && [ ! -d /sys/class/power_supply/axp2202-battery ]; then
  export DTRK_DEVICE=rg351v
fi

# Enable sharp 640x480 text on native 640x480 panels (e.g. RG351V, RG35XXSP, R36S).
if [ "${DISPLAY_WIDTH:-0}" = "640" ] && [ "${DISPLAY_HEIGHT:-0}" = "480" ]; then
  export DTRK_SP_NATIVE_TEXT="${DTRK_SP_NATIVE_TEXT:-1}"
fi

$ESUDO chmod +x "$GAMEDIR/d-trk" || exit 1

command -v pm_platform_helper >/dev/null 2>&1 && pm_platform_helper "$GAMEDIR/d-trk"
"$GAMEDIR/d-trk" "$@"

pm_finish
