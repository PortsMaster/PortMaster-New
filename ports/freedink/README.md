## Notes

Thanks to RTsoft, Sylvain Beucler, Keiran Harcombe and all [FreeDink contributors](https://www.gnu.org/software/freedink/credits). Original PortMaster port and MiniFE port by [Cebion](https://github.com/Cebion/minife).

Ready to run with GNU replacement audio. The first launch extracts `gamedata.tar.gz` before MiniFE opens. See [component licenses and sources](freedink/licenses/COMPONENTS.md).

## D-Mod Support

Choose `dink` in MiniFE for the base game. For more adventures, download a `.dmod` from [The Dink Network](https://www.dinknetwork.com/files/category_dmod/) and copy the extracted folder into `ports/freedink/`.

## Controls

In MiniFE, use B or Start to launch, R1 to cycle options, A to toggle, and X or Select to cancel.

| Button | Action |
|--|--|
| D-Pad / Left stick | Walk / push |
| B | Attack / use equipped item |
| A | Talk / examine / manipulate |
| X | Use equipped magic |
| Y (hold) | Turbo |
| R1 | Map |
| Start | Inventory |
| Select | Options / cancel |
| Start + Select | Exit |

## Compile

Run as root on ARM64 Ubuntu 22.04 from `ports/freedink/`.

### FreeDink

```bash
PORT_FILES="$PWD"
apt-get update
apt-get install -y build-essential pkg-config curl ca-certificates patch \
  gettext help2man libglm-dev libfontconfig1-dev libsdl2-image-dev \
  libsdl2-mixer-dev libsdl2-ttf-dev libsdl2-gfx-dev libsdl2-dev
mkdir -p build && cd build
curl -fLO https://ftp.gnu.org/gnu/freedink/freedink-109.6.tar.gz
tar xf freedink-109.6.tar.gz
cd freedink-109.6
patch -p1 < "$PORT_FILES/patches/portmaster.patch"
./configure --disable-tests --prefix=/usr \
  CFLAGS='-O2 -g -march=armv8-a -DFREEDINK_GLES' \
  CXXFLAGS='-O2 -g -march=armv8-a -DFREEDINK_GLES'
make -C gnulib/lib -j4 CPPFLAGS="-include $PWD/config.h"
make -C src -j4 CPPFLAGS="-include $PWD/config.h" freedink
cd "$PORT_FILES"
```

### MiniFE

```bash
apt-get install -y cmake libsdl1.2-dev python3-pil
WORK_ROOT="$PWD" bash patches/build-minife.bash
```
