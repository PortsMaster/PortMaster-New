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

GAMEDIR="/$directory/ports/retrocityrampagedx"
GAMEDATA="$GAMEDIR/gamedata"
BINARY="x86_64/retrocityrampage"

> "$GAMEDIR/log.txt" && exec > >(tee "$GAMEDIR/log.txt") 2>&1

if [ ! -f "$GAMEDATA/$BINARY" ] || [ ! -f "$GAMEDATA/gamedata_sdl.bfp" ]; then
  pm_message "Copy the Steam Linux files of Retro City Rampage DX (x86_64 folder, *.bfp, *.bap) into ports/retrocityrampagedx/gamedata and launch again."
  sleep 5
  pm_finish
  exit 1
fi

chmod +x "$GAMEDIR/box64" "$GAMEDATA/$BINARY"

# The game only has an X11/SDL video backend, so it needs the Weston
# package's X server (crusty) with GL routed through gl4es.
weston_dir=/tmp/weston
weston_runtime="weston_pkg_0.2"
if [ ! -f "$controlfolder/libs/${weston_runtime}.squashfs" ]; then
  if [ ! -f "$controlfolder/harbourmaster" ]; then
    pm_message "This port requires the latest PortMaster to run, please go to https://portmaster.games/ for more info."
    sleep 5
    exit 1
  fi
  $ESUDO "$controlfolder/harbourmaster" --quiet --no-check runtime_check "${weston_runtime}.squashfs"
fi
$ESUDO mkdir -p "$weston_dir"
if [[ "$PM_CAN_MOUNT" != "N" ]]; then
  $ESUDO umount "$weston_dir"
fi
$ESUDO mount "$controlfolder/libs/${weston_runtime}.squashfs" "$weston_dir"

cd "$GAMEDATA"
export SDL_GAMECONTROLLERCONFIG="$sdl_controllerconfig"

# The game reads raw joystick buttons: gptokeyb2 -x presents an Xbox 360 pad it knows
$GPTOKEYB2 "retrocity" -x &
sleep 1
pm_platform_helper "$GAMEDIR/box64"

# The game's static SDL also opens the physical pad (libinterpose can't reach box64): hide it while it runs
hidden=()
trap 'for n in "${hidden[@]}"; do $ESUDO mv "$n.rcr-hidden" "$n"; done; pm_message_end' EXIT
for name in /sys/class/input/js*/device/name; do
  [ -f "$name" ] && [ "$(cat "$name")" != "Microsoft X-Box 360 pad" ] || continue
  dev=$(dirname "$(dirname "$name")")
  for node in "/dev/input/${dev##*/}" $(ls -d "$(readlink -f "$dev/device")"/event* 2>/dev/null | sed 's|.*/|/dev/input/|'); do
    [ -e "$node" ] && $ESUDO mv "$node" "$node.rcr-hidden" && hidden+=("$node")
  done
done

# westonwrap moves XDG_RUNTIME_DIR, which hides the sound server's socket from ALSA's plugins
REAL_XDG_RUNTIME_DIR=${XDG_RUNTIME_DIR:-/run/user/$(id -u)}

# The game draws its own cursor at the X pointer's spawn point (screen
# centre); park the pointer in a corner once X is up so it rests off-menu.
(
  for _ in 1 2 3; do
    sleep 5
    DISPLAY=:0 python3 "$GAMEDIR/park_cursor.py" 2>/dev/null && break
  done
) &

# CRUSTY_BLOCK_INPUT also keeps crusty's own controller hook from
# forwarding the physical pad as X input events.

# Hide CFW SDL driver selections; the embedded SDL must probe its own backends.
$ESUDO env CRUSTY_BLOCK_INPUT=1 \
  BOX64_LD_LIBRARY_PATH="$GAMEDIR/libs.x86_64" \
  BOX64_LD_PRELOAD="$GAMEDIR/libsteam_api.so" \
  "$weston_dir/westonwrap.sh" headless noop kiosk crusty_glx_gl4es \
  XDG_RUNTIME_DIR="$REAL_XDG_RUNTIME_DIR" \
  env -u SDL_VIDEODRIVER -u SDL_AUDIODRIVER \
  "$GAMEDIR/box64" "./$BINARY"

$ESUDO "$weston_dir/westonwrap.sh" cleanup
if [[ "$PM_CAN_MOUNT" != "N" ]]; then
  $ESUDO umount "$weston_dir"
fi
pm_finish
