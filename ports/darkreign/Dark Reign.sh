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

GAMEDIR="/$directory/ports/darkreign"
BINARY="darkreign.${DEVICE_ARCH}"

cd "$GAMEDIR" || exit 1
> "$GAMEDIR/log.txt" && exec > >(tee "$GAMEDIR/log.txt") 2>&1

# Tell users which retail GOG files to copy before launching.
[ -f gamedata/dkreign.exe ] && [ -r gamedata/dkreign.exe ] &&
    [ -s gamedata/TACTICS.CFG ] && [ -s gamedata/LAYOUT.CFG ] &&
    [ -s gamedata/default.ldl ] && [ -s gamedata/language.ldl ] &&
    [ -s gamedata/string.ldl ] && [ -s gamedata/string_e.ldl ] &&
    [ -d gamedata/dark ] && [ -d gamedata/music ] || {
    pm_show_error "Copy dkreign.exe, dark/, music/, and the CFG and LDL files listed in README.md from English GOG Dark Reign + Expansion to ports/darkreign/gamedata/." --title "Dark Reign" --timeout 20
    pm_finish
    exit 1
}

# Ensure settings and save folders exist on first launch.
mkdir -p "$GAMEDIR/conf" "$GAMEDIR/save" || {
    pm_show_error "Dark Reign cannot create its settings and save folders." --title "Dark Reign" --timeout 20
    pm_finish
    exit 1
}

export LD_LIBRARY_PATH="$GAMEDIR/libs.${DEVICE_ARCH}:$LD_LIBRARY_PATH"
export SDL_GAMECONTROLLERCONFIG="$sdl_controllerconfig"

# Linux truncates darkreign.aarch64 in /proc/<pid>/comm to 15 characters (darkreign.aarch).
# shellcheck disable=SC2086
$GPTOKEYB2 '^darkreign[.]aarch$' > /dev/null 2>&1 &
# Apply PortMaster's platform setup to the game binary before launch.
pm_platform_helper "$GAMEDIR/$BINARY"
# Enable OmniOSK text input for the game without preloading it into the helpers.
OMNI_INPUT_BACKEND=sdl OMNI_MODE=buffered OMNI_EVENT_MODE=auto OMNI_BACKSPACE_KEY=ESCAPE OMNI_SHIFT_KEY="Left Shift" \
    LD_PRELOAD="$GAMEDIR/libs.${DEVICE_ARCH}/libomni_osk.so" "$GAMEDIR/$BINARY"

pm_finish
