"""Clothes, hands and shoes: pieces made elsewhere, cut, put together on one picture, and painted over.

A piece is a `Part` with `ouv`, its place on the picture it came with, and a
painter: given every pixel's place in the room it returns colour, slope and
roughness. `dress` lays all of a person's pieces out on one sheet.
"""
from figure import *
from drape import let_go
import PIL.Image as I
import PIL.ImageDraw as D
import PIL.ImageFont as F

NAVY, ICE = linear(np.array([0x0e, 0x3b, 0x5c]) / 255.) * [.75, .62, .55], linear(np.array([0x8f, 0xd6, 0xff]) / 255.)
ORANGE, BLUE = linear(np.array([0xec, 0x54, 0x06]) / 255.), linear(np.array([0x3c, 0x96, 0xff]) / 255.)
CHALK = np.array([.72, .72, .70])
COLOUR, ACCENT = np.array(NAVY), np.array(ICE)      # the team's two, as painters see them: `dress` sets them to find out what is painted with which
TOP = .8                                            # how bright full team colour is kept, so that there is room above it
TYPE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/ui/fonts/archivo-latin.woff2')


VERBOSE = 'PIECES' in os.environ


class Piece:
    def __init__(self, part, paint, tris, size=1., skin=0., grain=.004, lock=None, weave=1., hangs=False):
        self.part, self.paint, self.tris, self.size, self.skin, self.grain, self.lock, self.weave, self.hangs = part, paint, tris, size, skin, grain, lock, weave, hangs


def islands(part):
    """Which patch of the picture each vertex belongs to."""
    par = np.arange(len(part.p))
    def root(i):
        while par[i] != i:
            par[i] = par[par[i]]; i = par[i]
        return i
    for a, b, c in part.tri:
        r = root(a); par[root(b)] = r; par[root(c)] = r
    return np.unique([root(i) for i in range(len(par))], return_inverse=True)[1]


def known(q, part, used):
    """Where the folds are, and the hems: a piece cut out of a cloth still has them."""
    for k in ('fold', 'hem', 'sharp'):
        if hasattr(part, k):
            setattr(q, k, getattr(part, k)[used])


def choose(part, keep):
    """The triangles whose corners are all in `keep`."""
    t = part.tri[keep[part.tri].all(1)]; used, inv = np.unique(t, return_inverse=True)
    q = Part(part.name, part.p[used], part.n[used], part.uv[used], inv.reshape(-1, 3), part.w[used], {}, None if part.extra is None else part.extra[used], None if part.src is None else part.src[used])
    q.ouv = part.ouv[used]; known(q, part, used); return q


def garment(name, v, w, M):
    """A ready-made piece with every face cut in four, or its shoulders would be corners."""
    k = Pack('proxies/' + name + '.pack'); f, t = faces_of(k); gw = weights(k); uv = k.uvs.reshape(-1, 2); p = skin(fit(k, v), gw, M) * .1; fine = Finer(f, len(p)); cuv = fine.corners([np.stack([uv[q][:, 0], 1 - uv[q][:, 1]], 1) for q in t]); p, gw = fine(p), to_rig(fine(gw).clip(0))
    src, puv, tri = split(fine.faces, cuv); q = Part(name, p[src], vertex_normals(p, np.array(fan(fine.faces)))[src], puv.copy(), tri, gw[src], {}, src=src); q.ouv = puv; return q


def carve(part, inside):
    """Two pieces, along the triangles whose middle is `inside`, and for each which vertices are on the cut."""
    m = inside(part.p[part.tri].mean(1), part.n[part.tri].mean(1)); out = []
    for k in (m, ~m):
        t = part.tri[k]; used, inv = np.unique(t, return_inverse=True); q = Part(part.name, part.p[used], part.n[used], part.uv[used], inv.reshape(-1, 3), part.w[used], {}, None if part.extra is None else part.extra[used], None if part.src is None else part.src[used]); q.ouv = part.ouv[used]; known(q, part, used); out.append(q)
    key = [set(map(tuple, np.round(q.p, 6).tolist())) for q in out]; both = key[0] & key[1]; return [(q, np.array([tuple(z) in both for z in np.round(q.p, 6).tolist()])) for q in out]


def lay_out(pieces, size, gap=5):
    """Finds every patch a place on the sheet, as large as will fit."""
    boxes = []
    for k, piece in enumerate(pieces):
        q = piece.part; lab = islands(q); u = q.ouv * piece.aspect if hasattr(piece, 'aspect') else q.ouv
        t = q.tri; d1, d2 = u[t[:, 1]] - u[t[:, 0]], u[t[:, 2]] - u[t[:, 0]]; au = np.abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]); a3 = np.linalg.norm(np.cross(q.p[t[:, 1]] - q.p[t[:, 0]], q.p[t[:, 2]] - q.p[t[:, 0]]), axis=1); seen = {}
        for i in range(lab.max() + 1):
            m = lab == i; f = m[t[:, 0]]; lo, hi = u[m].min(0), u[m].max(0); key = tuple(np.round(np.r_[lo, hi], 3)); s = math.sqrt(a3[f].sum() / max(au[f].sum(), 1e-12)) * piece.size
            if key in seen:
                seen[key][1].append(m); continue
            seen[key] = (k, [m], lo, hi, s); boxes.append(seen[key])
    def attempt(z):
        order = sorted(range(len(boxes)), key=lambda i: -(boxes[i][3] - boxes[i][2])[1] * boxes[i][4]); sky = np.zeros(size, int); out = {}
        for i in order:
            _, _, lo, hi, s = boxes[i]; W, H = (np.ceil((hi - lo) * s * z).astype(int) + 2 * gap)
            if W > size:
                return None
            top = np.array([sky[x:x + W].max() for x in range(0, size - W + 1, 4)]); x = int(np.argmin(top)) * 4; y = int(top.min())
            if y + H > size:
                return None
            sky[x:x + W] = y + H; out[i] = (x, y)
        return out
    lo_, hi_ = 10., 6000.
    for _ in range(22):
        mid = (lo_ * hi_) ** .5; got = attempt(mid); lo_, hi_ = (mid, hi_) if got else (lo_, mid)
    place = attempt(lo_)
    for i, (k, ms, lo, hi, s) in enumerate(boxes):
        q = pieces[k].part; u = q.ouv * getattr(pieces[k], 'aspect', 1.)
        for m in ms:
            q.uv[m] = ((u[m] - lo) * s * lo_ + gap + np.array(place[i])) / size
    return lo_


