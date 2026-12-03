## Notes

Thanks to [etherane](https://etherane.itch.io/hello-charlotte-ep1) for creating Hello Charlotte EP1: Junk Food, Gods and Teddy Bears

Copy `HC_EP1.exe` from the itch.io download into `ports/hellocharlotte/gamedata/`. First launch extracts it and deletes the installer after success.

To install the game files manually, run the installer on Windows and copy `Game.ini`, `Game.rgss3a`, `Audio/`, `Graphics/`, and `Fonts/` directly into `ports/hellocharlotte/`. Launch Hello Charlotte from the Ports menu.

Saves are written in the port folder.

## Controls

| Button | Action |
|--|--|
| D-pad / left stick | Move |
| A | Confirm / interact |
| B | Cancel / menu |
| Start + Select | Exit |

## Compile

### mkxp-z

To build mkxp-z for aarch64 with the GLES backend, first build its dependencies and Ruby:

```bash
git clone --recursive https://github.com/mkxp-z/mkxp-z.git
cd mkxp-z
```

Link against the system SDL2: in `src/meson.build`, set the SDL2 dependency to `dependency('SDL2', static: false)`. In `linux/Makefile`, remove `sdl2` from the prerequisites of `sdl2image`, `sdlsound`, `sdl2ttf` and `deps-core`. Then build:

```bash
cd linux
make -j$(nproc)
source vars.sh
cd ..
meson setup build -Dgfx_backend=gles -Denable-https=false --bindir=. --prefix="$PWD/build/local"
cd build
ninja
ninja install
readelf -d mkxp-z | grep NEEDED
```

The engine should list `libSDL2-2.0.so.0` as a dependency. The exact source revision used for the bundled engine is not recorded, so these instructions do not reproduce it byte for byte. The Ruby standard library in `stdlib.tar.gz` comes from `linux/build-<arch>/lib/ruby/3.1.0`. Component licenses are in `licenses/`.

### CAB extractor

The bundled [cabextract 1.11](https://www.cabextract.org.uk/) is built with its included libmspack. With an aarch64 cross compiler installed:

```bash
curl -LO https://www.cabextract.org.uk/cabextract-1.11.tar.gz
tar -xzf cabextract-1.11.tar.gz
cd cabextract-1.11
./configure --host=aarch64-linux-gnu CFLAGS=-O2 LDFLAGS=-static
make
```

The source archive SHA-256 is `b5546db1155e4c718ff3d4b278573604f30dd64c3c5bfd4657cd089b823a3ac6`.
