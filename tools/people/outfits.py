"""What each of them wears, put together from the pieces in `wardrobe.py`."""
from wardrobe import *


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


def even(f, keep=3):
    """The same line round a neck without its teeth: the edge a garment was cut along goes up and down from point to point."""
    a = np.linspace(0, 2 * math.pi, 256, endpoint=False); k = np.fft.rfft(f(a)); k[keep + 1:] = 0; g = np.fft.irfft(k, 256); return lambda z: np.interp(z, a, g, period=2 * math.pi)


def band_collar(shirt, neck, high=.032, hug=0.):
    """A stand of cloth round the neck, drawn in by `hug` on its way up."""
    loop = rim(shirt, lambda a: a[:, 1].mean() - 9 * (np.ptp(a[:, 0]) > .32)); c = np.array([0, 0, (loop[:, 2].max() + loop[:, 2].min()) / 2]); turn = np.arctan2(loop[:, 0], loop[:, 2] - c[2]); far = np.hypot(loop[:, 0], loop[:, 2] - c[2]); o = np.argsort(turn)
    at = lambda val: (lambda a: (np.interp(a, turn[o], val[o], period=2 * math.pi) + np.interp(-a, turn[o], val[o], period=2 * math.pi)) / 2); radius, height = even(at(far)), even(at(loop[:, 1])); a = np.linspace(0, 2 * math.pi, 48, endpoint=False); ring = lambda out, up: np.stack([np.sin(a) * (radius(a) + out), height(a) + up, c[2] + np.cos(a) * (radius(a) + out)], 1)
    rows = [ring(.003, -.010), ring(.0045, .001), over(neck, ring(.0010 - hug * .55, high * .55), .0060), over(neck, ring(-.0030 - hug, high * .95), .0055), over(neck, ring(-.0050 - hug, high), .0030), over(neck, ring(-.0060 - hug * .9, high * .8), .0005)]
    # Each point was pushed off the neck by itself. The edge is one line again, and as far out as its furthest point needs.
    def calm(row, keep=5):
        d, y = np.hypot(row[:, 0], row[:, 2] - c[2]), row[:, 1]; f = lambda z: np.fft.irfft(np.fft.rfft(z) * (np.arange(len(a) // 2 + 1) <= keep), len(a)); e = f(d); e += .7 * (d - e).max(); return np.stack([np.sin(a) * e, f(y), c[2] + np.cos(a) * e], 1)
    rows[2:] = [calm(z) for z in rows[2:]]
    q = strip(rows, np.concatenate([shirt.w[nearest(shirt, np.r_[z, z[:1]])] for z in [rows[0]] * 6]), closed=True)
    if (q.n[49:98] * (q.p[49:98] - [0, 0, c[2]]))[:, [0, 2]].sum() < 0:
        q.tri, q.n = q.tri[:, ::-1], -q.n
    return q


def mix_in(col, a, rgb):
    a = np.asarray(a, float)[:, None]; return col * (1 - a) + np.array(rgb) * a


def race(v, w, M, spec, main=.9, accent=.72, piping=CHALK * .9, waist=False):
    """A race suit. With `waist`, only what is left of it when the top half has been taken off."""
    name = 'outfit_male_casualsuit02'; q = garment(name, v, w, M); lab = islands(q); low = np.array([q.p[lab == i, 1].min() for i in range(lab.max() + 1)]); legs_ = low[lab] < -.3; legs, top = choose(q, legs_), choose(q, ~legs_); belt = legs.p[:, 1].max() - .022
    folds = soft_bumps(name + '_normal.jpg', 2.5, 1.5); J = {n: at_joint(v, M, n + '.L____head') for n in JOINTS}; sh = J['upperarm01']; p, tri = posed_body(v, w, M); neck = tree_of((p, tri))
    legs.p = over(neck, legs.p, .006); legs = hang(legs, name, v, M, J, [(p, tri)], grow=1.03, wrists=False, waist=belt + .004, bend=.7, gap=.005); cuffed(top, J)
    def cloth(c):
        turn, along = limb(c.p, c.x, J['upperarm01'], J['lowerarm01'], J['wrist']); arm = c.w[:, [BONE[n + s] for n in ('arm', 'fore', 'twist', 'hand') for s in 'LR']].sum(1); leg = (c.y < belt - .02) & (arm < .3); lturn, lalong = limb(c.p, c.x, J['upperleg01'], J['lowerleg01'], J['foot'])
        col = np.tile(COLOUR * main, (len(c.p), 1)) * (1 + .05 * c.cloud(26, 2))[:, None]; cz = .02; round_ = np.arctan2(c.z - cz, np.abs(c.x)); side = np.abs(round_ + .08)
        width = np.where(leg, .40 - .10 * lalong, .62 - .30 * smooth(belt, sh[1] - .06, c.y)); d = np.where(leg, width - np.abs(lturn + .05), width - side); body_ = (arm < .35) | leg; k = smooth(-.02, .02, d) * body_ * ((c.y < sh[1] - .08) | leg); line = np.exp(-((d - .02) / .055) ** 2) * body_ * ((c.y < sh[1] - .07) | leg)
        col = mix_in(col, k, ACCENT * accent); col = mix_in(col, smooth(.4, .7, line), piping)
        d = .42 - np.abs(turn - .05); k = smooth(-.02, .02, d) * (arm > .5) * ~leg; col = mix_in(col, k, ACCENT * accent); col = mix_in(col, smooth(.4, .7, np.exp(-((d - .02) / .05) ** 2)) * (arm > .5) * ~leg, piping)
        yoke = (c.y - (sh[1] + .022 - .30 * (np.abs(c.x) - .08).clip(0) - .02 * (c.n[:, 2] < 0))) * ((arm < .6) & ~leg); col = mix_in(col, smooth(0, .002, yoke), COLOUR * main * .55); col = mix_in(col, np.exp(-((yoke - .001) / .0022) ** 2) * (arm < .6) * ~leg * (yoke != 0), piping)
        slope = c.of(folds) * (.8 if leg.any() else .4); high = creases(c, J, belt if not leg.any() else None, .38, .56); col = col * folded(c, .30)[:, None]
        if not leg.any():
            high += .0010 * smooth(-.0012, .0012, yoke) * (arm < .6); ahead = (c.n[:, 2] > .1) & (arm < .3); x = np.abs(c.x); high += ahead * .0016 * smooth(.0135, .0115, x) - ahead * .0012 * smooth(.0030, .0018, x); col = mix_in(col, ahead * smooth(.0030, .0022, x), [.010] * 3); col = col * (1 - .35 * ahead * np.exp(-((x - .0130) / .0012) ** 2))[:, None]
            line_ = lambda d, k: np.exp(-(d / k) ** 2); up = c.y - sh[1]; s = (x - (sh[0] - .010 + .30 * up)) * .96; seam = line_(s, .0015) * smooth(-.120, -.100, up); high += .0012 * line_(s - .008, .006) * smooth(-.120, -.100, up)
            tab = smooth(.0205, .0190, np.abs(c.z - sh[2] + .012)) * smooth(sh[0] - .080, sh[0] - .078, x) * smooth(sh[0] + .010, sh[0] + .008, x) * smooth(.15, .35, c.n[:, 1]); rim_ = np.maximum(line_(np.abs(c.z - sh[2] + .012) - .0165, .0008), line_(x - sh[0] - .0055, .0008)) * tab; high += .0024 * tab; col = mix_in(col, tab, COLOUR * main * .78)      # to pull him out of the car by
            quilt = (np.maximum(line_((x + c.y) % .021 - .0105, .0011), line_((x - c.y) % .021 - .0105, .0011)) * (yoke > .004) * (arm < .6)) * (1 - tab); seam = np.maximum(seam, rim_ * .8); high -= .0010 * seam + .0011 * quilt; col = col * (1 - .40 * seam.clip(0, 1) - .16 * quilt)[:, None]
            cy = sh[1] - .068; c.imprint('name', (.074, cy - .022), .082); c.imprint('badge', (.074, cy + .010), .030); c.imprint('name', (0, sh[1] - .070), .27, False)
            if not spec.get('crew'):
                c.imprint('number', (-.074, cy - .004), .062); c.imprint('number', (0, sh[1] - .175), .15, False)
        return col, slope, .74 + .04 * c.cloud(60, 5), high
    out = [Piece(legs, cloth, 1700, size=.62)]
    if waist:
        return out, legs, belt, cloth
    k = arm_share(top); keep = (top.p[:, 1] > belt - .014) | (k > .3); top = choose(top, keep); k = arm_share(top); y = top.p[:, 1] - belt; full = .016 * np.exp(-((y - .045) / .035) ** 2) * (k < .3); top.p = over(neck, top.p, .0095); top.p[:, [0, 2]] *= (1 + full / np.hypot(top.p[:, 0], top.p[:, 2]).clip(.08))[:, None]; top = hang(top, name, v, M, J, [(p, tri)], grow=1.04, waist=belt, bend=.8, gap=.0075); cuffed(top, J)
    band = girdle(top.join_plain(legs), belt, .019); stand = band_collar(top, neck)
    def strap(c):
        ahead = (np.abs(c.x) < .035) & (c.z > .05); col = np.tile([.016, .017, .020], (len(c.p), 1)); return mix_in(col, ahead * smooth(.034, .032, np.abs(c.x)), COLOUR * main * .8), np.stack([0 * c.x, .12 * np.sin(c.ouv[:, 1] * 2400)], -1), .55
    def neckband(c):
        edge = c.ouv[:, 1] / c.ouv[:, 1].max(); return mix_in(np.tile(COLOUR * main * .55, (len(c.p), 1)), np.exp(-((edge - .60) / .035) ** 2), piping), np.stack([0 * edge, .10 * np.sin(c.ouv[:, 1] * 2600)], -1), .80
    (front, l1), (rest, l2) = carve(top, lambda a, n: (np.abs(a[:, 0]) < .125) & (np.abs(a[:, 1] - sh[1] + .076) < .036) & (n[:, 2] > .15) & (np.abs(a[:, 0]) < .125))
    return out + [Piece(rest, cloth, 3200, size=.95, lock=l2 | edges(rest), grain=.006), Piece(front, cloth, 420, size=2.3, lock=l1), Piece(band, strap, 0, size=.8), Piece(stand, neckband, 0, size=1.)], top, belt, cloth


def gloves(v, w, M, spec, main=.72, accent=.72):
    """Hands again, in driver's gloves: thicker, with a cuff over the sleeve."""
    piece = hands(v, w, M, {**spec, 'skin': 'young_caucasian_male', 'hand_tris': 1700}, 1.62); q = piece.part; J = [at_joint(v, M, n + '.L____head') for n in ('lowerarm01', 'wrist')]; along = limb(q.p, q.p[:, 0], *J)[1]; q.p = q.p + q.n * (.0014 + .0085 * smooth(.985, .93, along))[:, None]; q.n = welded_normals(q)
    fingers = [i for i, b in enumerate(RIG) if b[0][:-1] in ('thumb', 'index', 'middle', 'ring', 'thumbTip', 'indexTip', 'middleTip', 'ringTip')]
    def paint(c):
        along = limb(c.p, c.x, *J)[1]; f = c.w[:, fingers].sum(1); back = smooth(-.1, .4, c.n[:, 0] * np.sign(c.x)); col = np.tile(COLOUR * main, (len(c.p), 1)) * (.9 + .1 * c.cloud(300, 2))[:, None]; col = mix_in(col, smooth(.12, .25, f) * smooth(.55, .40, f) * back, ACCENT * accent); col = mix_in(col, (1 - back) * (along > .985), [.018] * 3)
        cuff = smooth(.975, .965, along); col = mix_in(col, cuff, COLOUR * main * .6); col = mix_in(col, np.exp(-((along - .968) / .006) ** 2), ACCENT * accent); return col, np.stack([c.cloud(420, 6), c.cloud(420, 7)], -1) * .10, .72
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
    y = -.140 + .268 * np.sin(math.pi / 2 * el); up = np.maximum(y, 0) / .128; down = np.maximum(-y, 0) / .14; front = np.maximum(0, np.cos(turn)); size = (1 - up.clip(0, 1) ** 2.35) ** (1 / 2.15) * (1 - .20 * down ** 1.7); cs, sn = np.cos(turn), np.sin(turn); k = 2 / 2.25; sq = lambda x: np.sign(x) * np.abs(x) ** k
    q = np.stack([.127 * sq(sn) * size, y, np.where(cs > 0, .150, .152) * sq(cs) * size], 1); q[:, 2] += .026 * front ** 2 * smooth(.0, .75, down) - .010 * front * up ** 2; q[:, 2] -= .022 * np.maximum(0, -cs) ** 2 * smooth(.35, 1, down)
    wide = np.abs(turn); top, low = visor_edges(wide); glass = (wide < 1.30) & (y < top) & (y > low); n = np.stack([sn, 0 * sn, cs], 1); q += n * np.where(glass, -.0012, 0)[:, None]; q += n * (np.exp(-((y - top - .012) / .005) ** 2) * smooth(1.25, .9, wide) * .0026)[:, None]; q += n * (np.exp(-((y + .092) / .010) ** 2) * smooth(1.1, .5, wide) * -.004)[:, None]
    tail = smooth(2.2, 2.9, wide); q += np.stack([sn * 0, 0 * sn, cs], 1) * (np.exp(-((y - .070) / .012) ** 2) * tail * .010)[:, None]               # the little wing at the back
    rows = q.reshape(u, a + 1, 3); inner = [rows[0] * [.965, 1, .965] + [0, .002, 0], rows[0] * [.86, 1, .88] + [0, .014, 0], rows[0] * [.70, 1, .74] + [0, .050, 0]]; P = np.concatenate([np.stack(inner[::-1]), rows]).reshape(-1, 3) + mid; m = u + 3; g = a + 1; T = np.array([z for j in range(m - 1) for i in range(a) for z in ((j * g + i, j * g + i + 1, (j + 1) * g + i + 1), (j * g + i, (j + 1) * g + i + 1, (j + 1) * g + i))])
    V = np.r_[np.repeat([.0, .02, .045], g), .06 + .94 * el]; uv = np.stack([np.tile(np.arange(g) / a, m), V], 1); P = skin_one(P * 10, M) * .1; nn = vertex_normals(P, T).reshape(m, g, 3); e = nn[:, 0] + nn[:, -1]; nn[:, 0] = nn[:, -1] = e; nn = unit_rows(nn.reshape(-1, 3)); nn[-g:] = unit_rows(nn[-g:].mean(0, keepdims=True))
    if (nn[g * 10:g * 30] * (P - mid)[g * 10:g * 30]).sum() < 0:
        T, nn = T[:, ::-1], -nn
    return Part('lid', P, nn, uv, T, np.tile(bone('head'), (len(P), 1)))


def visor_edges(wide):
    return .046 - .012 * smooth(.5, 1.3, wide), -.040 + .012 * smooth(.4, 1.3, wide)


def skin_one(p, M):
    return (np.c_[p, np.ones(len(p))] @ M[NAMES.index('head')].T)[:, :3]


def creases(c, J, belt=None, loose=1., arms=None):
    """Folds of a heavy cloth, in metres: rings where a limb bends, gathers over a belt, long pulls across a chest and down from the seat. `loose` is how deep they are, `arms` how deep on the sleeves if that is not the same."""
    ridge = lambda q, f, s: (1 - np.abs(c.grain(q, f, s)).clip(0, 1)) ** 2; arm = c.w[:, [BONE[n + s] for n in ('arm', 'fore', 'twist', 'hand') for s in 'LR']].sum(1); a = smooth(.35, .7, arm); leg = c.w[:, [BONE[n + s] for n in ('thigh', 'shin', 'foot') for s in 'LR']].sum(1); l = smooth(.3, .8, leg) * (1 - a); side = np.where(c.x > 0, 3., -3.); h = np.zeros(len(c.p))
    for on, js, bends, seed in ((a, ('upperarm01', 'lowerarm01', 'wrist'), ((1., .20, .0034), (1.95, .16, .0024)), 11), (l, ('upperleg01', 'lowerleg01', 'foot'), ((1., .16, .0032), (1.97, .16, .0052), (.10, .20, .0030)), 23)):
        if js[0] not in J or on.max() <= 0:
            continue
        turn, along = limb(c.p, c.x, *(J[n] for n in js)); q = np.stack([along * .30, np.sin(turn) * .022 + along * .05, np.cos(turn) * .022 + side], 1); r = ridge(q, 34, seed) - .45; long_ = ridge(np.stack([along * .05, np.sin(turn) * .05, np.cos(turn) * .05 + side], 1), 22, seed + 1) - .45
        h += on * (r * sum(k * np.exp(-((along - at) / wide) ** 2) for at, wide, k in bends) + long_ * .0014)
    pull = c.y * .9 + np.abs(c.x) * .75; h += a * (ridge(np.stack([pull * .55, c.z * .20, side], 1), 26, 13) - .45) * .0026 * np.exp(-((limb(c.p, c.x, *(J[n] for n in ('upperarm01', 'lowerarm01', 'wrist')))[1] - .22) / .34) ** 2)
    body_ = (1 - a) * (1 - l); s = np.sign(c.x); drag = ridge(np.stack([(c.y + np.abs(c.x) * .9) * 1., c.x * .22, c.z * .22 + s], 1), 17, 31) - .45; h += body_ * drag * .0022 * smooth(0, .10, np.abs(c.x))
    if belt is not None:
        z = np.arctan2(c.x, c.z); up = np.exp(-((c.y - belt) / .075).clip(0) ** 1.3) * (c.y > belt - .03); h += body_ * up * (ridge(np.stack([np.sin(z) * .16, np.cos(z) * .16, c.y * .16], 1), 38, 41) - .4) * .0046
    return h * (loose if arms is None else loose + (arms - loose) * a) * 1.5


def cuffed(q, J):
    """Sleeves that end in a clean ring."""
    e = edges(q) & (arm_share(q) > .5); d = unit(J['wrist'] - J['lowerarm01'])
    for s in (-1, 1):
        flip = np.array([s, 1, 1]); i = np.flatnonzero(e & (q.p[:, 0] * s > 0)); r = q.p[i] * flip - J['wrist']; t = r @ d; i, r, t = i[t > -.08], r[t > -.08], t[t > -.08]; end = np.percentile(t, 85); o = r - t[:, None] * d; c = (o.max(0) + o.min(0)) / 2; o = o - c; k = np.linalg.norm(o, axis=1); a = np.median(k)
        q.p[i] = (J['wrist'] + d * end + c + o * (a / k)[:, None] * .7 + o * .3) * flip
    q.n = welded_normals(q); return q


def ready(name, v, w, M):
    """A ready-made piece whose own faces are fine enough, and which of its patches each vertex is in."""
    q = proxy(name, v, w, M); q.ouv = q.uv.copy(); return q, islands(q)


def patches(q, lab, keep):
    """The patches whose size and place `keep` likes: faces, lowest corner, highest corner, middle on the picture."""
    at = lab[q.tri[:, 0]]; good = [i for i in range(lab.max() + 1) if (at == i).sum() and keep((at == i).sum(), q.p[lab == i].min(0), q.p[lab == i].max(0), q.ouv[lab == i].mean(0))]; return choose(q, np.isin(lab, good))


def trunk(v, w, M):
    """The body without its arms, for keeping cloth off it."""
    p, t = posed_body(v, w, M); a = to_rig(w)[:, [BONE[n + s] for n in ('arm', 'fore', 'twist', 'hand') for s in 'LR']].sum(1); return tree_of((p, t[a[t].max(1) < .3]))


def lengthened(q, waist, more, flare, body_, gap=.010):
    """A jacket let down into a coat. Below the waist it hangs from both legs, so it closes over the middle."""
    arm = arm_share(q); t = (waist - q.p[:, 1]).clip(0) * (arm < .3); low = t.max(); q.p[:, 1] -= t * more; mid = np.array([0, 0, q.p[arm < .3, 2].mean()]); q.p[:, [0, 2]] += (q.p - mid)[:, [0, 2]] * (flare * (t / low) ** 1.3)[:, None]; m = (arm < .3) & (q.p[:, 1] < waist + .1); q.p[m] = over(body_, q.p[m], gap)
    k = smooth(waist - .05, waist - .30, q.p[:, 1]) * (arm < .3); s = smooth(-.10, .10, q.p[:, 0]); legs = np.zeros((len(q.p), len(RIG))); legs[:, BONE['thighL']], legs[:, BONE['thighR']] = s, 1 - s; q.w = q.w * (1 - k)[:, None] + legs * k[:, None]; q.n = welded_normals(q); return q


def glasses(tree, at, low, colour, cord, wide=.0235, tall=.0180):
    """Folded, and hanging against the chest from a cord round the neck."""
    def front(x, y, gap):
        hit = tree.ray_cast(Vector((x, y, .6)), Vector((0, 0, -1)))[0]; return np.array([x, y, (hit[2] if hit else at[2]) + gap])
    up_ = bone('upper'); parts, kinds = [], []; a = np.linspace(0, 2 * math.pi, 19); sit = max(front(x, low + dy, 0)[2] for x in (-.05, -.02, 0, .02, .05) for dy in (-.015, .012)) + .006
    for s in (-1, 1):
        parts.append(tube(np.stack([s * (.0315 + 0 * a) + np.cos(a) * wide, low + np.sin(a) * tall * (1 + .10 * np.sin(a)), sit + .0012 * np.cos(a) * s], 1), .0016, up_, 6, caps=False)); kinds.append(0)
        parts.append(tube([[s * .0545, low + .008, sit], [s * .0590, low + .007, sit - .003], [s * .052, low + .004, sit - .0055], [-s * .030, low - .001, sit - .0060 - .002 * (s > 0)], [-s * .044, low - .010, sit - .0065 - .002 * (s > 0)]], [.0022, .0022, .0018, .0016, .0020], up_, 6)); kinds.append(0)
    parts.append(tube(smoothly([[-.0095, low + .004, sit + .001], [0, low + .0085, sit + .002], [.0095, low + .004, sit + .001]], 7), .0017, up_, 6)); kinds.append(0); high = at[1]; half = []
    for s in (-1, 1):
        half.append(smoothly([[s * .0585, low + .008, sit - .002], front(s * .066, low + (high - low) * .30, .004), front(s * .072, low + (high - low) * .62, .004), [s * .074, high + .002, at[2] + .010], [s * .070, high + .006, at[2] - .030]], 16))
        parts.append(tube(over(tree, half[-1], .0026), .0013, up_, 5)); kinds.append(1)
    order = np.array(kinds); ouv = np.concatenate([q.ouv + [0, i * .1] for i, q in enumerate(parts)]); q = parts[0].join(*parts[1:]); q.ouv = ouv
    def paint(c):
        k = order[np.floor(c.ouv[:, 1] / .1 + 1e-6).astype(int).clip(0, len(order) - 1)]; mottled = smooth(-.3, .5, c.cloud(260, 3)); return np.where((k == 0)[:, None], np.array(colour) * (.45 + 1.1 * mottled)[:, None], cord), np.zeros((len(k), 2)), np.where(k == 0, .22, .7)
    return Piece(q, paint, 0, size=.8, weave=0.)


def sewn(c, J, col, h, welt=True, hem=.006, darts=True):
    """How a jacket is put together: the sleeve set in, a seam down the back, darts, a chest pocket, stitching along every edge. Colour and height with it."""
    sh = J['upperarm01']; x, y = np.abs(c.x), c.y - sh[1]; arm = arm_share(c); front = c.n[:, 2] > 0; line = lambda d, k: np.exp(-(d / k) ** 2); groove = np.zeros(len(x))
    s = (x - (sh[0] - .010 + .30 * y)) * .96; on = smooth(-.120, -.100, y) * smooth(.12, .09, y); groove += on * line(s, .0016); h = h + on * (.0014 * line(s - .009, .007) - .0008 * line(s + .004, .004))
    groove += (~front) * (arm < .3) * line(c.x, .0014) * .8
    if darts:
        d = x - .088 - .06 * smooth(-.18, -.40, y); groove += front * (arm < .3) * line(d, .0012) * smooth(-.130, -.150, y) * smooth(-.37, -.35, y) * .7
    if hem:
        groove += line(c.hem - hem, .0009) * .55; h = h + .0010 * smooth(hem, hem * .3, c.hem)
    if welt:                                                       # and a pocket on the heart's side
        u, t = c.x - .100, y + .098 - .14 * (c.x - .100); on = front * (arm < .3) * smooth(.041, .0395, np.abs(u)); box = on * smooth(.0100, .0088, np.abs(t)); h = h + .0016 * box; groove += on * line(t - .0105, .0011) + .4 * on * line(t + .0105, .0010)
    groove = groove.clip(0, 1); return col * ((1 - .42 * groove) * folded(c))[:, None], h - .0010 * groove


def cuff_buttons(c, J, col, h, rgb, n=3):
    """The buttons nobody ever undoes, at the back of the wrist."""
    turn, along = limb(c.p, c.x, *(J[k] for k in ('upperarm01', 'lowerarm01', 'wrist'))); far = np.linalg.norm(J['wrist'] - J['lowerarm01']); arm = arm_share(c) > .5
    for i in range(n):
        d = np.hypot((along - 1.90) * far + .014 * i, (turn + .95) * .034); on = arm * smooth(.0055, .0048, d); col = mix_in(col, on, rgb); h = h + .0016 * on
    return col, h


def open_front(coat, sh, low=.13):
    """What is pressed and buttoned, and so does not fall: lapels, and the edge that closes."""
    x, y, z = np.abs(coat.p[:, 0]), coat.p[:, 1], coat.p[:, 2] - coat.p[:, 2].mean(); return np.maximum(smooth(.160, .130, x + .25 * (sh[1] - .02 - y).clip(0)) * smooth(low, low + .04, y), .5 * smooth(.030, .015, x)) * smooth(0, .03, z)


def tailored(v, w, M, more=0., flare=0., waist=.100, slim=.10):
    """A woman's jacket, let down into a coat or not, a shirt with a collar, and trousers. Returns the three, the body, its trunk, and joints."""
    q, lab = ready('outfit_toigo_female_suit', v, w, M); b = trunk(v, w, M); J = {n: at_joint(v, M, n + '.L____head') for n in JOINTS}; whole = posed_body(v, w, M); body_ = tree_of(whole)
    coat = patches(q, lab, lambda n, lo, hi, uv: n > 600 and lo[1] > -.2 and not (uv[0] > .63 and uv[1] < .33) and hi[0] - lo[0] > .05); shirt = patches(q, lab, lambda n, lo, hi, uv: n > 300 and uv[0] > .63 and uv[1] < .33 and hi[0] - lo[0] > .1)
    coat = snug(lengthened(coat, waist, more, flare, b), v, M, body_, slim, .55); sh = J['upperarm01']; coat = hang(coat, 'outfit_toigo_female_suit', v, M, J, [whole], False, open_front(coat, sh), neck=(.055, .075), deeper=1.7, bend=1.2)
    shirt.p = over(body_, shirt.p, .0025); shirt.n = welded_normals(shirt); return coat, shirt, slacks(v, w, M, b, .02 if more else .19), whole, J


def slacks(v, w, M, b, top=.19):
    q = garment('outfit_male_casualsuit02', v, w, M); lab = islands(q); q = choose(q, np.isin(lab, [i for i in range(lab.max() + 1) if q.p[lab == i, 1].min() < -.3])); q = choose(q, q.p[:, 1] < top); q.p = over(b, q.p, .004); J = {n: at_joint(v, M, n + '.L____head') for n in JOINTS}; return hang(q, 'outfit_male_casualsuit02', v, M, J, [posed_body(v, w, M)], grow=1.025, wrists=False, waist=q.p[:, 1].max() - .015, gap=.004)


def flannel(J, rgb, press=1., loose=.6, rough=.84):
    folds = soft_bumps('outfit_male_casualsuit02_normal.jpg', 2.5, 1.3)
    def paint(c):
        line = press * np.exp(-(limb(c.p, c.x, J['upperleg01'], J['lowerleg01'], J['foot'])[0] - 1.45) ** 2 / .003); return np.tile(rgb, (len(c.p), 1)) * ((1 + .1 * c.cloud(400, 2)) * folded(c))[:, None], c.of(folds) * .6, rough, creases(c, J, None, loose * .6) + .0012 * line
    return paint


def buttoned(c, col, h, ahead, x, ys, rgb, r=.0120):
    """Buttons sewn on where a jacket closes."""
    for y in ys:
        d = np.hypot(c.x - x, c.y - y); col = mix_in(col, ahead * smooth(r + .0005, r - .0005, d), rgb); h = h + ahead * .0022 * (smooth(r + .0005, r - .001, d) - .5 * smooth(r * .68, r * .6, d)) - ahead * .0006 * np.exp(-((d - r - .0035) / .003) ** 2)
    return col, h


def cotton(sh, cloth, collar_=None):
    """A shirt front in the open part of a jacket: `cloth` gives its colour."""
    def paint(c):
        x = np.abs(c.x); up = c.ouv[:, 1] < .085; h = .0010 * smooth(.0135, .0125, x) * ~up; line = lambda d, k: np.exp(-(d / k) ** 2); pull = (1 - np.abs(c.grain(np.stack([c.y * .9 + x * .55, c.x * .16, c.z * .16 + np.sign(c.x)], 1), 30, 51)).clip(0, 1)) ** 2 - .45; long_ = (1 - np.abs(c.grain(np.stack([c.x, c.y * .14, c.z * .3], 1), 34, 52)).clip(0, 1)) ** 2 - .45
        fold = (pull * smooth(.012, .040, x) + .8 * long_ * smooth(.012, .03, x)) * ~up; h = h + .0030 * fold; seam = (line(x - .0112, .0006) + line(x - .0142, .0009)) * ~up + line(c.hem - .0050, .0007) * up; col = np.tile(cloth(), (len(c.p), 1)); col = mix_in(col, up, collar_()) if collar_ else col; col = col * ((1 + .20 * fold.clip(-1, .5)) * (1 - .22 * seam.clip(0, 1)))[:, None]; h = h - .0004 * seam
        for y in np.arange(sh[1] - .22, sh[1] + .01, .042):
            d = np.hypot(c.x, c.y - y); col = mix_in(col, smooth(.0052, .0046, d), [.62, .66, .68]); h = h + .0012 * smooth(.0052, .0042, d)
        return col, np.zeros((len(c.p), 2)), .78, h
    return paint


def principal(v, w, M, spec):
    """A long navy coat over the team's shirt, and reading glasses on a cord."""
    coat, shirt, legs, whole, J = tailored(v, w, M, 1.20, .16); sh = J['upperarm01']
    def wool(c):
        arm = arm_share(c); h = creases(c, J, None, .12, .42); col = np.tile(np.array([.0150, .0225, .0420]), (len(c.p), 1)) * (1 + .14 * c.cloud(900, 2) + .08 * c.cloud(300, 5) + .05 * c.cloud(40, 3))[:, None]; col, h = sewn(c, J, col, h, False); col, h = cuff_buttons(c, J, col, h, [.010, .011, .014]); ahead = (c.n[:, 2] > .1) & (arm < .3); col, h = buttoned(c, col, h, ahead, .010, (.170, .070, -.030), [.008, .009, .012])
        for s in (-1, 1):                                         # and two pockets let in
            u, t = (np.abs(c.x) - .118), c.y + .055 - .25 * (np.abs(c.x) - .118); on = ahead * (c.x * s > 0) * smooth(.072, .070, np.abs(u)); h = h + .0022 * on * smooth(.024, .022, np.abs(t)); col = col * (1 - .5 * on * np.exp(-((np.abs(t) - .025) / .0016) ** 2))[:, None]
        c.imprint('badge', (.098, sh[1] - .098), .024); return col, np.zeros((len(c.p), 2)), .90, h
    lines = tree_of((coat.p, coat.tri), (shirt.p, shirt.tri), whole); neck = at_joint(v, M, 'neck01____head')
    return [Piece(coat, wool, 6400, size=1., lock=edges(coat), grain=.005, hangs=True), Piece(shirt, cotton(sh, lambda: ACCENT * .62 + .16, lambda: COLOUR * 1.1), 620, size=1.1), Piece(legs, flannel(J, [.020, .021, .025]), 900, size=.42), hands(v, w, M, spec, 1.70), shoes('shoes04', v, w, M, ((.035, .034, .036), 0.), .34, even=True),
            glasses(lines, np.array([0, sh[1] + .045, neck[2] + .035]), sh[1] - .125, (.105, .045, .020), (.16, .014, .016))]


def booklet(at, turn, size, cover, band):
    """A notebook with an elastic round it, half in a pocket."""
    w_, h_, d_ = (z / 2 for z in size); c, s = math.cos(turn), math.sin(turn); R_ = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]); prof = [(-1, -1), (1, -1), (1, 1), (-1, 1)]; ring = np.array([[x * w_, 0, z * d_] for x, z in prof for _ in (0,)]); ring = np.concatenate([np.linspace(ring[i], ring[(i + 1) % 4], 4, endpoint=False) for i in range(4)])
    rows = [ring * 0 + [0, h_, 0], *(ring + [0, y, 0] for y in (h_, h_ * .3, -h_)), ring * 0 + [0, -h_, 0]]; q = strip([np.array(z) @ R_.T + at for z in rows], .5 * bone('hips') + .5 * bone('thighL'), closed=True)
    if ((q.p - at) * q.n).sum() < 0:
        q.tri, q.n = q.tri[:, ::-1], -q.n
    q.n = unit_rows(q.n)
    def paint(c):
        l = (c.p - at) @ R_; edge = smooth(h_ - .0015, h_ - .0005, l[:, 1]) * (np.abs(l[:, 2]) < d_ * .75); col = np.tile(cover, (len(c.p), 1)); col = mix_in(col, edge, [.62, .58, .48]); return mix_in(col, smooth(.0035, .0030, np.abs(l[:, 0] - w_ * .55)), band), np.zeros((len(c.p), 2)), .55
    return Piece(q, paint, 0, size=.9, weave=.2)


def badge_on(c, spec, sh):
    """Somebody who runs a team has its mark on the lapel."""
    if 'suit' in spec and not spec.get('press'):
        c.imprint('badge', (.096, sh[1] - .088), .025)


def writer(v, w, M, spec):
    """A charcoal jacket over a white shirt, dark jeans, and a notebook in the pocket."""
    coat, shirt, legs, whole, J = tailored(v, w, M, slim=.16); sh = J['upperarm01']
    def twill(c):
        arm = arm_share(c); ahead = (c.n[:, 2] > .1) & (arm < .3); col = np.tile(spec.get('suit', [.026, .027, .032]), (len(c.p), 1)) * (1 + .15 * c.cloud(900, 2) + .09 * c.cloud(300, 5))[:, None]; col, h = sewn(c, J, col, creases(c, J, None, .12, .42)); col, h = cuff_buttons(c, J, col, h, [.012, .011, .011]); col, h = buttoned(c, col, h, ahead, .010, (.175, .103), [.010, .009, .009]); badge_on(c, spec, sh); u, t = np.abs(c.x) - .112, c.y - .055 - .2 * (np.abs(c.x) - .112)
        on = ahead * smooth(.062, .060, np.abs(u)); h = h + .0024 * on * smooth(.020, .018, np.abs(t)); col = col * (1 - .5 * on * np.exp(-((np.abs(t) - .021) / .0016) ** 2))[:, None]; return col, np.zeros((len(u), 2)), .88, h
    worn = [Piece(coat, twill, 6300 if 'suit' in spec else 6600, size=1., lock=edges(coat), grain=.005, hangs=True), Piece(shirt, cotton(sh, lambda: np.array([.54, .545, .55])), 620, size=1.1), Piece(legs, flannel(J, [.014, .020, .036] if 'suit' not in spec else spec['suit'], 0., .8, .88), 1000, size=.5), hands(v, w, M, spec, 1.70), shoes('shoes01', v, w, M, ((.040, .024, .016), 0.), .36, even=True)]
    if 'suit' in spec:
        return [*worn, *([spectacles(v, w, M, spec)] if 'glasses' in spec else [])]
    hip = tree_of((coat.p, coat.tri)); hits = [h for x in (.098, .115, .135, .155, .172) for y in (.040, .055, .072, .090, .105) if (h := hip.ray_cast(Vector((x, y, .5)), Vector((0, 0, -1))))[0]]; n = unit(np.mean([np.array(h[1]) * [1, 0, 1] for h in hits], 0)); n = n * np.sign(n[2]); n = unit([min(n[0], .30), 0, n[2]]); at = np.array([.135, .072, hits[12][0][2]]); at = at + n * (max((np.array(h[0]) - at) @ n for h in hits) + .003); note = booklet(at, math.atan2(n[0], n[2]), (.082, .070, .013), [.20, .018, .016], [.012, .012, .012])
    return [*worn, note]


def rival(v, w, M, spec):
    """A race suit, done up."""
    pieces, *_ = race(v, w, M, spec); return [*pieces, hands(v, w, M, spec, 1.84), shoes('shoes02', v, w, M, ((.60, .60, .60), 0.), .5, even=True)]


def open_shirt(v, w, M, sh, body_, lining, gap=.0020):
    """The front of a shirt with its top button undone: inside a jacket, but with its collar out over it."""
    s, lab = ready('outfit_male_casualsuit01', v, w, M); at = lab[s.tri[:, 0]]; size = lambda i: (at == i).sum(); body_i = max((i for i in range(lab.max() + 1) if s.p[lab == i, 1].min() > .04 and s.p[lab == i, 0].min() < 0 < s.p[lab == i, 0].max()), key=size); neck_i = max((i for i in range(lab.max() + 1) if s.p[lab == i, 1].min() > .44), key=size)
    s.extra = np.repeat((lab == neck_i).astype(float)[:, None], 4, 1); keep = (lab == neck_i) | ((lab == body_i) & (s.p[:, 1] > .25) & (np.abs(s.p[:, 0]) < .115) & (s.p[:, 2] > -.01)); s = choose(s, keep); collar = s.extra[:, 0] > .5; s.extra = None; s.p = over(body_, s.p, gap)
    for i, z in enumerate(s.p):
        if z[2] > .0:
            hit = lining.ray_cast(Vector((z[0], z[1], .6)), Vector((0, 0, -1)))[0]
            if hit and -.03 < z[2] - hit[2] < .03:
                s.p[i, 2] = max(z[2], hit[2] + .0035) if collar[i] else min(z[2], hit[2] - .0075) if abs(z[0]) > .02 else z[2]
    s.n = welded_normals(s); return s


def agent(v, w, M, spec):
    """A charcoal suit, a pale shirt with the top button undone, and very nice shoes. Or, from `spec`: how `crumpled` it is, a `shirt`, `legs` and `shoes` of another colour, a `tie` of the team's colour or of one of its own, a `pass` round the neck, how much too big (`loose`, metres), and a pen behind the ear."""
    q, lab = ready('outfit_male_elegantsuit01', v, w, M); b = trunk(v, w, M); J = {n: at_joint(v, M, n + '.L____head') for n in JOINTS}; sh = J['upperarm01']; whole = posed_body(v, w, M); body_ = tree_of(whole)
    coat = patches(q, lab, lambda n, lo, hi, uv: n > 800 and lo[1] > -.2 and hi[0] - lo[0] > .1 and not (.34 < uv[0] < .5 and uv[1] < .19)); cuffs = patches(q, lab, lambda n, lo, hi, uv: 50 < n < 200 and hi[1] < J['wrist'][1] + .06 and .32 < uv[0] < .40); legs = patches(q, lab, lambda n, lo, hi, uv: lo[1] < -.5)
    crumpled, loose = spec.get('crumpled', 1.), spec.get('loose', 0.)
    if loose:                                                     # off a bigger man: out from the body everywhere, and down over the wrists
        near = np.array([body_.find_nearest(Vector(z))[1] for z in coat.p]); arm = smooth(.3, .7, arm_share(coat)); coat.p = coat.p + near * [loose, loose * .3, loose] * (.45 + .55 * smooth(sh[1] + .06, sh[1] - .06, coat.p[:, 1]))[:, None]; d = unit(J['wrist'] - J['lowerarm01']); far = ((coat.p * np.c_[np.sign(coat.p[:, 0]), np.ones((len(coat.p), 2))] - J['lowerarm01']) @ d).clip(0) * arm; coat.p = coat.p + far[:, None] * .22 * d * np.c_[np.sign(coat.p[:, 0]), np.ones((len(coat.p), 2))]; coat.p[:, 1] -= .045 * smooth(.30, .10, coat.p[:, 1]) * (1 - arm); coat.n = welded_normals(coat)
    m = (arm_share(coat) < .3) & (coat.p[:, 1] < sh[1] - .10); coat.p[m] = over(b, coat.p[m], .008); coat = hang(coat, 'outfit_male_elegantsuit01', v, M, J, [whole], False, open_front(coat, sh), grow=1.03 + .01 * crumpled); legs.p = over(b, legs.p, .004); legs = hang(legs, 'outfit_male_elegantsuit01', v, M, J, [whole], False, grow=1.02, wrists=False, waist=legs.p[:, 1].max() - .015, gap=.004); lining = tree_of((coat.p, coat.tri)); tie = spec.get('tie'); shirt = patches(q, lab, lambda n, lo, hi, uv: lo[1] > .3 and .32 < uv[0] < .5 and n > 100) if tie else open_shirt(v, w, M, sh, body_, lining, .0050 if 'shirt' in spec else .0020); shirt.n = welded_normals(shirt)
    im = grey('outfit_male_elegantsuit01.jpg')
    def suit(c):
        arm = arm_share(c); ahead = (c.n[:, 2] > .1) & (arm < .3); lum = c.of(im)[:, 0]; lum = (lum / np.median(lum)).clip(.4, 1.6) ** .8; col = np.array(spec.get('suit', [.030, .031, .035])) * (lum * (1 + .22 * c.cloud(900, 2) + .12 * c.cloud(300, 5)))[:, None]; None if 'shirt' in spec else badge_on(c, spec, sh); col, h = sewn(c, J, col, creases(c, J, None, .15 * crumpled, .40 * crumpled)); col, h = cuff_buttons(c, J, col, h, [.010, .010, .011]); col, h = buttoned(c, col, h, ahead, 0., (.278, .150), [.010, .010, .011], .0095); pocket = ahead * np.exp(-((c.y - .468 + .1 * (c.x - .095)) / .0045) ** 2) * (np.abs(c.x - .098) < .046)
        return col, np.zeros((len(c.p), 2)), .80, h + .0010 * pocket
    def poplin(c):
        return np.tile(spec.get('shirt', [.56, .60, .66]), (len(c.p), 1)) * (1 + .02 * c.cloud(300, 2))[:, None], np.zeros((len(c.p), 2)), .72, .0008 * smooth(.0150, .0140, np.abs(c.x - .004)) * (c.p[:, 1] < sh[1])
    def silk(c):
        x = np.abs(c.x); drop = sh[1] + .055 - c.y; wide = np.where(drop < .035, .0165 - .10 * drop.clip(0), .0125 + .085 * (drop - .035)); on = smooth(wide + .0010, wide - .0004, x) * (c.y < sh[1] + .085) * (c.n[:, 2] > .1) * (c.ouv[:, 0] > .365); a, b_, r_ = poplin(c)[:3]
        return mix_in(a, on, COLOUR * .9 + .008 if tie is True else np.array(tie)), b_ + np.stack([0 * x, .10 * np.sin((c.x + c.y) * 2400) * on], -1), np.where(on > .5, .45, r_), .0012 * on
    extra = [spectacles(v, w, M, spec)] if 'glasses' in spec else []
    if 'pass' in spec:
        extra.append(lanyard(tree_of((coat.p, coat.tri), (shirt.p, shirt.tri)), tree_of((shirt.p, shirt.tri), whole), sh, sh[1] - .245, *spec['pass'], sh[1] + .035, off=.0085))
    if 'pen' in spec:
        e, _, head_ = face_at(v, w, M); a, b_ = side_of(head_, e[1] + .012, e[2] - .050, -1, .0050), side_of(head_, e[1] + .010, e[2] - .115, -1, .0120); d = unit(b_ - a); extra.append(stick((a - d * .054, b_ + d * .030), .0040, spec['pen'], bone('head'), None, (.046, [.02, .02, .022]), 8))
    return [Piece(coat, suit, 3900, size=.9, lock=edges(coat), grain=.005, hangs=True), Piece(shirt, silk if tie else poplin, 1300, size=1.1), Piece(cuffs, poplin, 0, size=.7), Piece(legs, flannel(J, spec.get('legs', spec.get('suit', [.030, .031, .035])), 1.2 / crumpled, .5 * crumpled, .80), 1000, size=.45), hands(v, w, M, spec, 1.80, None if tie else (sh[1] - .06, sh[1] + .060)), *extra, shoes('shoes03', v, w, M, (spec.get('shoes', (.115, .042, .016)), 0.), .20, even=True)]


def lanyard(tree, under, sh, low, strap, ground, words, up_y, size=(.062, .088), off=.0130):
    """A pass round the neck, its strap inside the lapels."""
    def front(x, y, gap, tree=tree):
        hit = max((h[0][2] for dx in (-.012, 0, .012) if (h := tree.ray_cast(Vector((x + dx, y, .6)), Vector((0, 0, -1))))[0]), default=.1); return np.array([x, y, hit + gap])
    def tucked(path):                                             # where a lapel lies over it, it stays under the lapel
        hit = lambda t, z: (lambda h: h[2] if h else -9.)(t.ray_cast(Vector((z[0], z[1], .6)), Vector((0, 0, -1)))[0])
        for z in path[4:]:
            a, u = max(hit(tree, z + [dx, 0, 0]) for dx in (-.006, 0, .006)), max(hit(under, z + [dx, 0, 0]) for dx in (-.006, 0, .006)); z[2] = min(z[2], u + .0015) if a - u > .004 else z[2]
        return path
    w_, h_ = size[0] / 2, size[1] / 2; hang = bone('upper'); top = low + h_; rows = []
    for s in (-1, 1):
        path = smoothly([front(s * .006, top + .010, .006), front(s * .017, top + (up_y - top) * .30, .005, under), front(s * .033, top + (up_y - top) * .62, .004, under), front(s * .056, up_y - .012, .004, under), front(s * .070, up_y + .022, .003, under)], 20); path = tucked(path) if off < .0130 else path; d = unit_rows(np.gradient(path, axis=0)); side = unit_rows(np.cross(d, [0, 0, 1.])); rows.append(strip([path - side * .0055, path + side * .0055], hang))
    z = max(front(x, y, off)[2] for x in (-w_, 0, w_) for y in (low - h_, low, top)); card = strip([[[x, y, z + .0012] for x in np.linspace(-w_, w_, 4)] for y in np.linspace(low - h_, top, 4)], hang); clip = tube([[0, top + .016, z + .002], [0, top - .003, z + .002]], [.0042, .0042], hang, 6, flat=1.2); parts = [*rows, card, clip]
    for q in parts[:3]:
        if q.n[:, 2].sum() < 0:
            q.tri, q.n = q.tri[:, ::-1], -q.n
    ouv = np.concatenate([q.ouv + [0, i * .5] for i, q in enumerate(parts)]); q = parts[0].join(*parts[1:]); q.ouv = ouv; ink = [(lettering(t, width=100), wide, y) for t, wide, y in words]
    def paint(c):
        i = np.floor(c.ouv[:, 1] / .5 + 1e-6).astype(int); col = np.where((i < 2)[:, None], strap, np.where((i == 2)[:, None], [.66, .66, .64], [.35, .35, .36])); u, t = c.x / w_, (c.y - low) / h_; col = np.where(((i == 2) & (t > .42))[:, None], ground, col); col = np.where(((i == 2) & (np.abs(u) < .55) & (t < .18) & (t > -.42))[:, None], [.30, .31, .33], col)
        for a, wide, y in ink:
            col = np.where((i == 2)[:, None], stamp(c, col, a, (0, low + y * h_), wide, [.80, .80, .78] if y > .42 else [.02, .02, .025]), col)
        return col, np.zeros((len(u), 2)), np.where(i == 2, .28, np.where(i == 3, .30, .7))
    return Piece(q, paint, 0, size=1.4, weave=.2)


def field(v, w, M):
    """A jacket with four pockets on the front, the shirt inside it, and jeans."""
    q = garment('outfit_male_casualsuit05', v, w, M); lab = islands(q); legs_ = np.isin(lab, [i for i in range(lab.max() + 1) if q.p[lab == i, 1].min() < -.5]); u, t = q.ouv.T; red = ((t < .22) & (u < .22) & (t > .11)) | ((u > .575) & (u < .70) & (t < .31)) | ((u > .83) & (t > .24) & (t < .56)) | ((u > .60) & (u < .81) & (t > .55) & (t < .64)); red = np.isin(lab, [i for i in range(lab.max() + 1) if red[lab == i].mean() > .6])
    return choose(q, ~legs_ & ~red), choose(q, red), choose(q, legs_)


def veteran(v, w, M, spec):
    """His one good coat over a striped shirt, corduroys, and a pass round his neck."""
    J = {n: at_joint(v, M, n + '.L____head') for n in JOINTS}; sh = J['upperarm01']; b = trunk(v, w, M); body_ = tree_of(posed_body(v, w, M)); name = 'outfit_male_casualsuit05'; coat, shirt, legs = field(v, w, M); legs.p = over(b, legs.p, .004); whole = posed_body(v, w, M); legs = hang(legs, name, v, M, J, [whole], grow=1.025, wrists=False, waist=legs.p[:, 1].max() - .02, gap=.004); coat = hang(coat, name, v, M, J, [whole], hold=open_front(coat, sh), grow=1.035, bend=.7); shirt.p = over(body_, shirt.p, .0025); im, g = linear(picture(DATA + 'textures/' + name + '.jpg')), bumps(name + '_normal.jpg', 1.1)
    def canvas(c):
        a = c.of(im); a = a / np.median(a.mean(-1)); worn = smooth(.2, 1.2, c.cloud(9, 4)) * .10; return np.array([.078, .080, .060]) * a * ((1 + worn + .10 * c.cloud(500, 2)) * folded(c))[:, None], c.of(g), .90, creases(c, J, None, .12, .42)
    def striped(c):
        return c.of(im) * .85, c.of(g) * .6, .80
    def cord(c):
        turn = limb(c.p, c.x, J['upperleg01'], J['lowerleg01'], J['foot'])[0]; return np.tile([.060, .044, .030], (len(c.p), 1)) * (1 + .12 * c.cloud(200, 2) + .10 * np.sin(turn * 90))[:, None], np.stack([.10 * np.cos(turn * 90), 0 * turn], -1), .92, creases(c, J, None, .9)
    all_ = tree_of((coat.p, coat.tri), (shirt.p, shirt.tri)); under = tree_of((shirt.p, shirt.tri), posed_body(v, w, M)); keep = choose(legs, legs.p[:, 1] < .17)
    return [Piece(coat, canvas, 4300, size=.95, lock=edges(coat), grain=.005, hangs=True), Piece(shirt, striped, 800, size=1.1), Piece(keep, cord, 900, size=.45), lanyard(all_, under, sh, sh[1] - .235, [.02, .10, .30], [.02, .10, .30], [('GUEST', .040, .72), ('PADDOCK', .036, -.70)], sh[1] + .035), hands(v, w, M, spec, 1.80, (sh[1] - .14, sh[1] + .060)), shoes('shoes01', v, w, M, ((.050, .026, .014), 0.), .46, even=True)]


def stick(ends, r, rgb, w, tip=None, cap=None, sides=6):
    """A pencil or a pen: `rgb` along it, `tip` metres of bare wood and lead at one end, `cap` metres of something else at the other."""
    a, b = (np.array(z, float) for z in ends); long_ = np.linalg.norm(b - a); at = [0, .002, tip[0] if tip else .012, long_ - (cap[0] if cap else .012), long_ - .001, long_]; q = tube([a + (b - a) * t / long_ for t in at], [r * .15, r * .32 if tip else r * .8, r, r, r, r * .8], w, sides)
    def paint(c):
        t = c.ouv[:, 1] - r * .15; col = np.tile(rgb, (len(t), 1)); col = mix_in(col, t < tip[0], tip[1]) if tip else col; col = mix_in(col, t < .0045, [.02, .02, .022]) if tip else col; col = mix_in(col, t > long_ - cap[0], cap[1]) if cap else col
        return mix_in(col, (t > long_ - cap[0]) & (t < long_ - cap[0] * .45), [.46, .45, .42]) if cap else col, np.zeros((len(t), 2)), .35
    return Piece(q, paint, 0, size=1.4, weave=0.)


def maker(v, w, M, spec):
    """A work jacket with more pockets than anybody needs, a grey T-shirt, headphones round the neck and a pencil in the hair."""
    coat, _, legs = field(v, w, M); name = 'outfit_male_casualsuit05'; J = {n: at_joint(v, M, n + '.L____head') for n in JOINTS}; sh = J['upperarm01']; b = trunk(v, w, M); whole = posed_body(v, w, M); body_ = tree_of(whole); legs.p = over(b, legs.p, .004); legs = hang(legs, name, v, M, J, [whole], grow=1.025, wrists=False, waist=legs.p[:, 1].max() - .02, gap=.004); coat = hang(coat, name, v, M, J, [whole], hold=open_front(coat, sh), grow=1.035, bend=.7, gap=.0060)
    t = garment('outfit_male_casualsuit02', v, w, M); lab = islands(t); t = choose(t, np.isin(lab, [i for i in range(lab.max() + 1) if t.p[lab == i, 1].min() > -.3])); t.p = over(tree_of((legs.p, legs.tri), whole), t.p, .0030); t.n = welded_normals(t); stand = band_collar(t, body_, .013, .003); tee = choose(t, (t.p[:, 1] > .04) & (np.abs(t.p[:, 0]) < .135 - .055 * smooth(sh[1] - .06, sh[1], t.p[:, 1])) & (t.p[:, 2] > -.02 + .03 * (t.p[:, 1] > sh[1]))); lining = tree_of((coat.p, coat.tri))
    for i, z in enumerate(tee.p):
        hits = [h[2] for dx in (-.013, 0, .013) for dy in (-.013, 0, .013) if (h := lining.ray_cast(Vector((z[0] + dx, z[1] + dy, .6)), Vector((0, 0, -1)))[0]) and -.03 < z[2] - h[2] < .03]
        if hits and abs(z[0]) > .015:
            tee.p[i, 2] = min(z[2], min(hits) - .0080)
    near = tree_of((stand.p, stand.tri)); under = np.array([near.find_nearest(Vector(z))[3] for z in tee.p]); tee.p = tee.p - tee.n * (.0028 * smooth(.016, .006, under))[:, None]; stand.p = stand.p + stand.n * .0010
    im, g = grey(name + '.jpg'), bumps(name + '_normal.jpg', 1.1); soft = soft_bumps('outfit_male_casualsuit02_normal.jpg', 2, .8)
    def canvas(c):
        a = c.of(im)[:, 0]; a = (a / np.median(a)).clip(.5, 1.6); worn = smooth(.2, 1.2, c.cloud(9, 4)) * .12; h = creases(c, J, None, .12, .42); s = np.sign(c.x); arm = arm_share(c); along = limb(c.p, c.x, J['upperarm01'], J['lowerarm01'], J['wrist'])[1]
        sewn = lambda u, t, on: (on * smooth(1.03, .97, np.maximum(np.abs(u), np.abs(t))), on * (np.exp(-((np.maximum(np.abs(u), np.abs(t)) - .90) / .025) ** 2)))        # a patch, and the thread round it
        out = (arm > .5) * smooth(.1, .4, c.n[:, 0] * s); mid = c.z - (J['upperarm01'][2] + J['lowerarm01'][2]) / 2; bag, t1 = sewn(mid / .036, (along - .66) / .20, out); flap, t2 = sewn(mid / .038, (along - .52) / .085, out); ahead = (arm < .3) * (c.n[:, 2] > .2); zip_ = ahead * smooth(.0052, .0044, np.abs(c.y - sh[1] + .125 + .22 * (np.abs(c.x) - .115))) * smooth(.040, .038, np.abs(np.abs(c.x) - .115)); teeth_ = zip_ * smooth(.0020, .0014, np.abs(c.y - sh[1] + .125 + .22 * (np.abs(c.x) - .115)))
        thread = np.maximum(t1 * (1 - flap), t2); a = a * (1 - .22 * thread) * (1 - .45 * zip_); col = np.array(spec.get('suit', [.026, .052, .034])) * (a * (1 + worn + .10 * c.cloud(500, 2)) * folded(c))[:, None]; col = mix_in(col, teeth_ * (.55 + .45 * np.sin(c.x * 3200)), [.42, .37, .24]); return col, c.of(g), .90 - .45 * teeth_, h + .0022 * bag + .0016 * flap - .0010 * thread + .0008 * zip_
    def jersey(c):
        return np.tile([.235, .240, .250], (len(c.p), 1)) * (1 + .05 * c.cloud(900, 2) + .05 * c.cloud(60, 3))[:, None], c.of(soft) * .6, .92
    def rib(c):
        return np.tile([.215, .220, .230], (len(c.p), 1)), np.stack([.14 * np.sin(c.ouv[:, 0] * 2600), 0 * c.x], -1), .92
    e, _, scalp = face_at(v, w, M); knot = spec['hair']['tail']; at, n = scalp.find_nearest(Vector(e + knot['at']))[:2]; n = unit(np.array(n) + [0, .25, -.6]); mid = np.array(at) + n * knot['knot'] * .72; d = unit(np.array([.80, .60, .05]))
    keep = choose(legs, legs.p[:, 1] < .17); return [Piece(coat, canvas, 4300, size=.95, lock=edges(coat), grain=.005, hangs=True), Piece(tee, jersey, 700, size=1.), Piece(stand, rib, 0, size=.8), trousers(keep, name, (.022, .024, .030)), headset(tee, stand, coat, [.20, .20, .21]), stick((mid - d * .080, mid + d * .098), .0036, [.60, .33, .035], bone('head'), (.016, [.52, .36, .20]), (.017, [.50, .19, .16])),
        hands(v, w, M, spec, 1.87, (sh[1] + .005, sh[1] + .060)), shoes('shoes01', v, w, M, ((.034, .026, .022), 0.), .36, even=True)]


def limp(path, wide, thick, w, sides=10):
    """An empty sleeve: a flattened tube whose broad side lies against whatever it hangs on."""
    path = np.array(path, float); n = len(path); d = unit_rows(np.gradient(path, axis=0)); across = unit_rows(np.array([1., 0, 0]) - d * d[:, :1]); out = np.cross(across, d); a = np.linspace(0, 2 * math.pi, sides, endpoint=False); wide, thick = np.broadcast_to(wide, n), np.broadcast_to(thick, n)
    rows = [path[i] + np.cos(a)[:, None] * across[i] * wide[i] + np.sin(a)[:, None] * out[i] * thick[i] for i in range(n)]; q = strip([path[0] + 0 * rows[0], *rows, path[-1] - d[-1] * -.004 + 0 * rows[0]], w, closed=True); mid = np.repeat(np.r_[path[:1], path, path[-1:]], sides + 1, 0)
    if ((q.p - mid) * q.n).sum() < 0:
        q.tri, q.n = q.tri[:, ::-1], -q.n
    return q


def tied(v, w, M, spec, y=.165):
    """The top half of a race suit, rolled down: a thick roll round the waist, and the sleeves knotted in front."""
    b = trunk(v, w, M); r = np.random.RandomState(4); n = 60; a = np.linspace(0, 2 * math.pi, n, endpoint=False); mid = np.array([0, 0, .010]); up = np.array([0, 1., 0]); parts, kinds = [], []
    def skin_at(z, h, gap):
        d = np.array([math.sin(z), 0, math.cos(z)]); hit = b.ray_cast(Vector(mid + up * h + d * .5), Vector(-d))[0]; return (np.array(hit) if hit else mid + up * h + d * .13) + d * gap
    def weigh(p):
        k = smooth(.10, -.16, p[:, 1])[:, None]; s = smooth(-.08, .08, p[:, 0])[:, None]; return (1 - k) * bone('hips') + k * (s * bone('thighL') + (1 - s) * bone('thighR'))
    for j, (h, gap, fat) in enumerate(((y + .012, .012, .019), (y - .016, .017, .023))):      # two turns of the roll
        lump = lambda s: sum(np.sin(a * f + r.uniform(0, 6)) * k for f, k in ((3, .3), (5, .35), (8, .25), (13, .18))) * s
        ring = np.array([skin_at(z, h + e - .012 * math.cos(z), gap + .004) for z, e in zip(a, lump(.006))]); fat_ = fat * (1 + lump(.20)); d = unit_rows(np.roll(ring, -1, 0) - np.roll(ring, 1, 0)); out = unit_rows(np.cross(d, up)); out *= np.sign((out * (ring - mid)).sum(1).mean()); c = np.linspace(0, 2 * math.pi, 9, endpoint=False)
        rows = [ring + (np.cos(z) * out + np.sin(z) * up * 1.15) * fat_[:, None] for z in np.r_[c, 0]]; q = strip(rows, np.concatenate([weigh(np.r_[z, z[:1]]) for z in rows]), closed=True)
        if ((q.p - np.tile(np.r_[ring, ring[:1]], (len(rows), 1))) * q.n).sum() < 0:
            q.tri, q.n = q.tri[:, ::-1], -q.n
        parts.append(q); kinds.append(0)
    face_ = lambda x, h, gap: np.array([x, h, max((b.ray_cast(Vector((x + dx, h, .6)), Vector((0, 0, -1)))[0] or Vector((0, 0, .1)))[2] for dx in (-.02, 0, .02)) + gap])
    knot = face_(.004, y - .012, .046)
    for s, long_ in ((1, .330), (-1, .285)):                     # sleeves: in from the side, through the knot, and down
        path = smoothly([face_(-s * .095, y + .006, .030), face_(-s * .045, y - .004, .044), knot + [0, .004 * s, .012], knot + [s * .022, -.032, .006], face_(s * .046, y - .10, .020), face_(s * .056 + .004, y - .19, .018), face_(s * .058, y - .02 - long_, .017)], 20); t = np.linspace(0, 1, 20)
        parts.append(limp(path, np.interp(t, [0, .18, .32, .42, .6, 1], [.026, .022, .017, .024, .037, .032]), np.interp(t, [0, .18, .32, .42, .6, 1], [.018, .017, .016, .015, .011, .010]), weigh(np.repeat(np.r_[path[:1], path, path[-1:]], 11, 0)), 10)); kinds.append(2)
    kind = np.array(kinds); ouv = np.concatenate([q.ouv + [0, i * 1.] for i, q in enumerate(parts)]); q = parts[0].join(*parts[1:]); q.ouv = ouv
    def cloth(c):
        i = np.floor(c.ouv[:, 1] + 1e-6).astype(int).clip(0, len(kind) - 1); k = kind[i]; u, t = c.ouv[:, 0], c.ouv[:, 1] - i; col = np.tile(COLOUR * .9, (len(u), 1)) * (1 + .05 * c.cloud(30, 2))[:, None]; ridge = lambda f, s, x, y_: (1 - np.abs(c.grain(np.stack([x, y_, i * 3.], 1), f, s)).clip(0, 1)) ** 2 - .45
        slant = (k == 0) * ridge(30, 5, u * .9 + t * .6, t * .35) + (k == 1) * ridge(20, 6, u * .8, t * .25) + (k == 2) * ridge(30, 7, t * 1. + u * .2, u * .35); wide = np.where(k == 2, u / u[k == 2].max() if (k == 2).any() else 0, 0); stripe = (k == 2) * smooth(.30, .26, np.abs(wide - .27) / .5); col = mix_in(col, smooth(.4, .6, stripe), ACCENT * .72)
        lining = (k == 1) * (c.n[:, 2] > .3); return mix_in(col, lining, COLOUR * .5), np.zeros((len(u), 2)), .78, slant * .0050
    return Piece(q, cloth, 0, size=.62)


def undershirt(v, w, M, spec, tint=(.50, .50, .48), low=.150):
    """What is under a race suit: long sleeves, flat seams, close to the skin."""
    q = garment('outfit_male_casualsuit02', v, w, M); lab = islands(q); q = choose(q, np.isin(lab, [i for i in range(lab.max() + 1) if q.p[lab == i, 1].min() > -.3])); q = choose(q, (q.p[:, 1] > low) | (arm_share(q) > .3)); neck = tree_of(posed_body(v, w, M)); q.p = over(neck, q.p, .0035); q.n = welded_normals(q); J = {n: at_joint(v, M, n + '.L____head') for n in ('upperarm01', 'lowerarm01', 'wrist')}; sh = J['upperarm01']; cuffed(q, J); q = hang(q, 'outfit_male_casualsuit02', v, M, J, [posed_body(v, w, M)], grow=1.045, bend=.2, stiff=25., waist=.17, gap=.0032); cuffed(q, J)
    def paint(c):
        arm = arm_share(c); seam = np.abs(np.abs(c.x) - .070 - .60 * (sh[1] + .075 - c.y)) / 1.17; k = np.exp(-(seam / .0016) ** 2) * (c.y > sh[1] - .12); side = np.exp(-(np.arctan2(c.z - .02, np.abs(c.x)) / .02) ** 2) * (arm < .3); col = np.tile(tint, (len(c.p), 1)) * (1 + .03 * c.cloud(60, 2) - .16 * k - .12 * side)[:, None] * folded(c, .26)[:, None]
        c.imprint('name', (0, sh[1] - .105), .105, ink='colour'); return col, np.zeros((len(c.p), 2)), .88, creases(c, J, .19, .36, .52) - .0008 * k
    return [Piece(q, paint, 3000, size=1., lock=edges(q), grain=.006)], q, neck


def teammate(v, w, M, spec):
    """Race suit tied at the waist, and what is worn under it."""
    under, shirt, neck = undershirt(v, w, M, spec); (legs,), *_ = race(v, w, M, spec, waist=True); stand = band_collar(shirt, neck, .024, .022)
    def rib(c):
        return np.tile([.46, .46, .44], (len(c.p), 1)), np.stack([.16 * np.sin(c.ouv[:, 0] * 2600), 0 * c.x], -1), .9
    return [*under, Piece(stand, rib, 0, size=.8), legs, tied(v, w, M, spec), hands(v, w, M, spec, 1.80), shoes('shoes02', v, w, M, ((.030, .042, .055), 0.), .5, even=True)]


# --- who wears what ----------------------------------------------------------

def team(v, w, M, spec):
    top, shirt, fold = polo(v, w, M, spec); return [*top, hands(v, w, M, spec, .36), shoes('shoes04', v, w, M, ((.6, .6, .62), 0.)), headset(shirt, fold)]


def driver(v, w, M, spec):
    pieces, *_ = race(v, w, M, spec); return [*pieces, gloves(v, w, M, spec), balaclava(v, w, M), shoes('shoes02', v, w, M, ((.030, .042, .055), 0.), .5, even=True)]


def face_at(v, w, M):
    """Where things sit on a face, in metres: between the eyes, half the way from eye to eye, and the head to rest them on."""
    l, r_ = ((M[NAMES.index('head')] @ np.r_[eye_at(v, joints(v), s), 1])[:3] * .1 for s in 'LR'); return (l + r_) / 2, abs(l[0] - r_[0]) / 2, tree_of(posed_body(v, w, M))


def side_of(tree, y, z, s, gap):
    hit = tree.ray_cast(Vector((s * .3, y, z)), Vector((-s, 0, 0)))[0]; return np.array([(abs(hit[0]) if hit else .07) * s + s * gap, y, z])


def spectacles(v, w, M, spec):
    """Worn. `spec['glasses']`: how wide and tall a lens is, how square, how thick the frame, and its colour."""
    e, apart, tree = face_at(v, w, M); g = {**dict(wide=.0245, tall=.0205, square=2., thick=.0014, rgb=(.012, .012, .014), shine=.3), **spec['glasses']}; hd = bone('head'); a = np.linspace(0, 2 * math.pi, 25); parts = []; power = 2 / g['square']; y0 = e[1] - .0035; x0 = max(apart, g['wide'] + .0085); z0 = e[2] + .0225; deep = 0.
    for s in (-1, 1):                                             # as far forward as the cheeks and the nose push them
        for t in a[:-1]:
            x, y = s * x0 + np.sign(np.cos(t)) * abs(np.cos(t)) ** power * g['wide'], y0 + np.sign(np.sin(t)) * abs(np.sin(t)) ** power * g['tall']; hit = tree.ray_cast(Vector((x, y, e[2] + .3)), Vector((0, 0, -1)))[0]; deep = max(deep, hit[2] + .0022 - (z0 - .10 * abs(x) - .06 * (y - y0))) if hit else deep
    z0 += min(deep, .016)
    for s in (-1, 1):
        cx, cy = np.sign(np.cos(a)) * np.abs(np.cos(a)) ** power, np.sign(np.sin(a)) * np.abs(np.sin(a)) ** power; x = s * x0 + cx * g['wide']; ring = np.stack([x, y0 + cy * g['tall'], z0 - .10 * np.abs(x) * (np.abs(x) > .02) - .06 * cy * g['tall']], 1); parts.append(tube(ring, g['thick'], hd, 6, caps=False)); edge = x0 + g['wide']; hinge = np.array([s * (edge + .001), y0 + g['tall'] * .42, z0 - .10 * edge])
        back = side_of(tree, y0 + .008, e[2] - .058, s, .0012); ear = side_of(tree, y0 + .007, e[2] - .082, s, .0012); parts.append(tube(smoothly([hinge, [(edge + .004) * s, hinge[1] + .0005, hinge[2] - .012], back, ear, ear + [-s * .003, -.016, -.014]], 9), [.0017, .0019, .0017, .0016, .0016, .0016, .0016, .0017, .0014], hd, 6, flat=1.4))
    inner = x0 - g['wide']; parts.append(tube(smoothly([[-inner, y0 + .004, z0 - .001], [0, y0 + .0075, z0 + .002], [inner, y0 + .004, z0 - .001]], 7), g['thick'] * 1.1, hd, 6)); q = parts[0].join(*parts[1:]); q.ouv = np.concatenate([p.ouv for p in parts])
    def paint(c):
        return np.tile(g['rgb'], (len(c.p), 1)) * (1 + .1 * c.cloud(300, 2))[:, None], np.zeros((len(c.p), 2)), g['shine']
    return Piece(q, paint, 0, size=1., weave=0.)


def on_air(v, w, M, spec):
    """A headset where it belongs: a cup on each ear, the band over the hair, the microphone by the mouth."""
    e, _, tree = face_at(v, w, M); hd = bone('head'); parts, kinds, spots = [], [], []; y, z = e[1] - .006, e[2] - .098; thick = spec.get('hair_deep', .010)
    shell = [(.0010, .0340), (.0090, .0335), (.0170, .0290), (.0205, .0210), (.0190, .0190), (.0190, .0155), (.0208, .0142), (.0214, .0005)]; pad = [(-.0150, .0215), (-.0185, .0280), (-.0165, .0360), (-.0080, .0395), (.0010, .0340)]
    for s in (-1, 1):
        o = side_of(tree, y, z, s, 0); o = np.array([s * (abs(o[0]) + .022), y, z]); n = unit(np.array([s, -.06, .04])); spots.append((o, n)); parts += [lathe(o, n, shell, hd, 18, 1.18), lathe(o, n, pad, hd, 18, 1.18)]; kinds += [1, 2]
    top = tree.ray_cast(Vector((0, e[1] + .4, z + .010)), Vector((0, -1, 0)))[0][1] + thick; (a, na), (b, nb) = spots; side = abs(a[0]) + .010; t = np.linspace(-1, 1, 27); ang = t * math.pi / 2; path = np.stack([np.sin(ang) * side * (1 + .02 * np.cos(ang)), y + .036 + (top - y - .036) * np.abs(np.cos(ang)) ** .80, z + .010 * np.cos(ang)], 1); near = np.array([tree.find_nearest(Vector(p))[0] for p in path]); d = path - near; k = np.linalg.norm(d, axis=1); path = path + d / k[:, None] * np.maximum(thick * .8 - k, 0)[:, None]
    parts.append(tube(path, np.interp(np.abs(t), [0, .6, .85, 1], [.0088, .0088, .0066, .0060]), hd, 7, flat=.60)); kinds.append(3)
    for (o, n), end in zip(spots, (path[0], path[-1])):
        parts.append(tube(smoothly([end, o + n * .018 + [0, .034, 0], o + n * .0225 + [0, .018, 0], o + n * .0225], 6), [.0044, .0046, .0052, .0058, .0064, .0040], hd, 6, flat=.8)); kinds.append(4)
    hub = b + nb * .0225; mouth = np.array([.034, e[1] - .064, e[2] + .012]); arm = smoothly([hub, hub + [-.001, -.024, .026], [mouth[0] + .036, mouth[1] + .010, mouth[2] - .036], mouth], 11); arm = np.array([p if (q := tree.find_nearest(Vector(p)))[3] > .009 else np.array(q[0]) + np.array(q[1]) * .009 for p in arm]); parts += [lathe(b + nb * .021, nb, [(0, .0110), (.0045, .0105), (.0055, .0085), (.0055, .0004)], hd, 12), tube(arm, .0019, hd, 6)]; kinds += [4, 5]
    d = unit(arm[-1] - arm[-2]); parts.append(lathe(arm[-1] + d * .005, d, [(-.0095, .0010), (-.0080, .0048), (-.0030, .0075), (.0030, .0075), (.0080, .0048), (.0095, .0008)], hd, 10, up=(0, 0, 1))); kinds.append(6); return radio(parts, kinds)


def engineer(v, w, M, spec):
    """The team's shirt, and the radio on."""
    top, *_ = polo(v, w, M, spec); return [*top, hands(v, w, M, spec, .36), shoes('shoes04', v, w, M, ((.6, .6, .62), 0.)), on_air(v, w, M, spec)]


def staff(v, w, M, spec):
    """The team's shirt."""
    top, *_ = polo(v, w, M, spec); return [*top, hands(v, w, M, spec, .36), shoes('shoes01', v, w, M, ((.035, .030, .028), 0.), .36, even=True), *([spectacles(v, w, M, spec)] if 'glasses' in spec else [])]


def mechanic(v, w, M, spec):
    """The team's overalls, which look like a driver's without a number."""
    pieces, *_ = race(v, w, M, {**spec, 'crew': True}); return [*pieces, hands(v, w, M, spec, 1.84), shoes('shoes02', v, w, M, ((.030, .032, .038), 0.), .4, even=True)]


def fleece(v, w, M, spec):
    """A team jacket with a high collar, zipped up, over dark trousers."""
    q = garment('outfit_male_casualsuit02', v, w, M); lab = islands(q); q = choose(q, np.isin(lab, [i for i in range(lab.max() + 1) if q.p[lab == i, 1].min() > -.3])); q = choose(q, (q.p[:, 1] > .125) | (arm_share(q) > .3)); neck = tree_of(posed_body(v, w, M)); b = trunk(v, w, M); q.p = over(neck, q.p, .0085); q.n = welded_normals(q)
    J = {n: at_joint(v, M, n + '.L____head') for n in JOINTS}; sh = J['upperarm01']; cuffed(q, J); stand = band_collar(q, neck, .040, .002); body_ = arm_share(q) < .3; hem = q.p[body_, 1].min(); t = (.30 - q.p[:, 1]).clip(0) * body_; q.p[:, 1] -= t * (hem - .065) / (.30 - hem); q.p[body_] = over(b, q.p[body_], .0095); hem = spec.get('hem', .045); legs = slacks(v, w, M, b, .19); seat = body_ & (q.p[:, 1] < .17); q.p[seat] = over(tree_of((legs.p, legs.tri)), q.p[seat], .0085); end = edges(q) & body_ & (q.p[:, 1] < .12); q.p[end, 1] = hem; q = hang(q, 'outfit_male_casualsuit02', v, M, J, [posed_body(v, w, M), (legs.p, legs.tri)], grow=1.035, bend=.8, waist=hem + .015, gap=.0075); cuffed(q, J); legs = choose(legs, legs.p[:, 1] < hem + .045); legs.p = legs.p - legs.n * (.013 * smooth(hem - .012, hem + .010, legs.p[:, 1]))[:, None]      # out of the way of the hem
    def shell(c):
        arm = arm_share(c); ahead = (c.n[:, 2] > .1) & (arm < .3); x = np.abs(c.x); turn, along = limb(c.p, c.x, J['upperarm01'], J['lowerarm01'], J['wrist']); seam = (x - .070 - .60 * (sh[1] + .075 - c.y)) / 1.17; under = smooth(-.0008, .0008, seam) * (c.y > sh[1] - .13); sleeve = np.maximum(under * smooth(.02, .06, x - .10), smooth(.4, .6, arm))
        col = np.tile(COLOUR * .95, (len(c.p), 1)) * (1 + .05 * c.cloud(40, 2) - .05 * c.cloud(900, 3))[:, None]; col = mix_in(col, sleeve, COLOUR * .62) * folded(c, .30)[:, None]; pipe = np.exp(-(seam / .0020) ** 4) * (c.y > sh[1] - .125) * (arm < .6); col = mix_in(col, pipe, ACCENT * .8); rib = np.maximum(smooth(1.90, 1.915, along) * (arm > .5), smooth(hem + .034, hem + .032, c.y) * (arm < .3)); col = col * (1 - .30 * rib)[:, None]
        h = creases(c, J, hem + .035, .42, .62) * (1 - .6 * rib) + .0010 * rib * np.sin((np.where(arm > .5, turn * 26, np.arctan2(c.x, c.z) * 75))) + ahead * .0016 * smooth(.0125, .0105, x) - ahead * .0012 * smooth(.0030, .0018, x); col = mix_in(col, ahead * smooth(.0030, .0022, x), ACCENT * .55)
        cy = sh[1] - .060; c.imprint('name', (.072, cy - .022), .070); c.imprint('badge', (.072, cy + .008), .028); c.imprint('name', (0, sh[1] - .060), .24, False); return col, np.stack([.05 * c.cloud(1500, 7), .05 * c.cloud(1500, 8)], -1), .80, h
    def neckband(c):
        edge = c.ouv[:, 1] / c.ouv[:, 1].max(); col = np.tile(COLOUR * .62, (len(c.p), 1)); ahead = (c.n[:, 2] > .1) & (np.abs(c.x) < .0030); return mix_in(mix_in(col, edge > .62, ACCENT * .5), ahead, ACCENT * .55), np.stack([0 * edge, .06 * np.sin(c.ouv[:, 1] * 2600)], -1), .84
    (front, l1), (rest, l2) = carve(q, lambda a, n: (np.abs(a[:, 0] - .072) < .042) & (np.abs(a[:, 1] - sh[1] + .064) < .034) & (n[:, 2] > .15))
    front.ouv = front.p[:, :2].copy(); return [Piece(rest, shell, 3600, size=1., lock=l2 | edges(rest), grain=.005, hangs=True), Piece(front, shell, 640, size=2.4, lock=l1), Piece(stand, neckband, 0, size=1.), Piece(legs, flannel(J, [.026, .027, .032], 0., .8, .88), 1200, size=.5), hands(v, w, M, spec, 1.80), shoes('shoes04', v, w, M, ((.6, .6, .62), 0.)), *([spectacles(v, w, M, spec)] if 'glasses' in spec else [])]


def patron(v, w, M, spec):
    """A plum coat with a gold pin, a cream shirt, and round glasses she looks at you over."""
    coat, shirt, legs, whole, J = tailored(v, w, M, 1.05, .14); sh = J['upperarm01']; pin = np.array([.098, sh[1] - .085])
    def wool(c):
        arm = arm_share(c); ahead = (c.n[:, 2] > .1) & (arm < .3); col = np.tile([.072, .014, .036], (len(c.p), 1)) * (1 + .20 * c.cloud(900, 2) + .10 * c.cloud(300, 5) + .05 * c.cloud(40, 3))[:, None]; col, h = sewn(c, J, col, creases(c, J, None, .12, .42), False); col, h = cuff_buttons(c, J, col, h, [.30, .19, .06]); col, h = buttoned(c, col, h, ahead, .010, (.170, .070, -.030), [.30, .19, .06])
        d = np.hypot(c.x - pin[0], c.y - pin[1]); ray = .0125 + .0030 * np.cos(np.arctan2(c.y - pin[1], c.x - pin[0]) * 8); on = ahead * smooth(ray + .0005, ray - .0005, d); return mix_in(col, on, np.array([.42, .27, .08])), np.zeros((len(c.p), 2)), np.where(on > .5, .35, .90), h + .0025 * on * smooth(ray, 0, d)
    return [Piece(coat, wool, 4600, size=.85, lock=edges(coat), grain=.005, hangs=True), Piece(shirt, cotton(sh, lambda: np.array([.66, .58, .44])), 700, size=1.1), Piece(legs, flannel(J, [.020, .019, .024]), 900, size=.42), hands(v, w, M, spec, 1.70), shoes('shoes04', v, w, M, ((.035, .034, .036), 0.), .34, even=True), spectacles(v, w, M, spec)]


def nurse(v, w, M, spec):
    """A blue coat for all weathers, a pale uniform with a white collar, a watch pinned upside down where only she can read it, and her pass."""
    coat, shirt, legs, whole, J = tailored(v, w, M, .62, .10); sh = J['upperarm01']; blue = spec.get('suit', [.022, .070, .150])
    def shell(c):
        arm = arm_share(c); ahead = (c.n[:, 2] > .1) & (arm < .3); col = np.tile(blue, (len(c.p), 1)) * (1 + .10 * c.cloud(900, 2) + .08 * c.cloud(40, 3))[:, None]; col, h = sewn(c, J, col, creases(c, J, None, .14, .45)); col, h = cuff_buttons(c, J, col, h, [.55, .56, .58]); col, h = buttoned(c, col, h, ahead, .010, (.175, .090, .005), [.55, .56, .58])
        u, t = np.abs(c.x) - .112, c.y - .035; on = ahead * smooth(.060, .058, np.abs(u)) * smooth(.070, .068, np.abs(t)); edge = on * smooth(.050, .056, np.maximum(np.abs(u), np.abs(t) * .85)); return col * (1 - .22 * edge)[:, None], np.zeros((len(c.p), 2)), .70, h + .0020 * on
    tree = tree_of((coat.p, coat.tri), (shirt.p, shirt.tri)); up = bone('upper'); at = lambda x, y, gap: np.array([x, y, max((h[2] for d in (-.010, 0, .010) if (h := tree.ray_cast(Vector((x + d, y, .6)), Vector((0, 0, -1)))[0])), default=.1) + gap]); x, y = .098, sh[1] - .085
    a, b, d = at(x, y, .0030), at(x, y - .022, .0035), at(x, y - .044, .0040); d[2] = max(d[2], b[2]); parts = [tube([a - [.013, 0, 0], a + [.013, 0, 0]], .0030, up, 6), tube([a, b, d + [0, .014, 0]], .0042, up, 6, flat=1.), lathe(d, (0, 0, 1), [(-.0030, .0004), (-.0030, .0150), (.0016, .0156), (.0030, .0140), (.0024, .0128), (.0022, .0004)], up, 20)]
    ouv = np.concatenate([q.ouv + [0, i * .5] for i, q in enumerate(parts)]); watch = parts[0].join(*parts[1:]); watch.ouv = ouv
    def silver(c):
        i = np.floor(c.ouv[:, 1] / .5 + 1e-6).astype(int); r = np.hypot(c.x - d[0], c.y - d[1]); face_ = (i == 2) & (r < .0125) & (c.n[:, 2] > .3); turn = np.arctan2(c.y - d[1], c.x - d[0]); mark = face_ & (r > .0095) & (np.cos(turn * 12) > .80); hand = face_ & (((np.abs(c.x - d[0]) < .0008) & (c.y < d[1])) | ((np.abs(c.y - d[1]) < .0008) & (c.x > d[0]) & (r < .008)))
        col = np.where(face_[:, None], [.72, .72, .70], [.42, .43, .45]); return np.where((mark | hand)[:, None], [.02, .02, .025], col), np.zeros((len(r), 2)), np.where(face_, .25, .30)
    extra = [lanyard(tree, tree_of((shirt.p, shirt.tri), whole), sh, sh[1] - .235, *spec['pass'], sh[1] + .035, off=.0085)] if 'pass' in spec else []
    return [Piece(coat, shell, 4300, size=.85, lock=edges(coat), grain=.005, hangs=True), Piece(shirt, cotton(sh, lambda: np.array([.36, .50, .66]), lambda: np.array([.74, .75, .75])), 700, size=1.1), Piece(legs, flannel(J, [.016, .020, .034]), 900, size=.42), Piece(watch, silver, 0, size=2.2, weave=0.), *extra, hands(v, w, M, spec, 1.70), shoes('shoes04', v, w, M, ((.035, .034, .036), 0.), .34, even=True)]


def medic(v, w, M, spec):
    """The green jacket she drove an ambulance in: bands that light up in a headlamp, and a darker patch where the badge has been taken off."""
    rest, front, stand, legs, *more = fleece(v, w, M, spec); J = {n: at_joint(v, M, n + '.L____head') for n in JOINTS}; sh = J['upperarm01']; hem = spec.get('hem', .045); GREEN, LIME, SILVER_ = np.array([.014, .062, .040]), np.array([.50, .62, .035]), np.array([.42, .44, .45])
    def shell(c):
        arm = arm_share(c); ahead = (c.n[:, 2] > .1) & (arm < .3); x = np.abs(c.x); turn, along = limb(c.p, c.x, J['upperarm01'], J['lowerarm01'], J['wrist']); sleeve = smooth(.45, .55, arm); worn = smooth(.1, 1.2, c.cloud(9, 4)); col = np.tile(GREEN, (len(c.p), 1)) * ((1 + .30 * worn + .07 * c.cloud(500, 3)) * folded(c, .34))[:, None]
        yoke = smooth(-.0010, .0010, c.y - (sh[1] - .062 + .10 * (x - .06))) * (1 - sleeve); col = mix_in(col, yoke, GREEN * .55)
        d = np.where(arm > .5, np.minimum(np.abs(along - .62), np.abs(along - 1.52)) * .26, np.minimum(np.abs(c.y - sh[1] + .205), np.abs(c.y - hem - .085))); soft = np.where((arm < .3) & (c.y < .12), .0050, .0012); lime, tape = smooth(.0286 + soft, .0286 - soft, d), smooth(.0132 + soft, .0132 - soft, d); dirt = (1 - .22 * worn - .10 * c.cloud(60, 6).clip(0, 1)) * folded(c, .25)
        col = mix_in(col, lime, LIME * .86 * dirt[:, None]); col = mix_in(col, tape, SILVER_ * (dirt * (1 + .10 * np.sin((c.x + c.y) * 1500) * np.sin((c.x - c.y) * 1500)))[:, None]); rib = np.maximum(smooth(1.90, 1.915, along) * (arm > .5), smooth(hem + .034, hem + .032, c.y) * (arm < .3)); col = mix_in(col, rib, GREEN * .5)
        u, t = np.abs(c.x - .082) - .034, np.abs(c.y - sh[1] + .108) - .021; box = ahead * smooth(.0006, -.0006, np.maximum(u, t)); stitch = ahead * np.exp(-(np.maximum(u, t) / .0010) ** 2) * (np.sin((c.x + c.y) * 1900) > -.2); col = mix_in(col, box, GREEN * .60); col = mix_in(col, .55 * stitch, np.array([.30, .34, .30]))      # what was sewn on here is gone, and the sun has not been at it
        zip_ = ahead * smooth(.0052, .0044, x); col = mix_in(col, zip_, np.array([.012, .013, .014])); col = mix_in(col, zip_ * smooth(.0016, .0010, x), np.array([.30, .31, .31])); flap = ahead * smooth(.046, .045, np.abs(x - .098)) * np.exp(-((c.y - hem - .165 + .22 * (x - .098)) / .0022) ** 2); col = col * (1 - .55 * flap)[:, None]
        h = creases(c, J, hem + .035, .50, .74) * (1 - .6 * rib) + .0010 * rib * np.sin(np.where(arm > .5, turn * 26, np.arctan2(c.x, c.z) * 75)) + .0007 * lime + .0004 * tape + ahead * .0014 * smooth(.0125, .0105, x) + .0005 * stitch - .0008 * flap; return col, np.stack([.05 * c.cloud(1500, 7), .05 * c.cloud(1500, 8)], -1), np.where(tape > .5, .34, .74), h
    def neckband(c):
        edge = c.ouv[:, 1] / c.ouv[:, 1].max(); ahead = (c.n[:, 2] > .1) & (np.abs(c.x) < .0030); return mix_in(np.tile(GREEN * .6, (len(c.p), 1)), ahead, np.array([.30, .31, .31])), np.stack([0 * edge, .06 * np.sin(c.ouv[:, 1] * 2600)], -1), .84
    rest.paint = front.paint = shell; front.size = 1.2; stand.paint = neckband; legs.paint = flannel(J, [.014, .017, .022], 0., .9, .90); return [rest, front, stand, legs, more[0], shoes('shoes02', v, w, M, ((.020, .020, .021), 0.), .34, even=True), *more[2:]]


def visitor(v, w, M, spec):
    """What a man of seventy puts on for a day out: a checked shirt with short sleeves, a knitted waistcoat over it, and grey trousers."""
    top, *_ = polo(v, w, M, spec); rest, chest, fold, strip_, _, legs = top; J = {n: at_joint(v, M, n + '.L____head') for n in JOINTS}; sh = J['upperarm01']; WOOL, SHIRT = np.array([.225, .082, .026]), np.array([.60, .64, .66])
    def check(c, u, t):
        line = lambda d, k: smooth(k, k * .7, np.abs((d + .5) % 1 - .5)); col = np.tile(SHIRT, (len(u), 1)); a, b = line(u / .017, .085), line(t / .017, .085); col = mix_in(col, .55 * a, [.07, .13, .30]); col = mix_in(col, .55 * b, [.07, .13, .30]); a, b = line(u / .017 + .5, .05), line(t / .017 + .5, .05); return mix_in(mix_in(col, .5 * a, [.42, .06, .05]), .5 * b, [.42, .06, .05])
    def body_(c):
        arm = arm_share(c); x = np.abs(c.x); turn, along = limb(c.p, c.x, J['upperarm01'], J['lowerarm01'], J['wrist']); y = c.y - sh[1]; hole = (x - (sh[0] - .022 + .25 * y.clip(-.14, .1))) * .97; hole = np.where(arm > .5, .02, hole - .3 * smooth(-.105, -.135, y)); neck = np.where(c.n[:, 2] > -.05, (y + .150) * .46 - x, (y - .040) * 1.) ; out = np.maximum(hole, neck)
        wool = smooth(.0008, -.0008, out); trim = wool * smooth(-.0150, -.0142, out); sleeve = arm > .5; col = check(c, np.where(sleeve, turn * .055, c.x), np.where(sleeve, along * .28, c.y)) * folded(c, .30)[:, None]
        knit = .5 + .5 * np.cos(c.x * 2 * math.pi / .0085); rows = np.sin(c.y * 2 * math.pi / .0062 + 2.2 * np.abs(((c.x / .0085) % 1) - .5)); cable = np.exp(-((x - .058) / .010) ** 2) * (c.n[:, 2] > .1); base = WOOL * ((1 + .10 * c.cloud(700, 3) + .06 * c.cloud(30, 4)) * (.80 + .20 * knit) * (1 + .06 * rows) * folded(c, .30))[:, None]; base = base * (1 - .30 * cable * (.5 + .5 * np.sin(c.y * 2 * math.pi / .030 + np.sign(x - .058) * 1.6)))[:, None]; hem = np.quantile(c.y, .002); welt = smooth(hem + .052, hem + .050, c.y) * (arm < .3); base = mix_in(base, np.maximum(trim, welt), WOOL * .52)
        col = mix_in(col, wool, base); h = .0022 * wool + wool * (.0007 * knit + .0003 * rows) + .0012 * trim + .0014 * cable * wool; return col, np.zeros((len(x), 2)), np.where(wool > .5, .95, .80), h
    def leaf(c):
        rim_ = c.ouv[:, 1].max(); stitch = np.exp(-((c.ouv[:, 1] - rim_ + .0075) / .0006) ** 2); return check(c, np.arctan2(c.x, c.z + .02) * .075, c.ouv[:, 1]) * (1 - .25 * stitch)[:, None], np.zeros((len(c.p), 2)), .80
    def bar(c):
        a = body_(c); wool = c.y < sh[1] - .150 + 2.17 * np.abs(c.x); return np.where(wool[:, None], WOOL * .8, check(c, c.x, c.y)), np.zeros((len(c.p), 2)), .82
    rest.paint = chest.paint = body_; chest.size = 1.; fold.paint = leaf; strip_.paint = bar; legs.paint = flannel(J, [.105, .100, .092], .5, .9, .88)
    return [rest, chest, fold, strip_, legs, hands(v, w, M, spec, .36), shoes('shoes01', v, w, M, ((.085, .050, .028), 0.), .30, even=True), *([spectacles(v, w, M, spec)] if 'glasses' in spec else [])]


OUTFIT = {'medic': medic, 'visitor': visitor, 'nurse': nurse, 'team': team, 'driver': driver, 'principal': principal, 'teammate': teammate, 'writer': writer, 'rival': rival, 'agent': agent, 'veteran': veteran, 'engineer': engineer, 'mechanic': mechanic, 'fleece': fleece, 'patron': patron, 'staff': staff, 'maker': maker}