def from_edge(q):
    from mathutils.kdtree import KDTree
    e = np.flatnonzero(open_edge(q.p, q.tri)); k = KDTree(max(len(e), 1)); [k.insert(q.p[i].tolist(), j) for j, i in enumerate(e)]; k.balance(); return np.array([k.find(z)[2] for z in q.p.tolist()]) if len(e) else np.full(len(q.p), 1.)


class Pixels:
    """What a painter gets: for the pixels of one piece, where they are."""

    def __init__(self, piece, size, tree):
        q = piece.part; who, bary = raster(q.uv, q.tri, size); self.on = who >= 0; k = q.tri[who[self.on]]; b = bary[self.on]
        mix = lambda a: (a[k] * b[..., None]).sum(1) if a.ndim > 1 else (a[k] * b).sum(1)
        self.p, self.n, self.ouv, self.lab = mix(q.p), unit_rows(mix(q.n)), mix(q.ouv), islands(q)[k[:, 0]]; self.w = mix(q.w)
        self.fold = mix(q.fold) if hasattr(q, 'fold') else np.zeros(len(self.p)); self.hem = mix(q.hem if hasattr(q, 'hem') else from_edge(q))      # how far out of the ironed surface it is folded, and how far away the nearest edge of the cloth is
        self.at, self.prints = np.stack(np.nonzero(self.on)[::-1], 1) / size, []
        self.ao = mix(rays(q.p, q.n, tree, 32, .22)).clip(0, 1); self.x, self.y, self.z = self.p.T

    def imprint(self, what, at, wide, front=True, ink=None):
        """Leaves room for a `name`, a `badge` or a `number`. The game writes it, in the type and colours of whoever they work for: `m` takes metres from the middle of it to the picture."""
        s = 1 if front else -1; x, y = (self.x - at[0]) * s, self.y - at[1]; high = wide * SHAPE[what]; m = (np.abs(x) < wide * .5) & (np.abs(y) < high * .5 + .004) & (self.n[:, 2] * s > .1)
        if m.sum() > 60:                                          # on the outermost layer, where a lapel lies on a chest
            lab = self.lab[m]; outer = max(np.unique(lab), key=lambda i: (lab == i).sum() * (1 + 40 * s * self.p[m][lab == i][:, 2].mean())); m = m & (self.lab == outer)
        if m.sum() > 60:
            k, left, *_ = np.linalg.lstsq(np.c_[x[m], y[m], np.ones(m.sum())], self.at[m], rcond=None); self.prints.append(dict(what=what, wide=round(wide, 4), high=round(high, 4), m=[round(float(z), 5) for z in k.ravel()], **({'ink': ink} if ink else {})))

    def grain(self, q, f, seed=0):
        """Noise over places of the painter's own, for cloth that creases one way."""
        return noise(np.asarray(q), f, seed)

    def of(self, img):
        return sample(img, self.ouv)

    def cloud(self, f, seed=0):
        return noise(self.p, f, seed)


def dress(pieces, tree, tmp, thin, size=1024):
    """One part and its two pictures."""
    lay_out(pieces, size); prints, team = [], np.zeros((size, size, 2)); colour, bump, on = np.zeros((size, size, 3)), np.zeros((size, size, 3)), np.zeros((size, size), bool); bump[...] = (.5, .5, .8); parts = []
    for piece in pieces:
        q = piece.part; print('   ', piece.paint.__qualname__, len(q.tri), piece.tris) if VERBOSE else None; low = thin(q, piece.tris, tmp, grain=piece.grain, lock=piece.lock | q.sharp if piece.lock is not None and hasattr(q, 'sharp') else piece.lock, follow=tuple(q.shapes)) if piece.tris and piece.tris < len(q.tri) else q
        c = Pixels(piece, size, tree); COLOUR[:], ACCENT[:] = 0, 0; col, slope, rough, *raised = piece.paint(c); lift = None; prints += c.prints; COLOUR[:], ACCENT[:] = 1, 1; both = piece.paint(c)[0]
        if np.abs(both - col).max() > 1e-6:                     # shading in the picture, and beside it how much of it is whose
            ACCENT[:] = 0; main = (piece.paint(c)[0] - col).mean(-1) * TOP; second = (both - col).mean(-1) * TOP - main; own = col.mean(-1); full = (own + main + second).clip(1e-4); team[c.on] = np.stack([main / full, second / full], -1); col = col + (main + second)[:, None]
        if raised:                                              # metres off the cloth: folds, seams, stitches
            h = np.zeros((size, size, 1)); h[c.on] = np.asarray(raised[0])[:, None]; a, b = bend(spread(h, c.on, 3)[..., 0]); lift = (a * size, b * size)
        nm, _ = relief(q, low, size, lift); s = nm[c.on][:, :2] + slope; s /= np.maximum(1, np.linalg.norm(s, axis=1) / .95)[:, None]
        dark = np.stack([c.ao ** .8, c.ao ** .95, c.ao], -1) if piece.skin else (c.ao ** .9)[:, None]
        colour[c.on] = stored(col * dark); bump[c.on] = np.c_[s * .5 + .5, np.broadcast_to(rough, len(col))]; on |= c.on
        low.extra = np.tile([piece.skin, piece.weave, 1., 1.], (len(low.p), 1)); low.shapes = {k: d for k, d in low.shapes.items() if k == 'seat'}; low.name = 'wear'; parts.append(low)
    COLOUR[:], ACCENT[:] = NAVY, ICE; team = spread(team, on); return parts[0].join(*parts[1:]), spread(colour, on), spread(bump, on), np.concatenate([team[..., 0], team[..., 1]]) if team.max() > 0 or prints else None, prints


