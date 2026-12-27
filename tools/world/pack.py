"""Raw tree pictures and meshes from trees.mjs -> the files the game reads.

  python3 -I tools/world/pack.py <work> <public/assets/world/trees>

Colour goes out as webp with alpha, normals as webp at half size, meshes as one
small binary each: u32 header length, JSON header, then the arrays it lists.
"""
import json
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

work, out = Path(sys.argv[1]), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)


def raw(path, w, h):
    return np.frombuffer(path.read_bytes(), np.uint8).reshape(h, w, 4)[::-1].copy()


def bleed(rgb, alpha):
    """Spreads the colour of the nearest leaf under the cut-out, so that small mips do not darken."""
    if not (alpha > 0).any():
        return rgb
    i = ndimage.distance_transform_edt(alpha < 90, return_distances=False, return_indices=True)
    return rgb[i[0], i[1]]


# The mean colour of the leaves as they stand in the crown, linear. The scans were
# photographed under different skies; this is what makes them one wood.
LEAF = {
    'ash': (0.066, 0.104, 0.026), 'oak': (0.062, 0.094, 0.027), 'spruce': (0.036, 0.061, 0.026), 'pine': (0.046, 0.07, 0.028),
    'cypress': (0.033, 0.053, 0.022), 'umbrella': (0.05, 0.08, 0.028), 'olive': (0.07, 0.09, 0.046), 'palm': (0.07, 0.096, 0.038),
    'bush': (0.056, 0.09, 0.026),
}


def green(rgb, alpha, target, bark):
    """Moves the leaves, and only the leaves, to the colour wanted of them."""
    lin = (rgb / 255.0) ** 2.2
    leaf = np.clip((lin[..., 1] * 1.12 - np.maximum(lin[..., 0], lin[..., 2])) / (lin[..., 1] + 1e-4) * 9, 0, 1)
    leaf[:, :bark] = 0
    w = leaf * (alpha / 255.0)
    mean = (lin * w[..., None]).sum((0, 1)) / max(w.sum(), 1)
    k = np.array(target) / np.maximum(mean, 1e-4)
    lin *= 1 + (k - 1) * leaf[..., None]
    return np.round(np.clip(lin, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)


def crisp(rgb, alpha, radius, amount):
    """Brings out leaf against leaf, which a small picture of a big tree averages away."""
    lin = (rgb / 255.0) ** 2.2 + 1e-3
    a = alpha / 255.0 + 1e-4
    logs = np.log(lin)
    soft = np.dstack([ndimage.gaussian_filter(logs[..., k] * a, radius) / ndimage.gaussian_filter(a, radius) for k in range(3)])
    lum = (logs - soft).mean(2, keepdims=True)
    return np.round(np.clip(lin * np.exp(np.clip(lum * amount, -1.2, 0.9)), 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)


def save(name, spec):
    meta = json.loads((work / f'{name}.json').read_text())
    size = 0
    for kind in ('far', 'near'):
        w, h = meta[kind]
        c = raw(work / f'{name}-{kind}.rgba', w, h)
        a = c[..., 3]
        bark = 66 if kind == 'near' else 0
        rgb = green(c[..., :3], a, LEAF[name], bark)
        rgb[:, bark:] = crisp(rgb[:, bark:], a[:, bark:], 5 if kind == 'far' else 7, 1.1)
        rgb = bleed(rgb, a)
        f = out / f'{name}-{kind}.webp'
        Image.fromarray(np.dstack([rgb, a]), 'RGBA').save(f, quality=spec.get('q', 58), alpha_quality=60, method=6, exact=True)
        size += f.stat().st_size
        if kind == 'far':
            n = raw(work / f'{name}-{kind}-n.rgba', w, h)
            n = bleed(n[..., :3], n[..., 3])
            f = out / f'{name}-far-n.webp'
            Image.fromarray(n, 'RGB').resize((w // 2, h // 2), Image.BOX).save(f, quality=62, method=6)
            size += f.stat().st_size
    pos = np.array(meta['pos'], np.float32).reshape(-1, 3)
    lo, hi = pos.min(0), pos.max(0)
    q = np.round((pos - lo) / (hi - lo) * 65535).astype('<u2')
    nor = np.clip(np.round(np.array(meta['nor'], np.float32).reshape(-1, 3) * 127), -127, 127).astype(np.int8)
    uv = np.clip(np.round(np.array(meta['uv'], np.float32).reshape(-1, 2) * 65535), 0, 65535).astype('<u2')
    col = np.clip(np.round(np.array(meta['col'], np.float32).reshape(-1, 3)[:, 0] * 255), 0, 255).astype(np.uint8)
    idx = np.array(meta['index'], '<u2')
    arrays = [q, uv, idx, nor, col]
    head = json.dumps({
        'height': round(meta['height'], 3), 'radius': round(meta['radius'], 3), 'around': meta['around'], 'heights': meta['heights'],
        'frames': [[round(x, 3) for x in f] for f in meta['frames']], 'lo': lo.round(4).tolist(), 'hi': hi.round(4).tolist(),
        'verts': len(pos), 'index': len(idx), 'trunk': meta['trunk'] * 3,
    }, separators=(',', ':')).encode()
    head += b' ' * (-len(head) % 4)
    f = out / f'{name}.bin'
    f.write_bytes(struct.pack('<I', len(head)) + head + b''.join(a.tobytes() for a in arrays))
    size += f.stat().st_size
    print(f'{name}: {len(pos)} vertices, {len(idx) // 3} triangles, {size // 1024} KB')


for j in sorted(work.glob('*.json')):
    save(j.stem, {})
