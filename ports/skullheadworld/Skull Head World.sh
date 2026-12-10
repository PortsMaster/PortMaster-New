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

# Skull Head World's own Android build, run natively by portmaster-unity's ua_host: its 64-bit
# (arm64-v8a) player with ua_host64. On the first launch the setup installs your copy from
# ports/skullheadworld/gamedata/ (see README.md there). Made with `pmu port new` (apk route).

GAMEDIR="/$directory/ports/skullheadworld"
cd $GAMEDIR
mv -f "$GAMEDIR/log.txt" "$GAMEDIR/log.prev.txt" 2>/dev/null   # keep the previous run's log for reports
> "$GAMEDIR/log.txt" && exec > >(tee "$GAMEDIR/log.txt") 2>&1
echo "Skull Head World: $CFW_NAME on $DEVICE_NAME ($DEVICE_ARCH), ${DISPLAY_WIDTH}x${DISPLAY_HEIGHT}, RAM $(awk '/MemTotal/{print int($2/1024)" MB"}' /proc/meminfo)"

# the setup's tools and the 64-bit player are 64-bit ARM programs
if [ "$(uname -m)" != aarch64 ]; then
  pm_message "Skull Head World needs a 64-bit ARM (aarch64) system (this one: $(uname -m))."
  sleep 8
  pm_finish
  exit 1
fi

# Rockchip vendor-kernel firmwares (dArkOS, ArkOS) keep the video decoder nodes root-only: opened to
# the video group for the game and put back on exit (the port's libpmhwdec needs them for videos).
pmhwdec_nodes=()
if [ -d "$GAMEDIR/pmhwdec" ]; then
  for n in /dev/vpu_service /dev/hevc_service; do
    { [ -e "$n" ] && ! { [ -r "$n" ] && [ -w "$n" ]; }; } || continue
    o=$(stat -c '%u:%g:%a' "$n") || continue
    $ESUDO chgrp video "$n" && $ESUDO chmod 660 "$n" && pmhwdec_nodes+=("$n:$o") && echo "$n: opened to the video group (was $o)"
  done
