"""One actor for the story: the bones, the bind pose, the face shapes and the pictures.

Everything here is in the data's own frame, y up and facing +z, which is the
game's too. The bind pose has the arms hanging and the elbows a little bent,
because that is how people stand while they talk.
"""
from kit import *

FACE = ('head', 'jaw', 'neck03', 'oris', 'levator', 'risorius', 'tongue', 'special', 'temporalis', 'orbicularis', 'oculi', 'eye')
CHEST = 13380                       # vertices past this are helpers, not body


def rig():
    """(bone, parent, joint it turns about, the data's bones it stands for)."""
    out = [('hips', None, 'spine05____head', ('root', 'spine05', 'pelvis')), ('spine', 'hips', 'spine04____head', ('spine04', 'spine03')),
           ('chest', 'spine', 'spine02____head', ('spine02', 'breast')), ('upper', 'chest', 'spine01____head', ('spine01',)),
           ('neck', 'upper', 'neck01____head', ('neck01', 'neck02')), ('head', 'neck', 'head____head', FACE),
           ('jaw', 'head', 'jaw____head', ()), ('eyeL', 'head', 'eye.L____head', ()), ('eyeR', 'head', 'eye.R____head', ())]
    for s in 'LR':
        d = f'.{s}____head'
        out += [('clavicle' + s, 'upper', 'clavicle' + d, ('clavicle.' + s, 'shoulder01.' + s)), ('arm' + s, 'clavicle' + s, 'upperarm01' + d, ('upperarm01.' + s, 'upperarm02.' + s)),
                ('fore' + s, 'arm' + s, 'lowerarm01' + d, ('lowerarm01.' + s,)), ('twist' + s, 'fore' + s, 'lowerarm02' + d, ('lowerarm02.' + s,)),
                ('hand' + s, 'twist' + s, 'wrist' + d, tuple(f'{b}.{s}' for b in ('wrist', 'metacarpal1', 'metacarpal2', 'metacarpal3', 'metacarpal4')))]
        for name, digits in (('thumb', '1'), ('index', '2'), ('middle', '3'), ('ring', '45')):
            out += [(name + s, 'hand' + s, f'finger{digits[0]}-{"1"}' + d, tuple(f'finger{k}-1.{s}' for k in digits)),
                    (name + 'Tip' + s, name + s, f'finger{digits[0]}-2' + d, tuple(f'finger{k}-{j}.{s}' for k in digits for j in (2, 3)))]
        out += [('thigh' + s, 'hips', 'upperleg01' + d, ('upperleg01.' + s, 'upperleg02.' + s)), ('shin' + s, 'thigh' + s, 'lowerleg01' + d, ('lowerleg01.' + s, 'lowerleg02.' + s)),
                ('foot' + s, 'shin' + s, 'foot' + d, ('foot.' + s,)), ('toe' + s, 'foot' + s, 'toe2-1' + d, tuple(f'toe{k}-{j}.{s}' for k in range(1, 6) for j in range(1, 4)))]
    return out


RIG = rig()
BONE = {b[0]: i for i, b in enumerate(RIG)}


def slots():
    """Which of our bones each of the data's bones belongs to."""
    out = np.zeros(len(NAMES), int)
    for i, n in enumerate(NAMES):
        out[i] = next((k for k, b in enumerate(RIG) if n in b[3]), -1)
        if out[i] < 0:
            out[i] = next(k for k, b in enumerate(RIG) if n.startswith(b[3]) and b[3])
    return out


SLOT = slots()


def to_rig(w):
    out = np.zeros((len(w), len(RIG)))
    for i, s in enumerate(SLOT):
        out[:, s] += w[:, i]
    return out


def unit(a):
    return a / np.linalg.norm(a)


def turn_to(a, b):
    """The smallest turn that takes direction a to b."""
    return np.array(Vector(a).rotation_difference(Vector(b)).to_matrix())


def frame(a, n):
    a = unit(a); n = unit(n - a * (n @ a)); return np.stack([a, n, np.cross(a, n)], 1)


def blend(a, b, k):
    return np.array(Matrix(a.tolist()).to_quaternion().slerp(Matrix(b.tolist()).to_quaternion(), k).to_matrix())


def settle(v, arm=(.17, -1, -.03), fore=(.045, -1, .27), stance=1.12, build=(.16, .17, .05)):
    """Matrix per bone that brings the standing T of the data to the pose we bind in."""
    J, turn = joints(v), {}
    for s, x in (('L', 1), ('R', -1)):
        at = lambda b: J[f'{b}.{s}____head']
        flip = np.array([x, 1, 1])
        up = turn_to(at('lowerarm01') - at('upperarm01'), np.array(arm) * flip)
        axis = at('wrist') - at('lowerarm01'); palm = np.cross(at('finger2-1') - at('wrist'), at('finger5-1') - at('wrist')) * x
        hand = frame(np.array(fore) * flip, np.array([-x, .0, -.42])) @ frame(axis, palm).T
        swing = turn_to(axis, np.array(fore) * flip)
        turn |= {f'upperarm01.{s}': blend(np.eye(3), up, .62), f'upperarm02.{s}': up, f'lowerarm01.{s}': blend(swing, hand, .25), f'lowerarm02.{s}': blend(swing, hand, .75), f'wrist.{s}': hand,
                 f'clavicle.{s}': np.array(Matrix.Rotation(math.radians(-x * 3), 3, 'Z'))}
        leg = np.array([x * stance, J[f'foot.{s}____head'][1], J[f'upperleg01.{s}____head'][2] + .1]) - at('upperleg01')
        t = turn_to(at('foot') - at('upperleg01'), leg)
        turn |= {f'upperleg01.{s}': t, f'foot.{s}': np.eye(3)}
    done, bones = {}, {b['name']: b for b in BASE.meta['bones']}

    def world(name):
        if name not in done:
            b = bones[name]; up = world(b['parent']) if b.get('parent') else np.eye(4)
            h = J[b['head']]; m = up.copy()
            if name in turn:
                m = np.eye(4); m[:3, :3] = turn[name]; m[:3, 3] = (up @ np.r_[h, 1])[:3] - turn[name] @ h
            done[name] = m
        return done[name]
    pose = np.array([world(n) for n in NAMES]).view(Pose); pose.tailor = shoulders(pose, J, *build); return pose


class Pose(np.ndarray):
    """Matrix per bone, and what is put right afterwards on everything that hangs from them."""
    def __array_finalize__(self, o):
        self.tailor = getattr(o, 'tailor', None)


def shoulders(M, J, lower, inward, slim=0., bent=0.):
    """Arms brought down from a T leave the shoulder standing up as a round pad. This lets it slope from the neck and turn down over the arm, for body and clothes alike; no joint moves. In decimetres, as the data is: how far the point of the shoulder comes down, how far the outside of the arm comes in, and how much of that stays as far as the elbow; and how `bent` the back is with age."""
    a, b = ((M[NAMES.index(n + '.L')] @ np.r_[J[n + '.L____head'], 1])[:3] for n in ('upperarm01', 'lowerarm01')); lean = (b - a)[0] / (b - a)[1]; long = a[1] - b[1]
    def tailor(p):
        x, h = np.abs(p[:, 0]), p[:, 1] - a[1]; q = np.array(p); s = np.sign(p[:, 0])
        down = np.interp(x - a[0], (-.95, -.60, -.25, .10, .40), (0, .50, .80, 1., 1.15)); q[:, 1] -= lower * down * smooth(-.75, .45, h) * smooth(1.9, 1.2, h)
        out = x - a[0] - lean * np.minimum(h, 0); arm = smooth(-long * 1.02, -long * .45, h); k = (inward * arm + slim * (1 - arm) * smooth(-long * 1.9, -long * 1.6, h)) * smooth(.05, .50, out); q[:, 0] -= s * k
        if bent:
            q[:, 2] += bent * (.5 * smooth(.9, 1.6, x) * np.exp(-(h / 1.6) ** 2) - np.exp(-((h + .2) / 1.2) ** 2) * smooth(.1, -.7, p[:, 2] - a[2]) * smooth(2., 1., x))
        return q
    return tailor


# --- faces -------------------------------------------------------------------

