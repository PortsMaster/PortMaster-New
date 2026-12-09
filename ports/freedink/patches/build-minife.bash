#!/bin/bash
set -euo pipefail
ROOT=${WORK_ROOT:-/work}
cd "$ROOT"
mkdir -p artifacts/downloads artifacts/minife-libs artifacts/minife-data source

fetch() {
  [ -f "artifacts/downloads/$1" ] || curl --fail --location --max-time 120 -o "artifacts/downloads/$1" "$2"
}
fetch minife.tar.gz https://codeload.github.com/Cebion/minife/tar.gz/09f25e2d79f9092f1f0e61f706080297a25ea66c
fetch guichan_0.8.2.orig.tar.gz https://deb.debian.org/debian/pool/main/g/guichan/guichan_0.8.2.orig.tar.gz
fetch sdl12-compat-1.2.76.tar.gz https://codeload.github.com/libsdl-org/sdl12-compat/tar.gz/refs/tags/release-1.2.76
MINIFE="$ROOT/source/minife-09f25e2d79f9092f1f0e61f706080297a25ea66c"
[ -d "$MINIFE" ] || tar xf artifacts/downloads/minife.tar.gz -C source
[ -d source/guichan-0.8.2 ] || tar xf artifacts/downloads/guichan_0.8.2.orig.tar.gz -C source
[ -d source/sdl12-compat-release-1.2.76 ] || tar xf artifacts/downloads/sdl12-compat-1.2.76.tar.gz -C source
if ! grep -q 'class BitmapImageLoader' "$MINIFE/src/main.cpp"; then
  (cd "$MINIFE"; patch -p1 < "$ROOT/patches/minife.patch")
fi

cmake -S patches/minife -B artifacts/minife-build -DCMAKE_BUILD_TYPE=Release \
  -DCMAKE_CXX_FLAGS='-march=armv8-a' -DMINIFE_SOURCE="$MINIFE" \
  -DGUICHAN_SOURCE="$ROOT/source/guichan-0.8.2"
cmake --build artifacts/minife-build --parallel 4
cp artifacts/minife-build/minife artifacts/minife.aarch64
strip artifacts/minife.aarch64

# This shim is a runtime replacement only; MiniFE above links the real SDL 1.2 SDK.
cmake -S source/sdl12-compat-release-1.2.76 -B artifacts/sdl12-build \
  -DCMAKE_BUILD_TYPE=Release -DCMAKE_C_FLAGS="-march=armv8-a -include $ROOT/patches/sdl2-hint-compat.h" \
  -DSDL12TESTS=OFF -DSDL12DEVEL=OFF
cmake --build artifacts/sdl12-build --target SDL --parallel 4
cp -L artifacts/sdl12-build/libSDL-1.2.so.0 artifacts/minife-libs/libSDL-1.2.so.0
strip artifacts/minife-libs/libSDL-1.2.so.0

python3 - "$MINIFE" <<'PY'
from pathlib import Path
from PIL import Image
import sys
root = Path(sys.argv[1]) / 'src'
for name in ('rpgfont', 'background'):
    with Image.open(root / (name + '.png')) as image:
        image.convert('RGB').save(Path('artifacts/minife-data') / (name + '.bmp'))
PY
for file in artifacts/minife.aarch64 artifacts/minife-libs/libSDL-1.2.so.0; do
  echo "$file"
  readelf -d "$file" | grep NEEDED
  objdump -T "$file" | grep -o 'GLIBC_[0-9.]*\|GLIBCXX_[0-9.]*' | sort -Vu
done