# --- painters ---------------------------------------------------------------

def bumps(file, k=1.):
    """The slopes of a normal picture. Its green points up the page, ours down."""
    a = np.asarray(I.open(DATA + 'textures/' + file).convert('RGB'), 'f4') / 255 * 2 - 1; return a[..., :2] * [k, -k]


def grey(file):
    return linear(picture(DATA + 'textures/' + file)).mean(-1, keepdims=True)


def lettering(text, height=160, weight=800, width=112, gap=.03):
    """The game's own type, as a picture of how much ink there is."""
    f = F.truetype(TYPE, height); f.set_variation_by_axes([weight, width]); d = D.Draw(I.new('L', (8, 8))); widths = [d.textlength(ch, f) for ch in text]; im = I.new('L', (int(sum(widths) + gap * height * len(text)) + 20, int(height * 1.4)), 0); d = D.Draw(im); x = 6
    for ch, k in zip(text, widths):
        d.text((x, 0), ch, 255, f); x += k + gap * height
    a = np.asarray(im, 'f4') / 255; rows = np.nonzero(a.max(1) > .1)[0]; cols = np.nonzero(a.max(0) > .1)[0]; return a[rows[0]:rows[-1] + 1, cols[0]:cols[-1] + 1]


def badge(ground, accent, device, size=384):
    """The team's mark as the timing tower draws it (`teamMarkSvg` in src/ui/Hud.ts): colour, and ink in the fourth."""
    k = 24 / size; y, x = (np.mgrid[:size, :size] + .5) * k; r = np.hypot(x - 12, y - 12); soft = lambda d: (d / k + .5).clip(0, 1)
    if device == 'ring':
        a = soft(1.6 - np.abs(r - 6.4))
    else:                                                       # a chevron: two strokes with round ends
        line = lambda p, q: (lambda t: np.hypot(x - p[0] - t * (q[0] - p[0]), y - p[1] - t * (q[1] - p[1])))((((x - p[0]) * (q[0] - p[0]) + (y - p[1]) * (q[1] - p[1])) / ((q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2)).clip(0, 1)); a = soft(1.6 - np.minimum(line((9, 6.5), (15.5, 12)), line((9, 17.5), (15.5, 12))))
    c = np.array(ground) * (1 - a[..., None]) + np.array(accent) * a[..., None]; ring = (soft(.7 - np.abs(r - 11.2)) * .26)[..., None]; return np.concatenate([c * (1 - ring) + ring, soft(12 - r)[..., None]], -1)


SHAPE = {'name': (lambda a: a.shape[0] / a.shape[1])(lettering('KESTREL')), 'badge': 1., 'number': .72}      # how high each is for its width


def stamp(c, col, img, at, wide, rgb=None, front=True, k=.94, tilt=0.):
    """Prints a picture on whatever faces that way: ink of one colour, or a picture with its own. `at` is its middle, across and up."""
    h = wide * img.shape[0] / img.shape[1]; s = 1 if front else -1; x, y = (c.x - at[0]) * s, c.y - at[1]; x, y = x * math.cos(tilt) + y * math.sin(tilt), y * math.cos(tilt) - x * math.sin(tilt)
    u, v = x / wide + .5, .5 - y / h; m = (u > 0) & (u < 1) & (v > 0) & (v < 1) & (c.n[:, 2] * s > .1); near = sample(img if img.ndim > 2 else img[..., None], np.stack([u[m], v[m]], -1)); a = near[:, -1:] * k; out = np.array(col); out[m] = out[m] * (1 - a) + (near[:, :3] if rgb is None else np.array(rgb)) * a; return out


def strip(rows, w, closed=False):
    """A sheet through rows of points, for collars and straps. Seen from both sides."""
    rows = np.array(rows); m, n = rows.shape[:2]; k = n if not closed else n + 1; g = np.concatenate([rows, rows[:, :1]], 1) if closed else rows; p = g.reshape(-1, 3)
    t = np.array([q for j in range(m - 1) for i in range(k - 1) for q in ((j * k + i, (j + 1) * k + i, (j + 1) * k + i + 1), (j * k + i, (j + 1) * k + i + 1, j * k + i + 1))])
    along = np.r_[0, np.cumsum(np.linalg.norm(np.diff(g, axis=1), axis=2).mean(0))]; up = np.r_[0, np.cumsum(np.linalg.norm(np.diff(g, axis=0), axis=2).mean(1))]
    uv = np.stack([np.tile(along, m), np.repeat(up, k)], 1); ww = np.asarray(w, float); ww = np.tile(ww, (len(p), 1)) if ww.ndim == 1 else ww
    nn = vertex_normals(p, t).reshape(m, k, 3)
    if closed:                                                    # one surface, so one light, where it meets itself
        nn[:, 0] = nn[:, -1] = unit_rows(nn[:, 0] + nn[:, -1])
    q = Part('wear', p, nn.reshape(-1, 3), uv.copy(), t, ww); q.ouv = uv; return q


def tube(path, r, w, sides=8, flat=1., caps=True):
    """A bent rod. `r` may change along it, `flat` squashes it."""
    path = np.array(path, float); n = len(path); r = np.broadcast_to(r, n); d = unit_rows(np.gradient(path, axis=0)); side = np.cross(d, [0, 1., .01]); side = unit_rows(side); up = np.cross(side, d); a = np.linspace(0, 2 * math.pi, sides, endpoint=False)
    rows = [path[i] + r[i] * (np.cos(a)[:, None] * side[i] * flat + np.sin(a)[:, None] * up[i]) for i in range(n)]
    if caps:
        rows = [np.repeat(path[:1], sides, 0), *rows, np.repeat(path[-1:], sides, 0)]
    q = strip(rows, w, closed=True); mid = np.repeat(np.r_[path[:1], path, path[-1:]] if caps else path, sides + 1, 0)
    if ((q.p - mid) * q.n).sum() < 0:
        q.tri, q.n = q.tri[:, ::-1], -q.n
    return q


def bone(name):
    w = np.zeros(len(RIG)); w[BONE[name]] = 1; return w


def over(tree, pts, gap):
    """The same points, but at least `gap` above a surface."""
    pts = np.array(pts, float)
    for i, q in enumerate(pts.reshape(-1, 3)):
        at, n, _, _ = tree.find_nearest(Vector(q)); g = gap if np.isscalar(gap) else gap.ravel()[i]; d = (Vector(q) - at).dot(n)
        if d < g:
            pts.reshape(-1, 3)[i] = np.array(q) + np.array(n) * (g - d)
    return pts


def lathe(at, axis, prof, w, sides=16, tall=1., up=(0, 1, 0)):
    """A turned thing: `prof` is how far along the axis and how far from it."""
    ax = unit(np.array(axis, float)); u = unit(np.cross(ax, up)); vv = np.cross(u, ax); b = np.linspace(0, 2 * math.pi, sides, endpoint=False); q = strip([at + ax * h + r * (np.cos(b)[:, None] * u + np.sin(b)[:, None] * vv * tall) for h, r in prof], w, closed=True)
    if ((q.p - at) * q.n).sum() < 0:
        q.tri, q.n = q.tri[:, ::-1], -q.n
    return q


def smoothly(pts, n):
    """A rounder path through a few points."""
    p = np.array(pts, float); p = np.r_[[2 * p[0] - p[1]], p, [2 * p[-1] - p[-2]]]; out = []
    for t in np.linspace(0, len(pts) - 1 - 1e-6, n):
        i = int(t); t -= i; a, b, c, d = p[i:i + 4]; out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out)


