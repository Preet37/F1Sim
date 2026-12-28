"""Draws the game's icon: a road running up to a chequered line.

    python3 tools/icons/make.py public/icons

Everything that matters is inside the middle four fifths, because a phone cuts
the corners off to whatever shape it likes.
"""
import os
import sys

from PIL import Image, ImageDraw

INK, ROAD, PAPER, SUN = (11, 15, 22), (47, 54, 66), (244, 246, 248), (255, 210, 31)


def icon(size):
    s = size * 4
    im = Image.new("RGB", (s, s), INK)
    d = ImageDraw.Draw(im)
    p = lambda x, y: (x * s, y * s)
    d.ellipse([p(0.36, 0.17), p(0.64, 0.45)], fill=SUN)
    d.rectangle([p(0, 0.42), p(1, 1)], fill=(24, 58, 44))
    d.polygon([p(0.445, 0.42), p(0.555, 0.42), p(0.92, 1), p(0.08, 1)], fill=ROAD)
    for a, b in ((0.445, 0.08), (0.555, 0.92)):
        out = -1 if a < 0.5 else 1
        d.polygon([p(a, 0.42), p(a + out * 0.008, 0.42), p(b + out * 0.07, 1), p(b, 1)], fill=PAPER)
    # Two rows of chequers across the road, each row as wide as the road is there.
    for row, (y0, y1) in enumerate(((0.60, 0.665), (0.665, 0.74))):
        edge = lambda y: 0.445 + (y - 0.42) / 0.58 * (0.08 - 0.445)
        for i in range(8):
            at = lambda y, k: edge(y) + (1 - 2 * edge(y)) * k / 8
            d.polygon([p(at(y0, i), y0), p(at(y0, i + 1), y0), p(at(y1, i + 1), y1), p(at(y1, i), y1)],
                      fill=PAPER if (i + row) % 2 else INK)
    return im.resize((size, size), Image.LANCZOS)


out = sys.argv[1]
os.makedirs(out, exist_ok=True)
for size in (180, 192, 512):
    icon(size).save(os.path.join(out, f"icon-{size}.png"), optimize=True)
