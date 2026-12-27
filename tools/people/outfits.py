"""What each of them wears, put together from the pieces in `wardrobe.py`."""
from wardrobe import *


def posed_body(v, w, M):
    return skin(v, w, M) * .1, np.array(fan([a for a in faces_of(BASE)[0] if max(a) < CHEST]))


def arm_share(q):
    return q.w[:, [BONE[n + s] for n in ('arm', 'fore', 'twist', 'hand') for s in 'LR']].sum(1)


def soft_bumps(file, r, k=1.):
    """The folds of a cloth without its stitching, for when it has become another one."""
    return blur(bumps(file, k), r)


def girdle(part, y, half, gap=.003, n=56, thick=.0035):
    """A band drawn tight round everything at one height."""
    t = part.tri[arm_share(part)[part.tri].max(1) < .3]; tree = tree_of((part.p, t)); near = np.abs(part.p[:, 1] - y) < .03; c = np.array([0, y, part.p[near & (arm_share(part) < .3), 2].mean()]); a = np.linspace(0, 2 * math.pi, n, endpoint=False); rows = []
    for dy in (-half, 0, half):
        r = []
        for z in a:
            d = np.array([math.sin(z), 0, math.cos(z)]); hit = tree.ray_cast(Vector(c + [0, dy, 0] + d * .4), Vector(-d))[0]; r.append(np.nan if hit is None else np.linalg.norm((np.array(hit) - c)[[0, 2]]))
        r = np.array(r); r = np.where(np.isnan(r), np.nanmedian(r), r)
        for _ in range(3):
            r = np.maximum(r, (np.roll(r, 1) + np.roll(r, -1)) / 2)
        rows.append(r)
    r = np.max(rows, 0) + gap; at = lambda k, dy: c + [0, dy, 0] + np.stack([np.sin(a) * (r + k), 0 * a, np.cos(a) * (r + k)], 1); prof = [(-.004, -half), (thick * .7, -half), (thick, -half * .7), (thick, half * .7), (thick * .7, half), (-.004, half)]; rows = [at(*z) for z in prof]
    q = strip(rows, np.concatenate([part.w[nearest(part, np.r_[z, z[:1]])] for z in rows]), closed=True)
    if (q.n[:, [0, 2]] * (q.p - c)[:, [0, 2]]).sum() < 0:
        q.tri, q.n = q.tri[:, ::-1], -q.n
    return q


def band_collar(shirt, neck, high=.032, first=0.):
    """A stand of cloth round the neck."""
    loop = rim(shirt, lambda a: a[:, 1].mean() - 9 * (np.ptp(a[:, 0]) > .32)); c = np.array([0, 0, (loop[:, 2].max() + loop[:, 2].min()) / 2]); turn = np.arctan2(loop[:, 0], loop[:, 2] - c[2]); far = np.hypot(loop[:, 0], loop[:, 2] - c[2]); o = np.argsort(turn)
    at = lambda val: (lambda a: (np.interp(a, turn[o], val[o], period=2 * math.pi) + np.interp(-a, turn[o], val[o], period=2 * math.pi)) / 2); radius, height = at(far), at(loop[:, 1]); a = np.linspace(0, 2 * math.pi, 48, endpoint=False); ring = lambda out, up: np.stack([np.sin(a) * (radius(a) + out), height(a) + up, c[2] + np.cos(a) * (radius(a) + out)], 1)
    rows = [ring(.003, -.010), ring(.0045, .001), over(neck, ring(.0010, high * .55), .0060), over(neck, ring(-.0030, high * .95), .0055), over(neck, ring(-.0050, high), .0030), over(neck, ring(-.0060, high * .8), .0005)]
    q = strip(rows, np.concatenate([shirt.w[nearest(shirt, np.r_[z, z[:1]])] for z in [rows[0]] * 6]), closed=True)
    if (q.n[49:98] * (q.p[49:98] - [0, 0, c[2]]))[:, [0, 2]].sum() < 0:
        q.tri, q.n = q.tri[:, ::-1], -q.n
    return q


