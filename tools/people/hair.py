"""Hair, as a few thousand strands on thin ribbons.

A style says, for any place on the scalp, which way the hair is combed, how long
it is and how far it stands off the head. The ribbons are then laid one step at
a time: they fall, they bend towards the comb, and they never go into the skull.
"""
from figure import *

STRIPS = 8                          # locks side by side in the picture
KIND = dict(full=(0, 2), lock=(2, 4), thin=(4, 8), thick=(0, 4))      # closed but for its tips, a lock with gaps, a few strands


def strands(w, h, n, r, wide, ends=(.45, 1.), squeeze=.3, roots=.12, k=3, close=0., rise=.07):
    """One lock, w by h, roots at the top: which strand it is, how light, how solid. `close` is how far down there is hair behind the strands, so that nothing shows between them."""
    W = w * k; solid, light, name = np.zeros((h, W)), np.full((h, W), .5), np.full((h, W), .5); y = np.arange(h) / h; g0 = (.42, .95)
    if close:                                                       # strands of nearly one colour, gathered in three or four soft waves
        g0 = (.50, .80); u = (np.arange(W) + .5) / W; tip = close + (1 - close) * np.interp(u * 17, np.arange(19), r.rand(19)); mid = np.abs(u - .5)[None] * 2; room = (1 - .10 * y ** 2 - .05 * np.interp(y * 6, np.arange(8), r.rand(8)))[:, None]
        solid = smooth(room, room - .09, mid) * smooth(tip[None], tip[None] - (1 - close) * 1.2, y[:, None]); light[:] = .60 + .07 * np.sin(u * 2 * math.pi * r.uniform(2.6, 3.6) + r.uniform(0, 6))[None] - .10 * mid ** 3
    for i in np.argsort(r.rand(n)):
        c = .06 + .88 * (i + .5 + r.uniform(-.5, .5)) / n; end, start = r.uniform(*ends), r.uniform(-.06, roots); bow = r.uniform(-.06, .06) * (.4 if close else 1); who = r.rand()
        x = (.5 + (c - .5) * (1 - squeeze * y ** 1.5) + bow * y ** 2 + .014 * np.sin(y * r.uniform(2, 7) + r.uniform(0, 6)) * y) * W
        half = k * wide * r.uniform(.55, 1.3) * smooth(end, end - .55, y) ** .8 * smooth(start, start + .08, y); g = r.uniform(*g0)
        lo = np.floor(x - half - 1).astype(int)
        for j in range(int(2 * half.max() + 4)):
            px = lo + j; a = np.clip(half + .5 - np.abs(px + .5 - x), 0, 1) * (half > .25); rows = np.nonzero((px >= k) & (px < W - k) & (a > 0))[0]; q, a = px[rows], a[rows]; tint = a * (.55 if close else 1.)
            shade = g * (1 - .5 * (np.abs(q + .5 - x[rows]) / np.maximum(half[rows], .5)).clip(0, 1) ** 2 * (.4 if close else 1.)); light[rows, q] = light[rows, q] * (1 - tint) + shade * tint; name[rows, q] = name[rows, q] * (1 - a) + who * a; solid[rows, q] = np.maximum(solid[rows, q], a)
    if close:                                                       # and it begins as softly as it ends, or every lock shows where it was put on
        solid *= smooth(rise * .15, .02 + rise * np.interp(u * 23, np.arange(25), r.rand(25)), y[:, None])
    f = lambda a: a.reshape(h, w, k).mean(-1); s = f(solid); d = np.maximum(f(solid), 1e-3)
    return np.stack([f(name * solid) / d, f(light * solid) / d, s], -1), s


def locks(w=1024, h=512, seed=5):
    """The shared picture. Red says which strand, green how light it is, alpha whether it is there."""
    r = np.random.RandomState(seed); cell = w // STRIPS; out = np.zeros((h, w, 4))
    for s in range(STRIPS):
        full, lock = s < KIND['full'][1], s < KIND['lock'][1]
        a, on = strands(cell, h, 64, r, 1.15, (.80, 1.), .10, .05, close=.93) if full else strands(cell, h, 52, r, 1.25, (.75, 1.), .20, .20, close=.84, rise=.30) if lock else strands(cell, h, 17, r, .95, (.5, 1.), .15, .34); a = spread(a, on > .25, 10)
        out[:, s * cell:(s + 1) * cell] = np.concatenate([a[..., :2], a[..., 1:2], on[..., None]], -1)
    return out