def nearest(part, pts):
    from mathutils.kdtree import KDTree
    k = KDTree(len(part.p)); [k.insert(q, i) for i, q in enumerate(part.p.tolist())]; k.balance(); return np.array([k.find(q)[1] for q in np.asarray(pts).tolist()])


def rim(part, pick):
    """The open edge of a piece near where `pick` likes it best, as points in order."""
    key = np.unique(np.round(part.p, 6), axis=0, return_inverse=True)[1].ravel(); t = key[part.tri]; e = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1); u, n = np.unique(e, axis=0, return_counts=True); e = u[n == 1]
    at = np.zeros((key.max() + 1, 3)); at[key] = part.p; near = {}
    for a, b in e:
        near.setdefault(a, []).append(b); near.setdefault(b, []).append(a)
    loops, seen = [], set()
    for s in near:
        if s in seen:
            continue
        run, k = [], s
        while k is not None:
            seen.add(k); run.append(k); k = next((j for j in near[k] if j not in seen), None)
        loops.append(at[run])
    return max(loops, key=pick)


def evenly(loop, n, start):
    """A closed run of points again, evenly spaced, beginning nearest `start` and going the way x falls first."""
    k = np.argmin(np.linalg.norm(loop - start, axis=1)); q = np.roll(loop, -k, 0); q = np.r_[q, q[:1]]; s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]; t = np.linspace(0, s[-1], n, endpoint=False); q = np.stack([np.interp(t, s, q[:, i]) for i in range(3)], 1)
    return q if q[n // 4, 0] < q[-n // 4, 0] else np.roll(q[::-1], 1, 0)


# --- how it hangs ------------------------------------------------------------

def arm_share(q):
    return q.w[:, [BONE[n + s] for n in ('arm', 'fore', 'twist', 'hand') for s in 'LR']].sum(1)


def limb(p, x, *joints_):
    """How far round a bent limb a point is, 0 on the outer side and a quarter in front, and how far along it."""
    s = np.where(x > 0, 1., -1.); q = np.c_[np.abs(p[:, 0]), p[:, 1:]]; best, turn, along = np.full(len(p), 1e9), np.zeros(len(p)), np.zeros(len(p))
    for i, (a, b) in enumerate(zip(joints_, joints_[1:])):
        d = b - a; t = ((q - a) @ d / (d @ d)); off = q - a - t.clip(0, 1)[:, None] * d; k = np.linalg.norm(off, axis=1); m = k < best; ax = unit(d); out = unit(np.array([1., 0, 0]) - ax * ax[0]); fore = np.cross(ax, out); fore = fore * np.sign(fore[2] + 1e-9)
        best[m], turn[m], along[m] = k[m], np.arctan2(off[m] @ fore, off[m] @ out), i + t.clip(0, 1)[m]
    return turn, along


def welded_normals(q):
    n = vertex_normals(q.p, q.tri); key = np.unique(np.round(q.p, 6), axis=0, return_inverse=True)[1].ravel(); s = np.zeros((key.max() + 1, 3)); np.add.at(s, key, n); return unit_rows(s)[key]


def cloth_of(q, name, v, M, fine):
    """The garment laid out as it was cut, arms held out, with whatever has been done to it since: what its cloth measures."""
    k = Pack('proxies/' + name + '.pack'); gw = weights(k); p = fit(k, v); turn = np.einsum('vb,bij->vij', gw, np.asarray(M)[:, :3, :3]).reshape(-1, 9); was = skin(p, gw, np.asarray(M))
    if fine:
        f = Finer(faces_of(k)[0], len(p)); p, turn, was = f(p), f(turn), f(was)
    return p[q.src] * .1 + np.linalg.solve(turn[q.src].reshape(-1, 3, 3), (q.p - was[q.src] * .1)[..., None])[..., 0]


def hang(q, name, v, M, J, body_, fine=True, hold=0., grow=1.03, deeper=1.6, wrists=True, neck=(.045, .070), waist=None, **k):
    """Lets a garment fall into folds (`drape.py`), irons out dents smaller than a fold, makes the folds a little deeper than cloth this coarse can, and remembers where they are. It is held at the neck, at the wrists or the `waist`, and wherever `hold` says."""
    q.sharp = creased(q); arm = arm_share(q); sh = J['upperarm01']; stay = np.maximum(hold, smooth(sh[1] + neck[0], sh[1] + neck[1], q.p[:, 1])); k = {**dict(frames=26 if waist is not None and not wrists else 36, steps=5, stiff=40., bend=.5, gap=.0055), **k}
    if wrists:
        stay = np.maximum(stay, smooth(1.92, 1.99, limb(q.p, q.p[:, 0], sh, J['lowerarm01'], J['wrist'])[1]) * (arm > .5))
    if waist is not None:
        stay = np.maximum(stay, smooth(waist - .030, waist - .012, q.p[:, 1]) * smooth(waist + .030, waist + .012, q.p[:, 1]) * (arm < .3))
    q.p = let_go(q.p, q.tri, cloth_of(q, name, v, M, fine) * grow, stay, body_, **k); q.p = q.p + (settled(q, 2) - q.p) * ((1 - stay) * ~q.sharp)[:, None]; flat_ = settled(q, 14); q.n = welded_normals(q); h = ((q.p - flat_) * q.n).sum(1).clip(-.012, .012) * (1 - stay)
    q.p = over(tree_of(*body_), q.p + q.n * (h * (deeper - 1))[:, None], k['gap']); q.n = welded_normals(q); q.fold, q.hem = h, from_edge(q); return q


def creased(q, c=.5):
    """The corners along which a cloth is turned over: the rim of a lapel, a cuff, a flap. Thinned out, they would take light from the wrong side."""
    key = np.unique(np.round(q.p, 6), axis=0, return_inverse=True)[1].ravel(); t = key[q.tri]; f = unit_rows(np.cross(q.p[q.tri[:, 1]] - q.p[q.tri[:, 0]], q.p[q.tri[:, 2]] - q.p[q.tri[:, 0]])); e = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1); w = np.tile(np.arange(len(t)), 3); o = np.lexsort((e[:, 1], e[:, 0])); e, w = e[o], w[o]
    same = np.flatnonzero((e[1:] == e[:-1]).all(1)); return np.isin(key, e[same[(f[w[same]] * f[w[same + 1]]).sum(1) < c]])


