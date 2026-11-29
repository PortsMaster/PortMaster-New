#!/bin/bash

XDG_DATA_HOME=${XDG_DATA_HOME:-$HOME/.local/share}

if [ -d "/opt/system/Tools/PortMaster/" ]; then
  controlfolder="/opt/system/Tools/PortMaster"
elif [ -d "/opt/tools/PortMaster/" ]; then
  controlfolder="/opt/tools/PortMaster"
elif [ -d "/userdata/roms/ports/PortMaster" ]; then
  controlfolder="/userdata/roms/ports/PortMaster"
elif [ -d "$XDG_DATA_HOME/PortMaster/" ]; then
  controlfolder="$XDG_DATA_HOME/PortMaster"
else
  controlfolder="/roms/ports/PortMaster"
fi

source $controlfolder/control.txt
source $controlfolder/tasksetter
[ -f "${controlfolder}/mod_${CFW_NAME}.txt" ] && source "${controlfolder}/mod_${CFW_NAME}.txt"
get_controls

export gamedir="/$directory/ports/charliemurder"
export gameassembly="CharlieMurder.exe"
cd "$gamedir/gamedata"

find "$gamedir" -name "._*" -type f -delete 2>/dev/null
find "$gamedir" -name ".DS_Store" -type f -delete 2>/dev/null

# All script output from here on is captured to log.txt as well as shown live.
> "$gamedir/log.txt" && exec > >(tee "$gamedir/log.txt") 2>&1

# Sanity checks
if [ ! -f "$gamedir/gamedata/${gameassembly}" ]; then
    pm_message "What the... What have you done? There are no gamefiles in your port. How do you want to play without them? Come on! Pick your legal copy from Steam (depot 405290 405291) and start over again!"
    sleep 15
    exit 1
fi

if [ ! -f "$gamedir/gamedata/Content/sfx/music.xsb" ] || [ ! -f "$gamedir/gamedata/Content/sfx/music.xwb" ]; then
    pm_message "Whoops -- looks like you grabbed the wrong build of Charlie Murder. This port needs the Windows depot. Redownload with 'download_depot 405290 405291', copy those files in, and try again."
    sleep 15
    exit 1
fi

export MONO_GC_PARAMS="nursery-size=128m,major=marksweep"
> "$gamedir/monomod_error.txt"
echo "RAM: $(free -m | awk 'NR==2{print $4}') MB free"

export FNA3D_OPENGL_FORCE_ES3=1
export SDL_VIDEO_GL_DRIVER=libGLESv2.so

# Setup mono
monodir="$HOME/mono"
mono_runtime="mono-6.12.0.122-aarch64"
monofile="$controlfolder/libs/${mono_runtime}.squashfs"
if [ ! -f "$monofile" ]; then
  if [ ! -f "$controlfolder/harbourmaster" ]; then
    pm_message "This port requires the latest PortMaster to run. Please go to https://portmaster.games/ for more info."
    sleep 5
    exit 1
  fi
  $ESUDO $controlfolder/harbourmaster --quiet --no-check runtime_check "${mono_runtime}.squashfs"
fi
$ESUDO mkdir -p "$monodir"
$ESUDO umount "$monofile" || true
$ESUDO mount "$monofile" "$monodir"

# Setup savedir
mkdir -p "$gamedir/savedata"
bind_directories ~/.local/share/CharlieMurder "$gamedir/savedata"
bind_directories ~/.config/CharlieMurder "$gamedir/savedata"

# Control mapping — ships corrected default once, never overwrite a player's own settings
if [ ! -f "$gamedir/savedata/controls.ini" ]; then
    cp "$gamedir/patches/controls.ini" "$gamedir/savedata/controls.ini"
fi

# Remove Windows-only DLLs in favour of system/port libs
rm -f System*.dll Mono.*.dll mscorlib.dll FNA.dll

# FIX: Copy dll configs to gamedata so mono finds them
cp "$gamedir/dlls/SDL2-CS.dll.config" "$gamedir/gamedata/"
cp "$gamedir/dlls/FNA.dll.config" "$gamedir/gamedata/"

# Setup path and other environment variables
export MONO_PATH="$gamedir/dlls"
export LD_LIBRARY_PATH="$gamedir/libs.aarch64":"$monodir/lib":/usr/config/emuelec/lib32:/usr/lib32:$LD_LIBRARY_PATH
export PATH="$monodir/bin":"$PATH"
echo "Active Mono: $(which mono) - Version: $(mono --version | head -1)"

# Force GLES3 and VBO Discard hack
export FNA3D_OPENGL_FORCE_VBO_DISCARD=1
export FNA_SDL2_FORCE_BASE_PATH=0
export MONO_GENERIC_SHARING=none

# Steam stub
echo "405290" > "$gamedir/gamedata/steam_appid.txt"
export SteamAppId=405290
export STEAMID=405290