def flat(d, m):
    return unit_rows(d - m * (d * m).sum(1, keepdims=True))


class Scalp:
    """Where hair grows on one head, and how to walk on it."""

    def __init__(self, spec, part):
        from mathutils.bvhtree import BVHTree
        self.part, self.eye = part, (part.J['eye.L____head'] + part.J['eye.R____head']) * .05; self.shift = (part.p - part.rest)[part.rest[:, 1] > self.eye[1]].mean(0)
        self.tree = BVHTree.FromPolygons(part.p.tolist(), part.tri.tolist()); self.mask = hair_masks(part.rest, part.J, spec.get('hairline', 0.))[2]
        top = part.p[:, 1].max(); self.mid = np.array([0, top - .105, part.p[part.p[:, 1] > top - .1][:, 2].mean()])

    def foot(self, pts):
        near = [self.tree.find_nearest(Vector(z)) for z in pts]; return np.array([z[0] for z in near]), np.array([z[1] for z in near])

    def roots(self, r, n, weight):
        """Places picked by area times `weight`, a number per vertex, and the mask there."""
        t = self.part.tri; a, b, c = (self.part.p[t[:, k]] for k in range(3)); area = np.linalg.norm(np.cross(b - a, c - a), axis=1) * weight[t].mean(1); i = r.choice(len(area), n, p=area / area.sum()); u, v = np.sqrt(r.rand(n)), r.rand(n); k = np.stack([1 - u, u * (1 - v), u * v], 1)
        pos = (self.part.p[t[i]] * k[..., None]).sum(1); return pos, (self.mask[t[i]] * k).sum(1)

    def local(self, pos):
        return pos - self.shift - self.eye

    def lay(self, r, pos, comb, length, lift, layer, style, steps):
        """Walks every ribbon from its root to its tip. All of them leave the skin close to it and rise to their layer, so that a lock begins under the others and not on top of them."""
        n = len(pos); nrm = self.foot(pos)[1]; at_ = (np.arange(steps + 1) / steps) ** style.get('root', 1.); tan = flat(comb, nrm); d = unit_rows(tan * np.cos(lift)[:, None] + nrm * np.sin(lift)[:, None]); off = layer.get('off', .001); base = np.minimum(off, r.uniform(.0003, .0016, n)); at = pos + nrm * base[:, None]; line, norms, dirs = [at], [nrm], [d]
        sweep = getattr(style.get('comb'), 'sweep', None); side = np.where(self.local(pos)[:, 0] > (sweep or (0, 0))[0], 1., -1.)
        wave, phase, full, clump = layer['rand']; fall = style.get('fall', .25) * layer.get('fall', 1.); low = self.eye[1] + self.shift[1] - .045
        for k in range(steps):
            t = at_[k + 1]; seg = length * (t - at_[k]); far = (length * t)[:, None]
            d = unit_rows(d + tan * layer.get('hold', .30) + np.array([0, -1., 0]) * fall * (t if length.max() < .15 else .25 + .75 * t) * (length / .06)[:, None].clip(.2, 3) + clump * .5 + np.cross(d, nrm) * (wave * np.sin(phase + far[:, 0] * style.get('waves', 100.)))[:, None])
            if sweep:                                               # off the forehead to the temple, and only there down
                q = self.local(at); over = smooth(sweep[1], sweep[1] - .022, side * q[:, 0]) * smooth(-.055, -.025, q[:, 2]) * smooth(.080, .058, q[:, 1]); d = unit_rows(d + over[:, None] * np.stack([side * 2.2, 0 * over + .25, 0 * over - .3], 1))
            at = at + d * seg[:, None]; near, nrm2 = self.foot(at); gap = ((at - near) * nrm2).sum(1); want = off + (base - off) * smooth(1., 0., far[:, 0] / np.minimum(.035, length * .5)) + (.0035 if length.max() > .15 else .0012) * t + style.get('puff', 0.) * np.sin(np.minimum(1, far[:, 0] / .07) * math.pi * .62) * full
            at = at + nrm2 * (np.maximum(want - gap, 0) - np.maximum(gap - want - .002, 0) * style.get('cling', 0.) * (at[:, 1] > low + .012))[:, None]; at = at - unit_rows((at - self.mid) * [1, 0, 1]) * (style.get('turn', 0.) * smooth(low + .055, low - .035, at[:, 1]) * seg)[:, None]; d = unit_rows(at - line[-1]); nrm = unit_rows(nrm * .4 + nrm2 * .6); tan = flat(tan, nrm); line.append(at); norms.append(nrm); dirs.append(d)
        return np.array(line), np.array(norms), np.array(dirs)

    def sheet(self, name, L, Nn, D, wide, taper, tilt, uv, extra):
        """The ribbons as one part. `uv(e, t)` places them on the picture, `extra(t)` is what the light needs to know."""
        m, n = L.shape[:2]; s = unit_rows(np.cross(D, Nn).reshape(-1, 3)).reshape(m, n, 3); s = s * np.cos(tilt)[None, :, None] + Nn * np.sin(tilt)[None, :, None]; out = unit_rows((L - self.mid).reshape(-1, 3)).reshape(m, n, 3); nn = unit_rows((Nn * .28 + out * .72).reshape(-1, 3)).reshape(m, n, 3)
        P, N, U, X = [], [], [], []
        for k in range(m):
            t = k / (m - 1); half = (wide * (1 - taper * t ** 1.5) / 2)[:, None]
            for e in (-1, 1):
                P.append(L[k] + s[k] * half * e); N.append(unit_rows(nn[k] + s[k] * e * .30)); U.append(uv(e, t)); X.append(extra(t))
        i = np.arange(n); at = lambda k, e: (k * 2 + e) * n + i; T = np.concatenate([np.stack(q, 1) for k in range(m - 1) for q in ((at(k, 0), at(k + 1, 0), at(k, 1)), (at(k, 1), at(k + 1, 0), at(k + 1, 1)))])
        P, N = np.concatenate(P), np.concatenate(N); g = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); back = (g * N[T[:, 0]]).sum(1) < 0; T[back] = T[back][:, ::-1]      # two faces but one light: turned to look away from the head
        ww = np.zeros((len(P), len(RIG))); ww[:, BONE['head']] = 1; q = Part(name, P, N, np.concatenate(U), T, ww, extra=np.concatenate(X)); q.grid = (m, n); return q


