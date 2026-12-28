"""The player's driver without the helmet: eight faces, four heads of hair, one race suit.

Every face is moulded onto the same neck and the same skull, so any hair fits
any of them. The colour of the hair is not in any file: `you-tint.webp` says
where it grows, and the game dyes it (`src/story/people/driver.ts`).
"""
from hair import *
from outfits import *

CA, AF, AS = {'caucasian': 1.}, {'african': 1.}, {'asian': 1.}
FRAME = dict(race=CA, old=.10, ideal=.40, muscle=.46, weight=.42)
SKIN = (.45, .27, .19)               # the hands as painted. The game turns them into the colour of the face.
_frame = []


def frame_of():
    """The body all of them share, between a man's and a woman's, and how much of each place on it is face."""
    if not _frame:
        from mathutils.kdtree import KDTree
        v = .6 * body({**FRAME, 'sex': 'male'}) + .4 * body({**FRAME, 'sex': 'female'}); J = {**joints(v), 'ears': ears_of(v)}; scalp = hair_masks(v[:CHEST] * .1, J, 0.)[2]; k = KDTree(int((scalp > .35).sum())); [k.insert(q, i) for i, q in enumerate(v[:CHEST][scalp > .35].tolist())]; k.balance()
        away = np.array([k.find(q)[2] for q in v.tolist()]) * .1; deep = v[:, 2] < J['head____head'][2]; neck = J['neck01____head'][1]; low = smooth(neck - .05, neck + .60, v[:, 1])
        _frame.append((v, smooth(.0, .040, away) * low, np.flatnonzero(scalp > .6)))
    return _frame[0]


def mould(spec):
    """A face of its own on the skull and the neck they all have."""
    v, much, skull = frame_of()
    if 'shape' not in spec:
        return v.copy()
    f = body(spec); a, b = f[skull], v[skull]; k = np.sqrt(((b - b.mean(0)) ** 2).sum() / ((a - a.mean(0)) ** 2).sum()); return v + ((f - a.mean(0)) * k + b.mean(0) - v) * much[:, None]


def clipped(part, f):
    """What is left of a piece where `f` is above nothing, cut clean across the triangles."""
    keys = ('p', 'n', 'uv', 'w', 'ouv'); val = {k: getattr(part, k) for k in keys}; new = {k: [] for k in keys}; made, tri = {}, []; at = len(part.p)
    def cut(a, b):
        nonlocal at
        e = (min(a, b), max(a, b))
        if e not in made:
            t = f[e[0]] / (f[e[0]] - f[e[1]]); made[e] = at; at += 1
            for k in keys:
                new[k].append(val[k][e[0]] * (1 - t) + val[k][e[1]] * t)
        return made[e]
    for t in part.tri:
        poly = []
        for i in range(3):
            a, b = int(t[i]), int(t[(i + 1) % 3])
            if f[a] > 0:
                poly.append(a)
            if (f[a] > 0) != (f[b] > 0):
                poly.append(cut(a, b))
        tri += [(poly[0], poly[i], poly[i + 1]) for i in range(1, len(poly) - 1)]
    out = {k: np.concatenate([val[k], np.array(new[k])]) if new[k] else val[k] for k in keys}; used, inv = np.unique(np.array(tri), return_inverse=True)
    q = Part(part.name, out['p'][used], unit_rows(out['n'][used]), out['uv'][used], inv.reshape(-1, 3), out['w'][used]); q.ouv = out['ouv'][used]; return q


