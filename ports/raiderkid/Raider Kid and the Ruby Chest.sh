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

GAMEDIR="/$directory/ports/raiderkid"
cd $GAMEDIR
mv -f "$GAMEDIR/log.txt" "$GAMEDIR/log.prev.txt" 2>/dev/null
> "$GAMEDIR/log.txt" && exec > >(tee "$GAMEDIR/log.txt") 2>&1
echo "Raider Kid and the Ruby Chest: $CFW_NAME on $DEVICE_NAME ($DEVICE_ARCH), ${DISPLAY_WIDTH}x${DISPLAY_HEIGHT}"

# First launch: build the game from the player's copy in gamedata/
if [ ! -f "$GAMEDIR/.setup_done" ]; then
  if [ -f "$GAMEDIR/setup/patchscript" ] && [ -f "$controlfolder/utils/patcher.txt" ]; then
    export GAMEDIR DEVICE_ARCH controlfolder
    chmod +x "$GAMEDIR/setup/patchscript"
    export PATCHER_FILE="$GAMEDIR/setup/patchscript"
    export PATCHER_GAME="Raider Kid and the Ruby Chest"
    export PATCHER_TIME="about 10 to 20 minutes, once"
    source "$controlfolder/utils/patcher.txt"
    cd "$GAMEDIR"
  fi
  if [ ! -f "$GAMEDIR/.setup_done" ]; then
    if [ -f "$GAMEDIR/setup/patchscript" ]; then
      pm_show_error "Copy Ruby.app from the macOS version of the game (itch.io or Steam), or the zip it came in, to ports/raiderkid/gamedata/ and launch again.\n\nDetails: ports/raiderkid/patchlog.txt" --title "Game not set up" --type warning
    else
      pm_show_error "The setup files are missing. Install the port again, copy Ruby.app to ports/raiderkid/gamedata/ and launch again." --title "Game not set up"
    fi
    exit 1
  fi
fi

# Setup files are not needed to play (a reinstall over the set-up game brings them back)
for d in setup donor gamedata/.setup; do
  [ -d "$GAMEDIR/$d" ] && rm -rf "${GAMEDIR:?}/$d"
done

export SDL_GAMECONTROLLERCONFIG="$sdl_controllerconfig"
# ua_host speed layers (picture and play unchanged); port.env, read next, can turn each off
export UA_FPS=10 UA_JIT_WARM=read UA_GL_PROGCACHE=1 UA_GL_ARENA=1 UA_GLES_POOL=1 UA_PRESENT_SYNC=end
[ -f "$GAMEDIR/port.env" ] && source "$GAMEDIR/port.env"
[ -f "$GAMEDIR/answers.env" ] && source "$GAMEDIR/answers.env"

# Use the same libEGL as SDL where the firmware names one (dArkOS: Mali, not glvnd); /tmp as cards may be FAT
if [ -n "${SDL_VIDEO_EGL_DRIVER:-}" ]; then
  egl=
  case "$SDL_VIDEO_EGL_DRIVER" in
    /*) egl=$(readlink -f "$SDL_VIDEO_EGL_DRIVER") ;;
    *)  for d in /usr/lib/aarch64-linux-gnu /lib/aarch64-linux-gnu /usr/lib /lib; do
          [ -e "$d/$SDL_VIDEO_EGL_DRIVER" ] && { egl=$(readlink -f "$d/$SDL_VIDEO_EGL_DRIVER"); break; }
        done ;;
  esac
  if [ -n "$egl" ] && [ -f "$egl" ]; then
    mkdir -p /tmp/raiderkid-egl && ln -sf "$egl" /tmp/raiderkid-egl/libEGL.so.1 \
      && export LD_LIBRARY_PATH="/tmp/raiderkid-egl${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}" \
      && echo "EGL: libEGL.so.1 -> $egl"
  fi
fi

chmod +x "$GAMEDIR/ua_host"

$GPTOKEYB2 "ua_host" &
pm_platform_helper "$GAMEDIR/ua_host"

./ua_host "$GAMEDIR"

pm_finish