def ribbons(spec, part, style, seed=2):
    """The hair of one head. `extra`: brightness, share of light strands, unused, how deep it lies."""
    r = np.random.RandomState(seed); S = Scalp(spec, part); parts = []; bare = style.get('bare', .004); k = smooth(.45, .95, S.mask); near = smooth(-.05, -.03, S.local(part.p)[:, 2]) * .5 + .5; grow = k * (1 + style.get('edge', 1.) * near * smooth(1., .7, k) * smooth(.05, .4, k))
    if 'seam' in style:                                             # it falls away to both sides there, and the skin would show
        q = S.local(part.p); full = style.get('seam_full', 1.6); grow = grow * (1 + full * np.exp(-((q[:, 0] - style['seam'][0]) / .010) ** 2) * smooth(.06, .09, q[:, 1]) + (full * np.exp(-((q[:, 2] - style['seam'][1]) / .010) ** 2) * smooth(.06, .09, q[:, 1]) if len(style['seam']) > 1 else 0))
    for layer in style['layers']:
        n = layer['count']; pos, m = S.roots(r, n, grow); comb, length, lift = style['comb'](S.local(pos), r, layer); far = lone(pos); ok = (length > .002) & (far < style.get('lone', 1.9) * np.median(far)) & (m > (.94 if layer is style['layers'][0] else .72)); pos, comb, length, lift = (z[ok] for z in (pos, comb, length, lift)); n = len(pos); steps = layer.get('steps', 3)
        layer = {**layer, 'rand': (style.get('wave', 0.) * r.uniform(.5, 1.4, n), r.uniform(0, 6.28, n), r.uniform(.6, 1., n), r.normal(size=(n, 3)) * layer.get('mess', .10))}
        if 'cut' in style:                                          # let it all hang, then go round with the scissors
            line = S.local(S.lay(r, pos, comb, np.full(n, .32), lift, layer, style, 16)[0]); gone = style['cut'](line[0], line) - line[..., 1]; under = gone > 0; first = np.where(under.any(0), under.argmax(0), 16).clip(1); c = np.arange(n); g0, g1 = gone[first - 1, c], gone[first, c]; first = first - 1 + np.where(g1 > 0, (-g0 / np.where(g1 - g0 > 1e-9, g1 - g0, 1)).clip(0, 1), 1); length = np.minimum(length, .32 * (first.clip(.6) / 16) ** style.get('root', 1.) * r.uniform(.955, 1.015, n))
        L, Nn, D = S.lay(r, pos, comb, length, lift, layer, style, steps); wide = layer['wide'] * r.uniform(.7, 1.25, n)
        if 'cut' in style:
            keep_ = together(L - S.mid); L, Nn, D, wide, pos, n = L[:, keep_], Nn[:, keep_], D[:, keep_], wide[keep_], pos[keep_], int(keep_.sum())
        strip = r.randint(*KIND[layer.get('strip', 'thick' if layer.get('thick', True) else 'thin')], size=n); flip = np.where(r.rand(n) < .5, -1, 1); tone_, depth, root = style['tone'](S.local(pos), r, n), layer.get('depth', 1.), layer.get('root', .80)
        parts.append(S.sheet('hair', L, Nn, D, wide, layer.get('taper', .35), r.normal(size=n) * layer.get('tilt', .25),
                             lambda e, t: np.stack([(strip + (e * flip * .5 + .5) * .94 + .03) / STRIPS, np.full(n, bare + (.996 - bare) * t)], 1), lambda t: np.c_[tone_, np.zeros(n), np.full(n, depth * (root + (1 - root) * t))]))
    parts += [tail(spec, part, style)] if 'tail' in style else []; parts += [coils(spec, part, style)] if 'coils' in style else []; parts += [wisps(spec, part, style)] if 'wisps' in style else []; q = parts[0].join(*parts[1:]) if len(parts) > 1 else parts[0]; q.sheets = [z.grid for z in parts]; low = smooth(-.10, -.16, S.local(q.p)[:, 1]) * style.get('drape', 0.); q.w[:, BONE['head']] -= low; q.w[:, BONE['neck']] = low; return q


