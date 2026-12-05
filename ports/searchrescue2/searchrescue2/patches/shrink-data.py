#!/usr/bin/env python3
# Shrinks SaR II's data/textures for 1GB handhelds: textures above 512px go down to 512px, and the
# Corsica height fields (50 terrain tiles, 256x256 cells) go down to 64x64 cells.
# usage: shrink-data.py <copy of sar2/data>   (needs Pillow; never run it on the upstream tree)
import os
import sys
from PIL import Image

root = sys.argv[1]

# music.ini names two files that do not exist (splash01.ogg, mission_failed01.ogg); the failed splash
# track made the game switch music off for the whole session.
mp = os.path.join(root, "music.ini")
with open(mp) as f:
    m = f.read()
m = m.replace("music/splash01.ogg", "music/splash01.mid.ogg").replace("music/mission_failed01.ogg", "music/mission_fail01.ogg")
with open(mp, "w") as f:
    f.write(m)
for d, _, files in os.walk(os.path.join(root, "textures")):
    for f in files:
        p = os.path.join(d, f)
        if os.path.islink(p):
            target = os.path.realpath(p)
            os.remove(p)
            with open(target, "rb") as s, open(p, "wb") as o:
                o.write(s.read())
        if not f.endswith((".tga", ".tex")):
            continue
        try:
            im = Image.open(p)
            im.load()
        except Exception:
            continue
        if im.format != "TGA":
            continue
        w, h = im.size
        if f.endswith(".hf.tga") and os.path.basename(d) == "corsica":
            nw, nh = max(1, w // 4), max(1, h // 4)
            im.resize((nw, nh), Image.BILINEAR).save(p, format="TGA")
        elif max(w, h) > 512:
            s = 512 / max(w, h)
            im.resize((max(1, round(w * s)), max(1, round(h * s))), Image.LANCZOS).save(p, format="TGA")