def limb(p, x, *joints_):
    """How far round a bent limb a point is, 0 on the outer side and a quarter in front, and how far along it."""
    s = np.where(x > 0, 1., -1.); q = np.c_[np.abs(p[:, 0]), p[:, 1:]]; best, turn, along = np.full(len(p), 1e9), np.zeros(len(p)), np.zeros(len(p))
    for i, (a, b) in enumerate(zip(joints_, joints_[1:])):
        d = b - a; t = ((q - a) @ d / (d @ d)); off = q - a - t.clip(0, 1)[:, None] * d; k = np.linalg.norm(off, axis=1); m = k < best; ax = unit(d); out = unit(np.array([1., 0, 0]) - ax * ax[0]); fore = np.cross(ax, out); fore = fore * np.sign(fore[2] + 1e-9)
        best[m], turn[m], along[m] = k[m], np.arctan2(off[m] @ fore, off[m] @ out), i + t.clip(0, 1)[m]
    return turn, along


def mix_in(col, a, rgb):
    a = np.asarray(a, float)[:, None]; return col * (1 - a) + np.array(rgb) * a


def race(v, w, M, spec, main, accent, piping, word, mark, number, chest=True, waist=False):
    """A race suit. With `waist`, only what is left of it when the top half has been taken off."""
    name = 'outfit_male_casualsuit02'; q = garment(name, v, w, M); lab = islands(q); low = np.array([q.p[lab == i, 1].min() for i in range(lab.max() + 1)]); legs_ = low[lab] < -.3; legs, top = choose(q, legs_), choose(q, ~legs_); belt = legs.p[:, 1].max() - .022
    folds = soft_bumps(name + '_normal.jpg', 2.5, 1.5); J = {n: at_joint(v, M, n + '.L____head') for n in ('upperarm01', 'lowerarm01', 'wrist', 'upperleg01', 'lowerleg01', 'foot')}; sh = J['upperarm01']; p, tri = posed_body(v, w, M); neck = tree_of((p, tri))
    legs.p = over(neck, legs.p, .006); legs.n = welded_normals(legs)
    def cloth(c):
        turn, along = limb(c.p, c.x, J['upperarm01'], J['lowerarm01'], J['wrist']); arm = c.w[:, [BONE[n + s] for n in ('arm', 'fore', 'twist', 'hand') for s in 'LR']].sum(1); leg = (c.y < belt - .02) & (arm < .3); lturn, lalong = limb(c.p, c.x, J['upperleg01'], J['lowerleg01'], J['foot'])
        col = np.tile(main, (len(c.p), 1)) * (1 + .05 * c.cloud(26, 2))[:, None]; cz = .02; round_ = np.arctan2(c.z - cz, np.abs(c.x)); side = np.abs(round_ + .08)
        width = np.where(leg, .40 - .10 * lalong, .62 - .30 * smooth(belt, sh[1] - .06, c.y)); d = np.where(leg, width - np.abs(lturn + .05), width - side); body_ = (arm < .35) | leg; k = smooth(-.02, .02, d) * body_ * ((c.y < sh[1] - .08) | leg); line = np.exp(-((d - .02) / .055) ** 2) * body_ * ((c.y < sh[1] - .07) | leg)
        col = mix_in(col, k, accent); col = mix_in(col, smooth(.4, .7, line), piping)
        d = .42 - np.abs(turn - .05); k = smooth(-.02, .02, d) * (arm > .5) * ~leg; col = mix_in(col, k, accent); col = mix_in(col, smooth(.4, .7, np.exp(-((d - .02) / .05) ** 2)) * (arm > .5) * ~leg, piping)
        yoke = (c.y - (sh[1] + .022 - .30 * (np.abs(c.x) - .08).clip(0) - .02 * (c.n[:, 2] < 0))) * ((arm < .6) & ~leg); col = mix_in(col, smooth(0, .002, yoke), np.array(main) * .55); col = mix_in(col, np.exp(-((yoke - .001) / .0022) ** 2) * (arm < .6) * ~leg * (yoke != 0), piping)
        slope = c.of(folds) * (1. if leg.any() else .5); high = creases(c, J, belt if not leg.any() else None)
        if not leg.any():
            high += .0010 * smooth(-.0012, .0012, yoke) * (arm < .6); ahead = (c.n[:, 2] > .1) & (arm < .3); x = np.abs(c.x); high += ahead * .0016 * smooth(.0135, .0115, x) - ahead * .0012 * smooth(.0030, .0018, x); col = mix_in(col, ahead * smooth(.0030, .0022, x), [.010] * 3); col = col * (1 - .35 * ahead * np.exp(-((x - .0130) / .0012) ** 2))[:, None]
            cy = sh[1] - .068; col = stamp(c, col, word, (.074, cy - .022), .082, CHALK); col = stamp(c, col, mark, (.074, cy + .010), .030); col = stamp(c, col, number, (-.074, cy - .004), .062, CHALK); col = stamp(c, col, word, (0, sh[1] - .070), .27, CHALK, front=False); col = stamp(c, col, number, (0, sh[1] - .175), .15, CHALK, front=False)
        return col, slope, .74 + .04 * c.cloud(60, 5), high
    out = [Piece(legs, cloth, 1700, size=.62)]
    if waist:
        return out, legs, belt, cloth
    k = arm_share(top); keep = (top.p[:, 1] > belt - .014) | (k > .3); top = choose(top, keep); k = arm_share(top); y = top.p[:, 1] - belt; full = .016 * np.exp(-((y - .045) / .035) ** 2) * (k < .3); top.p = over(neck, top.p, .0095); top.p[:, [0, 2]] *= (1 + full / np.hypot(top.p[:, 0], top.p[:, 2]).clip(.08))[:, None]; top.n = welded_normals(top)
    band = girdle(top.join_plain(legs), belt, .019); stand = band_collar(top, neck)
    def strap(c):
        ahead = (np.abs(c.x) < .035) & (c.z > .05); col = np.tile([.016, .017, .020], (len(c.p), 1)); return mix_in(col, ahead * smooth(.034, .032, np.abs(c.x)), np.array(main) * .8), np.stack([0 * c.x, .12 * np.sin(c.ouv[:, 1] * 2400)], -1), .55
    def neckband(c):
        edge = c.ouv[:, 1] / c.ouv[:, 1].max(); return mix_in(np.tile(np.array(main) * .55, (len(c.p), 1)), np.exp(-((edge - .60) / .035) ** 2), piping), np.stack([0 * edge, .10 * np.sin(c.ouv[:, 1] * 2600)], -1), .80
    (front, l1), (rest, l2) = carve(top, lambda a, n: (np.abs(a[:, 0]) < .125) & (np.abs(a[:, 1] - sh[1] + .076) < .036) & (n[:, 2] > .15) & (np.abs(a[:, 0]) < .125))
    return out + [Piece(rest, cloth, 3200, size=.95, lock=l2 | edges(rest), grain=.006), Piece(front, cloth, 260, size=2.3, lock=l1), Piece(band, strap, 0, size=.8), Piece(stand, neckband, 0, size=1.)], top, belt, cloth


