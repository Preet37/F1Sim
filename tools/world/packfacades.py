"""Raw house fronts from facades.mjs -> the two pictures and the list the game reads.

  python3 -I tools/world/packfacades.py <work> <public/assets/world/town>

Both pictures are stood on their heads and stacked, one bay above the other, so that
their rows are already in the order a texture array wants them in.
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

work, out = Path(sys.argv[1]), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
for j in sorted(work.glob('*.json')):
    meta = json.loads(j.read_text())
    n, bays = meta['size'], meta['bays']
    size = 0
    for kind, q in (('colour', 80), ('pack', 82)):
        a = np.fromfile(work / f'{j.stem}-{kind}.rgb', np.uint8).reshape(len(bays) * n, n, 3)
        f = out / f'{j.stem}-{kind}.webp'
        Image.fromarray(a, 'RGB').save(f, quality=q, method=6)
        size += f.stat().st_size
    (out / f'{j.stem}.json').write_text(json.dumps(meta, separators=(',', ':')) + '\n')
    print(j.stem, len(bays), 'bays', size // 1024, 'KB')