def settled(q, times):
    """The same surface with its folds ironed out."""
    key = np.unique(np.round(q.p, 6), axis=0, return_inverse=True)[1].ravel(); n = key.max() + 1; p = np.zeros((n, 3)); p[key] = q.p; e = key[np.concatenate([q.tri[:, [0, 1]], q.tri[:, [1, 2]], q.tri[:, [2, 0]]])]; e = np.unique(np.concatenate([e, e[:, ::-1]]), axis=0); many = np.bincount(e[:, 0], minlength=n).clip(1)[:, None]
    for _ in range(times):
        m = np.zeros((n, 3)); np.add.at(m, e[:, 0], p[e[:, 1]]); p = .4 * p + .6 * m / many
    return p[key]


def posed_body(v, w, M):
    return skin(v, w, M) * .1, np.array(fan([a for a in faces_of(BASE)[0] if max(a) < CHEST]))


# --- things people wear -----------------------------------------------------

def at_joint(v, M, name):
    return (M[NAMES.index(name.split('____')[0])] @ np.r_[joints(v)[name], 1])[:3] * .1


def hands(v, w, M, spec, sleeves, throat=None):
    """Skin from inside the sleeve to the fingertips. `sleeves` is how far down the arm the cloth goes: 0 shoulder, 1 elbow, 2 wrist. `throat`, from and to what height an open collar shows the chest."""
    f, t = faces_of(BASE); uv = BASE.uvs.reshape(-1, 2); p = skin(v, w, M) * .1; J = joints(v); k = np.full(len(v), -1.)
    for s in 'LR':
        a, b, c = (J[f'{n}.{s}____head'] for n in ('upperarm01', 'lowerarm01', 'wrist')); sg = v[:, 0] * (1 if s == 'L' else -1) > 0
        d1, d2 = (v - a) @ (b - a) / ((b - a) @ (b - a)), (v - b) @ (c - b) / ((c - b) @ (c - b)); arm = share(w, 'upperarm', 'lowerarm', 'wrist', 'metacarpal', 'finger') > .6; k = np.where(sg & arm, np.where(d1 < 1, d1, 1 + np.maximum(d2, 0)), k)
    ok = [i for i, a in enumerate(f) if max(a) < CHEST and min(k[j] for j in a) > sleeves]
    if throat:
        m = np.array([p[list(a)].mean(0) for a in f]); more = [i for i in np.flatnonzero((m[:, 1] > throat[0]) & (m[:, 1] < throat[1]) & (np.abs(m[:, 0]) < .085) & (m[:, 2] > .0)) if max(f[i]) < CHEST and i not in spec['faces']]; ok += more                      # from where the neck's own skin ends
    whole = vertex_normals(p, np.array(fan([a for a in f if max(a) < CHEST]))); fine = Finer([f[i] for i in ok], len(p)); cuv = fine.corners([np.stack([uv[t[i]][:, 0], 1 - uv[t[i]][:, 1]], 1) for i in ok]); p, ww = fine(p), to_rig(fine(w).clip(0)); n = unit_rows(fine(whole)); src, cuv, tri = split(fine.faces, cuv)
    q = Part('wear', p[src], n[src], cuv.copy(), tri, ww[src]); q.ouv = cuv; img = picture(DATA + 'textures/skin_' + spec['skin'] + '.jpg'); lin = linear(img)
    def paint(c):
        col = c.of(lin); ref = np.median(col, 0); aim = np.array(spec.get('complexion', (.47, .285, .205))) * [.98, .94, .92]; col = aim * (col / ref) ** 1.15
        palm = smooth(.1, .8, -(c.n[:, 0] * np.sign(c.x))) * (c.w[:, [i for i, b in enumerate(RIG) if b[0][:-1] in ('hand', 'thumb', 'index', 'middle', 'ring', 'thumbTip', 'indexTip', 'middleTip', 'ringTip')]].sum(1)); col = col * np.stack([1 + .04 * palm, 1 - .10 * palm, 1 - .10 * palm], -1)
        big = c.of(img).mean(-1); veins = c.cloud(60, 3) * .05; slope = np.zeros((len(col), 2)); return col * (1 + veins)[:, None] * (.9 + .2 * (big - big.mean()))[:, None], slope, .60
    return Piece(q, paint, spec.get('hand_tris', 1900), size=1.35, skin=1., grain=.003, weave=.35, lock=edges(q) if throat else None)