def unit_of(race, name):
    return target(f'expression/units/{race}/{name}')


def sided(p, side, soft=.12):
    """One half of a face, melting into the other over the middle."""
    x = p[:, 0] * (1 if side == 'L' else -1); return smooth(-soft, soft, x)


# Each shape is a mix of the data's muscle movements. Lists are (name, amount[, side]).
SHAPES = {
    'open': [('mouth-open', .60), ('mouth-depression', .06)],
    'wide': [('mouth-retraction', .42), ('mouth-open', .10)],
    'round': [('mouth-pursing', .62), ('mouth-eversion', .55), ('mouth-open', .16), ('mouth-part-later', .12)],
    'closed': [('mouth-compression', .55), ('mouth-parling', -.5)],
    'teeth': [('mouth-part-later', .16), ('mouth-open', .08), ('mouth-depression', .14)],
    'smileL': [('mouth-corner-puller', .92, 'L'), ('mouth-retraction', .30, 'L'), ('eye-left-slit', .30), ('nose-left-dilatation', .5)],
    'smileR': [('mouth-corner-puller', .92, 'R'), ('mouth-retraction', .30, 'R'), ('eye-right-slit', .30), ('nose-right-dilatation', .5)],
    'frown': [('mouth-depression', .85), ('mouth-elevation', .18)],
    'press': [('mouth-compression', .8), ('mouth-retraction', .25)],
    'browUpL': [('eyebrows-left-up', 1.), ('eyebrows-left-extern-up', .55), ('eye-left-opened-up', .35)],
    'browUpR': [('eyebrows-right-up', 1.), ('eyebrows-right-extern-up', .55), ('eye-right-opened-up', .35)],
    'browDown': [('eyebrows-left-down', .9), ('eyebrows-right-down', .9), ('nose-compression', 1.)],
    'browSad': [('eyebrows-left-inner-up', 1.3), ('eyebrows-right-inner-up', 1.3)],
    'blinkL': [('eye-left-closure', 1.)],
    'blinkR': [('eye-right-closure', 1.)],
    'squint': [('eye-left-slit', 1.), ('eye-right-slit', 1.)],
    'stare': [('eye-left-opened-up', 1.), ('eye-right-opened-up', 1.)],
}
JAW_DEG = 21.                       # how far the jaw has turned when `mouth-open` is one


def shape_deltas(v, race):
    out = {}
    for name, parts in SHAPES.items():
        d = np.zeros_like(v)
        for unit_name, k, *side in parts:
            i, m = unit_of(race, unit_name); m = m * k
            if side:
                m = m * sided(v[i], side[0])[:, None]
            np.add.at(d, i, m)
        out[name] = sealed(v, d, SEAL[name]) if name in SEAL else d
    return out


CORNER = 7189                       # of the mouth, in the data's body
SEAL = {'open': .030, 'wide': 0., 'teeth': 0.}


def sealed(v, d, narrow):
    """The data opens a mouth like a letter box. Here the two lips stay together at the corners, which come in a little, and the opening is an almond."""
    c = v[CORNER]; x, y = np.abs(v[:, 0]), v[:, 1] - c[1]; near = np.exp(-(((x - c[0]) / .125) ** 2 + (y / .105) ** 2)) * smooth(-.45, -.15, v[:, 2] - c[2]); m = near > .8; side = np.sign(v[:, :1]) * [1., 0, 0] + [0, 1., 1.]
    both = (d * side)[m].mean(0) * [1, .75, 1] - [narrow, 0, 0]; return d + (both * side - d) * near[:, None]


# --- atlas and pictures ------------------------------------------------------

# Where a rectangle of the data's own skin picture (pixels of 2048, y down) goes in ours (of 1024).
# The face gets most of the room and the back of the head very little.
HEAD_U = ([1296, 1470, 1580, 2040], [6, 78, 168, 1018])
HEAD_V = ([366, 700, 830, 1286, 1416, 1750], [6, 92, 168, 742, 818, 904])
HEAD_RECTS = [((1296, 366, 2040, 1750), None), ((400, 40, 1160, 300), (6, 912, 640, 1018)), ((1540, 1755, 1905, 2035), (650, 912, 850, 1018)), ((10, 735, 320, 945), (860, 912, 1018, 1018))]


def head_uv(uv, faces):
    """Texture coordinates on our head picture, per face corner. Faces off the picture come back False."""
    px = np.stack([uv[:, 0], 1 - uv[:, 1]], 1) * 2048; out, ok = [], []
    for q in faces:
        c = px[q].mean(0); hit = next((r for r in HEAD_RECTS if r[0][0] <= c[0] <= r[0][2] and r[0][1] <= c[1] <= r[0][3]), None)
        ok.append(hit is not None)
        if hit is None:
            out.append(np.zeros((len(q), 2))); continue
        s, d = hit
        if d is None:
            out.append(np.stack([np.interp(px[q][:, 0], *HEAD_U), np.interp(px[q][:, 1], *HEAD_V)], 1) / 1024)
        else:
            out.append((np.array(d[:2]) + (px[q] - s[:2]) / (np.array(s[2:]) - s[:2]) * (np.array(d[2:]) - d[:2])) / 1024)
    return out, ok


class Part:
    """A piece of an actor as the game will hold it: one vertex per place on the picture."""

    def __init__(self, name, p, n, uv, tri, w, shapes=None, extra=None, src=None):
        self.name, self.p, self.n, self.uv, self.tri, self.w = name, p, n, uv, tri, w
        self.shapes, self.extra, self.src = shapes or {}, extra, src

    def join(self, *others):
        ps = [self, *others]; at = np.cumsum([0] + [len(q.p) for q in ps]); cat = lambda k: np.concatenate([getattr(q, k) for q in ps])
        names = [n for q in ps for n in q.shapes]; shapes = {}
        for n in dict.fromkeys(names):
            shapes[n] = np.concatenate([q.shapes.get(n, np.zeros_like(q.p)) for q in ps])
        ex = None if self.extra is None else cat('extra')
        return Part(self.name, cat('p'), cat('n'), cat('uv'), np.concatenate([q.tri + a for q, a in zip(ps, at)]), cat('w'), shapes, ex)


    def join_plain(self, other):
        """Only the shape of both, to measure round."""
        return Part(self.name, np.r_[self.p, other.p], np.r_[self.n, other.n], np.zeros((len(self.p) + len(other.p), 2)), np.r_[self.tri, other.tri + len(self.p)], np.r_[self.w, other.w])


def fan(faces):
    return [(q[0], q[i], q[i + 1]) for q in faces for i in range(1, len(q) - 1)]


def split(faces, corner_uv, limit=1 / 8192):
    """One vertex per (place, picture place). Returns source vertex, uv, triangles."""
    src = np.concatenate(faces); uv = np.concatenate(corner_uv); key = np.c_[src, np.round(uv / limit).astype(int)]
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    tri, at = [], 0
    for q in faces:
        tri += [(inv[at], inv[at + i], inv[at + i + 1]) for i in range(1, len(q) - 1)]; at += len(q)
    return src[first], uv[first], np.array(tri)


