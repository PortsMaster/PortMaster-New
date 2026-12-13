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

# GRIS on Unity's 64-bit Android player and Mono for aarch64, run natively by portmaster-unity's ua_host
GAMEDIR="/$directory/ports/gris"
cd $GAMEDIR
> "$GAMEDIR/log.txt" && exec > >(tee "$GAMEDIR/log.txt") 2>&1
echo "GRIS: $CFW_NAME on $DEVICE_NAME ($DEVICE_ARCH), ${DISPLAY_WIDTH}x${DISPLAY_HEIGHT}, GPU ${GPU_DRIVER:-unknown}, RAM$(awk '/MemTotal/{print int($2/1024)" MB"}' /proc/meminfo)"

# the built-in pad reaches the game as an Android gamepad
export SDL_GAMECONTROLLERCONFIG="$sdl_controllerconfig"

# 720p at most (0x0: the panel's own size)
export UA_RENDER_SIZE=1280x720
# GRIS is made for 16:9: on a narrower screen the setup asks whether to fill it
narrow=""; [ $((${DISPLAY_WIDTH:-16} * 9)) -lt $((${DISPLAY_HEIGHT:-9} * 16)) ] && narrow=_narrow

# hardware video: dArkOS keeps the decoder nodes root-only, so open them for this run and put them back on exit
pmhwdec_nodes_changed=""
for n in /dev/vpu_service /dev/hevc_service /dev/rkvdec /dev/mpp_service; do
  if [ -c "$n" ] && { [ ! -r "$n" ] || [ ! -w "$n" ]; } && [ -n "$ESUDO" ]; then
    pmhwdec_nodes_changed="$pmhwdec_nodes_changed $n:$(stat -c %g:%a "$n")"; $ESUDO chgrp video "$n" && $ESUDO chmod 660 "$n"
  fi