def edging(spec, part, style, tile, seed=4):
    """The fine hairs along the hairline, down the sideburns and round the nape: blended, so there is no line where hair begins."""
    r = np.random.RandomState(seed); S = Scalp(spec, part); e = style.get('edging', {}); n = e.get('count', 300); pos, m = S.roots(r, n, smooth(.03, .25, S.mask) * smooth(1., .80, S.mask)); q = S.local(pos); layer = dict(off=.0005, mess=e.get('mess', .22), rand=(np.zeros(n), np.zeros(n), np.ones(n), r.normal(size=(n, 3)) * .15))
    comb, length, lift = style['comb'](q, r, layer); length = np.minimum(length, e.get('long', .017)) * r.uniform(.6, 1.1, n) * (.55 + .45 * smooth(.1, .7, m)); L, Nn, D = S.lay(r, pos, comb, length, lift * .45, layer, {**style, 'puff': 0.}, 1); i = r.randint(0, 4, n); flip = np.where(r.rand(n) < .5, -1, 1)
    base, light = np.array(style['rgb']), np.array(style['light']); two = style['tone'](q, r, n); rgb = (base + (light - base) * (r.rand(n) < two[:, 1] * 1.2)[:, None]) * (.4 + 1.2 * two[:, :1]); thick = e.get('a', .85) * (.45 + .55 * smooth(.05, .5, m))
    return S.sheet('fur', L, Nn, D, r.uniform(.006, .010, n), .2, r.normal(size=n) * .1, lambda s, t: tile(i, (s * flip * .5 + .5) * .96 + .02, np.full(n, .01 + .98 * t)), lambda t: np.c_[rgb * .72, thick])


