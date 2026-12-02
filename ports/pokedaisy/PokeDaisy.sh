#!/bin/bash
# PokeDaisy as a PortMaster port. Games go in pokedaisy/roms/ or the firmware's own ROM folders.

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

# shellcheck source=/dev/null
source "$controlfolder/control.txt"
# shellcheck source=/dev/null
[ -f "${controlfolder}/mod_${CFW_NAME}.txt" ] && source "${controlfolder}/mod_${CFW_NAME}.txt"
get_controls

# shellcheck disable=SC2154
GAMEDIR="/$directory/ports/pokedaisy"
cd "$GAMEDIR" || exit 1
mkdir -p roms saves states

> "$GAMEDIR/log.txt" && exec > >(tee "$GAMEDIR/log.txt") 2>&1

# The game list also shows the firmware's own GBA / Game Boy / DS folders, at the roms root (ROCKNIX, Knulli,
# AmberELEC) or in its ROMS folder (muOS). FAT treats gba and GBA as one folder, so each is listed once.
ROM_DIRS=""
SEEN=" "
for base in "/$directory" "/$directory/ROMS" "/$directory/Roms" "/$directory/roms"; do
  for d in gba gb gbc nds GBA GB GBC NDS "Game Boy Advance" "Game Boy Color" "Game Boy" "Nintendo DS"; do
    [ -d "$base/$d" ] || continue
    id=$(stat -L -c '%d:%i' "$base/$d" 2> /dev/null || echo "$base/$d")
    case "$SEEN" in *" $id "*) continue ;; esac
    SEEN="$SEEN$id "
    ROM_DIRS="$ROM_DIRS${ROM_DIRS:+:}$base/$d"
  done
done
export POCKET_ROM_DIRS="$ROM_DIRS"
export POCKET_FULLSCREEN=1
# SELECT+START is gptokeyb's exit, so the host menu opens with the Menu / Guide button.
export POCKET_MENU_COMBO=off
# shellcheck disable=SC2154
export SDL_GAMECONTROLLERCONFIG="$sdl_controllerconfig"
# ROCKNIX's Nintendo layout (its default) names the buttons by their labels: the button marked A is the game's A.
if [ -f /storage/.config/PortMaster/mapper.txt ] && [ -f /etc/profile.d/001-functions ]; then
  # shellcheck source=/dev/null
  layout="$(. /etc/profile.d/001-functions > /dev/null 2>&1; get_setting controller_layout 2> /dev/null)"
  [ -z "$layout" ] || [ "$layout" = "nintendo" ] && export POCKET_FACE_LABELS=1
fi

$ESUDO chmod +x "$GAMEDIR/pokedaisy-linux"

$GPTOKEYB "pokedaisy-linux" &
pm_platform_helper "$GAMEDIR/pokedaisy-linux"
./pokedaisy-linux --data "$GAMEDIR"

pm_finish
