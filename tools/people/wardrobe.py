"""Clothes, hands and shoes: pieces made elsewhere, cut, put together on one picture, and painted over.

A piece is a `Part` with `ouv`, its place on the picture it came with, and a
painter: given every pixel's place in the room it returns colour, slope and
roughness. `dress` lays all of a person's pieces out on one sheet.
"""
from figure import *
import PIL.Image as I
import PIL.ImageDraw as D
import PIL.ImageFont as F

NAVY, ICE = linear(np.array([0x0e, 0x3b, 0x5c]) / 255.) * [.75, .62, .55], linear(np.array([0x8f, 0xd6, 0xff]) / 255.)
ORANGE, BLUE = linear(np.array([0xec, 0x54, 0x06]) / 255.), linear(np.array([0x3c, 0x96, 0xff]) / 255.)
CHALK = np.array([.72, .72, .70])


class Piece:
    def __init__(self, part, paint, tris, size=1., skin=0., grain=.004, lock=None, weave=1.):
        self.part, self.paint, self.tris, self.size, self.skin, self.grain, self.lock, self.weave = part, paint, tris, size, skin, grain, lock, weave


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


def choose(part, keep):
    """The triangles whose corners are all in `keep`."""
    t = part.tri[keep[part.tri].all(1)]; used, inv = np.unique(t, return_inverse=True)
    q = Part(part.name, part.p[used], part.n[used], part.uv[used], inv.reshape(-1, 3), part.w[used], {}, None if part.extra is None else part.extra[used], None if part.src is None else part.src[used])
    q.ouv = part.ouv[used]; return q


def garment(name, v, w, M):
    q = proxy(name, v, w, M); q.ouv = q.uv.copy(); q.shapes = {}; return q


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


class Pixels:
    """What a painter gets: for the pixels of one piece, where they are."""

    def __init__(self, piece, size, tree):
        q = piece.part; who, bary = raster(q.uv, q.tri, size); self.on = who >= 0; k = q.tri[who[self.on]]; b = bary[self.on]
        mix = lambda a: (a[k] * b[..., None]).sum(1) if a.ndim > 1 else (a[k] * b).sum(1)
        self.p, self.n, self.ouv, self.lab = mix(q.p), unit_rows(mix(q.n)), mix(q.ouv), islands(q)[k[:, 0]]; self.w = mix(q.w)
        self.ao = mix(rays(q.p, q.n, tree, 32, .22)).clip(0, 1); self.x, self.y, self.z = self.p.T

    def of(self, img):
        return sample(img, self.ouv)

    def cloud(self, f, seed=0):
        return noise(self.p, f, seed)


def dress(pieces, tree, tmp, thin, size=1024):
    """One part and its two pictures."""
    lay_out(pieces, size); colour, bump, on = np.zeros((size, size, 3)), np.zeros((size, size, 3)), np.zeros((size, size), bool); bump[...] = (.5, .5, .8); parts = []
    for piece in pieces:
        q = piece.part; low = thin(q, piece.tris, tmp, grain=piece.grain, lock=piece.lock) if piece.tris and piece.tris < len(q.tri) else q
        c = Pixels(piece, size, tree); col, slope, rough = piece.paint(c); nm, _ = relief(q, low, size); s = nm[c.on][:, :2] + slope; s /= np.maximum(1, np.linalg.norm(s, axis=1) / .95)[:, None]
        dark = np.stack([c.ao ** .8, c.ao ** .95, c.ao], -1) if piece.skin else (c.ao ** .9)[:, None]
        colour[c.on] = stored(col * dark); bump[c.on] = np.c_[s * .5 + .5, np.broadcast_to(rough, len(col))]; on |= c.on
        low.extra = np.tile([piece.skin, piece.weave, 1., 1.], (len(low.p), 1)); low.shapes = {}; low.name = 'wear'; parts.append(low)
    return parts[0].join(*parts[1:]), spread(colour, on), spread(bump, on)


# --- painters ---------------------------------------------------------------

def bumps(file, k=1.):
    """The slopes of a normal picture. Its green points up the page, ours down."""
    a = np.asarray(I.open(DATA + 'textures/' + file).convert('RGB'), 'f4') / 255 * 2 - 1; return a[..., :2] * [k, -k]


def grey(file):
    return linear(picture(DATA + 'textures/' + file)).mean(-1, keepdims=True)