def whiskers(spec, part, tile, seed=9):
    """A beard or a moustache, of the same fine hairs as the hairline. They grow on skin that moves, so they move with it."""
    from mathutils.kdtree import KDTree
    e = {**dict(count=700, long=.012, beard=1., tache=1., wide=(.0048, .0084)), **spec['whiskers']}; r = np.random.RandomState(seed); S = Scalp(spec, part); beard, tache, _ = hair_masks(part.rest, part.J, 0.); S.mask = np.maximum(beard * (e['beard'] > 0), tache * (e['tache'] > 0)); n = e['count']
    pos, m = S.roots(r, n, smooth(.12, .5, beard) * e['beard'] + smooth(.2, .6, tache) * e['tache'] * 1.6); q = S.local(pos); lip = smooth(-.070, -.062, q[:, 1]) * smooth(.040, .034, np.abs(q[:, 0])); d = np.stack([q[:, 0] * 6 + np.sign(q[:, 0]) * .9 * lip, -np.ones(n), .28 - .2 * lip], 1); low = smooth(-.070, -.105, q[:, 1])
    length = e['long'] * r.uniform(.55, 1.1, n) * (.45 + .55 * smooth(.2, .8, m)) * (1 - lip + lip * e.get('lip', .9)) * (.55 + .45 * np.maximum(low, lip)); layer = dict(off=.0004, mess=.2, rand=(np.zeros(n), np.zeros(n), np.ones(n), r.normal(size=(n, 3)) * .15))
    L, Nn, D = S.lay(r, pos, unit_rows(d + r.normal(size=(n, 3)) * .22), length, np.full(n, .42) * r.uniform(.6, 1.3, n), layer, dict(fall=.35), 1); i = r.randint(0, 4, n); flip = np.where(r.rand(n) < .5, -1, 1); base, light = np.array(e['rgb']), np.array(e['light']); rgb = base + (light - base) * (r.rand(n) ** 1.6)[:, None]
    q = S.sheet('fur', L, Nn, D, r.uniform(*e['wide'], n), .3, r.normal(size=n) * .2, lambda s, t: tile(i, (s * flip * .5 + .5) * .96 + .02, np.full(n, .01 + .98 * t)), lambda t: np.c_[rgb * (.55 + .45 * t), .92 * smooth(.05, .5, m)])
    k = KDTree(len(part.p)); [k.insert(z, j) for j, z in enumerate(part.p.tolist())]; k.balance(); at = np.array([k.find(z)[1] for z in pos.tolist()]); q.shapes = {name: np.tile(np.round(delta[at] / .0002) * .0002, (4, 1)) for name, delta in part.shapes.items()}; return q


def together(L, off=.018):
    """Which of the long ribbons lie with the others: one that stands off the rest by an ear leaves a hole in the outline."""
    cell = np.floor(np.arctan2(L[..., 0], L[..., 2]) / .35).astype(int) * 100 + np.floor(L[..., 1] / .02).astype(int); far = np.linalg.norm(L[..., [0, 2]], axis=-1); low = L[..., 1] < -.02; ok = np.ones(L.shape[1], bool)
    for c in np.unique(cell[low]):
        m = (cell == c) & low; ok[np.nonzero(m & (far > np.median(far[m]) + off))[1]] = False
    return ok


def lone(pos):
    """How far each root is from its fourth neighbour: a lock on its own looks like a mistake."""
    from mathutils.kdtree import KDTree
    k = KDTree(len(pos)); [k.insert(q, i) for i, q in enumerate(pos.tolist())]; k.balance(); return np.array([k.find_n(q, 5)[-1][2] for q in pos.tolist()])


def two_tone(share=0., temples=0., spread_=.06):
    """Per lock: how bright, and how many of its strands are the light colour. Grey comes in at the temples."""
    def f(q, r, n):
        at = share + temples * smooth(.040, .064, np.abs(q[:, 0])) * smooth(.075, .02, q[:, 1]); return np.stack([(.5 + r.uniform(-spread_, spread_, n) * .83), (at * r.uniform(.84, 1.16, n)).clip(0, 1)], 1)
    return f


def dirs(*rows):
    return np.array(rows, float)


