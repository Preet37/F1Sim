"""Packs the scanned surfaces for the game.

    python3 -I tools/materials/encode.py public/assets/materials

Reads the maps named in manifest.json and writes, beside them:

    packed/<set>-color.webp    the photograph
    packed/<set>-normal.webp   its normals
    packed/<set>-pack.webp     occlusion in red, roughness in green, height in blue
    packed/small/...           the same at 512 across, for phones
    packed.json                what there is, and each photograph's mean colour

Three grey pictures in one is one download, one texture and one lookup where
there were three. The mean colour is worked out here because working it out in
the page meant reading a picture back off the graphics card.
"""
import json
import math
import os
import sys

from PIL import Image, ImageStat

SIZES = {"": 1024, "small": 512}
QUALITY = {"color": 80, "normal": 84, "pack": 84}


def linear(v):
    c = v / 255
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def error(a, b):
    """Root mean square difference per channel, in code values."""
    from PIL import ImageChops
    return [round(math.sqrt(s), 1) for s in ImageStat.Stat(ImageChops.difference(a, b)).sum2 and
            [x / (a.size[0] * a.size[1]) for x in ImageStat.Stat(ImageChops.difference(a, b)).sum2]]


def main(root):
    with open(os.path.join(root, "manifest.json")) as f:
        manifest = json.load(f)
    out = {}
    total = {k: 0 for k in SIZES}
    for name, maps in manifest.items():
        def load(key, mode):
            return Image.open(os.path.join(root, maps[key])).convert(mode)
        color, normal = load("color", "RGB"), load("normal", "RGB")
        pack = Image.merge("RGB", [load(k, "L").resize(color.size, Image.LANCZOS) for k in ("ao", "roughness", "height")])
        mean = ImageStat.Stat(color).mean
        out[name] = {"mean": [round(linear(v), 5) for v in mean], "from": color.size[0]}
        for sub, size in SIZES.items():
            os.makedirs(os.path.join(root, "packed", sub), exist_ok=True)
            for key, im in (("color", color), ("normal", normal), ("pack", pack)):
                small = im.resize((size, size), Image.LANCZOS) if im.size[0] != size else im
                path = os.path.join(root, "packed", sub, f"{name}-{key}.webp")
                small.save(path, "WEBP", quality=QUALITY[key], method=6)
                total[sub] += os.path.getsize(path)
                print(name, key, size, os.path.getsize(path) // 1024, "KB, error", error(small, Image.open(path).convert("RGB")))
    with open(os.path.join(root, "packed.json"), "w") as f:
        json.dump(out, f, indent=1)
        f.write("\n")
    print({k or "full": f"{v / 1e6:.2f} MB" for k, v in total.items()})


main(sys.argv[1])