# Do first time setup if either checksum fails or .astc_done isn't present
if sha1sum -c "${gamedir}/gamedata/.ver_checksum" > /dev/null 2>&1 && \
   [[ -f "${gamedir}/gamedata/.astc_done" ]] && [[ -f "${gamedir}/gamedata/.patch_done" ]]; then
    : # already patched, skip
else
    export PATCHER_FILE="$gamedir/patches/first_setup.bash"
    export PATCHER_GAME="Charlie Murder"
    export PATCHER_TIME="about 40 minutes"
    export PATCHER_QUESTIONS="$gamedir/patches/patcher_questions.lua"

    if [ -f "$controlfolder/utils/patcher.txt" ]; then
        $ESUDO chmod a+x "$gamedir/patches/first_setup.bash"
        source "$controlfolder/utils/patcher.txt"
    else
        echo "This port requires the latest version of PortMaster."
        sleep 5
        exit 1
    fi

    if [[ ! -f "${gamedir}/gamedata/.astc_done" ]] || [[ ! -f "${gamedir}/gamedata/.patch_done" ]]; then
        echo "Patching failed"
        sleep 5
        exit -1
    fi
fi

# FIX: Install dmix asoundrc so ES and Charlie Murder can share ALSA simultaneously (dArkOS only!)
cfw_lower=$(echo "$CFW_NAME" | tr '[:upper:]' '[:lower:]')
echo "Detected CFW_NAME: '$CFW_NAME' (normalized: '$cfw_lower')"

CM_ASOUNDRC_APPLIED=0
case "$cfw_lower" in
    *darkos*)
        [ -f "$HOME/.asoundrc" ] && cp "$HOME/.asoundrc" "$HOME/.asoundrc.cm_bak"
        cp "$gamedir/asoundrc" "$HOME/.asoundrc"
        CM_ASOUNDRC_APPLIED=1
        echo "Applied custom asoundrc for dArkOS"
        ;;
    *)
        echo "Skipping custom asoundrc for CFW '$CFW_NAME' - using system default ALSA config"
        ;;
esac

# Language override
if [ -f "$gamedir/lang.txt" ]; then
    CM_LANG="$(head -n 1 "$gamedir/lang.txt" | tr -d '[:space:]')"
    [ -n "$CM_LANG" ] && export LANG="$CM_LANG" LC_ALL="$CM_LANG"
fi
echo "Language override: ${CM_LANG:-none}"

# Run MonoMod to create MONOMODDED_CharlieMurder.exe (only if not already present)
cp "$gamedir/dlls/FNA.Steamworks.dll" "$gamedir/gamedata/FNA.Steamworks.dll"
if [ ! -f "$gamedir/gamedata/MONOMODDED_${gameassembly}" ]; then
    echo "Running MonoMod patcher..."
    # Copy patch dll to gamedata so MonoMod finds it alongside the assembly
    cp "$gamedir/patches/CharlieMurder.CharlieMurderPatches.mm.dll" "$gamedir/gamedata/"
    MONOMOD_DEPDIRS="${MONO_PATH}":"${gamedir}/monomod":"${gamedir}/dlls" \
    $TASKSET mono --ffast-math -O=all "$gamedir/monomod/MonoMod.exe" \
        "$gamedir/gamedata/${gameassembly}" 2>> "$gamedir/monomod_error.txt"
    echo "MonoMod exit code: $?"
    (cd "$gamedir/monomod" && mono FixTypeRef.exe "$gamedir/gamedata/MONOMODDED_${gameassembly}") >> "$gamedir/monomod_error.txt" 2>&1
    echo "FixTypeRef exit code: $?"

    # Cleanup: remove patch dll from gamedata
    rm -f "$gamedir/gamedata/CharlieMurder.CharlieMurderPatches.mm.dll"
fi

$GPTOKEYB2 "mono" &
command -v pm_platform_helper >/dev/null 2>&1 && pm_platform_helper "$monodir/bin/mono"
$TASKSET mono --ffast-math -O=all ../MMLoader.exe "MONOMODDED_${gameassembly}" 2>> "$gamedir/monomod_error.txt"
if [ -f ~/.local/share/CharlieMurder/crash.txt ]; then
    cp ~/.local/share/CharlieMurder/crash.txt "$gamedir/savedata/crash.txt"
fi
$ESUDO kill -9 $(pidof mono) 2>/dev/null || true
cat "$gamedir/monomod_error.txt" >> "$gamedir/log.txt"

# Restore original ~/.asoundrc
if [ "$CM_ASOUNDRC_APPLIED" = "1" ]; then
    if [ -f "$HOME/.asoundrc.cm_bak" ]; then
        mv "$HOME/.asoundrc.cm_bak" "$HOME/.asoundrc"
    else
        rm -f "$HOME/.asoundrc"
    fi
fi

$ESUDO umount "$monodir"

pm_finish