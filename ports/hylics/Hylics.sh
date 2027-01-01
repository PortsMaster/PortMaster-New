#!/bin/bash
XDG_DATA_HOME=${XDG_DATA_HOME:-$HOME/.local/share}

# PortMaster header
if [ -d "/opt/system/Tools/PortMaster/" ]; then
  controlfolder="/opt/system/Tools/PortMaster"
elif [ -d "/opt/tools/PortMaster/" ]; then
  controlfolder="/opt/tools/PortMaster"
elif [ -d "$XDG_DATA_HOME/PortMaster/" ]; then
  controlfolder="$XDG_DATA_HOME/PortMaster"
else
  controlfolder="/roms/ports/PortMaster"
fi

export controlfolder

# Source the controls and device info
source $controlfolder/control.txt

# Source custom mod files from the portmaster folder
[ -f "${controlfolder}/mod_${CFW_NAME}.txt" ] && source "${controlfolder}/mod_${CFW_NAME}.txt"
# Pull the controller configs for native controls
get_controls

# Directory setup
GAMEDIR=/$directory/ports/hylics

# CD and set permissions
cd $GAMEDIR
> "$GAMEDIR/log.txt" && exec > >(tee "$GAMEDIR/log.txt") 2>&1

# Exports
system_libs="${LD_LIBRARY_PATH:+:${LD_LIBRARY_PATH}}"
export LD_LIBRARY_PATH="$GAMEDIR/libs.${DEVICE_ARCH}:$LD_LIBRARY_PATH"
export SDL_GAMECONTROLLERCONFIG="$sdl_controllerconfig"
export TEXTINPUTINTERACTIVE="Y"

export PATCHER_FILE="$GAMEDIR/tools/patchscript"
export PATCHER_GAME="$(basename "${0%.*}")" # This gets the current script filename without the extension
export PATCHER_TIME="around 2 seconds"
export PATH="$GAMEDIR/tools:$PATH"

# If the game is in the itch.io exe format, uncompress it
if [ -f "./Hylics_2024_1.exe" ]; then
  pm_message "Extracting Hylics_2024_1.exe ..."
  if ./tools/7za x "Hylics_2024_1.exe"; then
    pm_message "Extraction complete"
    rm -f "Hylics_2024_1.exe"
  else
    pm_message "Extraction failed"
  fi
fi

# Check if patchlog.txt exists to skip patching
if [ ! -f patchlog.txt ]; then
    source "$controlfolder/utils/patcher.txt"
fi

# Gptk and run port
engine="$GAMEDIR/mkxp-z.${DEVICE_ARCH}"
runtime="$GAMEDIR/runtime-yjit"
stdlib="$runtime/ruby-3.3.14"
if [ "$DEVICE_ARCH" = aarch64 ] && [ -f "$runtime/mkxp-z.aarch64" ]; then
    $ESUDO chmod +x "$runtime/mkxp-z.aarch64"
    if libraries=$(LD_LIBRARY_PATH="$runtime/lib$system_libs" LD_TRACE_LOADED_OBJECTS=1 "$runtime/mkxp-z.aarch64" 2>&1) &&
       [[ "$libraries" != *"not found"* ]]; then
        if [ ! -d "$stdlib" ] && unpack=$(mktemp -d "$runtime/.ruby.XXXXXX"); then
            tar -xzf "$runtime/stdlib.tar.gz" -C "$unpack" && mv -T "$unpack" "$stdlib"
            [ -d "$unpack" ] && rm -rf -- "$unpack"
        fi

        if [ -d "$stdlib" ]; then
            engine="$runtime/mkxp-z.aarch64"
            export LD_LIBRARY_PATH="$runtime/lib$system_libs"
            export RUBYLIB="$stdlib:$stdlib/aarch64-linux"
            echo "[Hylics] Using mkxp-z with Ruby 3.3 and YJIT"
        fi
    fi
    [ "$engine" = "$runtime/mkxp-z.aarch64" ] || echo "[Hylics] Ruby 3.3 runtime unavailable, using the original engine"
fi

$ESUDO chmod +x "$engine"
$GPTOKEYB "${engine##*/}" -c "./hylics.gptk" &
pm_platform_helper "$engine" >/dev/null
"$engine"

# Cleanup
pm_finish