fi
pmhwdec_restore() {
  local e n o
  for e in "${pmhwdec_nodes[@]}"; do
    n=${e%%:*}; o=${e#*:}
    $ESUDO chown "${o%:*}" "$n"; $ESUDO chmod "${o##*:}" "$n"; echo "$n: put back ($o)"
  done
  pmhwdec_nodes=()
}
trap 'pmhwdec_restore; pm_message_end' EXIT   # funcs.txt set pm_message_end as the EXIT trap: a second trap replaces it

# ---- first launch: install the game from your copy (PortMaster's patcher shows the progress)
if [ ! -f "$GAMEDIR/.setup_done" ]; then
  if [ -f "$GAMEDIR/setup/patchscript" ] && [ -f "$controlfolder/utils/patcher.txt" ]; then
    export GAMEDIR DEVICE_ARCH controlfolder
    chmod +x "$GAMEDIR/setup/patchscript"
    export PATCHER_FILE="$GAMEDIR/setup/patchscript"
    export PATCHER_GAME="Skull Head World"
    export PATCHER_TIME="a few minutes, once"
    [ -f "$GAMEDIR/setup/questions.lua" ] && export PATCHER_QUESTIONS="$GAMEDIR/setup/questions.lua"
    source "$controlfolder/utils/patcher.txt"
    cd "$GAMEDIR"   # the patcher runs in this shell and may leave another working directory
  fi
  if [ ! -f "$GAMEDIR/.setup_done" ]; then
    if [ -f "$GAMEDIR/setup/patchscript" ]; then
      pm_message "Skull Head World is not set up yet: put the Android build of skullheadworld (Unity 2022.3.8f1): its APK with its .obb files if it has any, or the .xapk, .apks or .aab it came as in ports/skullheadworld/gamedata and launch again (ports/skullheadworld/README.md; log: ports/skullheadworld/patchlog.txt)."
    else    # (no setup to run: the port's folder without its setup/, e.g. deleted, or copied without it)
      pm_message "Skull Head World is not set up and its setup files are missing. Install the port again (unzip it over your ports folder), put the Android build of skullheadworld (Unity 2022.3.8f1): its APK with its .obb files if it has any, or the .xapk, .apks or .aab it came as in ports/skullheadworld/gamedata if it is not there any more, and launch again."
    fi
    sleep 8
    pm_finish
    exit 1
  fi
fi

# the game's player the setup installed (android_package.json: "abi"): the 64-bit one, run by ua_host64
ABI=$(sed -n 's/^ *"abi": *"\([^"]*\)".*/\1/p' "$GAMEDIR/android_package.json" 2>/dev/null | head -1)
UA_HOST=ua_host64
if [ "$ABI" != arm64-v8a ]; then
  # a setup made by an older release, for the 32-bit player: the setup again
  pm_message "Skull Head World was set up for its 32-bit player, which this release no longer runs. To set it up again: install the port again, delete ports/skullheadworld/.setup_done and launch."
  sleep 8
  pm_finish
  exit 1
fi
echo "the game's $ABI player, $UA_HOST"

# ---- the game is set up: what a setup cut off right after it marked the game set up left behind,
# and the setup files a release unzipped over the set-up game brings again, are not needed to play
for d in setup donor gamedata/.setup; do
  [ -d "$GAMEDIR/$d" ] && rm -rf "${GAMEDIR:?}/$d" && echo "removed $d: the setup's, not needed to play"
done

# the built-in pad reaches the game as an Android gamepad (ua_host: SDL GameController ->
# KeyEvent and MotionEvent); d-pad as the hat this build reads, every face button acts as A,
# Start opens the game's menu, and the right stick mirrors the left (the game has one stick)
export SDL_GAMECONTROLLERCONFIG="${SDL_GAMECONTROLLERCONFIG:-$sdl_controllerconfig}"
export UA_KEYMAP=start:escape
export UA_HAT_SWAP=1
export UA_PAD_ALL_A=1
export UA_PAD_AXIS_MAP="2>0,3>1"
# audio: the game's 22050 Hz mixer fed to the panel's clock through SDL's sink; the Android log
# stream kept at warn (the build's own Debug lines stay off)
export UA_AT_RATE=44100
export ANDROID_SLES_OUTPUT=sdl
export ANDROID_LOG_LEVEL=warn
# frame pacing: the Android build's own (the game's vsync menu rules); one frame-statistics
# line in log.txt every 30 s, hitches over 500 ms noted
export UA_FPS=30
export UA_HITCH_EVERY=500
# the player's own overrides, if edited (plain exports here win over the defaults above)
[ -f "$GAMEDIR/port.env" ] && source "$GAMEDIR/port.env"
[ -f "$GAMEDIR/answers.env" ] && source "$GAMEDIR/answers.env"
# a check's switches never reach a player (they fix the game's clock, seed its Random or read every frame back:
# pmu test sets them for one run; docs/runtime.md, UA_PIC)
unset UA_PIC ${!UA_PIC_*} ${!UA_LOCKSTEP*} ${!UA_FRAME_HASH*} ${!UA_INPUT_MONKEY*}
# ua_host's speedups that leave the picture and the play as they are (docs/runtime.md; port.env or
# the environment wins, an empty value turns one off)
[ -n "${UA_JIT_WARM+x}" ] || export UA_JIT_WARM=read
[ -n "${UA_GL_PROGCACHE+x}" ] || export UA_GL_PROGCACHE=1
[ -n "${UA_GL_ARENA+x}" ] || export UA_GL_ARENA=1
[ -n "${UA_GLES_POOL+x}" ] || export UA_GLES_POOL=1
[ -n "${UA_PRESENT_SYNC+x}" ] || export UA_PRESENT_SYNC=end
# handhelds without analog sticks whose pad mapping still names a left stick: where PortMaster says there are
# none (device_info.txt: ANALOG_STICKS=0), auto means a pad without sticks
if [ "${ANALOG_STICKS:-2}" = 0 ]; then
  case "${UA_DPAD_STICK:-}" in auto|auto,both) export UA_DPAD_STICK=${UA_DPAD_STICK/auto/1} ;; esac
