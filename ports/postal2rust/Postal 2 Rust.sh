#!/bin/bash
# POSTAL 2 on the Postal2Rust engine
# Porter: zaman-ua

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

BINARYNAME="postal2rust"
GAMEDIR=/$directory/ports/postal2rust
CONFDIR="$GAMEDIR/conf/"

> "$GAMEDIR/log.txt" && exec > >(tee "$GAMEDIR/log.txt") 2>&1

cd $GAMEDIR

mkdir -p "$GAMEDIR/conf"

# Saves and settings go to conf/postal2rust.
export XDG_DATA_HOME="$CONFDIR"
export SDL_GAMECONTROLLERCONFIG="$sdl_controllerconfig"
# Render at the panel's resolution; quarter-size textures keep it within 2 GB of RAM;
# NPCs far from the player think every 3rd frame.
export P2GAME_LOCK_RES="${DISPLAY_WIDTH}x${DISPLAY_HEIGHT}"
export P2_TEX_SKIP_MIPS=1
export P2GAME_FAR_TICK=3

chmod +x "$GAMEDIR/${BINARYNAME}.${DEVICE_ARCH}"

$GPTOKEYB "${BINARYNAME}.${DEVICE_ARCH}" &
pm_platform_helper "$GAMEDIR/${BINARYNAME}.${DEVICE_ARCH}"
./${BINARYNAME}.${DEVICE_ARCH} --game "$GAMEDIR/gamedata"

pm_finish
