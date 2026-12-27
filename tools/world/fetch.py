"""Downloads CC0 sources from Poly Haven for the other tools here.

  python3 -I tools/world/fetch.py <downloads> 1k model:island_tree_02 texture:white_stucco ...

Models go to <downloads>/ph/<name>/, textures to <downloads>/tex/<name>/{diff,nor,arm,disp}.jpg.
Everything is written as data and opened only by the bake pages and pack scripts.
"""
import json
import os
import subprocess
import sys

root, res, *wanted = sys.argv[1:]
root = os.path.abspath(root)


def get(url, path, size=None):
    if os.path.exists(path) and (size is None or os.path.getsize(path) == size):
        return
    assert url.startswith(('https://dl.polyhaven.org/', 'https://api.polyhaven.com/')), url
    os.makedirs(os.path.dirname(path), exist_ok=True)
    subprocess.run(['curl', '-sS', '--fail', '-m', '900', '--retry', '3', '-A', 'asset-fetch', '-o', path, url], check=True)


for item in wanted:
    kind, name = item.split(':')
    assert name.replace('_', '').isalnum(), name
    listing = f'{root}/api/f_{name}.json'
    get(f'https://api.polyhaven.com/files/{name}', listing)
    files = json.load(open(listing))
    if kind == 'model':
        g, home = files['gltf'][res]['gltf'], f'{root}/ph/{name}'
        for path, f in [(f'{name}.gltf', g), *g['include'].items()]:
            full = os.path.normpath(os.path.join(home, path))
            assert full.startswith(home + '/'), path
            get(f['url'], full, f['size'])
    else:
        for ours, theirs in (('diff', ('Diffuse', 'diff')), ('nor', ('nor_gl',)), ('arm', ('arm',)), ('disp', ('Displacement', 'disp'))):
            f = next((files[t][res]['jpg'] for t in theirs if t in files and 'jpg' in files[t].get(res, {})), None)
            if f:
                get(f['url'], f'{root}/tex/{name}/{ours}.jpg', f['size'])
    print(name, flush=True)
