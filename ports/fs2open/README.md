## Notes

Thanks to `Volition` for making this great game and developers of `FreeSpace 2 Source Code Project` project for keeping the game alive and allowing this port to exist in the first place.

---

1) On devices with vulkan API support you can enable it by adding `-vulkan` to the launch line in the FS2Open.sh. Example:

`./fs2open.aarch64 -render_res $RENDER_RES -software_cursor -shadow_quality 0 -vulkan`

2) The port is forcing set resolution as the built-in selector is not flexible enough, by default it is at 640x480. In the launch script, modify the line `RENDER_RES="640x480"` to set your desired resolution.


3) You can run mods, add mods files in a separate folder and add the parameter into the launch line with name matching the folder name, like `-mod SomeCampaign.`

## Controls

FreeSpace 2 has a lot of controls, so this port uses three modifier layers: hold L1 or R1 (or both for this layer) to change what the other buttons do. To cover all default controls it needs a device with two analog clickable sticks, but the bindings on the second stick are very much optional.

### Basic Controls:

| Button               | Action                          |
| :------------------- | :------------------------------ |
| Left Analog          | Pitch / Turn                    |
| Right Analog (horiz) | Bank (roll)                     |
| A                    | Fire primary weapons            |
| B                    | Fire secondary weapons          |
| X                    | Launch countermeasure           |
| Y                    | Target ship in reticle          |
| L2                   | Afterburner                     |
| R2                   | Decrease throttle 5%            |
| L3                   | Match target speed              |
| D-pad Up             | Cycle primary weapons           |
| D-pad Down           | Cycle secondary weapons         |
| D-pad Left           | Communications menu             |
| D-pad Right          | Equalize energy                 |
| Start                | Enter                           |
| Select               | Escape / Menu                   |

### Communications Menu:

While the communications menu is open, the D-pad navigates it.

| Button               | Action                          |
| :------------------- | :------------------------------ |
| D-pad Up             | Move up                         |
| D-pad Down           | Move down                       |
| D-pad Left           | Select                          |
| Select               | Close the menu                  |

### Hold L1:

| Button               | Action                          |
| :------------------- | :------------------------------ |
| A                    | Target next live turret         |
| B                    | Target next subsystem           |
| X                    | Target closest friendly         |
| Y                    | Target closest hostile          |
| L2                   | Afterburner                     |
| R2                   | Zero throttle                   |
| L3                   | Toggle auto speed matching      |
| D-pad Up             | Increase shield energy          |
| D-pad Down           | Increase engine energy          |
| D-pad Left           | Equalize shields                |
| D-pad Right          | Increase weapon energy          |
| Start                | Options                         |

### Hold R1:

| Button                   | Action                           |
| :----------------------- | :------------------------------- |
| A                        | Target next escort ship          |
| B                        | Target closest attacker of target|
| X                        | Target next ship                 |
| Y                        | Target next bomb                 |
| L2                       | Throttle to maximum              |
| R2                       | Increase throttle 5%             |
| L3                       | Secondary weapon double fire     |
| D-pad Up                 | Transfer shields to front        |
| D-pad Down               | Transfer shields to rear         |
| D-pad Left               | Transfer shields to left         |
| D-pad Right              | Transfer shields to right        |
| Start                    | Hotkeys screen                   |
| Start (while in settings)| Advanced Settings                |
| Select                   | Warp out (end mission)           |

### Hold L1 + R1:

| Button               | Action                            |
| :------------------- | :-------------------------------- |
| A                    | Target next live turret           |
| B                    | Target next subsystem             |
| X                    | Target closest ship attacking you |
| Y                    | Toggle automatic targeting        |
| R2                   | Zero throttle                     |
| D-pad Up             | Decrease shield energy            |
| D-pad Down           | Decrease engine energy            |
| D-pad Left           | Equalize shields                  |
| D-pad Right          | Decrease weapon energy            |
| Start                | Options                           |
| Select               | Warp out (end mission)            |

Increase/Decrease throttle 5% repeat while held.

## Compile

Instructions are intended for Ubuntu 22.04. 

Enable arm64 packages. On Ubuntu they come from ports.ubuntu.com, so first limit the existing package sources to amd64. This edits /etc/apt/sources.list; on a machine you use for other things, check it first:
sudo dpkg --add-architecture arm64
sudo sed -i 's/^deb http/deb \[arch=amd64] http/' /etc/apt/sources.list
printf 'deb \[arch=arm64] http://ports.ubuntu.com/ubuntu-ports jammy%s main restricted universe multiverse\\n' "" -updates -security | sudo tee /etc/apt/sources.list.d/arm64-ports.list

Install the cross compiler, the build tools and the few arm64 libraries the build links against:

sudo apt update \&\& sudo apt install gcc-aarch64-linux-gnu g++-aarch64-linux-gnu g++ make git python3-pip libx11-dev:arm64 libxext-dev:arm64

Ubuntu 22.04's own CMake is older than the one these steps were tested with. Install a current one for your user:
pip3 install --user cmake \&\& export PATH="$HOME/.local/bin:$PATH" \&\& cmake --version

2\. Source

git clone --recursive -b handheld-port https://github.com/Ganimoth/fs2open.github.com.git fs2open \&\& cd fs2open

\--recursive also fetches lib/libRocket, a submodule the build needs. All commands below run from this fs2open folder unless they say otherwise.

3\. The game

The build embeds shaders and tables into the binary with a small tool, embedfile, which has to run on the build machine. Build it for the host first:

mkdir -p build/host-embedfile \&\& g++ -O2 -std=c++17 -o build/host-embedfile/embedfile tools/embedfile/embedfile.cpp

Configure the cross build. The first configure downloads fs2open's prebuilt arm64 libraries (SDL3 headers, FFmpeg, OpenAL Soft, shaderc) into build/aarch64-vulkan/lib/prebuilt/:

mkdir -p build/aarch64-vulkan \&\& cd build/aarch64-vulkan \&\& cmake ../.. -G "Unix Makefiles" \\

mkdir -p build/aarch64-vulkan && cd build/aarch64-vulkan && cmake ../.. -G "Unix Makefiles" \
  -DCMAKE_TOOLCHAIN_FILE=$PWD/../../handheld/toolchain-aarch64.cmake -DCMAKE_BUILD_TYPE=Release \
  -DFSO_BUILD_WITH_OPENGL=ON -DFSO_BUILD_WITH_OPENGL_ES=ON -DFSO_BUILD_WITH_VULKAN=ON -DVULKAN_USE_PRECOMPILED=ON \
  -DFSO_BUILD_WITH_FFX=OFF -DFSO_BUILD_WITH_OPENXR=OFF -DFSO_BUILD_QTFRED=OFF -DFSO_BUILD_FRED2=OFF \
  -DFSO_BUILD_TOOLS=OFF -DFSO_BUILD_TESTS=OFF -DFSO_BUILD_WITH_DISCORD=OFF \
  -DSDL3_USE_PRECOMPILED=ON -DFFMPEG_USE_PRECOMPILED=ON -DOPENAL_USE_PRECOMPILED=ON \
  -DEMBEDFILE_PATH=$PWD/../host-embedfile/embedfile -DFSO_BUILD_INCLUDED_LIBS=ON \
  -DCMAKE_EXE_LINKER_FLAGS=-Wl,--as-needed -DFSO_RELEASE_LOGGING=ON

Build. The first build takes a while; later ones only rebuild what changed:

make -j$(nproc) Freespace2


4\. The SDL3 shim

From the folder that contains fs2open:

git clone -b sdl2-backend https://github.com/bmdhacks/SDL.git sdl3-shim \&\& git -C sdl3-shim checkout 6057d79 \&\& git -C sdl3-shim apply ../fs2open/handheld/sdl3-shim/sdl3-shim-vulkan.patch

git clone https://github.com/KhronosGroup/SPIRV-Cross.git \&\& git -C SPIRV-Cross checkout 41c2648c7d1d45b9c97922af2f6ad75e26802c29

mkdir -p shim-build && cd shim-build && cmake ../sdl3-shim -G "Unix Makefiles" \
  -DCMAKE_TOOLCHAIN_FILE=$PWD/../fs2open/handheld/toolchain-aarch64.cmake -DCMAKE_BUILD_TYPE=Release \
  -DCMAKE_C_FLAGS="-mcpu=cortex-a35" -DCMAKE_CXX_FLAGS="-mcpu=cortex-a35" \
  -DSDL_SDL2_BACKEND=ON -DSDL_SPIRV_CROSS_DIR=$PWD/../SPIRV-Cross -DSDL_UNIX_CONSOLE_BUILD=ON \
  -DSDL_X11=OFF -DSDL_WAYLAND=OFF -DSDL_KMSDRM=OFF -DSDL_PIPEWIRE=OFF -DSDL_PULSEAUDIO=OFF -DSDL_ALSA=OFF \
  -DSDL_SNDIO=OFF -DSDL_OSS=OFF -DSDL_JACK=OFF -DSDL_OFFSCREEN=OFF -DSDL_DUMMYVIDEO=OFF \
  -DSDL_DUMMYAUDIO=OFF -DSDL_DISKAUDIO=OFF -DSDL_VULKAN=ON -DSDL_RENDER_VULKAN=OFF \
  -DSDL_GPU=ON -DSDL_RENDER_GPU=ON -DSDL_TESTS=OFF -DSDL_EXAMPLES=OFF -DSDL_STATIC=OFF && make -j$(nproc)