def cropped(top=.036, side=.011, back=.015, part_side=1, forward=.75, across=.75, lift=.55, front=0.):
    """A short man's cut: longer on top and pushed across, close at the sides. `front` is how far the hair over the forehead goes up and back."""
    def comb(q, r, layer):
        """Which way, how long, how far off the head."""
        x, y, z = q[:, 0] * part_side, q[:, 1], q[:, 2]; n = len(q); up = smooth(.044, .074, y - .10 * (np.abs(q[:, 0]) - .055).clip(0)); rear = smooth(-.10, -.15, z); fore = smooth(-.055, -.012, z) * up
        on_top = np.stack([-across * part_side * np.ones(n), .1 + .5 * front * fore, (forward * smooth(-.16, -.05, z) + .1) * (1 - 1.35 * front * fore)], 1); on_top += part_side * dirs([.5, -.3, 0]) * smooth(.040, .056, x)[:, None] * 1.4
        flank = np.stack([0 * x, -1 + 0 * x, (-.55 + .25 * rear) + (1.5 - .3 * rear) * smooth(.02, .40, up) * smooth(-.13, -.09, z)], 1); d = flank * (1 - up)[:, None] + on_top * up[:, None]; burn = smooth(-.080, -.066, z) * smooth(.015, -.020, y)
        length = (side * (1 - rear) + back * rear) * (1 - up) + top * up * (1 - .25 * rear); length = length * (1 - .55 * burn) * r.uniform(.72, 1.12, n) * layer.get('long', 1.)
        return unit_rows(d + r.normal(size=(n, 3)) * layer.get('mess', .1)), length, (.16 + (lift - .16) * up + .30 * front * fore) * r.uniform(.7, 1.3, n)
    return comb


def slicked(top=.105, side=.045, lift=.12, rise=.22):
    """Combed straight back and kept there."""
    def comb(q, r, layer):
        x, y, z = q.T; n = len(q); up = smooth(.040, .068, y); d = np.stack([x * 2.2 * (1 - up), -.75 * (1 - up) + .25 * smooth(-.04, .0, z), -np.ones(n)], 1); rear = smooth(-.12, -.17, z)
        length = (side * (1 - up) + top * up) * (1 - .45 * rear) * r.uniform(.75, 1.1, n) * layer.get('long', 1.); return unit_rows(d + np.stack([0 * x, -.9 * rear, 0 * x], 1) + r.normal(size=(n, 3)) * layer.get('mess', .1)), length, (lift + rise * smooth(-.05, .0, z) * up) * r.uniform(.6, 1.3, n)
    return comb


def bob(part=.022, fringe=None):
    """Falls from a parting to where it is cut. `fringe` is how far back the hair over the forehead starts."""
    def comb(q, r, layer):
        x, y, z = q.T; n = len(q); ahead = smooth(-.125, -.085, z); s = np.where(x > part, 1., -1.) * ahead + (x / .055).clip(-1, 1) * (1 - ahead); high = smooth(.05, .10, y); d = np.stack([s * (.35 + .65 * high), -.9 + .75 * high, -.42 * smooth(-.02, -.12, z) * (1 - high) - .9 * high * (1 - ahead) + (.02 - .62 * high) * smooth(-.07, .0, z)], 1); lift = .16 * high + .05; length = np.full(n, .30)
        if fringe is None:                                          # off the forehead, and over to the sides
            f = smooth(-.045, -.010, z) * high; d = d + np.stack([s * 1.3, .25 + 0 * x, -.35 + 0 * x], 1) * f[:, None]; lift = lift + .16 * f
        if fringe is not None:
            f = smooth(fringe - .012, fringe + .004, z) * smooth(.062, .046, np.abs(x)) * smooth(.045, .06, y); d = d * (1 - f)[:, None] + np.stack([x * 3.5 + .12, -.10 * np.ones(n), np.ones(n)], 1) * f[:, None]; lift = lift * (1 - f) + .42 * f
        return unit_rows(d + r.normal(size=(n, 3)) * layer.get('mess', .06)), length, lift * r.uniform(.8, 1.2, n)
    comb.sweep = (part, .064) if fringe is None else None; return comb


