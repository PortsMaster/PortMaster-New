#!/bin/bash
# Assemble the Stringrolled game folder from the CPython prefix, pygame and the migrated game tree.
# Usage: stage.sh <python-prefix> <game-tree> <out-dir>
set -euo pipefail
PREFIX=$(realpath "$1"); GAME=$(realpath "$2"); OUT=$3
PYV=python3.10
LIB="$PREFIX/lib/$PYV"
PYGAME=$(ls -d "$LIB"/site-packages/pygame-*.egg/pygame)

rm -rf "$OUT"; mkdir -p "$OUT/python/bin" "$OUT/python/lib/$PYV/site-packages"
cp "$PREFIX/bin/$PYV" "$OUT/python/bin/stringrolled"
strip --strip-unneeded "$OUT/python/bin/stringrolled"

# Standard library minus build-time, GUI, test and tooling parts the game never touches.
EXCLUDE=(config-3.10-aarch64-linux-gnu site-packages test idlelib tkinter turtledemo turtle.py
  ensurepip lib2to3 distutils pydoc_data pydoc.py unittest asyncio multiprocessing concurrent
  sqlite3 curses dbm venv msilib __pycache__ lib-dynload)
args=(); for e in "${EXCLUDE[@]}"; do args+=(--exclude="/$e"); done
rsync -a "${args[@]}" --exclude='__pycache__' "$LIB/" "$OUT/python/lib/$PYV/"

# Extension modules, without test modules, CJK codecs and modules for excluded packages.
mkdir -p "$OUT/python/lib/$PYV/lib-dynload"
for so in "$LIB"/lib-dynload/*.so; do
  case "$(basename "$so")" in
    _test*|_xxtest*|xx*|_ctypes_test*|_codecs_*|_multibytecodec*|_sqlite3*|_curses*|_dbm*|_gdbm*|\
    nis*|ossaudiodev*|_tkinter*|_asyncio*|_multiprocessing*|_posixshmem*|audioop*|_crypt*|\
    _ssl*|_hashlib*|_uuid*|_lzma*|_bz2*|_lsprof*|_xxsubinterpreters*|_ctypes*|_decimal*|_elementtree*|readline*) continue ;;
  esac
  cp "$so" "$OUT/python/lib/$PYV/lib-dynload/"
done

# pygame without examples/docs/tests/typing stubs, midi (portmidi), camera and the default font.
rsync -a --exclude='__pycache__' --exclude='examples' --exclude='docs' --exclude='tests' \
  --exclude='__pyinstaller' --exclude='*.pyi' --exclude='py.typed' --exclude='pypm*' \
  --exclude='midi.py' --exclude='_camera*' --exclude='camera.py' --exclude='*.icns' \
  --exclude='pygame.ico' --exclude='macosx.py' --exclude='freesansbold.ttf' \
  "$PYGAME/" "$OUT/python/lib/$PYV/site-packages/pygame/"
find "$OUT/python" -name '*.so' -exec strip --strip-unneeded {} +

# Game: package, data and entry point. The PyWeek upload scripts are not shipped.
cp -a "$GAME/gamelib" "$GAME/data" "$GAME/stringrolled.py" "$OUT/"
find "$OUT/gamelib" -name '__pycache__' -prune -exec rm -rf {} +

"$PREFIX/bin/$PYV" -m compileall -q --invalidation-mode unchecked-hash \
  "$OUT/python/lib/$PYV" "$OUT/gamelib" > /dev/null
