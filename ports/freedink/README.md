## Notes

Thanks to [Seth A. Robinson and RTsoft](https://www.rtsoft.com/), Sylvain Beucler, Keiran Harcombe and the [GNU FreeDink contributors](https://savannah.gnu.org/projects/freedink/) for this action RPG's unlikely pig-farmer hero and comic fantasy adventure.

Original PortMaster port by [Cebion](https://github.com/PortsMaster/PortMaster-New/tree/main/ports/freedink). This package retains that porter credit and adapts the existing port's metadata and D-Mod setup guidance.

Ready to run. This release uses GNU's redistributable replacement music and sound effects, not the original game's unlicensed audio. Some original effects have no replacement in the GNU data release.

Thanks to [Sylvain Beucler](https://savannah.gnu.org/projects/freedink/) for MiniFE and [Cebion](https://github.com/Cebion/minife) for the PortMaster frontend source.

Keep the component licenses and credits with the port. See `licenses/COMPONENTS.md` in the installed game folder for source and redistribution information.

## D-Mod Support

Choose `dink` in MiniFE for the base game. Download additional adventures from [The Dink Network](https://www.dinknetwork.com/files/category_dmod/), extract the `.dmod` archive, and copy its folder into `ports/freedink/`. MiniFE lists valid extracted D-Mod folders beside the base adventure.

## Controls

### MiniFE

| Key | Action |
|--|--|
| D-Pad / Left stick | Select adventure or navigate options |
| B / Start | Launch selected adventure |
| R1 | Focus next option |
| A | Toggle focused option |
| X | Cancel and return to the system menu |
| Select | Cancel and return to the system menu |
| Start + Select | Exit to the system menu |

### Game

| Key | Action |
|--|--|
| D-Pad / Left stick | Walk, push, move the title cursor, navigate choices |
| B | Attack, use equipped item, confirm a choice |
| A | Talk, examine, manipulate |
| X | Use equipped magic |
| Y (hold) | Turbo |
| R1 | Display map, when available |
| Start | Open or close inventory |
| Select | Options / cancel |
| Start + Select | Exit to the system menu |

## Compile

Run these commands as root in an ARM64 Ubuntu 22.04 environment, starting in this port's directory. No firmware GPU libraries are used to build the game.

### 1. Dependencies

```bash
PORT_FILES="$PWD"
apt-get update
apt-get install -y build-essential pkg-config curl ca-certificates patch \
  gettext help2man libglm-dev libfontconfig1-dev libsdl2-image-dev \
  libsdl2-mixer-dev libsdl2-ttf-dev libsdl2-gfx-dev
mkdir -p build
cd build
```

#### Optional SDL2 2.26.2 build SDK

The crash-fix build used Ubuntu's packaged SDL2 developer libraries. To reproduce the earlier build SDK instead, run these commands before building FreeDink:

```bash
curl -fLO https://www.libsdl.org/release/SDL2-2.26.2.tar.gz
tar xf SDL2-2.26.2.tar.gz
cd SDL2-2.26.2
./configure --prefix=/usr --disable-static
make -j4
make install
ldconfig
cd ..
```

### 2. GNU FreeDink

The patch requests native GLES2 before window creation, samples palette texel centers to preserve indexed colors, locates local installed resources, guards a removed Android hint, and initializes the Ogg decoder before enumerating codecs. It also keeps the shared sound-effect chunk alive until shutdown to avoid recursive mixer callbacks on older SDL2_mixer builds. Force-including the generated configuration makes gnulib's macros available before modern glibc and SDL2 headers.

```bash
curl -fLO https://ftp.gnu.org/gnu/freedink/freedink-109.6.tar.gz
tar xf freedink-109.6.tar.gz
cd freedink-109.6
patch -p1 < "$PORT_FILES/patches/portmaster.patch"
./configure --disable-tests --prefix=/usr \
  CFLAGS='-O2 -g -march=armv8-a -DFREEDINK_GLES' \
  CXXFLAGS='-O2 -g -march=armv8-a -DFREEDINK_GLES'
make -C gnulib/lib -j4 CPPFLAGS="-include $PWD/config.h"
make -C src -j4 CPPFLAGS="-include $PWD/config.h" freedink
```

The resulting executable is `src/freedink`.

### 3. MiniFE and the SDL 1.2 compatibility layer

Guichan is built statically from its original source. BMP copies of MiniFE's supplied artwork avoid SDL_image and SDL_gfx dependencies. MiniFE compiles against the real SDL 1.2 SDK; the stock SDL 1.2 compatibility layer loads the firmware's SDL2 only at runtime.

The build helper supplies two public SDL2 hint-name constants missing from Ubuntu's older headers. It does not set either driver or change the shim's upstream code.

```bash
apt-get install -y cmake libsdl1.2-dev python3-pil
cd "$PORT_FILES"
WORK_ROOT="$PORT_FILES" bash patches/build-minife.bash
```

The results are `artifacts/minife.aarch64`, `artifacts/minife-libs/libSDL-1.2.so.0`, and `artifacts/minife-data/`.