def bareheaded(v, w, M, spec):
    """The race suit with the zip down a hand's breadth, what is worn under it, and bare hands."""
    (legs, rest, front, band, stand), top, *_ = race(v, w, M, spec); sh = at_joint(v, M, 'upperarm01.L____head'); neck = tree_of(posed_body(v, w, M)); low, high, wide = sh[1] - .034, sh[1] + .050, .034
    gap = lambda p: np.where(p[:, 2] > .02, wide * ((p[:, 1] - low) / (high - low)).clip(0, 1.4) ** .75 * (p[:, 1] > low), -1.)
    rest.part = clipped(rest.part, np.abs(rest.part.p[:, 0]) - gap(rest.part.p) + 1e-5); rest.lock = edges(rest.part); q = stand.part; q = clipped(q, np.abs(q.p[:, 0]) - np.where(q.p[:, 2] > .02, gap(np.c_[q.p[:, 0], np.minimum(q.p[:, 1], high + .03), q.p[:, 2]]) + .003, -1.)); near = smooth(.050, .0, np.abs(q.p[:, 0]) - wide) * smooth(.02, .05, q.p[:, 2]); q.p = q.p + near[:, None] * np.stack([np.sign(q.p[:, 0]) * .010, 0 * near - .003, .006 + 0 * near], 1); q.n = welded_normals(q); stand.part = q
    skin_ = tree_of((rest.part.p, rest.part.tri)); parts = []; ys = np.linspace(low + .001, high + .05, 30)
    for s in (-1, 1):                                             # the zip, folded back on itself
        path = []
        for y in ys:
            x = s * (gap(np.array([[0, y, .1]]))[0] + .002); hit = skin_.ray_cast(Vector((x + s * .003, y, .6)), Vector((0, 0, -1)))[0]
            if hit and hit[2] > -.03:
                path.append([x, y, hit[2]])
        path = smoothly(np.array(path), 16); k = smooth(0, .35, np.linspace(0, 1, 16))[:, None]; rows = [path + [-s * .001, 0, -.006], path + [-s * .0015, 0, .0012], path + k * [s * .006, 0, 0] + [0, 0, .0034], path + k * [s * .013, 0, -.002] + [0, 0, .0030], path + k * [s * .0135, 0, -.004] + [0, 0, .0005]]
        z = strip(rows, bone('upper'))
        if z.n[:, 2].sum() < 0:
            z.tri, z.n = z.tri[:, ::-1], -z.n
        parts.append(z)
    ouv = np.concatenate([z.ouv + [0, i * .1] for i, z in enumerate(parts)]); tape = parts[0].join(*parts[1:]); tape.ouv = ouv
    def zipper(c):
        t = c.ouv[:, 1] % .1; teeth = np.exp(-((t - .0088) / .0011) ** 2) * (.55 + .45 * np.sign(np.sin(c.ouv[:, 0] * 2 * math.pi / .0022))); col = np.tile(COLOUR * .45 + .006, (len(t), 1)); return mix_in(col, teeth, [.30, .30, .31]), np.stack([0 * t, .1 * np.sin(c.ouv[:, 0] * 3000)], -1), .75 - .35 * teeth
    (piece,), shirt, _ = undershirt(v, w, M, spec); collar = band_collar(shirt, neck, .021, .020); q = choose(shirt, (shirt.p[:, 1] > low - .035) & (np.abs(shirt.p[:, 0]) < .13) & (shirt.p[:, 2] > 0)); far = np.abs(q.p[:, 0]) - gap(q.p).clip(0); q = clipped(q, .020 - far); far = np.abs(q.p[:, 0]) - gap(q.p).clip(0); q.p = q.p - q.n * (.0045 * smooth(-.002, .010, far))[:, None]; piece.part = q; piece.tris, piece.lock = 0, None; plain = piece.paint
    def rib(c):
        return np.tile([.46, .46, .44], (len(c.p), 1)), np.stack([.16 * np.sin(c.ouv[:, 0] * 2600), 0 * c.x], -1), .9
    def under(c):
        n = len(c.prints); out = plain(c); del c.prints[n:]; return out
    piece.paint = under; return [legs, rest, front, band, stand, Piece(tape, zipper, 0, size=1.6, weave=.4), piece, Piece(collar, rib, 0, size=.9), hands(v, w, M, {**spec, 'skin': 'young_caucasian_male', 'complexion': SKIN}, 1.84), shoes('shoes02', v, w, M, ((.030, .042, .055), 0.), .5, even=True)]


OUTFIT['bareheaded'] = bareheaded


def dyed(share, bright):
    """Not a colour but a place between the dark and the light of whatever the player picks."""
    return np.stack([share, bright, np.ones_like(share)], -1)


