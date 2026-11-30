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

# SPDX-License-Identifier: MIT
# SPDX-FileCopyrightText: 2026 Ronax

source $controlfolder/control.txt

export GAMEDIR="/$directory/ports/broforce"
cd "$GAMEDIR"
> "$GAMEDIR/log.txt" && exec > >(tee "$GAMEDIR/log.txt") 2>&1

if [ -s "$GAMEDIR/game-32/.ready" ] || [ -d "$GAMEDIR/.setup-32" ]; then
    route=32
elif [ -d "$GAMEDIR/game-64" ] || [ -d "$GAMEDIR/.setup-64" ]; then
    route=64
elif [ "${DEVICE_HAS_ARMHF:-}" = Y ]; then
    route=32
else
    route=64
fi

# Check the ARM32 requirements even when resuming an existing setup.
if [ "$route" = 32 ]; then
    read -r armhf_major armhf_minor < <(LC_ALL=C /lib/ld-linux-armhf.so.3 --version 2>/dev/null |
        sed -n '1s/.*version \([0-9][0-9]*\)\.\([0-9][0-9]*\).*/\1 \2/p')
    if [ "${DEVICE_HAS_ARMHF:-}" != Y ] ||
       ! { [ "${armhf_major:-0}" -gt 2 ] || { [ "${armhf_major:-0}" -eq 2 ] && [ "${armhf_minor:-0}" -ge 35 ]; }; }; then
        pm_message "The 32-bit ARM runtime needs armhf libraries and glibc 2.35 or newer. Using the 64-bit runtime instead."
        route=64
    fi
fi

host="$GAMEDIR/ua_host64"
if [ "$route" = 32 ]; then
    export PORT_32BIT=Y
    export UA_MONO_IMAGE_MAP=1
    host="$GAMEDIR/ua_host"
fi

# Firmware modules use PORT_32BIT to select the audio plugins.
[ -f "${controlfolder}/mod_${CFW_NAME}.txt" ] && source "${controlfolder}/mod_${CFW_NAME}.txt"
get_controls

export SDL_GAMECONTROLLERCONFIG="$sdl_controllerconfig"
export BROFORCE_SETUP_ROUTE=$route
root="$GAMEDIR/game-$route"

if [ ! -s "$root/.ready" ] && { [ -e "$root" ] || [ -L "$root" ]; }; then
    pm_show_error "The runtime folder is incomplete. Back up game-$route and rename it before retrying." --title "Broforce"
    pm_finish
    exit 1
fi

if [ ! -s "$root/.ready" ]; then
    echo "Preparing Broforce. Supplied game files are removed after successful setup."
    # TSP/KNULLI needs the 1 GB setup profile; the setup questions also read display dimensions.
    export DEVICE_ARCH DEVICE_RAM controlfolder DISPLAY_WIDTH DISPLAY_HEIGHT
    export PATCHER_FILE="$GAMEDIR/setup/patchscript" PATCHER_QUESTIONS="$GAMEDIR/setup/questions.lua"
    export PATCHER_GAME=Broforce PATCHER_TIME="Several minutes or longer"
    export LD_LIBRARY_PATH="${LD_LIBRARY_PATH:-}"
    if [ -f "$controlfolder/utils/patcher.txt" ] && [ -f "$controlfolder/runtimes/love_11.5/love.txt" ]; then
        source "$GAMEDIR/setup/patcher-ronax"
        if ! run_ronax_patcher; then
            pm_finish
            exit 1
        fi
    else
        # Run setup directly on installations without PortMaster's LÖVE patcher.
        "$PATCHER_FILE"
    fi
fi

# On both routes, verify the installed payload before cleaning up the player's input files.
if [ ! -s "$root/.ready" ] || [ ! -s "$root/Broforce.apk" ] ||
   [ ! -s "$root/android_package.json" ] || [ ! -s "$root/lib/libunity.so" ] ||
   { [ "$route" = 32 ] && [ ! -s "$root/main.1.org.portmaster.broforce.obb" ]; }; then
    if [ -s "$root/.ready" ]; then
        pm_show_error "The installed Broforce runtime is incomplete. Back up game-$route and rename it before retrying." --title "Broforce"
    fi
    pm_finish
    exit 1
fi

if ! sh "$GAMEDIR/setup/cleanup-input" "$GAMEDIR" "$route"; then
    pm_show_error "Could not remove the supplied files from broforce/gamedata. See patchlog.txt." --title "Broforce"
    pm_finish
    exit 1
fi

export UA_PAD_NAME="Xbox Wireless Controller"
export UA_DPAD_STICK="auto"
export UA_FPS="10"
# The setup choice controls the labels shown in the game's Controls menu.
buttons=$(cat "$GAMEDIR/buttons.txt" 2>/dev/null)
case "$buttons" in xbox|nintendo) ;; *) buttons=nintendo ;; esac
export BROFORCE_PROMPTS="$buttons"
if [ "$buttons" = nintendo ] && [ ! -f "$root/.prompt-labels" ] && ! ./setup/patch-labels "$root"; then
    pm_show_error "Could not update the button labels. See broforce/log.txt and try launching again." --title "Broforce"
    pm_finish
    exit 1
fi

# Keep the selected render scale and apply the 1 GB ARM64 preset in auto mode.
resolution=$(cat "$GAMEDIR/resolution.txt" 2>/dev/null)
case "$resolution" in device|0.833|0.75|0.5) ;; *) resolution=auto ;; esac
if [ "$route" = 64 ] && [ "${DEVICE_RAM:-}" = 1 ]; then
    export UA_QUALITY="shadow_resolution=1"
    [ "$resolution" != auto ] || resolution=0.5
elif [ "$resolution" = auto ]; then
    resolution=0.75
fi
# Clear inherited sizing so Device resolution uses the handheld's own display size.
unset UA_RENDER_SIZE
case "$resolution" in
    device) unset UA_RENDER_SCALE ;;
    *) export UA_RENDER_SCALE="$resolution" ;;
esac
aspect=$(cat "$GAMEDIR/aspect.txt" 2>/dev/null)
case "$aspect" in
    16:9|4:3|1:1) export UA_ASPECT="$aspect" ;;
    *) unset UA_ASPECT ;;
esac

$GPTOKEYB2 "$(basename "$host")" 9>&- &
pm_platform_helper "$host"
if [ "$route" = 32 ]; then
    # ARM32 on 64-bit firmware uses its own shared libraries (e.g. muOS).
    LD_LIBRARY_PATH=/lib32:/usr/lib32:$LD_LIBRARY_PATH "$host" "$root"
else
    "$host" "$root"
fi

pm_finish