def lettering(text, height=96, gap=.10):
    """Block capitals, as a picture of how much ink there is."""
    f = F.load_default(height); d = D.Draw(I.new('L', (8, 8))); widths = [d.textlength(ch, f) for ch in text]; w = int(sum(widths) + gap * height * len(text)); im = I.new('L', (w, int(height * 1.2)), 0); d = D.Draw(im); x = 0
    for ch, k in zip(text, widths):
        d.text((x, 0), ch, 255, f, stroke_width=height // 32); x += k + gap * height
    a = np.asarray(im, 'f4') / 255; rows = np.nonzero(a.max(1) > .1)[0]; cols = np.nonzero(a.max(0) > .1)[0]; return a[rows[0]:rows[-1] + 1, cols[0]:cols[-1] + 1]


def bird(size=256):
    """The team's mark: a falcon hanging on the wind, in three strokes."""
    im = I.new('L', (size, size), 0); d = D.Draw(im); s = size / 100.
    for pts in ([(4, 30), (40, 40), (52, 56), (34, 52)], [(96, 22), (58, 40), (50, 56), (66, 52)], [(44, 48), (56, 48), (53, 72), (62, 84), (50, 79), (38, 84), (47, 72)]):
        d.polygon([(x * s, y * s) for x, y in pts], fill=255)
    return np.asarray(im, 'f4') / 255


def stamp(c, col, img, at, wide, rgb, front=True, k=.94, tilt=0.):
    """Prints a picture on whatever faces that way. `at` is its middle, across and up."""
    h = wide * img.shape[0] / img.shape[1]; s = 1 if front else -1; x, y = (c.x - at[0]) * s, c.y - at[1]; x, y = x * math.cos(tilt) + y * math.sin(tilt), y * math.cos(tilt) - x * math.sin(tilt)
    u, v = x / wide + .5, .5 - y / h; m = (u > 0) & (u < 1) & (v > 0) & (v < 1) & (c.n[:, 2] * s > .1); a = np.zeros(len(col)); a[m] = sample(img[..., None], np.stack([u[m], v[m]], -1))[:, 0] * k
    return col * (1 - a[:, None]) + np.array(rgb) * a[:, None]


def strip(rows, w, closed=False):
    """A sheet through rows of points, for collars and straps. Seen from both sides."""
    rows = np.array(rows); m, n = rows.shape[:2]; k = n if not closed else n + 1; g = np.concatenate([rows, rows[:, :1]], 1) if closed else rows; p = g.reshape(-1, 3)
    t = np.array([q for j in range(m - 1) for i in range(k - 1) for q in ((j * k + i, (j + 1) * k + i, (j + 1) * k + i + 1), (j * k + i, (j + 1) * k + i + 1, j * k + i + 1))])
    along = np.r_[0, np.cumsum(np.linalg.norm(np.diff(g, axis=1), axis=2).mean(0))]; up = np.r_[0, np.cumsum(np.linalg.norm(np.diff(g, axis=0), axis=2).mean(1))]
    uv = np.stack([np.tile(along, m), np.repeat(up, k)], 1); ww = np.asarray(w, float); ww = np.tile(ww, (len(p), 1)) if ww.ndim == 1 else ww
    q = Part('wear', p, vertex_normals(p, t), uv.copy(), t, ww); q.ouv = uv; return q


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


# --- things people wear -----------------------------------------------------

def hands(v, w, M, spec, sleeves):
    """Skin from inside the sleeve to the fingertips. `sleeves` is how far down the arm the cloth goes: 0 shoulder, 1 elbow, 2 wrist."""
    f, t = faces_of(BASE); uv = BASE.uvs.reshape(-1, 2); p = skin(v, w, M) * .1; J = joints(v); k = np.full(len(v), -1.)
    for s in 'LR':
        a, b, c = (J[f'{n}.{s}____head'] for n in ('upperarm01', 'lowerarm01', 'wrist')); sg = v[:, 0] * (1 if s == 'L' else -1) > 0
        d1, d2 = (v - a) @ (b - a) / ((b - a) @ (b - a)), (v - b) @ (c - b) / ((c - b) @ (c - b)); arm = share(w, 'upperarm', 'lowerarm', 'wrist', 'metacarpal', 'finger') > .6; k = np.where(sg & arm, np.where(d1 < 1, d1, 1 + np.maximum(d2, 0)), k)
    ok = [i for i, a in enumerate(f) if max(a) < CHEST and min(k[j] for j in a) > sleeves]
    src, cuv, tri = split([f[i] for i in ok], [np.stack([uv[t[i]][:, 0], 1 - uv[t[i]][:, 1]], 1) for i in ok]); whole = np.array(fan([a for a in f if max(a) < CHEST])); n = vertex_normals(p, whole)
    q = Part('wear', p[src], n[src], cuv.copy(), tri, to_rig(w)[src]); q.ouv = cuv; q.k = k[src]; img = picture(DATA + 'textures/skin_' + spec['skin'] + '.jpg'); lin = linear(img)
    def paint(c):
        col = c.of(lin); ref = np.median(col, 0); aim = np.array(spec.get('complexion', (.47, .285, .205))) * [.98, .94, .92]; col = aim * (col / ref) ** 1.15
        palm = smooth(.1, .8, -(c.n[:, 0] * np.sign(c.x))) * (c.w[:, [i for i, b in enumerate(RIG) if b[0][:-1] in ('hand', 'thumb', 'index', 'middle', 'ring', 'thumbTip', 'indexTip', 'middleTip', 'ringTip')]].sum(1)); col = col * np.stack([1 + .04 * palm, 1 - .10 * palm, 1 - .10 * palm], -1)
        big = c.of(img).mean(-1); veins = c.cloud(60, 3) * .05; slope = np.zeros((len(col), 2)); return col * (1 + veins)[:, None] * (.9 + .2 * (big - big.mean()))[:, None], slope, .60
    return Piece(q, paint, spec.get('hand_tris', 1500), size=1.5, skin=1., grain=.003, weave=.35)


def shoes(kind, v, w, M, tint, shine=.42, bump=None):
    q = garment('shoes_' + kind, v, w, M); im = linear(picture(DATA + 'textures/outfit_' + kind + '.jpg')); g = bumps(bump) if bump else None
    def paint(c):
        col = c.of(im); lum = col.mean(-1, keepdims=True); mixed = (col * tint[1] + lum * np.array(tint[0]) * (1 - tint[1])) if len(tint) == 2 else col
        return mixed, c.of(g) * .8 if bump else np.zeros((len(col), 2)), shine
    return Piece(q, paint, 1100, size=.6, weave=.15)


def polo(v, w, M, spec):
    """A team shirt: navy, ice blue over the shoulders, a collar, and the name."""
    q = garment('outfit_male_casualsuit06', v, w, M); lab = islands(q); y = np.array([q.p[lab == i, 1].mean() for i in range(lab.max() + 1)]); legs = np.isin(lab, [i for i in range(len(y)) if y[i] < .12 and np.ptp(q.p[lab == i, 1]) > .4])
    shirt, jeans = choose(q, ~legs), choose(q, legs); g = bumps('outfit_male_casualsuit06_normal.jpg'); J = joints(v); neck = (M[NAMES.index('neck01')] @ np.r_[J['neck01____head'], 1])[:3] * .1; sh = (M[NAMES.index('upperarm01.L')] @ np.r_[J['upperarm01.L____head'], 1])[:3] * .1
    loop = rim(shirt, lambda a: a[:, 1].mean() - 9 * (np.ptp(a[:, 0]) > .3)); front = loop[np.argmax(loop[:, 2])]; n = 44; base = evenly(loop, n, [0, front[1], front[2] + .05]); mid = base.mean(0); a = np.linspace(0, 1, n, endpoint=False); ahead = np.abs(np.cos(math.pi * a)) ** 6
    out = base - mid; out[:, 1] = 0; out = unit_rows(out); base = np.r_[base, base[:1]]; out = np.r_[out, out[:1]]; ahead = np.r_[ahead, ahead[:1]]; ends = np.zeros(n + 1); ends[0], ends[-1] = -1, 1
    split_ = np.stack([ends * -.011, 0 * ends, 0 * ends], 1); U = np.array([0, 1., 0]); stand = .021 - .010 * ahead
    top = base - out * .006 + U * stand[:, None] + split_ * .6; fold = top + out * .0045 + U * .0025; fall = base + out * (.0135 + .006 * ahead)[:, None] - U * (.010 + .026 * ahead)[:, None] + split_ * 2.2 + np.array([0, 0, .004]) * ahead[:, None]
    half = (fold + fall) / 2 + out * .0035; wc = shirt.w[nearest(shirt, base)]; collar = strip([base + out * .002 - U * .004, top, fold, half, fall, fall - out * .0022 + U * .001], np.tile(wc, (6, 1)))
    if ((collar.p - np.tile(mid, (len(collar.p), 1))) * collar.n)[len(base) * 3:len(base) * 5].sum() < 0:
        collar.tri, collar.n = collar.tri[:, ::-1], -collar.n
    word, mark = lettering('KESTREL'), bird(); cy = sh[1] - .115
    def cloth(c):
        col = np.tile(NAVY, (len(c.p), 1)) * (1 + .06 * c.cloud(30, 2))[:, None]
        yoke = c.y - (sh[1] - .022 - .16 * np.abs(c.x - 0).clip(0, .3)); arm = c.w[:, [BONE['armL'], BONE['armR']]].sum(1)
        band = smooth(-.0015, .0015, .0085 - np.abs(yoke + .012)) * (np.abs(c.x) < sh[0] + .02); col = col * (1 - band[:, None]) + ICE * .85 * band[:, None]
        hem = smooth(.5, .55, arm) * 0; col = col * (1 - hem[:, None])
        placket = (np.abs(c.x) < .0125) & (c.n[:, 2] > .2) & (c.y > front[1] - .125); col = np.where((placket & (np.abs(np.abs(c.x) - .0118) < .0011))[:, None], col * .55, col)
        for k in (.048, .082, .116):
            d = np.hypot(c.x, c.y - front[1] + k); col = np.where(((d < .0048) & (c.n[:, 2] > .2))[:, None], ICE * (.45 + 60 * d)[:, None], col)
        col = stamp(c, col, word, (.082, cy), .072, CHALK); col = stamp(c, col, mark, (.082, cy + .030), .034, ICE); col = stamp(c, col, word, (0, sh[1] - .10), .25, CHALK, front=False)
        return col, c.of(g) * .85, .82
    def ribbed(c):
        edge = c.ouv[:, 1] / c.ouv[:, 1].max(); line = smooth(.02, .0, np.abs(edge - .86)); col = np.tile(NAVY * 1.05, (len(c.p), 1)); return col * (1 - line[:, None]) + ICE * .8 * line[:, None], np.stack([0 * edge, .10 * np.sin(c.ouv[:, 1] * 2600)], -1), .85
    return [Piece(shirt, cloth, 2300, size=1.15), Piece(collar, ribbed, 0, size=1.3), trousers(jeans, 'outfit_male_casualsuit06', (.030, .031, .035))], shirt


def trousers(part, name, rgb, k=.6):
    im, g = grey(name + '.jpg'), bumps(name + '_normal.jpg')
    def paint(c):
        lum = c.of(im)[:, 0]; lum = (lum / np.median(lum)) ** k; return np.array(rgb) * lum[:, None], c.of(g), .86
    return Piece(part, paint, 1500, size=.62)


def headset(neck, w_from):
    """Round the back of the neck, the cups on the collarbones."""
    a = np.linspace(-1, 1, 19); t = a * math.radians(118); c = np.array([0, neck[1] + .012, neck[2] - .012]); path = np.stack([np.sin(t) * .088, -.030 * np.abs(a) ** 2.2 + .026 * (1 - a ** 2), -np.cos(t) * .080 + .022 * np.abs(a) ** 3], 1) + c
    band = tube(path, .0062, bone('upper'), 7, flat=.55); cups = []
    for s in (-1, 1):
        e = path[0 if s < 0 else -1]; ax = unit(np.array([s * .55, .30, .78])); o = e + np.array([s * .010, -.030, .012]); prof = [(-.020, .001), (-.020, .030), (-.010, .036), (.004, .036), (.014, .031), (.019, .020), (.019, .0005)]
        u = unit(np.cross(ax, [0, 1, 0])); vv = np.cross(ax, u); b = np.linspace(0, 2 * math.pi, 16, endpoint=False); rows = [o + ax * h + r * (np.cos(b)[:, None] * u + np.sin(b)[:, None] * vv * 1.18) for h, r in prof]; q = strip(rows, bone('upper'), closed=True)
        if ((q.p - o) * q.n).sum() < 0:
            q.tri, q.n = q.tri[:, ::-1], -q.n
        cups.append(q)
    e = path[-1]; mic = tube([e + [.012, -.030, .03], e + [.004, -.062, .040], e + [-.020, -.088, .044], e + [-.038, -.094, .044], e + [-.050, -.094, .043]], np.array([.0022, .0022, .0022, .0062, .0060]), bone('upper'), 6)
    ouv = [q.ouv for q in (band, *cups, mic)]; q = band.join(*cups, mic); q.ouv = np.concatenate([o + [0, i * 1.] for i, o in enumerate(ouv)]); mark = q.ouv
    def paint(c):
        k = np.floor(c.ouv[:, 1]); h = c.ouv[:, 1] - k; ring = (k > 0) & (k < 3) & (h > .062) & (h < .070); return np.where(ring[:, None], ICE * .8, np.where(((k > 0) & (k < 3) & (h < .040))[:, None], np.array([.012] * 3), np.array([.022, .023, .026]))), np.zeros((len(c.p), 2)), np.where((k > 0) & (h > .07), .35, .55)
    return Piece(q, paint, 0, size=.55, weave=0.)