class Finer:
    """One step of Catmull-Clark, remembered, so that anything known per vertex can go through it."""

    def __init__(self, faces, n):
        f = [list(q) for q in faces]; self.n = n; e = {}; self.faces = []
        flat = np.concatenate(f); owner = np.repeat(np.arange(len(f)), [len(q) for q in f]); self.fsum = (owner, flat); self.fn = np.array([len(q) for q in f]); self.nf = len(f)
        ef = []
        for k, q in enumerate(f):
            for a, b in zip(q, q[1:] + q[:1]):
                key = (a, b) if a < b else (b, a)
                if key not in e:
                    e[key] = len(e); ef.append([])
                ef[e[key]].append(k)
        self.ev = np.array(list(e)); self.rim = np.array([len(x) < 2 for x in ef]); self.ef = np.array([(x[0], x[-1]) for x in ef]); ne = len(e)
        for k, q in enumerate(f):
            for i, a in enumerate(q):
                b, c = q[(i + 1) % len(q)], q[i - 1]
                self.faces.append([a, n + e[(min(a, b), max(a, b))], n + ne + k, n + e[(min(a, c), max(a, c))]])
        self.ne = ne; self.used = np.zeros(n, bool); self.used[flat] = True

    def most(self, x):
        """For every point after the step, the greatest of the points it was made from."""
        return np.r_[x, x[self.ev].max(1), [x[a].max() for a in np.split(self.fsum[1], np.cumsum(self.fn)[:-1])]]

    def least(self, x):
        return -self.most(-x)

    def corners(self, per_corner):
        """The same step for picture places, which are kept per corner and stay where they were drawn."""
        out = []
        for q in per_corner:
            q = np.asarray(q); m = q.mean(0)
            for i in range(len(q)):
                out.append(np.array([q[i], (q[i] + q[(i + 1) % len(q)]) / 2, m, (q[i] + q[i - 1]) / 2]))
        return out

    def __call__(self, x, straight=False):
        fp = np.zeros((self.nf, x.shape[1])); np.add.at(fp, self.fsum[0], x[self.fsum[1]]); fp /= self.fn[:, None]
        mid = (x[self.ev[:, 0]] + x[self.ev[:, 1]]) / 2
        if straight:
            return np.concatenate([x, mid, fp])
        ep = np.where(self.rim[:, None], mid, mid / 2 + (fp[self.ef[:, 0]] + fp[self.ef[:, 1]]) / 4)
        add = lambda idx, val, w=x.shape[1]: (lambda o: (np.add.at(o, idx, val), o)[1])(np.zeros((self.n, w)))
        nf = add(self.fsum[1], np.ones((len(self.fsum[1]), 1)), 1).clip(1); F = add(self.fsum[1], fp[self.fsum[0]]) / nf
        both, val = self.ev.ravel(), np.repeat(mid, 2, 0); E_ = add(both, val) / add(both, np.ones((len(both), 1)), 1).clip(1)
        out = (F + 2 * E_ + (nf - 3) * x) / nf
        rim = np.zeros(self.n, bool); rv = self.ev[self.rim].ravel(); rim[rv] = True
        R_ = add(rv, np.repeat(mid[self.rim], 2, 0)) / add(rv, np.ones((len(rv), 1)), 1).clip(1); out[rim] = (R_[rim] + x[rim]) / 2
        out[~self.used] = x[~self.used]
        return np.concatenate([out, ep, fp])


def vertex_normals(p, tri):
    a, b, c = p[tri[:, 0]], p[tri[:, 1]], p[tri[:, 2]]; n = np.cross(b - a, c - a); out = np.zeros_like(p)
    for k in range(3):
        np.add.at(out, tri[:, k], n)
    return out / np.linalg.norm(out, axis=1, keepdims=True).clip(1e-12)


def raster(uv, tri, size):
    """For each pixel: which triangle covers it, and where in it."""
    w, h = size if isinstance(size, tuple) else (size, size)
    who = np.full((h, w), -1, int); bary = np.zeros((h, w, 3))
    t = uv[tri] * [w, h] - .5
    lo, hi = np.floor(t.min(1)).astype(int).clip(0), np.ceil(t.max(1)).astype(int) + 1
    a, b, c = t[:, 0], t[:, 1], t[:, 2]
    area = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0])
    for i in np.nonzero(np.abs(area) > 1e-9)[0]:
        x0, y0, x1, y1 = lo[i, 0], lo[i, 1], min(hi[i, 0], w), min(hi[i, 1], h)
        if x1 <= x0 or y1 <= y0:
            continue
        x, y = np.meshgrid(np.arange(x0, x1), np.arange(y0, y1)); k = 1 / area[i]
        v = ((x - a[i, 0]) * (c[i, 1] - a[i, 1]) - (y - a[i, 1]) * (c[i, 0] - a[i, 0])) * k
        u = ((b[i, 0] - a[i, 0]) * (y - a[i, 1]) - (b[i, 1] - a[i, 1]) * (x - a[i, 0])) * k
        z = 1 - v - u; on = (v >= -1e-4) & (u >= -1e-4) & (z >= -1e-4)
        who[y[on], x[on]] = i; bary[y[on], x[on]] = np.stack([z[on], v[on], u[on]], 1)
    return who, bary


def spread(img, on, times=8):
    """Bleeds the edge of every island outwards, so no seam shows when it is made small."""
    img, on = img.copy(), on.copy()
    for _ in range(times):
        s, n = np.zeros_like(img), np.zeros(on.shape)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            m = np.roll(on, (dy, dx), (0, 1)); s += np.roll(img, (dy, dx), (0, 1)) * m[..., None]; n += m
        new = ~on & (n > 0); img[new] = s[new] / n[new][:, None]; on |= new
    return img


def specks(q, size, seed=0):
    """A random number for every little cube of space, so dots are the same size wherever the picture is stretched."""
    c = np.floor(q / size).astype(np.int64); h = (c[..., 0] * 73856093) ^ (c[..., 1] * 19349663) ^ (c[..., 2] * 83492791) ^ (seed * 2654435761)
    h = (h ^ (h >> 13)) * 1274126177 & 0x7fffffff; return ((h ^ (h >> 16)) & 0xffff) / 65535.


def sample(img, uv):
    """Bilinear, uv with y down, 0..1."""
    h, w = img.shape[:2]; x, y = uv[..., 0] * w - .5, uv[..., 1] * h - .5
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int); fx, fy = (x - x0)[..., None], (y - y0)[..., None]
    g = lambda a, b: img[b.clip(0, h - 1), a.clip(0, w - 1)]
    return (g(x0, y0) * (1 - fx) + g(x0 + 1, y0) * fx) * (1 - fy) + (g(x0, y0 + 1) * (1 - fx) + g(x0 + 1, y0 + 1) * fx) * fy


def blur(a, r):
    """Gaussian, by three boxes."""
    if r < .5:
        return a
    k = max(1, int(round(r * 1.0))); out = a
    for _ in range(3):
        for ax in (0, 1):
            pad = [(0, 0)] * a.ndim; pad[ax] = (k + 1, k); c = np.cumsum(np.pad(out, pad, mode='edge'), ax)
            hi = np.take(c, np.arange(2 * k + 1, c.shape[ax]), ax); lo = np.take(c, np.arange(0, c.shape[ax] - 2 * k - 1), ax); out = (hi - lo) / (2 * k + 1)
    return out


def bend(height, mm_per_px=None, scale=1.):
    """Slope of a height picture, in height units a pixel."""
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * .5; dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * .5
    return dx * scale, dy * scale


def picture(path):
    import PIL.Image as I
    return np.asarray(I.open(path).convert('RGB'), 'f4') / 255


def linear(a):
    return np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)


def stored(a):
    a = a.clip(0, 1); return np.where(a <= .0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - .055)


def keep(a, path, q=86, size=None):
    import PIL.Image as I
    im = I.fromarray((a.clip(0, 1) * 255 + .5).astype('u1'))
    if size:
        im = im.resize(size, I.LANCZOS)
    im.save(path, quality=q, method=6, exact=False)


# --- the head ----------------------------------------------------------------

def feature_masks(p, J):
    """Soft masks over a face at rest. `p` in metres, y up, z forward, before it is posed."""
    eye = (J['eye.L____head'] + J['eye.R____head']) * .05; q = p - eye; x, y, z = np.abs(q[:, 0]), q[:, 1], q[:, 2]
    ex = abs(J['eye.L____head'][0]) * .1; g = lambda dx, dy, sx, sy: np.exp(-((dx / sx) ** 2 + (dy / sy) ** 2))
    front = smooth(-.045, -.005, z)
    return dict(x=x, y=y, z=z, front=front,
                nose=g(x, y + .036, .014, .020) * front, tip=g(x, y + .046, .011, .010) * front, cheek=g(x - .042, y + .038, .020, .020) * front,
                under=g(x - ex, y + .016, .017, .0065) * front, lid=g(x - ex, y - .010, .020, .0075) * front, socket=g(x - ex * .62, y + .002, .010, .012) * front,
                chin=g(x, y + .100, .018, .014) * front, brow=g(x, y - .045, .045, .018) * front, ear=smooth(.066, .074, x) * smooth(.050, .035, np.abs(y + .02)))


