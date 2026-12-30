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

GAMEDIR=/$directory/ports/watersort
BINARY=watersort.${DEVICE_ARCH}

cd $GAMEDIR || exit 1

> "$GAMEDIR/log.txt" && exec > >(tee "$GAMEDIR/log.txt") 2>&1

# Full clocks keep the GLES renderer at 60 fps on RK3326 handhelds.
saved=()
for governor in /sys/class/devfreq/*.gpu/governor /sys/class/devfreq/dmc/governor \
	/sys/devices/system/cpu/cpufreq/policy0/scaling_governor; do
	if [ -w "$governor" ]; then
		saved+=("$governor $(cat "$governor")")
		echo performance >"$governor"
	fi
done

export SDL_GAMECONTROLLERCONFIG="$sdl_controllerconfig"

chmod +x "./$BINARY"
$GPTOKEYB2 "$BINARY" -x &
pm_platform_helper "$GAMEDIR/$BINARY"
./$BINARY

for entry in "${saved[@]}"; do
	echo "${entry#* }" >"${entry% *}"
done

pm_finish
