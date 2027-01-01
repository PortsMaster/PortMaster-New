#!/bin/sh
# Builds il2cpp_stub: one static aarch64 program (nothing needed on the handheld).
#   tools/il2cpp_stub/build.sh [out dir]      (port.toml's [build] runs it with $BUILD)
# Needs an aarch64 cross compiler (Debian/Ubuntu: gcc-aarch64-linux-gnu; CC overrides it). Without
# one, the committed prebuilt il2cpp_stub is copied instead.
set -e
cd "$(dirname "$0")"
OUT=${1:-.}
mkdir -p "$OUT"
CC=${CC:-aarch64-linux-gnu-gcc}
if command -v "$CC" >/dev/null 2>&1; then
  "$CC" -O2 -static -s -Wall -Wextra -Wno-sign-compare \
    -o "$OUT/il2cpp_stub.new" il2cpp_stub.c tinflate.c crc32.c
  mv -f "$OUT/il2cpp_stub.new" "$OUT/il2cpp_stub"
  echo "built $OUT/il2cpp_stub"
elif [ -f il2cpp_stub ]; then
  [ "$OUT" -ef . ] || cp -f il2cpp_stub "$OUT/il2cpp_stub"
  echo "no $CC: the prebuilt il2cpp_stub is used"
else
  echo "no $CC and no prebuilt il2cpp_stub" >&2
  exit 1
fi