def rays(points, normals, tree, count=48, reach=.25, off=.0012, seed=1):
    """How much of the sky each point sees past everything in `tree`."""
    r = np.random.RandomState(seed); d = r.normal(size=(count, 3)); d /= np.linalg.norm(d, axis=1, keepdims=True); out = np.zeros(len(points))
    for i, (p, n) in enumerate(zip(points, normals)):
        k = d + n * 1.02; k /= np.linalg.norm(k, axis=1, keepdims=True); o = Vector(p + n * off); hit = 0.
        for v in k:
            h = tree.ray_cast(o, Vector(v), reach)
            if h[0] is not None:
                hit += 1 - (h[3] / reach) ** .7
        out[i] = 1 - hit / count
    return out


def tree_of(*meshes):
    from mathutils.bvhtree import BVHTree
    v, t = [], []
    for p, tri in meshes:
        t += (np.asarray(tri) + len(v)).tolist(); v += p.tolist()
    return BVHTree.FromPolygons(v, t)


def slopes_to_normal(hu, hv, who, uv, tri, p, n, bary, size):
    """A height picture as the normal map the game's shader expects: it scales both axes of the picture by the longer one."""
    gu, gv, on = grads(who, uv, tri, p, n, bary, size); s = 1 / np.maximum(np.linalg.norm(gu, axis=-1), np.linalg.norm(gv, axis=-1)).clip(1e-9)
    out = np.zeros((*who.shape, 3)); out[..., 0] = -hu / s; out[..., 1] = -hv / s; out[..., 2] = 1
    out[~on] = (0, 0, 1); return out / np.linalg.norm(out, axis=-1, keepdims=True)


def relief(high, low, size, slope=None):
    """What the full surface does that the light one cannot, as the game's normal map. Both share one picture layout.

    `slope` adds a height picture's slopes on top.
    """
    wh, bh = raster(high.uv, high.tri, size); wl, bl = raster(low.uv, low.tri, size); on = (wh >= 0) & (wl >= 0)
    N = (high.n[high.tri[wh.clip(0)]] * bh[..., None]).sum(-2)
    if slope is not None:
        gu, gv, _ = grads(wh, high.uv, high.tri, high.p, high.n, bh, size); N = N / np.linalg.norm(N, axis=-1, keepdims=True).clip(1e-9) - gu * slope[0][..., None] - gv * slope[1][..., None]
    N = N / np.linalg.norm(N, axis=-1, keepdims=True).clip(1e-9); T, B, _ = grads(wl, low.uv, low.tri, low.p, low.n, bl, size)
    s = 1 / np.maximum(np.linalg.norm(T, axis=-1), np.linalg.norm(B, axis=-1)).clip(1e-9); L = (low.n[low.tri[wl.clip(0)]] * bl[..., None]).sum(-2); L /= np.linalg.norm(L, axis=-1, keepdims=True).clip(1e-9)
    m = np.stack([T * s[..., None], B * s[..., None], L], -1); m[~on] = np.eye(3); N[~on] = (0, 0, 1)
    det = np.abs(np.linalg.det(m)); m[det < 1e-3] = np.eye(3); N[det < 1e-3] = (0, 0, 1)
    out = np.linalg.solve(m, N[..., None])[..., 0]; out[..., 2] = out[..., 2].clip(.05); return out / np.linalg.norm(out, axis=-1, keepdims=True), on


def grads(who, uv, tri, p, n, bary, size):
    """The two directions the picture grows in, across the surface, per pixel: gradients of u and v, one over metres."""
    w, h = size if isinstance(size, tuple) else (size, size)
    a, b, c = p[tri[:, 0]], p[tri[:, 1]], p[tri[:, 2]]; q0, q1 = b - a, c - a; st0, st1 = uv[tri[:, 1]] - uv[tri[:, 0]], uv[tri[:, 2]] - uv[tri[:, 0]]
    face = np.cross(q0, q1); on = who >= 0; k = who.clip(0)
    N = (n[tri[k]] * bary[..., None]).sum(-2); N /= np.linalg.norm(N, axis=-1, keepdims=True).clip(1e-9)
    q1p, q0p = np.cross(q1[k], N), np.cross(N, q0[k]); det = (face[k] * N).sum(-1)[..., None]; det = np.where(np.abs(det) < 1e-14, 1e-14, det)
    T = (q1p * st0[k][..., :1] + q0p * st1[k][..., :1]) / det; B = (q1p * st0[k][..., 1:] + q0p * st1[k][..., 1:]) / det
    return T, B, on


def tuck(v, f, t, uv):
    """The lining of the mouth is wider than the face is deep and shows through beside the nose. Made to fit inside."""
    lining = [i for i, a in enumerate(t) if uv[a, 1].max() < .135 and uv[a, 0].min() > .75 and uv[a, 0].max() < .93]; inner = np.unique(np.concatenate([f[i] for i in lining]))
    q = v[inner]; front = q[:, 2].max(); v = v.copy()
    drop = {i for i in lining if v[f[i], 2].min() < front - .16}                      # past the lips there is a bag of our own
    bags = [i for i, a in enumerate(t) if uv[a, 0].max() < .16 and .52 < uv[a, 1].min() and uv[a, 1].max() < .66]; outside = set(np.concatenate([f[i] for i in set(range(len(f))) - set(bags)]).tolist())
    bag = np.unique(np.concatenate([f[i] for i in bags]))
    for side in (1, -1):                                          # and the inside of each nostril, to a dimple
        b = np.array([i for i in bag if v[i, 0] * side > 0]); rim = np.array([i for i in b if i in outside]); deep = np.array([i for i in b if i not in outside]); c = v[rim].mean(0)
        v[deep] = c + (v[deep] - c) * .22 + [0, .05, 0]
    return v, drop


def open_edge(p, tri):
    """Which vertices are where a surface ends, whatever its picture does there."""
    key = np.unique(np.round(p, 6), axis=0, return_inverse=True)[1].ravel(); t = key[tri]; e, n = np.unique(np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1), axis=0, return_counts=True); return np.isin(key, e[n == 1])


def head(spec, v, w, M):
    """The skin of the head, neck and whatever an open collar shows, with every face shape."""
    J = {**joints(v), 'ears': ears_of(v)}; race = max(spec['race'], key=spec['race'].get); f, t = faces_of(BASE); uv = BASE.uvs.reshape(-1, 2); body_f = [i for i, a in enumerate(f) if max(a) < CHEST]
    f, t = [f[i] for i in body_f], [t[i] for i in body_f]; v, drop = tuck(v, f, t, uv); posed = lambda q: skin(q, w, M) * .1; p = posed(v)
    cover = (share(w, *FACE, 'neck') > .5) | ((v[:, 1] > J['upperarm01.L____head'][1] - spec.get('open', .1) * 10) & (np.abs(v[:, 0]) < 1.1))
    pick = [i for i, a in enumerate(f) if i not in drop and all(cover[k] for k in a)]
    skin_n = vertex_normals(p, np.array(fan(f))); f, t = [f[i] for i in pick], [t[i] for i in pick]; cuv, ok = head_uv(uv, t); spec['faces'] = {body_f[i] for i, k in zip(pick, ok) if k}; f, t, cuv = ([a for a, k in zip(q, ok) if k] for q in (f, t, cuv))
    fine = Finer(f, len(v)); old = fine.corners([uv[q] for q in t]); cuv = fine.corners(cuv); deltas = {k: fine(posed(v + d) - p) for k, d in shape_deltas(v, race).items()}
    P, rest, ww = fine(p), fine(v * .1), to_rig(fine(w).clip(0)); ff = fine.faces
    corner = np.concatenate([np.c_[a, b] for a, b in zip(cuv, old)]); src, both, tri = split(ff, np.split(corner, np.cumsum([len(q) for q in cuv])[:-1]))
    nrm = vertex_normals(P, np.array(fan(ff)))[src]; rim = open_edge(P[src], tri) & (P[src, 1] < P[:, 1].mean()); nrm[rim] = unit_rows(fine(skin_n))[src][rim]      # the skin goes on below it, in another piece
    part = Part('head', P[src], nrm, both[:, :2], tri, ww[src], {k: d[src] for k, d in deltas.items()}, src=src)
    part.rest, part.ouv, part.J = rest[src], both[:, 2:], J
    row, slid = np.maximum(lid_depth('L'), lid_depth('R')), np.maximum(*(np.linalg.norm(deltas['blink' + x], axis=1) for x in 'LR')); part.grid, part.under = lid_grid(f, fine, tri, row, slid[:len(v)], P + deltas['blinkL'] + deltas['blinkR'])
    part.lashes = np.concatenate([np.concatenate([a + (b - a) * np.linspace(0, 1, 6)[:, None] for a, b in zip(q, np.roll(q, -1, 0)) if np.linalg.norm(b - a) < .02]) for x in 'LR' for q in [v[np.array([i for i in lid_edge(x) if deltas['blink' + x][i, 1] < -.0015])] * .1]])
    inner, outer = fine.least(row), fine.most(row); part.extra = np.c_[smooth(.0004, .0026, slid), (inner == 0) & (outer == 0) & (slid > .0010), inner >= 2, np.zeros(len(P))][src].astype(float)
    return part