def shoes(kind, v, w, M, tint, shine=.42, bump=None, even=False):
    q = garment('shoes_' + kind, v, w, M); im = linear(picture(DATA + 'textures/outfit_' + kind + '.jpg')); g = bumps(bump) if bump else None
    def paint(c):
        col = c.of(im); lum = col.mean(-1, keepdims=True); lum = (lum / np.median(lum)).clip(.2, 2.5) ** .7 if even else lum; mixed = (col * tint[1] + lum * np.array(tint[0]) * (1 - tint[1])) if len(tint) == 2 else col
        return mixed, c.of(g) * .8 if bump else np.zeros((len(col), 2)), shine
    return Piece(q, paint, 1000, size=.5, weave=.15)


def edges(q):
    """Which vertices are on an open edge: a hem has to stay whole when the rest is thinned."""
    return open_edge(q.p, q.tri)


def snug(q, v, M, off, k=.10, to=.40):
    """Takes a sleeve in towards the arm, more the nearer it is to its end."""
    for s in 'LR':
        a, b = ((M[NAMES.index(n)] @ np.r_[joints(v)[n + '____head'], 1])[:3] * .1 for n in ('upperarm01.' + s, 'lowerarm01.' + s)); d = b - a; t = (q.p - a) @ d / (d @ d); arm = q.w[:, [BONE['arm' + s], BONE['fore' + s]]].sum(1) if 'fore' + s in BONE else q.w[:, BONE['arm' + s]]
        q.p = q.p + (a + t[:, None] * d - q.p) * (k * smooth(.10, to, t) * smooth(.3, .8, arm))[:, None]
    arm = q.w[:, [BONE[n + s] for n in ('arm', 'fore') for s in 'LR']].sum(1) > .25; q.p[arm] = over(off, q.p[arm], .0045)
    q.n = vertex_normals(q.p, q.tri); key = np.unique(np.round(q.p, 6), axis=0, return_inverse=True)[1].ravel(); n = np.zeros((key.max() + 1, 3)); np.add.at(n, key, q.n); q.n = unit_rows(n)[key]; return q


def collar(shirt, neck, stand=(.017, .030), point=(.032, .050), leaf=.036, first=.013):
    """A shirt collar, top button undone: a stand round the neck, folded over into two points. Returns it and the front of the neckline."""
    loop = rim(shirt, lambda a: a[:, 1].mean() - 9 * (np.ptp(a[:, 0]) > .3)); c = np.array([0, 0, (loop[:, 2].max() + loop[:, 2].min()) / 2]); turn = np.arctan2(loop[:, 0], loop[:, 2] - c[2]); far = np.hypot(loop[:, 0], loop[:, 2] - c[2]); o = np.argsort(turn)
    at = lambda val: (lambda a: (np.interp(a, turn[o], val[o], period=2 * math.pi) + np.interp(-a, turn[o], val[o], period=2 * math.pi)) / 2); radius, height = at(far), at(loop[:, 1]); tree = tree_of((shirt.p, shirt.tri))
    ring = lambda a, r, y: np.stack([np.sin(a) * r, y, c[2] + np.cos(a) * r], 1); f0 = math.asin(first / radius(0)); a = np.linspace(f0, 2 * math.pi - f0, 57); ahead = np.minimum(a, 2 * math.pi - a); side = np.where(a < math.pi, 1., -1.); back = smooth(.2, 2.2, ahead)
    base = ring(a, radius(a), height(a)); h = stand[0] + (stand[1] - stand[0]) * back; low = over(neck, ring(a, radius(a) - .003, height(a) - .004), .0015); top = over(neck, ring(a, radius(a) - .005, height(a) + h), .0025); fold = top + ring(a, .0036, 0 * a + .0024) - c; roll = top + ring(a, .0072, 0 * a - .0004) - c
    swing = ahead + (.50 - f0) * (1 - smooth(f0, 1.45, ahead)); b = np.where(side > 0, swing, 2 * math.pi - swing); near = 1 - smooth(f0, 1.1, ahead); end = ring(b, radius(b) + leaf + (point[0] - leaf) * near, height(b) - .012 - (point[1] - .012) * near); end = over(tree, end, .0045)
    rows = [low, top, fold, roll]
    for t in (.3, .65, 1.):
        rows.append(over(tree, roll + (end - roll) * t + (ring(a, .0045 * math.sin(math.pi * t), 0 * a) - c), .0042 + .0008 * (t < 1)))
    rows.append(over(tree, rows[-1] + (rows[-2] - rows[-1]) * .06, .0018)); q = strip(rows, np.concatenate([shirt.w[nearest(shirt, z)] for z in [base] * 4 + rows[4:]]))
    if (q.n[len(a) * 4 + 28] @ [0, 0, -1.]) < 0:
        q.tri, q.n = q.tri[:, ::-1], -q.n
    return q, height(0.), tree


def placket(shirt, tree, top, long=.125, half=.0155, buttons=(.026, .062, .098), size=.0053):
    """The strip the buttons are on, and the buttons."""
    def front(x, y):
        at, n, _, _ = tree.ray_cast(Vector((x, y, .6)), Vector((0, 0, -1))); return (np.array([x, y, 0.]), np.array([0, 0, 1.])) if at is None else (np.array(at), np.array(n))
    rows = []
    for y in np.linspace(top - .003, top - long, 12):
        rows.append([front(x, y)[0] + front(x, y)[1] * z for x, z in ((-half - .0006, -.0006), (-half, .0022), (-half * .4, .0027), (half * .4, .0027), (half, .0022), (half + .0006, -.0006))])
    rows.append([z - [0, .0007, .0032] for z in rows[-1]]); q = strip(rows, np.concatenate([shirt.w[nearest(shirt, z)] for z in rows]))
    if q.n[:, 2].sum() < 0:
        q.tri, q.n = q.tri[:, ::-1], -q.n
    out = []
    for d in buttons:
        at, n = front(0, top - d); out.append(lathe(at + n * .0025, n, [(0, size), (.0013, size), (.0020, size * .86), (.0015, size * .66), (.0015, size * .02)], shirt.w[nearest(shirt, [at])[0]], 14))
    return q, out[0].join(*out[1:]), np.concatenate([b.ouv for b in out])