def welded_normals(q):
    n = vertex_normals(q.p, q.tri); key = np.unique(np.round(q.p, 6), axis=0, return_inverse=True)[1].ravel(); s = np.zeros((key.max() + 1, 3)); np.add.at(s, key, n); return unit_rows(s)[key]


def gloves(v, w, M, spec, main, accent):
    """Hands again, in driver's gloves: thicker, with a cuff over the sleeve."""
    piece = hands(v, w, M, {**spec, 'skin': 'young_caucasian_male', 'hand_tris': 1700}, 1.62); q = piece.part; J = [at_joint(v, M, n + '.L____head') for n in ('lowerarm01', 'wrist')]; along = limb(q.p, q.p[:, 0], *J)[1]; q.p = q.p + q.n * (.0014 + .0085 * smooth(.985, .93, along))[:, None]; q.n = welded_normals(q)
    fingers = [i for i, b in enumerate(RIG) if b[0][:-1] in ('thumb', 'index', 'middle', 'ring', 'thumbTip', 'indexTip', 'middleTip', 'ringTip')]
    def paint(c):
        along = limb(c.p, c.x, *J)[1]; f = c.w[:, fingers].sum(1); back = smooth(-.1, .4, c.n[:, 0] * np.sign(c.x)); col = np.tile(main, (len(c.p), 1)) * (.9 + .1 * c.cloud(300, 2))[:, None]; col = mix_in(col, smooth(.12, .25, f) * smooth(.55, .40, f) * back, accent); col = mix_in(col, (1 - back) * (along > .985), [.018] * 3)
        cuff = smooth(.975, .965, along); col = mix_in(col, cuff, np.array(main) * .6); col = mix_in(col, np.exp(-((along - .968) / .006) ** 2), accent); return col, np.stack([c.cloud(420, 6), c.cloud(420, 7)], -1) * .10, .72
    return Piece(q, paint, 1700, size=.9, weave=.6)