def paint_head(spec, part, low, tree, over_=None, size=1024):
    """Colour and relief: the data's photograph, and over it everything a photograph this small has lost."""
    who, bary = raster(part.uv, part.tri, size); on = who >= 0; k = part.tri[who.clip(0)]
    mix = lambda a: (a[k] * bary[..., None]).sum(-2) if a.ndim > 1 else (a[k] * bary).sum(-1)
    where = mix(part.ouv); base = picture(DATA + 'textures/skin_' + spec['skin'] + '.jpg'); guv = np.stack([where[..., 0], 1 - where[..., 1]], -1)
    col = linear(sample(base, guv)); m = {n: mix(a) for n, a in feature_masks(part.rest, part.J).items()}
    q = mix(part.rest); flat = q.reshape(-1, 3); r = np.random.RandomState(spec.get('seed', 1)); inside = (guv[..., 0] < .16) | ((guv[..., 1] > .85) & (guv[..., 0] > .74))
    def cloud(f, seed):
        return noise(flat, f, seed).reshape(q.shape[:2])
    ref = np.median(col[m['cheek'] > .4], 0); aim = np.array(spec.get('complexion', (.47, .285, .205))); col = col * (aim / ref) ** .9
    # Colour: what the photograph has of pores and spots made stronger, then blood, bone and beard, each its own hue.
    near = blur(col, 6); col = (near + (col - near) * (1 + .9 * smooth(0, .3, m['front']))[..., None]).clip(.004, 1)
    mottle = .35 * cloud(420, 3) + .4 * cloud(170, 4) + .35 * cloud(60, 5)
    bone_ = m['brow'] * smooth(.018, .034, m['y']); low_ = smooth(-.055, -.085, m['y']) * m['front'] * spec.get('beard', 0.)
    col = col * (1 + bone_[..., None] * [.02, .015, -.07]) * (1 - low_[..., None] * [.13, .06, .0]) * (1 + mottle[..., None] * [.035, .075, .080])
    spots = blur((specks(q, .0021, 9) > 1 - .0035 * spec.get('spots', 1.)).astype('f4')[..., None], 1.1)[..., 0] * smooth(0, .3, m['front']); col = col * (1 - spots[..., None] * [.22, .32, .40])
    if spec.get('freckles'):
        f = (blur((specks(q, .0024, 21) > .72).astype('f4')[..., None], 1.6)[..., 0] * .8 + blur((specks(q, .0015, 22) > .74).astype('f4')[..., None], 1.)[..., 0] * .6) * np.exp(-((m['y'] + .030) / .030) ** 2) * smooth(.075, .045, np.abs(m['x'])) * (.6 + .4 * cloud(90, 23)) * spec['freckles'] * m['front']; col = col * (1 - f.clip(0, 1)[..., None] * [.28, .42, .50])
    red = (.42 * m['cheek'] * (1 + .5 * cloud(240, 8)) + .50 * m['nose'] + .28 * m['tip'] + .20 * m['chin'] + .5 * m['ear']) * spec.get('flush', 1.)
    col = col * np.stack([1 + .10 * red, 1 - .30 * red, 1 - .34 * red], -1)
    tired = spec.get('tired', .4) * (m['under'] + .6 * m['socket']) + .16 * m['lid']
    col = col * (1 - tired[..., None] * np.array([.22, .30, .24]))
    beard, tache, scalp = (mix(a) for a in hair_masks(part.rest, part.J, spec.get('hairline', 0.)))
    crown = np.zeros(scalp.shape)
    if isinstance(spec.get('hairline'), tuple):                   # the photograph is of a shaved head: a bald one has skin there, and shines
        crown = (mix(hair_masks(part.rest, part.J, -.012)[2]) - scalp).clip(0, 1); col = col + (aim * [1.02, .98, .96] * (1 + mottle[..., None] * [.05, .09, .10]) - col) * (crown * .94)[..., None]
    hair = np.array(spec['hair_rgb'])
    if spec.get('beard', 0):
        dots = blur((specks(q, .00050, 3) > .66).astype('f4')[..., None], .5)[..., 0] * 2.6; patch = smooth(-1.1, .3, cloud(200, 6))
        a = (np.maximum(beard, tache * .9) * spec['beard'] * (.58 + .42 * dots.clip(0, 1)) * (.88 + .12 * patch)).clip(0, .9)
        col = col * (1 - a[..., None]) + (np.array(spec.get('beard_rgb', hair)) * .8 + .012) * a[..., None]
    if spec.get('scalp', 0):
        scalp = (scalp + 1.5 * scalp * (1 - scalp) * (.30 * cloud(420, 14) + .15 * cloud(120, 15))).clip(0, 1)
        dots = blur((specks(q, .0007, 5) > .6).astype('f4')[..., None], .5)[..., 0] * 2.
        a = (scalp * spec['scalp'] * (.12 + .88 * smooth(.30, 1., scalp)) * (spec.get('scalp_even', .84) + (1 - spec.get('scalp_even', .84)) * dots.clip(0, 1)) * (1 + .35 * smooth(.9, 1, scalp))).clip(0, .985); col = col * (1 - a[..., None]) + (hair * .75 + .008) * a[..., None]
    # What the lids fold away is painted as it is when they are shut, or a blink shows the shade of its own crease.
    shut = part.shapes['blinkL'] + part.shapes['blinkR']; far = np.linalg.norm(shut, axis=1); up = shut[:, 1] < 0; sky = rays(part.p, part.n, tree); idx = np.nonzero((far > .0006) & up)[0]; closed = part.p + shut
    sky[idx] += (rays(closed[idx], vertex_normals(closed, part.tri)[idx], tree_of((closed, part.tri))) - sky[idx]) * smooth(.0006, .0025, far[idx]) * .85; ao = mix(sky).clip(0, 1); part.ao = ao
    lids_ = mix(np.where(up, smooth(.0008, .0030, far), 0.)); tone = aim * [1.0, .88, .84] * (1 + .10 * mottle[..., None]); col = col + (tone - col) * (lids_ * .88)[..., None]
    col = col * np.stack([ao ** .55, ao ** .85, ao ** .9], -1)
    from mathutils.kdtree import KDTree
    near_ = KDTree(len(part.lashes)); [near_.insert(z, i) for i, z in enumerate(part.lashes.tolist())]; near_.balance(); root = np.zeros(len(flat)); by = np.flatnonzero((np.abs(m['x']).ravel() < .055) & (np.abs(m['y']).ravel() < .020) & (m['front'].ravel() > .2)); root[by] = smooth(.0019, .0004, np.array([near_.find(z)[2] for z in flat[by].tolist()])); col = col * (1 - spec.get('lash', .7) * .75 * root.reshape(q.shape[:2])[..., None] * [.80, .88, .90])      # where the lashes stand it is dark
    if over_ is not None:                                         # where hair hangs over skin
        bare = np.flatnonzero(hair_masks(part.rest, part.J, spec.get('hairline', 0.))[2] < .5); shade = np.ones(len(part.p)); shade[bare] = rays(part.p[bare], part.n[bare], over_, 32, .05); col = col * (1 - (1 - mix(shade))[..., None] * [.42, .56, .60])
    col[inside] = col[inside] * np.array([.42, .20, .20])
    # Relief: what the photograph shows dark is a pore or a crease, then finer pores of our own.
    big = sample(base, guv).mean(-1); big = big + (np.median(big[m['cheek'] > .4]) - big) * crown * .9; fine = big - blur(big[..., None], 5)[..., 0]
    rough_skin = spec.get('rough', 1.); hold = 1 - .85 * np.exp(-((m['x'] / .030) ** 2 + ((m['y'] + .070) / .010) ** 2)) * m['front']
    pores = blur(r.normal(size=(size, size))[..., None], .8)[..., 0]
    height = fine * .0034 * rough_skin * hold + pores * .000085 * (.6 + m['nose'] + .8 * m['cheek'] + .4 * m['chin'] + .3 * m['brow'])
    height += wrinkles(spec, m, cloud) * smooth(0, .3, m['front'])
    height *= 1 - .8 * lids_; hu, hv = bend(height); nm, _ = relief(part, low, size, (hu * size, hv * size)); nm = nm * np.stack([1 - .75 * lids_, 1 - .75 * lids_, 1 + 0 * lids_], -1)
    lips = np.exp(-((m['x'] / .026) ** 2 + ((m['y'] + .072) / .0085) ** 4)) * m['front']
    rough = .58 + .07 * m['cheek'] - .19 * m['nose'] - .10 * m['tip'] - .17 * bone_ - .06 * m['chin'] - .24 * lips + .10 * beard + .32 * scalp + .06 * mottle; rough = (rough * spec.get('dry', 1.)).clip(.28, .9); rough += .42 * np.exp(-(((m['x'] - .027) / .009) ** 2 + ((m['y'] + .072) / .007) ** 2)) * m['front']; rough = rough.clip(.28, .92); rough[inside] = .85      # wet, but no light gets in there
    out = np.stack([nm[..., 0] * .5 + .5, nm[..., 1] * .5 + .5, rough], -1)
    return spread(stored(col), on), spread(out, on)


