"""Hair, as a few hundred thin ribbons that each carry a lock of strands.

A style says, for any place on the scalp, which way the hair is combed, how long
it is and how far it stands off the head. The ribbons are then laid one step at
a time: they fall, they bend towards the comb, and they never go into the skull.
"""
from figure import *

STRIPS = 8                          # locks side by side in the picture, thick ones first


def locks(w=512, h=512, seed=5):
    """The shared picture: grey for how light a strand is, alpha for where there is one. Roots at the top.

    A strand here stands for a dozen hairs that lie together: any finer and it would be gone at arm's length.
    """
    r = np.random.RandomState(seed); k = 4; W, H = w * k, h; out = np.zeros((H, W)); light = np.full((H, W), .5); y = np.arange(H) / H; cell = W / STRIPS
    for s in range(STRIPS):
        thick = s < STRIPS // 2; n = 24 if thick else 9
        for i in np.argsort(r.rand(n)):
            c = .07 + .86 * (i + .5 + r.uniform(-.45, .45)) / n; end = r.uniform(.36, 1.) if thick else r.uniform(.45, 1.); start = r.uniform(-.1, .14)
            squeeze = 1 - (.42 if thick else .2) * y ** 1.5; bow = r.uniform(-.05, .05)
            x = (s + .5 + (c - .5) * squeeze + bow * y ** 2 + .016 * np.sin(y * r.uniform(2, 6) + r.uniform(0, 6)) * y) * cell
            wide = k * r.uniform(.9, 1.9) * (1.15 if thick else .8) * smooth(end, end - .5, y) ** .7 * smooth(start, start + .10, y); g = r.uniform(.40, .95)
            lo = np.floor(x - wide - 1).astype(int); span = int(2 * wide.max() + 4)
            for j in range(span):
                px = lo + j; a = np.clip(wide + .5 - np.abs(px + .5 - x), 0, 1) * (wide > .3); ok = (px >= s * cell + k) & (px < (s + 1) * cell - k) & (a > 0); rows = np.nonzero(ok)[0]; q = px[ok]
                shade = g * (1 - .45 * (np.abs(px + .5 - x) / np.maximum(wide, .5)).clip(0, 1) ** 2); light[rows, q] = light[rows, q] * (1 - a[ok]) + shade[ok] * a[ok]; out[rows, q] = np.maximum(out[rows, q], a[ok])
    import PIL.Image as I
    f = lambda a: np.asarray(I.fromarray((a.clip(0, 1) * 255).astype('u1')).resize((w, h), I.BOX), 'f4') / 255
    a, g = f(out), f(light); g = spread(g[..., None], a > .3, 10)[..., 0]; return np.stack([g, g, g, a], -1)