def balaclava(v, w, M):
    """What shows between a helmet and a collar."""
    p, _ = posed_body(v, w, M); f = [a for a in faces_of(BASE)[0] if max(a) < CHEST]; J = joints(v); keep = share(w, 'neck', 'head', 'jaw', 'spine01', 'clavicle') > .5; keep &= (v[:, 1] > J['neck01____head'][1] - .35) & (v[:, 1] < J['head____head'][1] + .25); g = [a for a in f if all(keep[i] for i in a)]; used, inv = np.unique(np.concatenate(g), return_inverse=True); it = iter(inv); tri = np.array(fan([[next(it) for _ in a] for a in g]))
    q = Part('wear', p[used], vertex_normals(p[used], tri), np.stack([np.arctan2(v[used, 0], v[used, 2]) / 7 + .5, v[used, 1] * .1], 1), tri, to_rig(w)[used]); q.ouv = q.uv.copy(); q.p = q.p + q.n * .002
    return Piece(q, lambda c: (np.tile([.014, .015, .018], (len(c.p), 1)), np.stack([.12 * np.sin(c.y * 2600), 0 * c.y], -1), .9), 0, size=.2)


def helmet(v, w, M):
    """The lid. Its place on the picture is where on the shell it is: bearing across, height up, and below that the lining."""
    a, u = 64, 34; h = v[(share(w, 'head') > .8) & (np.arange(len(v)) < CHEST)] * .1; skull = h[h[:, 1] > h[:, 1].max() - .16]; mid = np.array([0, h[:, 1].max() - .100, (skull[:, 2].min() + skull[:, 2].max()) / 2 + .006])
    level_ = np.unique(np.r_[np.linspace(0, 1, u), [.379, .392, .405, .655, .668, .681]]); u = len(level_); az = np.tile(np.arange(a + 1) / a, u); el = np.repeat(level_, a + 1); turn = 2 * math.pi * az - math.pi
    y = -.152 + .290 * np.sin(math.pi / 2 * el); up = np.maximum(y, 0) / .138; down = np.maximum(-y, 0) / .15; front = np.maximum(0, np.cos(turn)); size = (1 - up.clip(0, 1) ** 2.35) ** (1 / 2.15) * (1 - .19 * down ** 1.9); cs, sn = np.cos(turn), np.sin(turn); k = 2 / 2.25; sq = lambda x: np.sign(x) * np.abs(x) ** k
    q = np.stack([.127 * sq(sn) * size, y, np.where(cs > 0, .150, .152) * sq(cs) * size], 1); q[:, 2] += .026 * front ** 2 * smooth(.0, .75, down) - .010 * front * up ** 2; q[:, 2] -= .022 * np.maximum(0, -cs) ** 2 * smooth(.35, 1, down)
    wide = np.abs(turn); top, low = visor_edges(wide); glass = (wide < 1.30) & (y < top) & (y > low); n = np.stack([sn, 0 * sn, cs], 1); q += n * np.where(glass, -.0012, 0)[:, None]; q += n * (np.exp(-((y - top - .012) / .005) ** 2) * smooth(1.25, .9, wide) * .0026)[:, None]; q += n * (np.exp(-((y + .098) / .010) ** 2) * smooth(1.1, .5, wide) * -.004)[:, None]
    tail = smooth(2.2, 2.9, wide); q += np.stack([sn * 0, 0 * sn, cs], 1) * (np.exp(-((y - .075) / .012) ** 2) * tail * .010)[:, None]               # the little wing at the back
    rows = q.reshape(u, a + 1, 3); inner = [rows[0] * [.965, 1, .965] + [0, .002, 0], rows[0] * [.86, 1, .88] + [0, .014, 0], rows[0] * [.70, 1, .74] + [0, .050, 0]]; P = np.concatenate([np.stack(inner[::-1]), rows]).reshape(-1, 3) + mid; m = u + 3; g = a + 1; T = np.array([z for j in range(m - 1) for i in range(a) for z in ((j * g + i, j * g + i + 1, (j + 1) * g + i + 1), (j * g + i, (j + 1) * g + i + 1, (j + 1) * g + i))])
    V = np.r_[np.repeat([.0, .02, .045], g), .06 + .94 * el]; uv = np.stack([np.tile(np.arange(g) / a, m), V], 1); P = skin_one(P * 10, M) * .1; nn = vertex_normals(P, T).reshape(m, g, 3); e = nn[:, 0] + nn[:, -1]; nn[:, 0] = nn[:, -1] = e; nn = unit_rows(nn.reshape(-1, 3)); nn[-g:] = unit_rows(nn[-g:].mean(0, keepdims=True))
    if (nn[g * 10:g * 30] * (P - mid)[g * 10:g * 30]).sum() < 0:
        T, nn = T[:, ::-1], -nn
    return Part('lid', P, nn, uv, T, np.tile(bone('head'), (len(P), 1)))