JOINTS = ('upperarm01', 'lowerarm01', 'wrist', 'upperleg01', 'lowerleg01', 'foot')


def folded(c, k=.26):
    """How much light a fold keeps: less in its bottom, a little more on its back."""
    return 1 + k * (c.fold / .0055).clip(-1, .6)


def polo(v, w, M, spec):
    """A team shirt: navy, sleeves set in along a line of ice blue, a collar and a placket, and on the chest the team's mark."""
    q = garment('outfit_male_casualsuit06', v, w, M); lab = islands(q); y = np.array([q.p[lab == i, 1].mean() for i in range(lab.max() + 1)]); legs = np.isin(lab, [i for i in range(len(y)) if y[i] < .12 and np.ptp(q.p[lab == i, 1]) > .4])
    body_ = np.array(fan([a for a in faces_of(BASE)[0] if max(a) < CHEST])); neck = tree_of((skin(v, w, M) * .1, body_)); shirt, jeans = snug(choose(q, ~legs), v, M, neck), choose(q, legs); g = bumps('outfit_male_casualsuit06_normal.jpg'); J = {n: at_joint(v, M, n + '.L____head') for n in JOINTS}; sh, el = J['upperarm01'], J['lowerarm01']; whole = posed_body(v, w, M)
    down = (np.c_[np.abs(shirt.p[:, 0]), shirt.p[:, 1:]] - sh) @ (el - sh) / ((el - sh) @ (el - sh)) * (arm_share(shirt) > .5); end = np.quantile(down, .998)      # the end of a sleeve stays a ring
    shirt = hang(shirt, 'outfit_male_casualsuit06', v, M, J, [whole], hold=smooth(end - .10, end - .03, down) + smooth(.030, .018, np.abs(shirt.p[:, 0])) * smooth(sh[1] - .10, sh[1] - .07, shirt.p[:, 1]) * (shirt.p[:, 2] > .02), grow=1.045, bend=.25, stiff=30., wrists=False, gap=.0045); jeans = hang(jeans, 'outfit_male_casualsuit06', v, M, J, [whole], grow=1.025, wrists=False, waist=jeans.p[:, 1].max() - .02, gap=.004); trunk_ = arm_share(shirt) < .3; hem_ = np.quantile(shirt.p[trunk_, 1], .02)
    jeans = choose(jeans, jeans.p[:, 1] < hem_ + .055); jeans.p = jeans.p - jeans.n * (.014 * smooth(hem_ - .015, hem_ + .012, jeans.p[:, 1]))[:, None]; low_ = trunk_ & (shirt.p[:, 1] < hem_ + .09); shirt.p[low_] = over(tree_of((jeans.p, jeans.tri)), shirt.p[low_], .006)      # the shirt hangs outside them
    fold, top, tree = collar(shirt, neck); strip_, dots, dots_uv = placket(shirt, tree, top); dots.ouv = dots_uv
    cy = sh[1] - .062; cx = .080; reach = lambda p: (np.c_[np.abs(p[:, 0]), p[:, 1:]] - sh) @ (el - sh) / ((el - sh) @ (el - sh)); hem = np.quantile(reach(shirt.p), .998)
    def cloth(c):
        col = np.tile(COLOUR, (len(c.p), 1)) * ((1 + .05 * c.cloud(30, 2) + .06 * c.cloud(1200, 5)) * folded(c, .30))[:, None]; seam = np.abs(c.x) - .070 - .56 * (top + .02 - c.y); seam = seam / math.hypot(1, .56); under = smooth(-.0006, .0006, seam) * smooth(.40, .44, c.y); col = col * (1 - .32 * under[:, None])
        pipe = smooth(.0027, .0019, np.abs(seam)) * smooth(sh[1] - .098, sh[1] - .090, c.y); col = col * (1 - pipe[:, None]) + ACCENT * .8 * pipe[:, None]; t = reach(c.p); cuff = smooth(hem - .075, hem - .071, t) * under; col = col * (1 - (.22 * cuff * (.5 + .5 * np.sin(np.arctan2(c.z - sh[2], c.x) * 260)))[:, None]) * (1 - .4 * np.exp(-((t - hem + .073) / .004) ** 2) * under)[:, None]
        c.imprint('name', (cx, cy - .024), .070); c.imprint('badge', (cx, cy), .026); c.imprint('name', (0, sh[1] - .075), .25, False); return col, c.of(g) * .85, .80 + .04 * under
    def ribbed(c):
        rim_ = c.ouv[:, 1].max(); stitch = np.exp(-((c.ouv[:, 1] - rim_ + .0075) / .0006) ** 2); return COLOUR * 1.12 * (1 - .4 * stitch)[:, None], np.stack([0 * stitch, .08 * np.sin(c.ouv[:, 1] * 3000)], -1), .84
    def bar(c):
        x = np.abs(c.x); stitch = np.exp(-((x - .0125) / .0005) ** 2) * (.6 + .4 * np.sin(c.y * 2600)); mid = np.exp(-((c.y - top + .034) / .0005) ** 2) * 0; return COLOUR * 1.05 * (1 - .45 * (stitch + mid))[:, None], np.zeros((len(x), 2)), .80
    def shell(c):
        return ACCENT * .66 * (.75 + .25 * smooth(.001, .004, c.ouv[:, 1]))[:, None], np.zeros((len(c.p), 2)), .30
    (chest, l1), (rest, l2) = carve(shirt, lambda p, n: (p[:, 0] > cx - .046) & (p[:, 0] < cx + .046) & (np.abs(p[:, 1] - cy + .010) < .032) & (n[:, 2] > .2))
    return [Piece(rest, cloth, 2900, size=1., lock=l2 | edges(rest), grain=.006), Piece(chest, cloth, 320, size=3.4, lock=l1), Piece(fold, ribbed, 0, size=1.1), Piece(strip_, bar, 0, size=1.4), Piece(dots, shell, 0, size=1.2, weave=0.), trousers(jeans, 'outfit_male_casualsuit06', (.030, .031, .035))], shirt, fold


