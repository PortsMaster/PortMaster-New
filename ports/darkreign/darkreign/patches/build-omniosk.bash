#!/bin/bash
set -euo pipefail

zig=$1
sdl=$2
sdl_lib=$3
src=$4
obj=$5
mkdir -p "$obj"

target=(-target aarch64-linux-gnu.2.35)
common=("${target[@]}" -O2 -fPIC -D_GNU_SOURCE -DIMGUI_IMPL_OPENGL_ES2
    -DIMGUI_IMPL_OPENGL_LOADER_CUSTOM "-I$sdl/include" -isystem "$sdl/src/video/khronos"
    -iquote "$src/src" -iquote "$src/third_party/imgui" -iquote "$src/third_party/imgui/backends")
backend=third_party/imgui/backends/imgui_impl_opengl3
dispatch="$obj/omni-gles-dispatch.h"
python3 - "$src/$backend.cpp" > "$dispatch" <<'PY'
from pathlib import Path
import re
import sys

print("#include <SDL.h>\n#include <GLES2/gl2.h>")
for symbol in sorted(set(re.findall(r"\bgl[A-Z]\w*(?=\s*\()", Path(sys.argv[1]).read_text(encoding="utf-8")))):
    print(f'#define {symbol} reinterpret_cast<decltype(&::{symbol})>(SDL_GL_GetProcAddress("{symbol}"))')
PY

objects=()
for file in config charset osk_model diagnostics symbols runtime preload input_sdl generated_events gl_loader; do
    objects+=("$obj/$file.o")
    "$zig" cc "${common[@]}" -std=gnu11 -c "$src/src/$file.c" -o "$obj/$file.o"
done
for file in src/{imgui_bridge,osk_view,render_gl,render_sdlrenderer} \
    third_party/imgui/{imgui,imgui_draw,imgui_tables,imgui_widgets} \
    third_party/imgui/backends/{imgui_impl_sdl2,imgui_impl_opengl3,imgui_impl_sdlrenderer2}; do
    output="$obj/${file##*/}.o"
    objects+=("$output")
    flags=()
    if [ "$file" = "$backend" ]; then
        flags=(-include "$dispatch")
    fi
    "$zig" c++ "${common[@]}" "${flags[@]}" -std=gnu++11 -c "$src/$file.cpp" -o "$output"
done
"$zig" c++ "${target[@]}" -shared -pthread -ldl -Wl,-soname,libomni_osk.so,-z,defs,--strip-debug \
    "${objects[@]}" "$sdl_lib" -o "$obj/libomni_osk.so"
