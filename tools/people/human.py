"""Builds a person from the CC0 MakeHuman data (npm: ara3d-data), inside Blender.

PEOPLE_DATA points at that package's `assets` folder. Units are metres, z up,
facing -y. Every piece (hair, clothes, eyes) is stored as offsets from the body,
so it fits whatever face or build the body has been given.
"""
import gzip, json, math, os, struct
import bpy, numpy as np
from mathutils import Matrix, Vector

DATA = os.environ['PEOPLE_DATA'].rstrip('/') + '/'
TYPES = {'Float32Array': '<f4', 'Uint32Array': '<u4', 'Uint16Array': '<u2', 'Uint8Array': 'u1'}


class Pack:
    def __init__(self, path):
        d = gzip.open(DATA + path).read()
        n = struct.unpack('<I', d[4:8])[0]
        head = json.loads(d[8:8 + n])
        self.meta = head['meta']
        for a in head['arrays']:
            setattr(self, a['name'], np.frombuffer(d, TYPES[a['type']], a['length'], 8 + n + a['offset']))


CATALOG = json.load(open(DATA + 'catalog.json'))
BASE, TARGETS = Pack('base.pack'), Pack('targets.pack')


def entry(kind, name):
    return next(e for e in CATALOG[kind] if e['id'] == name)


def target(name):
    at, n, scale = TARGETS.meta['targets'][name]
    s = slice(at, at + n)
    # Every number, the vertex included, is stored as its step from the one before.
    pick = lambda lo, hi: np.cumsum(lo[s].astype(np.int64) | hi[s].astype(np.int64) << 8).astype(np.uint16).astype(np.int16)
    t = TARGETS
    return np.cumsum(t.idx[s].astype(np.int64)), np.stack([pick(t.xlo, t.xhi), pick(t.ylo, t.yhi), pick(t.zlo, t.zhi)], 1) * scale


def body(spec):
    """Vertices of one person, in the data's own frame: decimetres, y up."""
    v = BASE.positions.reshape(-1, 3).astype(np.float64).copy()

    def push(name, k):
        if name in TARGETS.meta['targets'] and abs(k) > 1e-4:
            i, d = target(name)
            np.add.at(v, i, d * k)
    sex, old = spec['sex'], spec.get('old', 0.)
    # How strong and how heavy, 0..1, with .5 the average of each.
    def split(x):
        return (('min', max(0, 1 - 2 * x)), ('average', 1 - abs(2 * x - 1)), ('max', max(0, 2 * x - 1)))
    builds = [(f'{m}muscle-{f}weight', a * b) for m, a in split(spec.get('muscle', .5)) for f, b in split(spec.get('weight', .5))]
    ideal = spec.get('ideal', .6 if sex == 'male' else 0.)
    for age, w in (('young', 1 - old), ('old', old)):
        for race, share in spec['race'].items():
            push(f'macrodetails/{race}-{sex}-{age}', w * share)
        for build, k in builds:
            push(f'macrodetails/universal-{sex}-{age}-{build}', w * k)
            push(f'macrodetails/proportions/{sex}-{age}-{build}-idealproportions', w * k * ideal)
    for name, k in spec.get('shape', {}).items():
        push(name, k)
    return v


def fit(pack, v):
    """Where a piece of clothing or hair lands on this body."""
    r, w, o = (a.reshape(-1, 3) for a in (pack.refs, pack.weights, pack.offsets))
    size = [abs(v[k[0]][i] - v[k[1]][i]) / k[2] if k else 1. for i, k in enumerate(pack.meta['scale'])]
    return (v[r] * w[..., None]).sum(1) + o * size


def weights(pack=None):
    """Bone weights per vertex, for the body or for a piece worn on it."""
    n, b = len(BASE.wOff) - 1, len(BASE.meta['bones'])
    m = np.zeros((n, b))
    m[np.repeat(np.arange(n), np.diff(BASE.wOff.astype(int))), BASE.wBone] = BASE.wVal
    if pack is None:
        return m
    r, w = pack.refs.reshape(-1, 3), pack.weights.reshape(-1, 3)
    out = (m[r] * w[..., None]).sum(1).clip(0)
    return out / out.sum(1, keepdims=True).clip(1e-6)


def joints(v):
    return {k: v[i].mean(0) for k, i in BASE.meta['joints'].items()}


def pose(v, turns):
    """Matrix per bone. `turns` is {bone: (x, y, z) degrees} about the body's own axes."""
    j, bones = joints(v), BASE.meta['bones']
    at = {b['name']: n for n, b in enumerate(bones)}
    done = {}

    def world(name):
        if name in done:
            return done[name]
        b = bones[at[name]]
        up = world(b['parent']) if b.get('parent') else Matrix()
        h = Vector(j[b['head']])
        x, y, z = (math.radians(a) for a in turns.get(name, (0, 0, 0)))
        spin = Matrix.Rotation(y, 4, 'Y') @ Matrix.Rotation(x, 4, 'X') @ Matrix.Rotation(z, 4, 'Z')
        done[name] = up @ Matrix.Translation(h) @ spin @ Matrix.Translation(-h)
        return done[name]
    return np.array([world(b['name']) for b in bones])


def skin(p, w, mats):
    h = np.c_[p, np.ones(len(p))]
    q = np.einsum('vb,bij,vj->vi', w, np.asarray(mats), h)[:, :3]; tailor = getattr(mats, 'tailor', None)
    return q if tailor is None else tailor(q)


def to_world(p):
    return np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1) * .1


def mesh(name, p, faces, uvs, uv_faces, material, smooth=1):
    me = bpy.data.meshes.new(name)
    me.from_pydata(to_world(p).tolist(), [], faces)
    if uvs is not None:
        layer = me.uv_layers.new(name='uv')
        layer.data.foreach_set('uv', uvs.reshape(-1, 2)[np.concatenate(uv_faces)].astype('f4').ravel())
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    if material:
        me.materials.append(material)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    if smooth:
        s = ob.modifiers.new('s', 'SUBSURF'); s.levels = s.render_levels = smooth
    return ob


def faces_of(pack):
    if hasattr(pack, 'faceSizes'):
        cut = np.r_[0, np.cumsum(pack.faceSizes.astype(int))]
        f = [pack.faceVerts[a:b].tolist() for a, b in zip(cut[:-1], cut[1:])]
        t = [pack.faceUVs[a:b].tolist() for a, b in zip(cut[:-1], cut[1:])]
    else:
        f, t = pack.faceVerts.reshape(-1, 4).tolist(), pack.faceUVs.reshape(-1, 4).tolist()
    # A triangle stored as a quad repeats its last corner.
    keep = [[i for i in range(len(q)) if q[i] not in q[:i]] for q in f]
    return ([[q[i] for i in k] for q, k in zip(f, keep)], [[q[i] for i in k] for q, k in zip(t, keep)])