def pulled(at=(0, .040, -.175), lift=.05):
    """Drawn back tight to where it is tied. `at` is seen from between the eyes."""
    def comb(q, r, layer):
        d = np.array(at) - q; far = np.linalg.norm(d, axis=1); round_ = d / far[:, None].clip(.01) + np.stack([0 * far, .55 * smooth(.02, .06, q[:, 1]) * smooth(.06, .14, far), 0 * far], 1)
        return unit_rows(round_ + r.normal(size=(len(q), 3)) * layer.get('mess', .03) * smooth(.01, .08, far)[:, None]), (far * 1.10 - .004).clip(.012), np.full(len(q), lift) * r.uniform(.6, 1.3, len(q))
    return comb


def tail(spec, part, style, seed=6):
    """What hangs from the tie, or with `knot` is wound up on it."""
    r = np.random.RandomState(seed); S = Scalp(spec, part); e = style['tail']; n = e.get('count', 110); at, nrm = S.foot([np.array(e['at']) + S.shift + S.eye]); at, nrm = at[0], unit_rows(nrm + [[0, .25, -.6]])[0]; a, k = r.uniform(0, 2 * math.pi, n), np.sqrt(r.rand(n)); side = np.array([1., 0, 0]); up = np.cross(nrm, side)
    ring = (np.cos(a) * k)[:, None] * side + (np.sin(a) * k)[:, None] * up; steps = e.get('steps', 7); line, norms = [], []
    if 'knot' in e:
        big = e['knot']; c = at + nrm * big * .72; turn = r.uniform(0, 2 * math.pi, n); tip = r.uniform(-.9, .9, n); wide = np.sqrt(1 - tip ** 2)
        for j in range(steps + 1):
            t = turn + (j / steps - .5) * 1.5; out = (np.cos(t) * wide)[:, None] * side + (np.sin(t) * wide)[:, None] * up + (tip + .35 * (j / steps - .5) * wide)[:, None] * nrm; out = unit_rows(out); line.append(c + out * big * [1.06, 1.06, .92] * (.90 + .10 * k[:, None])); norms.append(out)
    else:
        long_ = e.get('long', .22) * r.uniform(.72, 1.05, n); p = at + nrm * .004 + ring * .009; d = unit_rows(nrm + ring * .22); thick = e.get('thick', .017)
        for j in range(steps + 1):
            line.append(p); norms.append(unit_rows(ring + nrm * .45 - [0, 0, .15])); t = j / steps; d = unit_rows(d + np.array([0, -1., 0]) * (.75 + .6 * t) + np.array([0, 0, .10]) * t); p = p + d * (long_ / steps)[:, None] + ring * (thick * (.62 - 1.30 * t) / steps * 2.2); near, out = S.foot(p); gap = ((p - near) * out).sum(1); p = p + out * np.maximum(.012 - gap, 0)[:, None]
    L, Nn = np.array(line), np.array(norms); D = unit_rows(np.gradient(L, axis=0).reshape(-1, 3)).reshape(L.shape); strip = r.randint(0, STRIPS // 2, n); tone_ = style['tone'](S.local(at + ring * .05), r, n); depth = .55 + .45 * k
    return S.sheet('hair', L, Nn, D, e.get('wide', .012) * r.uniform(.7, 1.25, n), .45 if 'knot' not in e else 0., r.normal(size=n) * .3, lambda s, t: np.stack([(strip + (s * .5 + .5) * .94 + .03) / STRIPS, np.full(n, .004 + .992 * (t if 'knot' not in e else .1 + .5 * t))], 1), lambda t: np.c_[tone_, np.zeros(n), depth * (.45 + .55 * min(1, t * 5) if 'knot' not in e else 1.)])


def wisps(spec, part, style, seed=7):
    """What has come loose. Each of `at`: from where, seen from between the eyes, how many strands, how long, falling which way. They stay together."""
    r = np.random.RandomState(seed); S = Scalp(spec, part); e = style['wisps']; steps = e.get('steps', 9); own = np.repeat(np.arange(len(e['at'])), [z[1] for z in e['at']]); n = len(own); pick = lambda k: np.array([z[k] for z in e['at']], float)[own]
    pos = S.foot(pick(0) + r.normal(size=(n, 3)) * e.get('spread', .003) + S.shift + S.eye)[0]; bend = r.uniform(0, 6.28, len(e['at']))[own] + r.uniform(-.25, .25, n)
    layer = dict(off=.0010, hold=.05, rand=(e.get('wave', .3) * r.uniform(.85, 1.15, n), bend, np.ones(n), r.normal(size=(n, 3)) * .012)); L, Nn, D = S.lay(r, pos, unit_rows(pick(3) + r.normal(size=(n, 3)) * .05), pick(2) * r.uniform(.70, 1.05, n), np.full(n, .12), layer, dict(fall=.45, waves=e.get('waves', 34.)), steps)
    strip = r.randint(*KIND['lock'], size=n); tone_ = style['tone'](S.local(pos), r, n); return S.sheet('hair', L, Nn, D, e.get('wide', .0042) * r.uniform(.7, 1.3, n), .7, r.normal(size=n) * .4, lambda s, t: np.stack([(strip + (s * .5 + .5) * .94 + .03) / STRIPS, np.full(n, .20 + .72 * t)], 1), lambda t: np.c_[tone_, np.zeros(n), np.full(n, .70 + .3 * min(1, t * 3))])


def coils(spec, part, style, seed=8):
    """Curls: each lock a spring, leaving the head where it grows and dropping a little."""
    r = np.random.RandomState(seed); S = Scalp(spec, part); e = style['coils']; k = smooth(.55, .95, S.mask); pos, m = S.roots(r, e['count'], k); far = lone(pos); ok = (m > .72) & (far < 1.9 * np.median(far)); pos = pos[ok]; n = len(pos); q = S.local(pos); nrm = S.foot(pos)[1]
    up = smooth(.020, .070, q[:, 1]); rear = smooth(-.10, -.15, q[:, 2]); long_ = ((e['side'] * (1 - rear) + e['back'] * rear) * (1 - up) + e['top'] * up) * r.uniform(.65, 1.15, n); axis = unit_rows(nrm + r.normal(size=(n, 3)) * .30 + np.array([0, -.35, .12]) * (1 - .4 * up)[:, None]); u = unit_rows(np.cross(axis, [.3, .2, 1.])); v = np.cross(axis, u)
    steps = e.get('steps', 9); big = e.get('round', .0062) * r.uniform(.75, 1.25, n); turns = (long_ / e.get('pitch', .017)).clip(.8, 1.9) * np.where(r.rand(n) < .5, -1, 1); start = r.uniform(0, 2 * math.pi, n); line, norms = [], []
    for j in range(steps + 1):
        t = j / steps; a = start + turns * 2 * math.pi * t; out = np.cos(a)[:, None] * u + np.sin(a)[:, None] * v; p = pos + nrm * .001 + axis * (long_ * t)[:, None] + out * (big * smooth(0., .22, np.float64(t)) * (1 - .25 * t))[:, None] + np.array([0, -1., 0]) * (long_ * .30 * t * t)[:, None]; near, o2 = S.foot(p); gap = ((p - near) * o2).sum(1); line.append(p + o2 * np.maximum(.002 - gap, 0)[:, None]); norms.append(unit_rows(out + nrm * .5))
    L, Nn = np.array(line), np.array(norms); D = unit_rows(np.gradient(L, axis=0).reshape(-1, 3)).reshape(L.shape); strip = r.randint(0, STRIPS // 2, n); tone_ = style['tone'](q, r, n)
    return S.sheet('hair', L, Nn, D, e.get('wide', .0068) * r.uniform(.75, 1.25, n), .35, r.normal(size=n) * .2, lambda s, t: np.stack([(strip + (s * .5 + .5) * .94 + .03) / STRIPS, np.full(n, .004 + .90 * t)], 1), lambda t: np.c_[tone_, np.zeros(n), np.full(n, .50 + .50 * min(1., t * 1.8))])


def level(low, fringe=.018, rise=0.):
    """Where it is cut: `low` at the back, `rise` higher at the front, and over the brows where a `fringe` hangs, if there is one."""
    def cut(root, line):
        front = smooth(-.10, -.01, line[..., 2]); own = (np.abs(root[:, 0]) < .056) & (line[..., 2] > .004) & (np.abs(line[..., 0]) < .050)
        if fringe is None:
            return low + rise * front
        return np.where(own, fringe + .010 * np.sin(root[:, 0] * 340 + root[:, 2] * 200)[None] * .5 + .10 * np.abs(line[..., 0]) * -1 + .003, low + rise * front)
    return cut
