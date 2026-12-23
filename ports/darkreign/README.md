# Dark Reign

**Compatible with [Dark Reign Reconstruction](https://github.com/DragDay7/DarkReign) v0.2.3.**

Dark Reign: The Future of War is Auran's 1997 science-fiction strategy game.
Command the Imperium or the Freedom Guard in real time: gather resources,
build bases, and direct your forces across the battlefield. This port also
supports the Rise of the Shadowhand expansion.

## Notes

Multiplayer works across PortMaster, Windows, and Linux via Local Network
Discovery or Manual IP. All players must use the same Dark Reign
Reconstruction version and matching game data.

## Install

Install the English GOG release of [Dark Reign + Expansion](https://www.gog.com/en/game/dark_reign_expansion).
Copy `dkreign.exe`, `dark/`, `music/`, `TACTICS.CFG`, `LAYOUT.CFG`,
`default.ldl`, `language.ldl`, `string.ldl`, and `string_e.ldl` from the
unmodified installation into `ports/darkreign/gamedata/`. Keep `conf/` and
`save/` when updating the port.

## Controls

| Button | Action |
| --- | --- |
| Left stick | Move the pointer |
| Right stick | Pan the camera during gameplay |
| D-pad | Move focus, navigate menus, or select a key in the on-screen keyboard |
| Tap X | Select your visible mobile units that can attack |
| Tap Y | Jump to the last alert; tap again to return to the previous view |
| X + D-pad | Assign the selected units to squad 1–4 (Up, Right, Down, Left) |
| Y + D-pad | Recall squad 1–4 (Up, Right, Down, Left); while holding Y, tap the same direction twice quickly to center on the squad |
| Tap Select | Select the friendly mobile unit on screen closest to the pointer, without moving the camera |
| Select + Left / Right | Select the previous / next friendly mobile unit on screen in left-to-right order, without moving the camera |
| Select + Up / Down | Select the previous / next friendly unit anywhere on the map and center the camera on it |
| A / R2 | Activate or confirm with D-pad focus, in a modal popup or slider edit, or on the on-screen keyboard. Otherwise left-click at the pointer; hold to drag. |
| B / L2 | Back or cancel in menus, cutscenes, and with HUD focus. On a focused Build Queue icon, cancel or dequeue that item. Without HUD focus in gameplay, right-click at the pointer; hold and drag to scroll. L2 toggles the on-screen keyboard on a text field; B deletes a character from the keyboard preview. |
| L1 / R1 | Cycle HUD panels; toggle Shift / switch letters, numbers, and symbols in the on-screen keyboard |
| Start | Pause or resume |
| Select + Start | Exit to the frontend |

Open **Handheld Options** on the main menu to swap the shoulder buttons with
the triggers, swap A/B and X/Y, or lock gameplay to a 640x480 frame. Changes
are saved automatically; resolution is applied when you enter gameplay.

On the on-screen keyboard, type in the preview bar, then select **Submit (✓)**
to send the text and Enter to the game. Player Name, Game Name, and Starting
Credits replace their pre-filled values when you start typing. Save dialogs
that show an existing or suggested name insert text at the caret instead. To
replace that name, clear it with Backspace on a physical keyboard before
opening the on-screen keyboard.

## Compile

Use Ubuntu 24.04 on ARM64 and an authorized DarkReign checkout. Set
`PORT` to the absolute path of the extracted `darkreign` folder, and run from
the source checkout. The build targets glibc 2.35 and uses the firmware's
SDL2 and SDL2_mixer shared libraries at runtime.

### 1. Toolchain and source revision

```bash
sudo apt-get update
sudo apt-get install -y cmake ninja-build python3 git curl xz-utils libsdl2-dev libsdl2-mixer-dev
git checkout main
mkdir -p artifacts/portmaster
curl -fsSL https://ziglang.org/download/0.15.2/zig-aarch64-linux-0.15.2.tar.xz |
    tar -xJ -C artifacts/portmaster
ZIG="$PWD/artifacts/portmaster/zig-aarch64-linux-0.15.2/zig"
SDL2_LIB=/usr/lib/aarch64-linux-gnu/libSDL2-2.0.so.0
MIXER_LIB=/usr/lib/aarch64-linux-gnu/libSDL2_mixer-2.0.so.0
```

### 2. libsmacker

```bash
mkdir -p artifacts/dependencies
git clone https://github.com/greg-kennedy/libsmacker.git artifacts/dependencies/libsmacker
git -C artifacts/dependencies/libsmacker checkout --detach 76094fb9c8e98bd5fac982c504e8d9aeff3ece01
git -C artifacts/dependencies/libsmacker apply "$PORT/patches/libsmacker-bounded-records.patch"
```

### 3. ANet

```bash
ANET="$PWD/artifacts/dependencies"
curl -fsSL https://kegel.com/anet/anet-0.10.tar.gz -o "$ANET/anet-0.10.tar.gz"
printf 'e21cb8e30e482214949fbd99a35009e6f87a2a62e9489d07e426ab1509787851  %s\n' \
    "$ANET/anet-0.10.tar.gz" | sha256sum -c
mkdir "$ANET/anet"
tar -xf "$ANET/anet-0.10.tar.gz" -C "$ANET/anet" --strip-components=1
git apply --directory=artifacts/dependencies/anet "$PORT/patches/anet-0.10-win64-static.patch"
```

### 4. Engine and shared libraries

```bash
cmake -S . -B artifacts/portmaster/build-zig -G Ninja \
    -DCMAKE_BUILD_TYPE=Release -DDARKREIGN_PORTMASTER=ON \
    -DCMAKE_TOOLCHAIN_FILE=ports/portmaster/cmake/zig-aarch64.cmake \
    -DDARKREIGN_ZIG="$ZIG" \
    -DDARKREIGN_SDL2_INCLUDE=/usr/include/SDL2 -DDARKREIGN_SDL2_LIBRARY="$SDL2_LIB" \
    -DDARKREIGN_SDL2_MIXER_INCLUDE=/usr/include/SDL2 -DDARKREIGN_SDL2_MIXER_LIBRARY="$MIXER_LIB"
cmake --build artifacts/portmaster/build-zig --target darkreign-portmaster darkreign-libsmacker darkreign-anet
```

### 5. OmniOSK

The helper builds the pinned SDL2 overlay and routes its GLES calls through
SDL so it does not link to a particular device's driver.

```bash
git clone https://github.com/libsdl-org/SDL.git artifacts/portmaster/omni-sdl2
git -C artifacts/portmaster/omni-sdl2 checkout --detach 5d249570393f7a37e037abf22cd6012a4cc56a71
git clone --branch sdl2 https://github.com/Cebion/OmniOSK.git artifacts/portmaster/omni-source
git -C artifacts/portmaster/omni-source checkout --detach 623739fe614cd45734823ab2362ce07bd33beef0
bash "$PORT/patches/build-omniosk.bash" "$ZIG" "$PWD/artifacts/portmaster/omni-sdl2" "$SDL2_LIB" \
    "$PWD/artifacts/portmaster/omni-source" "$PWD/artifacts/portmaster/omni-build"
```