fi
chmod +x "$GAMEDIR/$UA_HOST"
[ -f "$GAMEDIR/pmhwdec/pmhwdec-cedard" ] && chmod +x "$GAMEDIR/pmhwdec/pmhwdec-cedard"   # libpmhwdec's Allwinner decoder, where the port ships it

# The speed profile, learnt once per build by a silent run of the game on its own, never in play
# (docs/porting.md "Learnt at setup"): play only reads the lists it makes (UA_JIT_WARM=read).
learn_stamp="$(cksum < "$GAMEDIR/$UA_HOST" | cut -d' ' -f1) $(cksum < "$0" | cut -d' ' -f1) $(stat -c %Y "$GAMEDIR/.setup_done" 2>/dev/null)"
if [ "${UA_LEARN:-1}" != 0 ] && [ "$(cat "$GAMEDIR/data/learn.stamp" 2>/dev/null)" != "$learn_stamp" ]; then
  mkdir -p "$GAMEDIR/data" && echo "$learn_stamp" > "$GAMEDIR/data/learn.stamp"   # (first: one try per build)
  learn_secs=${UA_LEARN_SECS:-90}; learn_max=${UA_LEARN_KILL_SECS:-$((learn_secs + 60))}
  pm_message "Skull Head World runs by itself for about $((learn_secs / 60 + 1)) minutes, silently, to learn how it runs on this handheld (once after each update)."
  L="$GAMEDIR/.learn"; rm -rf "$L"
  mkdir -p "$L/data"
  chmod +x "$GAMEDIR/$UA_HOST"
  # (no HOME/XDG redirects: the run shares the CFW's home like play does; save data goes to the
  # throwaway folder via UA_DATA_DIR, so the player's is untouched)
  ( export UA_DATA_DIR="$L/data" \
      UA_JIT_WARM=learn UA_GL_PROGCACHE=1 \
      UA_LEARN_SECS="$learn_secs" ANDROID_SLES_OUTPUT=none
    unset UA_AUDIO AUDIODEV ANDROID_SLES_PIPE_CMD UA_INPUT_SCRIPT
    [ -n "${UA_LEARN_SCRIPT:-}" ] && export UA_INPUT_SCRIPT="$UA_LEARN_SCRIPT"
    exec setsid "./$UA_HOST" "$GAMEDIR" ) > "$GAMEDIR/learn.log" 2>&1 < /dev/null &
  learn_pid=$!; t=0
  while kill -0 "$learn_pid" 2>/dev/null && [ "$t" -lt "$learn_max" ]; do command sleep 1; t=$((t + 1)); done
  if kill -0 "$learn_pid" 2>/dev/null; then
    echo "learning run: still running after $t s: stopped"
    kill -TERM -- "-$learn_pid" 2>/dev/null; command sleep 5; kill -KILL -- "-$learn_pid" 2>/dev/null
    wait "$learn_pid" 2>/dev/null; learn_rc=killed
  else
    wait "$learn_pid" 2>/dev/null; learn_rc=$?
  fi
  if [ "$learn_rc" = 0 ]; then
    [ -s "$L/data/jitwarm.txt" ] && mv -f "$L/data/jitwarm.txt" "$GAMEDIR/data/jitwarm.txt"
    for c in UnityShaderCache ua_progcache; do
      [ -d "$L/data/cache/$c" ] || continue
      mkdir -p "$GAMEDIR/data/cache/$c"
      for f in "$L/data/cache/$c"/*; do [ -f "$f" ] && mv -f "$f" "$GAMEDIR/data/cache/$c/"; done
    done
    echo "learning run: done after $t s (log: learn.log)"
  else
    echo "learning run: ended ($learn_rc) after $t s: nothing kept, play goes on without a list (log: learn.log)"
  fi
  rm -rf "$L"
fi

$GPTOKEYB2 "$UA_HOST" &   # PortMaster's quit hotkey (Start+Select): kill switch, no keys mapped
pm_platform_helper "$GAMEDIR/$UA_HOST"

./ua_host64 "$GAMEDIR"
echo "game exited ($?)"

pm_finish