def ears_of(v):
    """What the data itself moves when it turns the ears out, and the skin just round them."""
    ear = [i[np.linalg.norm(d, axis=1) > .22 * np.linalg.norm(d, axis=1).max()] for i, d in (target(f'ears/{s}-ear-wing-incr') for s in 'lr')]; ear = np.concatenate(ear); ear = ear[ear < CHEST]; rest = np.setdiff1d(np.arange(CHEST), ear); lo, hi = v[ear].min(0) - .4, v[ear].max(0) + .4
    return v[ear] * .1, v[rest[((v[rest] > lo) & (v[rest] < hi)).all(1)]] * .1


def ear_mask(p, J):
    from mathutils.kdtree import KDTree
    out = np.zeros(len(p)); trees = []
    for pts in J['ears']:
        k = KDTree(len(pts)); [k.insert(q, i) for i, q in enumerate(pts.tolist())]; k.balance(); trees.append(k)
    lo, hi = J['ears'][0].min(0) - .02, J['ears'][0].max(0) + .02
    for i in np.nonzero(((p > lo) & (p < hi)).all(1))[0]:
        a, b = (k.find(p[i])[2] for k in trees); out[i] = smooth(-.0015, .0010, np.float64(b - a))
    return out


def hair_masks(p, J, line=0.):
    """Where a beard, a moustache and a scalp go on the head at rest. `line` lifts the hairline, in metres; of two numbers the second is how far over the eyes the crown is bare."""
    line, bare = line if isinstance(line, tuple) else (line, None)
    eye = (J['eye.L____head'] + J['eye.R____head']) * .05
    q = p - eye; x, y, z = np.abs(q[:, 0]), q[:, 1], q[:, 2]
    head = p[:, 1] > J['neck01____head'][1] * .1 + .01
    mouth = np.sqrt((x / .034) ** 2 + ((y + .072) / .0125) ** 2)
    jaw = smooth(-.040, -.074, y) * smooth(-.150, -.112, y) * smooth(-.104, -.070, z)
    side = smooth(.046, .062, x) * smooth(.012, -.010, y) * smooth(-.092, -.076, z) * smooth(-.044, -.066, z)
    beard = np.maximum(jaw * np.maximum(smooth(.020, .044, x), smooth(-.074, -.086, y)), side) * smooth(1.0, 1.3, mouth) * head
    tache = smooth(-.044, -.052, y) * smooth(-.067, -.060, y) * smooth(.042, .028, x) * smooth(1.0, 1.15, mouth) * (z > -.01) * head
    # Hairline: up the temple, over the forehead, behind the ear and down to the nape.
    edge = np.interp(z, [-.17, -.10, -.084, -.068, -.056, -.043, -.018, .02], [-.095, -.055, -.040, -.030, -.002, .034, .058, .064]) + np.where(z > -.03, .010 * smooth(.045, .0, x), 0) + line * smooth(-.07, -.02, z)
    scalp = smooth(-.007, .013, y - edge) * head * (1 - ear_mask(p, J))
    if bare is not None:
        scalp = scalp * smooth(.012, -.010, y - bare - .10 * (x - .050).clip(-.03, .03) + .30 * (z + .115).clip(None, 0))
    return np.clip(beard, 0, 1), np.clip(tache, 0, 1), np.clip(scalp, 0, 1)


def wrinkles(spec, m, cloud):
    """Lines a face gets from being used: across the forehead, at the eyes, beside the mouth."""
    old = spec.get('lines', .4); x, y = m['x'], m['y']; h = np.zeros_like(x); wob = .0016 * cloud(38, 11)
    groove = lambda d, w: -np.exp(-(d / w) ** 2)
    for i, at in enumerate((.036, .045, .0545, .063)):
        h += groove(y - at - .004 * np.cos(x / .018) * .6 + wob + .0006 * cloud(90, i), .0011) * .00022 * smooth(.046, .02, x) * (.6 + .4 * cloud(30, 20 + i))
    for i, a in enumerate((-.35, .02, .38)):                      # crow's feet
        dx, dy = x - .050, y + .001; h += groove(dy - a * dx + wob * .5, .0008) * .00024 * smooth(.0, .006, dx) * smooth(.022, .008, dx)
    h += groove(x - .0052 + wob * .4, .0011) * .00020 * smooth(.012, .018, y) * smooth(.036, .026, y)       # between the brows
    fold = .018 + (-(y + .044)).clip(0) * .55; h += groove(x - fold + wob * .5, .0022) * .00042 * smooth(-.040, -.050, y) * smooth(-.080, -.066, y)   # nose to mouth
    return h * old


# --- eyes, mouth, lashes -----------------------------------------------------

EYE, SCLERA = .190, 1.418 - 1.2687  # decimetres: a ball wide enough to fill the corners, and how far its front is before the data's own joint
IRIS = math.asin(.0605 / EYE)
CAP = math.radians(76)
BAG = 2                             # rows in from the edge of a lid: what is further in is behind the eye, where nobody sees it
LID = 2                             # rows out from it that stay as the data has them, whether they move or not
DOUBLE = -4, 0                      # rows that are twice as fine along the lid
LID_EDGE = 6785, 6784                # two neighbours on the edge of the left upper lid, in the data's body


def lids(v, J, s):
    """Heights of the upper and lower lid over the middle of the eye: the widest gap in the face there."""
    c = J[f'eye.{s}____head']; q = v[:CHEST]; y = np.sort(q[(np.abs(q[:, 0] - c[0]) < .035) & (np.abs(q[:, 1] - c[1]) < .16) & (q[:, 2] > c[2] + .13)][:, 1]); k = np.argmax(np.diff(y)); return y[k + 1], y[k]


def eye_at(v, J, s):
    """The middle of the ball the lids were made round. At rest the upper lid covers the top of the iris."""
    c = J[f'eye.{s}____head']; up, low = lids(v, J, s); return np.array([c[0], (up + low) / 2 + .010, c[2] + SCLERA - EYE])