def ribbons(spec, part, w_rig, style, seed=2):
    """Lays the ribbons of one head. `part` is the full head; the ribbons are bound to the head bone."""
    from mathutils.bvhtree import BVHTree
    r = np.random.RandomState(seed); eye = (part.J['eye.L____head'] + part.J['eye.R____head']) * .05; shift = (part.p - part.rest)[part.rest[:, 1] > eye[1]].mean(0)
    tree = BVHTree.FromPolygons(part.p.tolist(), part.tri.tolist()); _, _, scalp = hair_masks(part.rest, part.J, spec.get('hairline', 0.)); scalp = smooth(.30, .75, scalp)
    a, b, c = (part.p[part.tri[:, k]] for k in range(3)); k = scalp[part.tri].mean(1); area = np.linalg.norm(np.cross(b - a, c - a), axis=1) * k * (1 + style.get('edge', 1.6) * smooth(.98, .80, k) * smooth(.15, .4, k)); P, N, UV, T, X = [], [], [], [], []; at = 0
    top = part.p[:, 1].max(); mid = np.array([0, top - .105, part.p[part.p[:, 1] > top - .1][:, 2].mean()])
    for layer in style['layers']:
        n = layer['count']; pick = r.choice(len(area), n, p=area ** layer.get('even', 1.) / (area ** layer.get('even', 1.)).sum()); u = np.sqrt(r.rand(n)); v = r.rand(n)
        pos = a[pick] * (1 - u)[:, None] + b[pick] * (u * (1 - v))[:, None] + c[pick] * (u * v)[:, None]; q = pos - shift - eye
        comb, length, lift = style['comb'](q, r, layer); far = lone(pos); ok = (length > .002) & (far < 2.1 * np.median(far)); pos, q, comb, length, lift = (z[ok] for z in (pos, q, comb, length, lift)); n = len(pos)
        steps = layer.get('steps', 4); seg = length / steps; near = [tree.find_nearest(Vector(z)) for z in pos]; nrm = np.array([z[1] for z in near]); flat = lambda d, m: unit_rows(d - m * (d * m).sum(1, keepdims=True))
        tan = flat(comb, nrm); d = unit_rows(tan * np.cos(lift)[:, None] + nrm * np.sin(lift)[:, None]); pos = pos + nrm * layer.get('off', .001); line, norms, dirs = [pos], [nrm], [d]
        wave, phase = style.get('wave', 0.) * r.uniform(.5, 1.4, n), r.uniform(0, 6.28, n); clump = r.normal(size=(n, 3)) * layer.get('mess', .10)
        for k in range(steps):
            t = (k + 1) / steps; fall = style.get('fall', .25) * layer.get('fall', 1.)
            d = unit_rows(d + tan * layer.get('hold', .30) + np.array([0, -1., 0]) * fall * t * (length / .06)[:, None].clip(.2, 3) + clump * .5 + np.cross(d, nrm) * (wave * np.sin(phase + t * style.get('waves', 6.)))[:, None])
            pos = pos + d * seg[:, None]
            near = [tree.find_nearest(Vector(z)) for z in pos]; foot, nrm2 = np.array([z[0] for z in near]), np.array([z[1] for z in near]); gap = ((pos - foot) * nrm2).sum(1); want = layer.get('off', .001) + .0012 * t + style.get('puff', 0.) * math.sin(t * math.pi * .7) * r.uniform(.6, 1., n)
            pos = pos + nrm2 * np.maximum(want - gap, 0)[:, None]; d = unit_rows(pos - line[-1]); nrm = unit_rows(nrm * .4 + nrm2 * .6); tan = flat(style['later'](pos - shift - eye, tan) if 'later' in style else tan, nrm)
            line.append(pos); norms.append(nrm); dirs.append(d)
        L, Nn, D = np.array(line), np.array(norms), np.array(dirs); wide = layer['wide'] * r.uniform(.7, 1.25, n); tilt = r.normal(size=n) * layer.get('tilt', .25)
        strip = r.randint(*((0, STRIPS // 2) if layer.get('thick', True) else (STRIPS // 2, STRIPS)), size=n); flip = r.rand(n) < .5; colour = style['colour'](q, r, n)
        for i in range(n):
            for k in range(steps + 1):
                t = k / steps; s = np.cross(D[k, i], Nn[k, i]); s /= np.linalg.norm(s) + 1e-9; s = s * math.cos(tilt[i]) + Nn[k, i] * math.sin(tilt[i]); wd = wide[i] * (1 - layer.get('taper', .45) * t ** 1.5) / 2
                out = unit(L[k, i] - mid); nn = unit(Nn[k, i] * .45 + out * .55)
                for e in (-1, 1):
                    P.append(L[k, i] + s * wd * e); N.append(unit(nn + s * e * .35)); ue = (e * (-1 if flip[i] else 1) * .5 + .5) * .94 + .03; UV.append(((strip[i] + ue) / STRIPS, .004 + .992 * t)); X.append((*colour[i], layer.get('depth', 1.) * (layer.get('root', .82) + (1 - layer.get('root', .82)) * t)))
                if k < steps:
                    o = at + k * 2; T += [(o, o + 2, o + 1), (o + 1, o + 2, o + 3)]
            at += (steps + 1) * 2
    P, N, T = np.array(P), np.array(N), np.array(T)
    # A ribbon has two faces but one light: turn its triangles to look away from the head.
    g = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); back = (g * N[T[:, 0]]).sum(1) < 0; T[back] = T[back][:, ::-1]
    ww = np.zeros((len(P), len(RIG))); ww[:, BONE['head']] = 1; low = smooth(-.10, -.16, (P - shift - eye)[:, 1]) * style.get('drape', 0.); ww[:, BONE['head']] -= low; ww[:, BONE['neck']] = low
    return Part('hair', P, N, np.array(UV), T, ww, extra=np.array(X))


def lone(pos):
    """How far each root is from the third nearest: a lock on its own looks like a mistake."""
    from mathutils.kdtree import KDTree
    k = KDTree(len(pos)); [k.insert(q, i) for i, q in enumerate(pos.tolist())]; k.balance(); return np.array([k.find_n(q, 5)[-1][2] for q in pos.tolist()])


def tone(rgb, grey=0., grey_rgb=(.42, .41, .40), temples=0., spread_=.10):
    """A colour per lock, some of them gone grey, more of them at the temples."""
    def f(q, r, n):
        k = r.uniform(1 - spread_, 1 + spread_, (n, 1)) * np.array(rgb); at = grey + temples * smooth(.045, .066, np.abs(q[:, 0])) * smooth(.07, .02, q[:, 1]); g = (at[:, None] if np.ndim(at) else np.full((n, 1), at)) * 1.1 * r.uniform(.0, 1.6, (n, 1)); g = g.clip(0, .85)
        return k * (1 - g) + np.array(grey_rgb) * g
    return f


def dirs(*rows):
    return np.array(rows, float)


def cropped(top=.036, side=.011, back=.015, part_side=1, forward=.75, across=.75, lift=.55):
    """A short man's cut: longer on top and pushed across, close at the sides."""
    def comb(q, r, layer):
        """Which way, how long, how far off the head."""
        x, y, z = q[:, 0] * part_side, q[:, 1], q[:, 2]; n = len(q); up = smooth(.052, .078, y - .10 * (np.abs(q[:, 0]) - .055).clip(0)); rear = smooth(-.10, -.15, z)
        on_top = np.stack([-across * part_side * np.ones(n), .1 * np.ones(n), forward * smooth(-.16, -.05, z) + .1], 1); on_top += part_side * dirs([.5, 0, 0]) * smooth(.035, .05, x)[:, None] * 2
        flank = np.stack([0 * x, -1 + 0 * x, -.55 + .25 * rear], 1); d = flank * (1 - up)[:, None] + on_top * up[:, None]
        length = (side * (1 - rear) + back * rear) * (1 - up) + top * up * (1 - .25 * rear); length = length * r.uniform(.72, 1.12, n) * layer.get('long', 1.)
        return unit_rows(d + r.normal(size=(n, 3)) * layer.get('mess', .1)), length, (.16 + (lift - .16) * up) * r.uniform(.7, 1.3, n)
    return comb
