## Notes

Thanks to [Jean-Baptiste "Jiba" Lamy](https://www.lesfleursdunormal.fr/static/informatique/old/balazar_brothers/index_en.html) and Nekeme Prod for Balazar Brothers, a charming 3D puzzle game where you steer two brothers with nothing but one jump button each.

The game runs on its original Python 2.7 code and the author's Soya 3D engine, through sdl12-compat and gl4es. Saves and settings are kept in `conf/.balazar_brothers`. The tutorial text names the pad buttons instead of keyboard keys. Graphic quality and sound volume can be changed under "Hardware options".

## Controls

| Button | Action |
|--|--|
|A| Blue Balazar jumps (hold to make him fall), confirm in menus |
|B| Red Balazar jumps (hold to make him fall) |
|R1| Blue Balazar jumps |
|L1| Red Balazar jumps |
|DPAD / Left Analog| Turn and zoom the camera, move through menus (Left / Right change a setting) |
|X| Confirm in menus |
|Start| Confirm in menus |
|Select| Leave the level (restart the world or save), back in menus |
|L2| On-screen keyboard (player name) |
|R2 (hold 1 s)| Restart the current level (costs a chest, as when a brother falls) |

## Compile

Built in an Ubuntu 22.04 aarch64 chroot. The files in `patches/` are used below; set `PATCHES` to that folder.

```bash
apt-get install python2.7-dev libsdl1.2-dev libglew-dev libfreetype-dev libcal3d12-dev \
  libvorbis-dev libopenal-dev libode-dev libglu1-mesa-dev gettext meson ninja-build \
  cmake libasound2-dev libpulse-dev libpipewire-0.3-dev
export PATCHES=/path/to/balazarbrothers/patches
export TOP=$PWD
```

### 1. Python 2.7.18

Built from source so the interpreter needs only GLIBC_2.34 (Ubuntu's `python2.7` binds `hypot` at GLIBC_2.35). `glibc-compat.h` pins `hypot` to its old symbol version.

```bash
curl -LO https://www.python.org/ftp/python/2.7.18/Python-2.7.18.tar.xz
tar xf Python-2.7.18.tar.xz
cd Python-2.7.18
CFLAGS="-O2 -include $PATCHES/glibc-compat.h" ./configure --prefix=$TOP/py27 --enable-unicode=ucs4 --with-system-ffi
make -j$(nproc)
make install
cd $TOP
```

### 2. GLU 9.0.3

Ubuntu's `libGLU` links GLVND's `libOpenGL.so.0`, which gl4es doesn't provide. This build links `libGL.so.1`.

```bash
curl -LO https://archive.mesa3d.org/glu/glu-9.0.3.tar.xz
tar xf glu-9.0.3.tar.xz
cd glu-9.0.3
meson setup build -Dgl_provider=gl -Dbuildtype=release -Ddefault_library=shared
ninja -C build
cd $TOP
```

The result is `glu-9.0.3/build/src/libGLU.so.1`.

### 3. OpenAL Soft 1.23.1

No sndio, PulseAudio/PipeWire/ALSA backends loaded at runtime, libstdc++ linked statically.

```bash
curl -L -o openal-soft-1.23.1.tar.gz https://github.com/kcat/openal-soft/archive/refs/tags/1.23.1.tar.gz
tar xzf openal-soft-1.23.1.tar.gz
cd openal-soft-1.23.1
cmake -S . -B build -DCMAKE_POLICY_VERSION_MINIMUM=3.5 -DCMAKE_BUILD_TYPE=Release \
  -DALSOFT_BACKEND_SNDIO=OFF -DALSOFT_BACKEND_PIPEWIRE=ON -DALSOFT_BACKEND_PULSEAUDIO=ON \
  -DALSOFT_BACKEND_ALSA=ON -DALSOFT_BACKEND_OSS=ON -DALSOFT_BACKEND_JACK=OFF \
  -DALSOFT_BACKEND_PORTAUDIO=OFF -DALSOFT_UTILS=OFF -DALSOFT_EXAMPLES=OFF -DALSOFT_TESTS=OFF \
  -DALSOFT_INSTALL_CONFIG=OFF -DCMAKE_SHARED_LINKER_FLAGS="-static-libstdc++ -static-libgcc"
cmake --build build -j$(nproc)
cd $TOP
```

### 4. Soya 0.16, Cerealizer 0.8.4 and the game

Soya is built from its shipped, pre-generated `soya._soya.c` (no Cython needed).

```bash
curl -LO https://files.pythonhosted.org/packages/1f/e9/6289dc129ebb8a31ed454d1014b962a5694e77538f127b42bc67bdf5c904/Soya-0.16.tar.gz
curl -LO https://files.pythonhosted.org/packages/3a/e3/2a1146c44128c8e58b0be3bfa212ee93f379e7a3fde61865c57c1fe0e770/Cerealizer-0.8.4.tar.gz
curl -LO https://files.pythonhosted.org/packages/11/05/553b53c3b79ee54012a35f830e4659b9b6a87bbc6d5af327741172d67fca/BalazarBrothers-1.1.tar.gz
tar xzf Soya-0.16.tar.gz
tar xzf Cerealizer-0.8.4.tar.gz
tar xzf BalazarBrothers-1.1.tar.gz
patch -p0 < $PATCHES/soya-handheld.patch
patch -p0 < $PATCHES/balazar-handheld.patch
python3 -I $PATCHES/pad-strings.py BalazarBrothers-1.1
for l in en fr de; do
  msgfmt -o BalazarBrothers-1.1/locale/$l/LC_MESSAGES/balazar_brothers.mo BalazarBrothers-1.1/locale/$l/LC_MESSAGES/balazar_brothers.po
done
cd Soya-0.16
cp soya._soya.c _soya.c
$TOP/py27/bin/python2.7 setup.py build
$TOP/py27/bin/python2.7 setup.py install
cd ../Cerealizer-0.8.4
$TOP/py27/bin/python2.7 setup.py build
cp -r build/lib.linux-aarch64-2.7/cerealizer $TOP/py27/lib/python2.7/site-packages/
cd $TOP
```

### 5. Pillow 6.2.2

Soya loads its textures through PIL. 6.2.2 is the last release for Python 2; only JPEG and zlib/PNG are needed.

```bash
$TOP/py27/bin/python2.7 -m ensurepip
curl -LO https://files.pythonhosted.org/packages/source/P/Pillow/Pillow-6.2.2.tar.gz
tar xzf Pillow-6.2.2.tar.gz
cd Pillow-6.2.2
$TOP/py27/bin/python2.7 setup.py build_ext --disable-tiff --disable-freetype --disable-lcms \
  --disable-webp --disable-webpmux --disable-jpeg2000 --disable-imagequant \
  --enable-jpeg --enable-zlib install
cd $TOP
```

### 6. gl4es

`gl4es-balazar.patch` fixes two gl4es bugs that stop the game's levels with `GL_INVALID_ENUM`. `glTexParameteri`/`glTexParameterf` inside a display list recorded a pointer to a stack value, which reads as 0 when the list runs. `glEnable(GL_POLYGON_OFFSET_LINE)`, used by the character outlines, was passed through to GLES, which has no such cap.

```bash
git clone https://github.com/ptitSeb/gl4es.git
cd gl4es
git checkout 17f0894
patch -p1 < $PATCHES/gl4es-balazar.patch
mkdir build && cd build
cmake .. -DNOX11=ON -DGLX_STUBS=ON -DEGL_WRAPPER=ON -DGBM=ON -DCMAKE_BUILD_TYPE=RelWithDebInfo
make -j$(nproc)
cd $TOP
```

The result is `gl4es/lib/libGL.so.1` and `libEGL.so.1`.

The game itself is the patched `BalazarBrothers-1.1` folder, renamed to `balazar_brothers` and run with `balazar_brothers/balazar_brothers` by the bundled interpreter (`py27/bin/python2.7`, renamed `balazar`).
