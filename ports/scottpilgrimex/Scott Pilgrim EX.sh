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
source "$controlfolder/tasksetter"

[ -f "${controlfolder}/mod_${CFW_NAME}.txt" ] && source "${controlfolder}/mod_${CFW_NAME}.txt"
get_controls

export ESUDO=$ESUDO
export gameassembly="Game.exe"
export GAMEDIR="/$directory/ports/scottpilgrimex"
if ! cd "$GAMEDIR/gamedata"; then
    pm_show_error "The Scott Pilgrim EX game data directory is missing. Reinstall the port and see its README.md."
    exit 1
fi
find "$GAMEDIR/gamedata" -type f -name '.DS_Store' -exec rm -f {} \;

# Log the launcher, setup and game output.
> "$GAMEDIR/log.txt" && exec > >(tee "$GAMEDIR/log.txt") 2>&1
echo "Loading... Please Wait."

# Setup mono
monodir="$HOME/mono"
monofile="$controlfolder/libs/mono-6.12.0.122-aarch64.squashfs"
$ESUDO mkdir -p "$monodir"
$ESUDO umount "$monofile" || true
if ! $ESUDO mount "$monofile" "$monodir"; then
    pm_show_error "Cannot mount the Mono runtime: $monofile"
    exit 1
fi

# Setup savedir
mkdir -p "$GAMEDIR/savedata"
bind_directories ~/.local/share/Tribute\ Games/ScottPilgrimEX "$GAMEDIR/savedata"

# RG34XXSP: the game forgets its fullscreen choice after exit, so persist the selected mode here.
display_preference="$GAMEDIR/savedata/display-mode.txt"
read_display_mode() {
    local mode
    [ -r "$display_preference" ] || return 0
    IFS= read -r mode < "$display_preference" || true
    mode="${mode%$'\r'}"
    case "$mode" in
        letterbox|fullscreen) printf '%s\n' "$mode" ;;
    esac
}

# Remove all the dependencies in favour of system libs - e.g. the included 
rm -f System*.dll mscorlib.dll FNA.dll Mono.*.dll

# Setup path and other environment variables
export MONO_IOMAP=all
export XDG_DATA_HOME=$HOME/.local/share
export MONO_PATH="$GAMEDIR/dlls":"$GAMEDIR/gamedata":"$GAMEDIR/monomod"
export LD_LIBRARY_PATH="$GAMEDIR/libs":"$monodir/lib":"$LD_LIBRARY_PATH"
export PATH="$monodir/bin":"$PATH"

# Configure the renderpath
export FNA3D_FORCE_DRIVER=OpenGL
export FNA3D_OPENGL_FORCE_ES3=1
export FNA3D_OPENGL_FORCE_VBO_DISCARD=1
export FNA_SDL2_FORCE_BASE_PATH=0

if [ ! -f .ver_checksum ] || ! sha1sum -c .ver_checksum; then
	echo "Checksum fail or unpatched binary found, patching game..."
	rm -f "${GAMEDIR}/gamedata/.astc_done"
	rm -f "${GAMEDIR}/gamedata/.patch_done"
	rm -f "${GAMEDIR}/gamedata/.intro_done"
fi

# RG34XXSP first-run setup must finish both ASTC and intro conversion before these markers exist.
if [[ ! -f "$GAMEDIR/gamedata/.astc_done" ]] ||
   [[ ! -f "$GAMEDIR/gamedata/.patch_done" ]] ||
   [[ ! -f "$GAMEDIR/gamedata/.intro_done" ]]; then
    echo "First-launch setup requested. Log: $GAMEDIR/repack.log"
    chmod +x ../progressor ../repack.src ../utils/* ../patches/setup-screen ../patches/select-build
    # RG34XXSP uses PortMaster's setup dialogue when its Patcher and LÖVE runtime are installed.
    if [ -f "$controlfolder/utils/patcher.txt" ] &&
       [ -f "$controlfolder/runtimes/love_11.5/love.txt" ] &&
       [ -x "$controlfolder/runtimes/love_11.5/love.$DEVICE_ARCH" ] &&
       [ -n "$GPTOKEYB" ]; then
        echo "Setup display: PortMaster patcher"
        export PATCHER_FILE="bash \"$GAMEDIR/patches/setup-screen\""
        export PATCHER_GAME="Scott Pilgrim EX"
        export PATCHER_TIME="a while; keep the device powered and awake"
        export PATCHER_QUESTIONS=""
        # Ask RG34XXSP users for display mode once; reuse the saved choice on later launches.
        if [ -z "$(read_display_mode)" ]; then
            export PATCHER_QUESTIONS="$GAMEDIR/utils/patcher-questions.lua"
        fi
        export controlfolder
        rm -f "$GAMEDIR/gamedata/.setup_screen_done"
        # Keep the patcher's runtime environment separate from the game.
        pm_platform_helper "$controlfolder/runtimes/love_11.5/love.$DEVICE_ARCH"
        ( source "$controlfolder/utils/patcher.txt" )
        if [ ! -f "$GAMEDIR/gamedata/.setup_screen_done" ]; then
            pm_show_error "Setup did not finish. See $GAMEDIR/repack.log."
            exit 1
        fi
    else
        # Use progressor on PortMaster installs without the Patcher/LÖVE dialogue runtime.
        echo "PortMaster patch screen unavailable; using the setup log display."
        pm_platform_helper "$GAMEDIR/progressor"
        if ! ../progressor --log "../repack.log" --font "../FiraCode-Regular.ttf" \
            --title "First Time Setup" ../repack.src; then
            pm_show_error "Setup did not finish. See $GAMEDIR/repack.log."
            exit 1
        fi
    fi
    for marker in .patch_done .astc_done .intro_done; do
        if [ ! -f "$marker" ]; then
            pm_show_error "Setup is incomplete. See $GAMEDIR/repack.log."
            exit 1
        fi
    done
fi

if [[ -f "${GAMEDIR}/gamedata/MONOMODDED_ParisEngine.dll.so" ]]; then
	mv "${GAMEDIR}/gamedata/MONOMODDED_ParisEngine.dll.so" "${GAMEDIR}/gamedata/ParisEngine.dll.so"
	mv "${GAMEDIR}/gamedata/MONOMODDED_${gameassembly}.so" "${GAMEDIR}/gamedata/${gameassembly}.so"
fi

echo "Loading... Please Wait."

$GPTOKEYB "mono" &
pm_platform_helper "$monodir/bin/mono"
display_mode="$(read_display_mode)"
export SCOTT_DISPLAY_MODE="${display_mode:-letterbox}"

$TASKSET mono --ffast-math -O=all ../MMLoader.exe MONOMODDED_${gameassembly}
$ESUDO umount "$monodir"
pm_finish