def lid_edge(s):
    """The edge of an eye's opening, from which the lashes grow: a ring of points in the data's body, both lids."""
    f, _ = faces_of(BASE); at, q = {}, BASE.positions.reshape(-1, 3)
    for i, a in enumerate(f):
        for k in a:
            at.setdefault(k, []).append(i)
    ring = list(LID_EDGE if s == 'L' else (int(np.linalg.norm(q - q[k] * [-1, 1, 1], axis=1).argmin()) for k in LID_EDGE))
    while ring[-1] != ring[0]:                                    # straight across at every crossing of four
        a, b = ring[-2:]; past = [set(f[i]) for i in at[b] if a not in f[i]]; assert len(past) == 2, ring
        ring += past[0] & past[1] - {b}
    return ring[:-1]


def lid_depth(s):
    """How many rows each point of the data's body is from the edge of the eye's opening: into the head above nought, out over the face below."""
    f, _ = faces_of(BASE); near, ring = {}, lid_edge(s); n = len(BASE.positions) // 3; out = np.zeros(n, int)
    for a in f:
        for k in a:
            near.setdefault(k, set()).update(a)
    # The bag is closed, the face goes on: of the two sides of the ring, the inside is the one that comes to an end first.
    first = {k for r in ring for k in near[r]} - set(ring); sides = []
    while first:
        side, edge = set(), {first.pop()}
        while edge:
            side |= edge; edge = {b for a in edge for b in near[a]} - side - set(ring)
        first -= side; sides.append(side)
    inside = min(sides, key=len)
    for way in (1, -1):
        row, seen, d = set(ring), set(ring), 0
        while row and abs(d) < 14:
            row = {b for a in row for b in near[a] if (b in inside) == (way > 0)} - seen; seen |= row; d += way
            for k in row:
                out[k] = d
    out[[k for k in range(n) if out[k] == 0 and k not in ring]] = -99; return out


def lid_grid(f, fine, tri, row, slid, closed):
    """The lids as a net: the data's own rows, instead of whatever is left when a face is thinned. Its triangles, among the points of the fine skin, and which of that skin's they stand for."""
    n = fine.n; start = np.cumsum([0] + [len(q) for q in f]); edge = {tuple(e): i for i, e in enumerate(np.sort(fine.ev, 1))}
    keep = [(row[q] >= -8).all() and (row[q] <= BAG).all() and ((row[q] >= -LID).all() or (slid[q] > .0002).any()) for q in f]; gone = [(row[q] > BAG).any() for q in f]
    out, under, rest = [], np.zeros(len(tri), bool), np.zeros(fine.ne, int)
    for k, q in enumerate(f):                                     # who is on the other side of each edge
        if not keep[k] and not gone[k]:
            for a, b in zip(q, q[1:] + q[:1]):
                rest[edge[min(a, b), max(a, b)]] += 1
    for k, q in enumerate(f):
        if not keep[k] and not gone[k]:
            continue
        at = start[k]; under[2 * at:2 * (at + len(q))] = True
        if gone[k]:
            continue
        c = [tri[2 * (at + i)][0] for i in range(len(q))]; m = [tri[2 * (at + i)][1] for i in range(len(q))]; mid = tri[2 * at][2]; has = []
        for a, b in zip(q, q[1:] + q[:1]):
            has.append(rest[edge[min(a, b), max(a, b)]] > 0 or (row[a] == row[b] and DOUBLE[0] <= row[a] <= DOUBLE[1]))
        poly = [x for i in range(len(q)) for x in ([c[i], m[i]] if has[i] else [c[i]])]
        if not any(has) and len(q) == 4:
            p = [closed[a] for a in q]; flip = np.linalg.norm(p[0] - p[2]) > np.linalg.norm(p[1] - p[3]); out += [(c[1], c[2], c[3]), (c[1], c[3], c[0])] if flip else [(c[0], c[1], c[2]), (c[0], c[2], c[3])]
        elif len(q) == 4 and has in ([True, False, True, False], [False, True, False, True]):
            z = 0 if has[0] else 1; a0, a1, a2, a3 = (c[(z + i) % 4] for i in range(4)); m0, m2 = m[z], m[(z + 2) % 4]; out += [(a0, m0, m2), (a0, m2, a3), (m0, a1, a2), (m0, a2, m2)]
        else:
            out += [(mid, poly[i], poly[(i + 1) % len(poly)]) for i in range(len(poly))]
    return np.array(out), under


def eyes(v, w, M, spec):
    J = joints(v); n, m = 20, 11; parts = []
    for s in 'LR':
        c = eye_at(v, J, s); ps, uv = [], []
        for j in range(m + 1):
            a = CAP * (j / m) ** 1.3
            for i in range(n + 1):
                b = 2 * math.pi * i / n; k = EYE * (1 + .070 * max(0, 1 - (a / IRIS) ** 2) ** .9)
                ps.append(c + k * np.array([math.sin(a) * math.cos(b), math.sin(a) * math.sin(b), math.cos(a)])); uv.append((.5 + .5 * a / CAP * math.cos(b), .5 - .5 * a / CAP * math.sin(b)))
        t = [(j * (n + 1) + i, (j + 1) * (n + 1) + i, (j + 1) * (n + 1) + i + 1) for j in range(m) for i in range(n)] + [(j * (n + 1) + i, (j + 1) * (n + 1) + i + 1, j * (n + 1) + i + 1) for j in range(1, m) for i in range(n)]
        ps = np.array(ps); H = M[NAMES.index('head')]; q = (np.c_[ps, np.ones(len(ps))] @ H.T)[:, :3] * .1; ww = np.zeros((len(ps), len(RIG))); ww[:, BONE['eye' + s]] = 1
        parts.append(Part('eyes', q, unit_rows(ps - c), np.array(uv), np.array(t), ww))
    return parts[0].join(parts[1])


def unit_rows(a):
    return a / np.linalg.norm(a, axis=1, keepdims=True).clip(1e-9)


def eye_picture(colour, size=256):
    """The data's painted eye, laid out by angle from the pupil to suit `eyes`."""
    im = picture_rgba(DATA + 'textures/eyes_' + colour + '.png')
    y, x = np.meshgrid((np.arange(size) + .5) / size * 2 - 1, (np.arange(size) + .5) / size * 2 - 1, indexing='ij'); r = np.hypot(x, y); a = r * CAP
    # In the painting the pupil is at (.2935, .7015), the iris .113 wide and the white .27.
    k = np.interp(a, [0, IRIS, IRIS * 1.35, CAP, 9], [0, .113, .150, .26, .268]); d = k / r.clip(1e-6)
    c = linear(sample(im[..., :3], np.stack([.2935 + x * d, .7015 + y * d], -1)))
    f = a / IRIS; pupil = smooth(.36, .32, f); white = smooth(.94, 1.06, f)
    iris = c * (.62 + .5 * smooth(.95, .4, f))[..., None]; iris *= (1 - .80 * np.exp(-((f - .98) / .10) ** 2))[..., None]      # the dark ring round it
    iris = iris * (1 - pupil[..., None]) + .002 * pupil[..., None]
    ball = c ** .8 * [.80, .74, .70] * (1 - .35 * smooth(1.6, 3.4, f))[..., None] * np.stack([np.ones_like(f), 1 - .14 * smooth(1.5, 3, f), 1 - .16 * smooth(1.5, 3, f)], -1)
    return stored(iris * (1 - white[..., None]) + ball * white[..., None])


def picture_rgba(path):
    import PIL.Image as I
    return np.asarray(I.open(path).convert('RGBA'), 'f4') / 255


def proxy(name, v, w, M, shapes=None):
    """A ready-made piece worn on the body, with what the face shapes do to it."""
    k = Pack('proxies/' + name + '.pack'); f, t = faces_of(k); gw = weights(k); at = lambda q: skin(fit(k, q), gw, M) * .1
    p = at(v); uv = k.uvs.reshape(-1, 2); src, puv, tri = split(f, [np.stack([uv[q][:, 0], 1 - uv[q][:, 1]], 1) for q in t])
    d = {} if shapes is None else {n: (at(v + s) - p)[src] for n, s in shapes.items()}
    return Part(name, p[src], vertex_normals(p, np.array(fan(f)))[src], puv, tri, to_rig(gw)[src], d, src=src)