def trousers(part, name, rgb, k=.6):
    im, g = grey(name + '.jpg'), bumps(name + '_normal.jpg')
    def paint(c):
        lum = c.of(im)[:, 0]; lum = (lum / np.median(lum)) ** k; return np.array(rgb) * (lum * folded(c))[:, None], c.of(g), .86
    return Piece(part, paint, 1100, size=.55)


def headset(shirt, fold, coat=None, ring=None):
    """Hanging round the neck: band behind, a cup on each collarbone with its cushion against the shirt, a microphone on a boom. With `ring`, a colour, they are for listening only."""
    tree = tree_of((shirt.p, shirt.tri)); both = tree_of((shirt.p, shirt.tri), (fold.p, fold.tri), *([(coat.p, coat.tri)] if coat else [])); parts, kinds = [], []; up_ = bone('upper'); spots = []
    shell = [(.0010, .0320), (.0080, .0315), (.0150, .0275), (.0188, .0200), (.0172, .0180), (.0172, .0150), (.0190, .0138), (.0196, .0005)]; pad = [(-.0150, .0205), (-.0180, .0265), (-.0160, .0340), (-.0080, .0375), (.0010, .0320)]
    for s in (-1, 1):
        at, n, _, _ = both.find_nearest(Vector((s * (.096 if coat else .118), fold.p[:, 1].mean() - .074, .13))); n = unit(np.array(n) + [s * .25, .15, .55]); o = over(both, [np.array(at) + n * .020], .019)[0]; spots.append((o, n))
        parts += [lathe(o, n, shell, up_, 18, 1.16), lathe(o, n, pad, up_, 18, 1.16)]; kinds += [1, 2]
    (a, na), (b, nb) = spots; high = fold.p[:, 1].max(); yoke = [z + n * .010 + [0, .040, -.004] for z, n in spots]; path = smoothly([yoke[0], yoke[0] + [.004, .034, -.022], [-.086, high - .004, .012], [-.052, high + .004, -.044], [0, high + .006, -.062], [.052, high + .004, -.044], [.086, high - .004, .012], yoke[1] + [-.004, .034, -.022], yoke[1]], 25); path = over(both, path, .008)
    for k in range(8):                                            # drawn straight over whatever pushed it out
        path[1:-1] = path[1:-1] * .5 + (path[:-2] + path[2:]) * .25; path = over(both, path, .008) if k < 6 else path
    parts.append(tube(path, np.interp(np.linspace(-1, 1, 25) ** 2, [0, .5, .8, 1], [.0085, .0085, .0060, .0060]), up_, 7, flat=.62)); kinds.append(3)
    for o, n in spots:                                            # the fork that holds the cup
        parts.append(tube(smoothly([o + n * .010 + [0, .043, -.004], o + n * .017 + [0, .034, 0], o + n * .0205 + [0, .018, 0], o + n * .0205], 6), [.0042, .0044, .0050, .0056, .0062, .0040], up_, 6, flat=.8)); kinds.append(4)
    if ring:
        return radio(parts, kinds, ring)
    hub = b + nb * .0215; arm = smoothly([hub, hub + [-.012, -.030, .010], hub + [-.034, -.054, .016], hub + [-.056, -.062, .016]], 9); arm = over(both, arm, .010); parts += [lathe(b + nb * .019, nb, [(0, .0105), (.0045, .0100), (.0055, .0080), (.0055, .0004)], up_, 12), tube(arm, .0019, up_, 6)]; kinds += [4, 5]
    d = unit(arm[-1] - arm[-2]); parts.append(lathe(arm[-1] + d * .006, d, [(-.0095, .0010), (-.0080, .0048), (-.0030, .0075), (.0030, .0075), (.0080, .0048), (.0095, .0008)], up_, 10, up=(0, 0, 1))); kinds.append(6)
    return radio(parts, kinds)


def radio(parts, kinds, tint=None):
    """The black plastic of a headset, a ring in the team's second colour, or in `tint`."""
    kind = np.concatenate([np.full(len(q.p), k) for q, k in zip(parts, kinds)]); ouv = np.concatenate([q.ouv + [0, i * .5] for i, q in enumerate(parts)]); q = parts[0].join(*parts[1:]); q.ouv = ouv; order = np.array(kinds)
    def paint(c):
        i = np.floor(c.ouv[:, 1] / .5 + 1e-6).astype(int).clip(0, len(order) - 1); h = c.ouv[:, 1] - i * .5; k = order[i]; ring = (k == 1) & (h > .0265) & (h < .0315); grain = c.cloud(900, 4)
        col = np.select([ring[:, None], (k == 2)[:, None], (k == 3)[:, None], (k == 6)[:, None]], [ACCENT * .8 if tint is None else np.array(tint), np.array([.016, .016, .018]) * (1 + .3 * grain)[:, None], np.tile([.020, .021, .024], (len(k), 1)), np.array([.010, .010, .011]) * (1 + .5 * grain)[:, None]], np.array([.030, .032, .037]))
        return col, np.stack([grain, c.cloud(900, 5)], -1) * np.where(k == 6, .5, np.where(k == 2, .10, 0.))[:, None], np.select([ring, k == 1, k == 2, k == 4, k == 6], [.45, .34, .58, .32, .95], .55)
    return Piece(q, paint, 0, size=.62, weave=0.)