def tint(part, size=512):
    """Where hair and stubble grow, one hair at a time: red for the scalp, green for the beard."""
    who, bary = raster(part.uv, part.tri, size * 2); on = who >= 0; k = part.tri[who.clip(0)]; mix_ = lambda a: (a[k] * bary[..., None]).sum(-2) if a.ndim > 1 else (a[k] * bary).sum(-1); q = mix_(part.rest); cloud = lambda f, s: noise_at(q, f, s)
    beard, tache, scalp = (mix_(a) for a in hair_masks(part.rest, part.J, 0.)); dots = lambda size, share, seed, much: (blur((specks(q, size, seed) > share).astype('f4')[..., None], .5)[..., 0] * much).clip(0, 1)
    scalp = (scalp + 1.5 * scalp * (1 - scalp) * (.30 * cloud(420, 14) + .15 * cloud(120, 15))).clip(0, 1); r = (scalp * (.12 + .88 * smooth(.30, 1., scalp)) * (.80 + .20 * dots(.0007, .6, 5, 2.))).clip(0, 1)
    g = np.maximum(beard, tache * .9) * (.55 + .45 * dots(.0005, .66, 3, 2.6)) * (.88 + .12 * smooth(-1.1, .3, cloud(200, 6))); img = spread(np.stack([r, g.clip(0, 1), 0 * r], -1), on); return img


def noise_at(q, f, seed):
    return noise(q.reshape(-1, 3), f, seed).reshape(q.shape[:2])


# --- hair --------------------------------------------------------------------
DARK, PALE = (0., 1., 1.), (1., 1., 1.)       # which end of the player's colour a hair has


def rows(*r):
    return [dict(count=n, wide=w, steps=k, off=o, depth=.80 + .20 * d, mess=m * .7, long=l, tilt=.18, root=.80 if i == 0 or w < .0085 else .94, strip='thin' if w <= .0115 else 'lock' if i else 'full') for i, (n, w, k, o, d, m, l) in enumerate(r)]


def curly(top=.050, side=.026, back=.034, lift=1.05):
    """Out from the head in every direction, less at the sides."""
    def comb(q, r, layer):
        x, y, z = q.T; n = len(q); up = smooth(.020, .070, y); rear = smooth(-.10, -.15, z); fore = smooth(-.05, .0, z) * up
        d = np.stack([x * 6, -.5 * (1 - up) + .2 * up, .8 * fore - .5 * rear], 1) + r.normal(size=(n, 3)) * .55; length = (side * (1 - rear) + back * rear) * (1 - up) + top * up; return unit_rows(d), length * r.uniform(.70, 1.15, n) * layer.get('long', 1.), (lift * (.55 + .45 * up)) * r.uniform(.7, 1.2, n)
    return comb


HAIR = {
    'crop': dict(comb=cropped(top=.030, side=.0125, back=.016, forward=.75, across=.55, lift=.42), tone=two_tone(.18), fall=.10, layers=rows(
        (560, .0096, 3, .0006, .55, .12, 1.), (560, .0084, 3, .0018, .85, .16, 1.), (220, .0066, 3, .0030, 1., .22, 1.1)), edging=dict(count=420, long=.013)),
    'messy': dict(comb=cropped(top=.070, side=.046, back=.052, part_side=-1, forward=.55, across=.9, lift=.42), tone=two_tone(.24), fall=.62, wave=.42, waves=60., puff=.012, layers=rows(
        (460, .0115, 4, .0008, .52, .12, 1.), (460, .0100, 5, .0026, .80, .17, 1.), (220, .0078, 5, .0044, 1., .24, 1.08)), edging=dict(count=420, long=.022)),
    'tied': dict(comb=pulled((0, .036, -.178), lift=.06), tone=two_tone(.16), fall=.03, cling=.8, puff=.003, tail=dict(at=(0, .036, -.178), long=.20, count=100), drape=.5, layers=rows(
        (420, .0114, 4, .0006, .70, .03, 1.), (330, .0150, 4, .0016, 1., .05, 1.)), edging=dict(count=420, long=.032, mess=.16), edge=3.),
    'curls': dict(comb=curly(top=.024, side=.012, back=.016, lift=.6), tone=two_tone(.14, spread_=.16), fall=.05, coils=dict(count=800, steps=8, top=.044, side=.022, back=.030), layers=rows(
        (560, .0110, 2, .0006, .40, .3, 1.), (360, .0100, 2, .0016, .55, .3, 1.)), edging=dict(count=460, long=.012, mess=.6)),
}
for style in HAIR.values():
    style.update(rgb=DARK, light=PALE)