def teeth(v, w, M):
    """Teeth one by one, gums and tongue, coloured by the vertex. The lower half and the tongue go with the jaw."""
    k = Pack('proxies/teeth_teeth_base.pack'); f, _ = faces_of(k); q = fit(k, v) * .1; par = np.arange(len(q)); H = M[NAMES.index('head')]
    def root(i):
        while par[i] != i:
            par[i] = par[par[i]]; i = par[i]
        return i
    for a in f:
        for i in a[1:]:
            par[root(i)] = root(a[0])
    rt = np.array([root(i) for i in range(len(q))]); boxes = [(q[rt == i].min(0), q[rt == i].max(0)) for i in np.unique(rt) if (rt == i).sum() < 200]
    bite = q[:, 1].mean() - .0027; front = q[:, 2].max(); parts = []; r = np.random.RandomState(1)
    for upper in (True, False):
        row = sorted((b for b in boxes if ((b[0][1] + b[1][1]) / 2 > bite + (front - .0049 - b[1][2]) * .18) == upper), key=lambda b: b[0][0] + b[1][0]); mid = np.array([(a + b) / 2 for a, b in row]); tan = unit_rows(np.gradient(mid, axis=0) * [1, 0, 1]); out = np.stack([-tan[:, 2], 0 * tan[:, 0], tan[:, 0]], 1); up = 1. if upper else -1.; n = len(row)
        for i, (lo, hi) in enumerate(row):
            far = np.float64(abs(i - (n - 1) / 2)); step = np.linalg.norm(mid[min(i + 1, n - 1)] - mid[max(i - 1, 0)]) / (min(i + 1, n - 1) - max(i - 1, 0)); fang = 2 < far < 3; half = step * .56; tall = (hi[1] - lo[1]) * (.94 if far > 1 and far < 2 else 1.) * r.uniform(.98, 1.02); nu, nv = (7, 5) if far < 4 else (5, 4)
            a, b = np.meshgrid(np.linspace(-1, 1, nu), np.linspace(0, 1, nv)); a = np.sin(a * math.pi / 2 * .96) ; wide = .86 + .14 * smooth(0, .5, b); round_ = (.085 + .08 * fang + .03 * (1 < far < 2)) * np.abs(a) ** (1.6 if fang else 4.5) * smooth(.5, 1, b)
            depth = .0030 * np.sqrt(np.maximum(0, 1 - np.abs(a) ** 5)) - .0010 * smooth(.75, 1, b) + .0006 * np.sin(math.pi * b); tip = lo[1] if upper else hi[1]; y = tip + up * tall * (1 - b + round_)
            p = mid[i] * [1, 0, 1] + (a * wide * half)[..., None] * tan[i] + (depth + .0012)[..., None] * out[i]; p[..., 1] = y; p = p.reshape(-1, 3)
            t = np.array([z for j in range(nv - 1) for m in range(nu - 1) for z in ((j * nu + m, (j + 1) * nu + m, (j + 1) * nu + m + 1), (j * nu + m, (j + 1) * nu + m + 1, j * nu + m + 1))]); nr = vertex_normals(p, t)
            if (nr @ out[i]).sum() < 0:
                t, nr = t[:, ::-1], -nr
            a, b = a.ravel(), b.ravel(); c = np.array([.56, .50, .405]) * r.uniform(.95, 1.03) * (.93 if fang else 1.); shade = (1 - .42 * np.abs(a) ** 9) * (.26 + .74 * smooth(.10, .85, b)) * (1 - .74 * smooth(1.6, 6.2, far)); c = c * shade[:, None] * np.where((b > .86)[:, None], [.93, .97, 1.02], 1.)
            parts.append((upper, p, nr, t, c))
        s = np.linspace(0, n - 1, 3 * n - 2); at = lambda z: np.stack([np.interp(s, np.arange(n), z[:, j]) for j in range(3)], 1); m, o = at(mid), unit_rows(at(out)); neck = np.interp(s, np.arange(n), [(b[1] if upper else a[1]) for a, b in row]); scallop = np.where(np.abs(s - np.round(s)) < .1, 1., -.6)
        rows = [(-.0016 + .0012 * scallop, .0030), (.0004 + .0008 * scallop, .0048), (.0042, .0050), (.0090, .0020)]; p = np.concatenate([np.stack([m[:, 0], neck + up * dy, m[:, 2]], 1) + o * dz for dy, dz in rows]); g = len(s)
        t = np.array([z for j in range(3) for i in range(g - 1) for z in ((j * g + i, (j + 1) * g + i, (j + 1) * g + i + 1), (j * g + i, (j + 1) * g + i + 1, j * g + i + 1))]); nr = vertex_normals(p, t)
        if (nr * np.tile(o, (4, 1))).sum() < 0:
            t, nr = t[:, ::-1], -nr
        parts.append((upper, p, nr, t, np.array([.40, .135, .125]) * np.repeat([.85, 1., .7, .35], g)[:, None] * (1 - .8 * smooth(1.6, 6.2, np.abs(np.tile(s, 4) - (n - 1) / 2)))[:, None]))
    k = Pack('proxies/tongue_tongue01.pack'); f, _ = faces_of(k); p = fit(k, v) * .1; t = np.array(fan(f)); parts.append((None, p, vertex_normals(p, t), t, np.array([.30, .085, .080]) * smooth(front - .040, front - .008, p[:, 2])[:, None] + .004)); done = []
    for upper, p, nr, t, c in parts:
        p = (np.c_[p * 10, np.ones(len(p))] @ H.T)[:, :3] * .1 + ([0, -.0030, -.0010] if upper else [0, -.0090, -.0030] if upper is None else [0, -.0072, -.0030]); p[:, 0] *= 1. if upper else .95
        ww = np.zeros((len(p), len(RIG))); ww[:, BONE['head' if upper else 'jaw']] = 1; done.append(Part('mouth', p, nr, np.zeros((len(p), 2)), t, ww, extra=c.clip(0, 1)))
    return done[0].join(*done[1:-1]), done[-1]


def cheeks(v, M, *faces):
    """The dark behind the teeth: a bag as wide as they are, its lower half hung from the jaw. `faces` are the skin at rest, and as it is when it smiles."""
    k = Pack('proxies/teeth_teeth_base.pack'); q = fit(k, v) * .1; lo, hi = q.min(0), q.max(0); mid = (lo + hi) / 2; n, m = 14, 8; ps = []
    for j in range(m + 1):
        e = math.pi * j / m
        for i in range(n):
            b = math.pi * i / (n - 1); ps.append([(hi[0] - .0030) * math.cos(b) * max(0., math.sin(e)) ** .6, mid[1] + (hi[1] - mid[1] + .004) * math.cos(e), hi[2] - .010 - (hi[2] - lo[2]) * max(0., math.sin(b)) ** .8 * max(0., math.sin(e)) ** .6])
    t = [(j * n + i, (j + 1) * n + i, (j + 1) * n + i + 1) for j in range(m) for i in range(n - 1)] + [(j * n + i, (j + 1) * n + i + 1, j * n + i + 1) for j in range(m) for i in range(n - 1)]
    ps, t = np.array(ps), np.array(t); nr = vertex_normals(ps, t); inward = (nr * (np.array([0, mid[1], hi[2] - .02]) - ps)).sum()
    if inward < 0:
        t, nr = t[:, ::-1], -nr
    k = smooth(mid[1] + .004, mid[1] - .004, ps[:, 1]); H = M[NAMES.index('head')]; ps = (np.c_[ps * 10, np.ones(len(ps))] @ H.T)[:, :3] * .1
    for i, q in enumerate(ps):                                    # never through the face, or the lips
        for deep, tree in zip((.0065, .0100, .0100, .0080), faces):
            at, m_, _, _ = tree.find_nearest(Vector(ps[i])); gap = (Vector(ps[i]) - at).dot(m_)
            if gap > -deep:
                ps[i] = ps[i] - np.array(m_) * (gap + deep)
    ww = np.zeros((len(ps), len(RIG))); ww[:, BONE['jaw']] = k; ww[:, BONE['head']] = 1 - k
    glow = smooth(hi[2] - .04, hi[2], ps[:, 2])[:, None]
    return Part('mouth', ps, nr, np.zeros((len(ps), 2)), t, ww, extra=np.array([.10, .022, .020]) * (.12 + .88 * glow))