def visor_edges(wide):
    return .046 - .012 * smooth(.5, 1.3, wide), -.040 + .012 * smooth(.4, 1.3, wide)


def skin_one(p, M):
    return (np.c_[p, np.ones(len(p))] @ M[NAMES.index('head')].T)[:, :3]


def creases(c, J, belt=None, loose=1.):
    """Folds of a heavy cloth, in metres: rings where a limb bends, gathers over a belt, long pulls across a chest and down from the seat."""
    ridge = lambda q, f, s: (1 - np.abs(c.grain(q, f, s)).clip(0, 1)) ** 2; arm = c.w[:, [BONE[n + s] for n in ('arm', 'fore', 'twist', 'hand') for s in 'LR']].sum(1); a = smooth(.35, .7, arm); leg = c.w[:, [BONE[n + s] for n in ('thigh', 'shin', 'foot') for s in 'LR']].sum(1); l = smooth(.3, .8, leg) * (1 - a); side = np.where(c.x > 0, 3., -3.); h = np.zeros(len(c.p))
    for on, js, bends, seed in ((a, ('upperarm01', 'lowerarm01', 'wrist'), ((1., .20, .0034), (1.95, .16, .0024), (.12, .22, .0022)), 11), (l, ('upperleg01', 'lowerleg01', 'foot'), ((1., .16, .0032), (1.97, .16, .0052), (.10, .20, .0030)), 23)):
        if js[0] not in J or on.max() <= 0:
            continue
        turn, along = limb(c.p, c.x, *(J[n] for n in js)); q = np.stack([along * .30, np.sin(turn) * .022 + along * .05, np.cos(turn) * .022 + side], 1); r = ridge(q, 34, seed) - .45; long_ = ridge(np.stack([along * .05, np.sin(turn) * .05, np.cos(turn) * .05 + side], 1), 22, seed + 1) - .45
        h += on * (r * sum(k * np.exp(-((along - at) / wide) ** 2) for at, wide, k in bends) + long_ * .0014)
    body_ = (1 - a) * (1 - l); s = np.sign(c.x); drag = ridge(np.stack([(c.y + np.abs(c.x) * .9) * 1., c.x * .22, c.z * .22 + s], 1), 17, 31) - .45; h += body_ * drag * .0022 * smooth(0, .10, np.abs(c.x))
    if belt is not None:
        z = np.arctan2(c.x, c.z); up = np.exp(-((c.y - belt) / .075).clip(0) ** 1.3) * (c.y > belt - .03); h += body_ * up * (ridge(np.stack([np.sin(z) * .16, np.cos(z) * .16, c.y * .16], 1), 38, 41) - .4) * .0046
    return h * loose * 1.5


# --- who wears what ----------------------------------------------------------

KESTREL = lambda: (lettering('KESTREL'), badge(NAVY * [1.5, 1.7, 1.8], ICE, 'ring'))
DEEP, PALE_ICE = NAVY * .9, ICE * .72


def team(v, w, M, spec):
    top, shirt, fold = polo(v, w, M, spec); return [*top, hands(v, w, M, spec, .36), shoes('shoes04', v, w, M, ((.6, .6, .62), 0.)), headset(shirt, fold)]


def driver(v, w, M, spec):
    pieces, *_ = race(v, w, M, spec, DEEP, PALE_ICE, CHALK * .9, *KESTREL(), lettering('19', width=100)); return [*pieces, gloves(v, w, M, spec, DEEP * .8, PALE_ICE), balaclava(v, w, M), shoes('shoes02', v, w, M, ((.030, .042, .055), 0.), .5, even=True)]


OUTFIT = {'team': team, 'driver': driver}
