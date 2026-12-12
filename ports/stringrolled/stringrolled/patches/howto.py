"""Rewrite the keyboard hints in Stringrolled's how-to-play picture (img6.png) for the gamepad.

Usage: howto.py <src img6.png> <out img6.png>
The text is an 8 px font (7.5-8 px pitch) starting at x=80. New lines are composed from glyphs cut
out of the picture itself: each line's ink column runs are matched in order to its non-space
characters (one touching pair, "TA", is split), and new lines are drawn on an 8 px pitch with
narrow glyphs centred.
"""
import sys
from PIL import Image

X0, PITCH, BG, FG = 80, 8, 3, 15
LINES = {58: "Press TAB to alternate between", 66: "the cat and the princess.",
         82: "Jump using the Z key or", 90: "up arrow.",
         106: "The princess can pick up this", 114: "ball of twine. Throw it at",
         122: "weak enemies to crush them!", 130: "(X key or spacebar)",
         146: "Ringing the bell saves your", 154: "progress."}
NEW = {58: "Press X to alternate between", 82: "Jump using the A button or",
       90: "up.", 130: "(B button)"}

im = Image.open(sys.argv[1])
px = im.load()
glyphs = {}
for top, text in LINES.items():
    ink = [x for x in range(X0 - 2, im.width) if any(px[x, y] == FG for y in range(top, top + 8))]
    runs = []
    for x in ink:
        if runs and x == runs[-1][-1] + 1:
            runs[-1].append(x)
        else:
            runs.append([x])
    ks = [k for k, ch in enumerate(text) if ch != ' ']
    while len(runs) < len(ks):
        w = max(runs, key=len)
        i = runs.index(w)
        runs[i:i + 1] = [w[:len(w) // 2], w[len(w) // 2:]]
    assert len(runs) == len(ks), (top, len(runs), len(ks))
    for k, r in zip(ks, runs):
        bits = [(x - r[0], y - top) for x in r for y in range(top, top + 8) if px[x, y] == FG]
        glyphs.setdefault(text[k], (max(0, (6 - len(r)) // 2), bits))
for top, text in NEW.items():
    for x in range(X0 - 2, im.width):
        for y in range(top, top + 8):
            if px[x, y] == FG:
                px[x, y] = BG
    for k, ch in enumerate(text):
        if ch == ' ':
            continue
        if ch not in glyphs:
            sys.exit("no glyph for %r" % ch)
        off, bits = glyphs[ch]
        for dx, dy in bits:
            px[X0 + PITCH * k + off + dx, top + dy] = FG
im.save(sys.argv[2])