done
# (on exit: each node's group and mode as dArkOS had them)
pmhwdec_restore_nodes() {
  # (each entry: node:group:mode)
  for e in $pmhwdec_nodes_changed; do
    set -- ${e//:/ }; $ESUDO chgrp "$2" "$1"; $ESUDO chmod "$3" "$1"
  done
  pmhwdec_nodes_changed=""
}
# muOS (TrimUI Brick): zram off for the run, as its kernel BUGs moving zram pages (zsmalloc.c:2068) and freezes the game
zram_was_on=""
if [ "$CFW_NAME" = muOS ] && grep -q '^/dev/zram0 ' /proc/swaps; then
  $ESUDO swapoff /dev/zram0 && zram_was_on=1
fi
# (on exit: zram back in front of the swap file, as muOS's swap.sh sets them; the swapoff renumbered the file)
zram_restore() {
  # (only after the swapoff above)
  [ -n "$zram_was_on" ] || return
  muswap_on=""
  grep -q '^/opt/muswap ' /proc/swaps && $ESUDO swapoff /opt/muswap && muswap_on=1
  $ESUDO swapon --priority -1 /dev/zram0
  [ -n "$muswap_on" ] && $ESUDO swapon --priority -2 /opt/muswap
  zram_was_on=""
}

# setup screen: the port's own pmpatcher (PortMaster's patcher drew 60 fps all setup: +20-25 % time; PR 394, unreleased)
patcher() {
  pm_message_close 2> /dev/null
  chmod +x "$GAMEDIR/pmpatcher"
  $GPTOKEYB "pmpatcher" &              # (PortMaster's exit hotkey)
  "$GAMEDIR/pmpatcher" -f "$PATCHER_FILE" -g "$PATCHER_GAME" -t "$PATCHER_TIME" -q "${PATCHER_QUESTIONS:-}"
  pm_gptokeyb_finish
}

# ---- first launch: build the game from your copy (the patcher screen shows the progress)
if [ ! -f "$GAMEDIR/.setup_done64" ]; then
  if [ -f "$GAMEDIR/setup/patchscript" ] && [ -f "$GAMEDIR/pmpatcher" ]; then
    export GAMEDIR DEVICE_ARCH controlfolder
    chmod +x "$GAMEDIR/setup/patchscript"
    export PATCHER_FILE="$GAMEDIR/setup/patchscript"
    export PATCHER_GAME="GRIS"
    export PATCHER_TIME="about 25 minutes, once"
    export PATCHER_QUESTIONS="$GAMEDIR/setup/questions$narrow.lua"
    # (pmpatcher, above)
    patcher
  fi
  if [ ! -f "$GAMEDIR/.setup_done64" ]; then
    pm_message "GRIS is not set up yet: put the macOS version of GRIS (GOG's installer .pkg, or the GRIS.app from GOG or Steam) in ports/gris/gamedata and launch again (ports/gris/README.md; log: ports/gris/patchlog.txt)."
    sleep 8
    # (zram and the decoder nodes as they were, above)
    zram_restore; pmhwdec_restore_nodes
    pm_finish
    exit 1
  fi
fi

# audio: SDL's own choice (a 64-bit program reaches the system's sound server or ALSA itself)
export UA_FPS=10                     # a line of frame statistics every 10 s in log.txt
# the game's options: port.env, then the setup's answers
game_options() {
  [ -f "$GAMEDIR/port.env" ] && source "$GAMEDIR/port.env"
  [ -f "$GAMEDIR/answers.env" ] && source "$GAMEDIR/answers.env"
  # narrower than 16:9: 16:9 with bars, or tall = fill it (setup question; Settings, Graphics, Resolution -> .aspect)
  if [ -z "$narrow" ]; then unset ASMPATCH_GRIS_ASPECT ASMPATCH_GRIS_ASPECT_FILE
  elif [ "$ASMPATCH_GRIS_ASPECT" = tall ]; then export ASMPATCH_GRIS_ASPECT ASMPATCH_GRIS_ASPECT_FILE="$GAMEDIR/.aspect"; unset UA_ASPECT
  else export ASMPATCH_GRIS_ASPECT=16:9 ASMPATCH_GRIS_ASPECT_FILE="$GAMEDIR/.aspect"; fi
  # no analog sticks (device_info.txt: ANALOG_STICKS=0) though the pad mapping names one: auto = a pad without sticks
  if [ "${ANALOG_STICKS:-2}" = 0 ]; then
    case "${UA_DPAD_STICK:-}" in auto|auto,both) export UA_DPAD_STICK=${UA_DPAD_STICK/auto/1} ;; esac
  fi
}
# read now, and again when the game restarts in a new shape
game_options
# a Wwise game: ua_host's own Wwise player plays the banks the setup converted
[ -d "$GAMEDIR/wwise" ] && export UA_WWISE_DATA="$GAMEDIR/wwise"
# video that fell behind on an earlier run (.video_fast): start without deblocking instead of catching up
[ -f "$GAMEDIR/.video_fast" ] && export UM_FFMPEG_SKIP_LOOP_FILTER=all
# (the game, and the helper for Allwinner's video engine)
chmod +x "$GAMEDIR/ua_host" "$GAMEDIR/pmhwdec-cedard"

# run the game; if the player picks another screen shape in the game's Settings, the game quits and this loop starts it again
while :; do
  rm -f "$GAMEDIR/.aspect"
  $GPTOKEYB2 "ua_host" &   # exit hotkey only
  pm_platform_helper "$GAMEDIR/ua_host"
  ./ua_host "$GAMEDIR"
  echo "game exited ($?)"
  # a new shape chosen in the game: it quit, and starts again in that shape
  new=$(cat "$GAMEDIR/.aspect" 2>/dev/null); rm -f "$GAMEDIR/.aspect"
  case "$new" in tall|16:9) ;; *) break ;; esac
  { grep -v '^export ASMPATCH_GRIS_ASPECT=' "$GAMEDIR/answers.env" 2>/dev/null; echo "export ASMPATCH_GRIS_ASPECT='$new'"; } > "$GAMEDIR/answers.env.new" &&
    mv -f "$GAMEDIR/answers.env.new" "$GAMEDIR/answers.env"
  echo "screen: $new (chosen in the game), GRIS starts again"
  pm_gptokeyb_finish
  # (the new shape's options)
  game_options
done
# video that fell behind this run: the next run's videos skip deblocking from the start (.video_fast, above)
grep -q "falls behind: its loop filter" "$GAMEDIR/log.txt" 2>/dev/null && touch "$GAMEDIR/.video_fast"

# zram and the decoder nodes as they were (above)
zram_restore; pmhwdec_restore_nodes
pm_finish
