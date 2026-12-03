"""Park the X pointer in a corner of the screen.

The game draws a software mouse cursor in its menus; with no mouse
attached it just sits at the pointer's spawn point (screen centre).
This moves the pointer once so the cursor rests at the edge instead.

Intended to run inside the westonwrap X session as `DISPLAY=:0
python3 park_cursor.py`. Every failure path is silent and harmless.
"""

import ctypes
import sys

X_LIB_CANDIDATES = (
    "libX11.so.6",
    "/tmp/weston/lib_aarch64/libX11.so.6",  # weston_pkg squashfs mount
)

# Park one pixel off the corner: cursor sprites draw down-right of the
# pointer hotspot, so this leaves only the hotspot pixel on-screen.
CORNER_MARGIN = 1


def park_pointer():
    x11 = None
    for candidate in X_LIB_CANDIDATES:
        try:
            x11 = ctypes.CDLL(candidate)
            break
        except OSError:
            continue
    if x11 is None:
        return 1

    # Declare non-int return types so ctypes does not truncate pointers.
    x11.XOpenDisplay.restype = ctypes.c_void_p
    x11.XDefaultRootWindow.restype = ctypes.c_ulong

    display = x11.XOpenDisplay(None)
    if not display:
        return 1

    target_x = x11.XDisplayWidth(display, 0) - CORNER_MARGIN
    target_y = x11.XDisplayHeight(display, 0) - CORNER_MARGIN
    x11.XWarpPointer(
        display, 0, x11.XDefaultRootWindow(display),
        0, 0, 0, 0, target_x, target_y,
    )
    x11.XFlush(display)
    x11.XCloseDisplay(display)
    return 0


if __name__ == "__main__":
    try:
        sys.exit(park_pointer())
    except Exception:
        sys.exit(1)
