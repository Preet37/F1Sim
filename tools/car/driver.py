"""The driver as everybody else sees them: helmet, HANS collar, shoulders, belts, headrest, and the wheel and arms.

    parts(s) -> [(bucket, name, tag, (T,3,6) corners, (T,3,2) uv or None)]

`s` is the sculptor's toolbox (`film/src/car_shape.py`); same frame: x forward, y left, z up, metres. The arms are the ones
the driver's own view has (`tools/cockpit`), thinned; run that first."""
import json, os
import numpy as np
from skimage.measure import marching_cubes
B = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'film', 'build')
HEAD = np.array([.33, 0, .772])                          # the middle of the helmet
unit = lambda n: n / (np.linalg.norm(n, axis=-1, keepdims=True) + 1e-12)
def ell(P, c, r, p=2.):
    q = np.abs((P - np.array(c)) / np.array(r)); k = (q ** p).sum(-1) ** (1 / p) + 1e-9; g = np.linalg.norm(q ** (p - 1) / np.array(r), axis=-1) / k ** (p - 1) + 1e-9; return (k - 1) / g
def cone(P, a, b, ra, rb): a, b = np.array(a, float), np.array(b, float); d = b - a; t = np.clip((P - a) @ d / (d @ d), 0, 1); return np.linalg.norm(P - a - t[..., None] * d, axis=-1) - (ra + (rb - ra) * t)
def solid(f, lo, hi, h):
    """-> corners: positions and true normals."""
    ax = [np.arange(a, b + h, h) for a, b in zip(lo, hi)]; V, F, _, _ = marching_cubes(f(np.stack(np.meshgrid(*ax, indexing='ij'), -1)), 0.); V = V * h + lo; e = h * .4
    grad = lambda V: unit(np.stack([f(V + np.eye(3)[i] * e) - f(V - np.eye(3)[i] * e) for i in range(3)], -1)); V = V - grad(V) * f(V)[:, None] * .8; N = grad(V); T = np.concatenate([V[F], N[F]], -1)
    if (np.cross(T[:, 1, :3] - T[:, 0, :3], T[:, 2, :3] - T[:, 0, :3]) * T[:, 0, 3:]).sum() < 0: T = T[:, ::-1]
    return T
flip = lambda T: (T * [1, -1, 1, 1, -1, 1])[:, ::-1]
both = lambda T: np.concatenate([T, flip(T)])

def parts(s, cut, corners, tris):
    ss, smin, smax, tube, ball, join = (s[k] for k in ('ss', 'smin', 'smax', 'tube', 'ball', 'join')); out = []; add = lambda bucket, name, tag, T, uv=None: out.append((bucket, name, tag, T, uv)); made = lambda vf: corners(np.asarray(vf[0], float), tris(np.asarray(vf[1])))

    # ---- helmet, about its own middle: skull, chin bar, nape, and the lip behind
    def egg(P):
        d = smin(ell(P, (-.004, 0, .010), (.139, .1185, .121)), ell(P, (.036, 0, -.066), (.120, .094, .058), 2.5), .05); d = smin(d, ell(P, (-.054, 0, -.050), (.088, .101, .070)), .05)
        c, k = np.cos(.38), np.sin(.38); L = P - np.array([-.126, 0, .052]); L = np.stack([L[..., 0] * c + L[..., 2] * k, L[..., 1], -L[..., 0] * k + L[..., 2] * c], -1); d = smin(d, ell(L, (.004, 0, 0), (.034, .074, .0105)), .022)
        d = smax(d, -ell(P, (.158, 0, -.070), (.016, .034, .0075)), .006); return smax(d, -(P[..., 2] + .120 - .05 * np.maximum(-P[..., 0], 0)), .016)
    def port(P): a = np.arctan2(np.abs(P[..., 1]), P[..., 0] + .012) / 1.62; h = .046 * (1 - .34 * np.minimum(a, 1.2) ** 2); return ((a ** 5 + np.abs((P[..., 2] - .010 + .010 * a) / h) ** 5) ** .2 - 1) * .045
    T = solid(egg, [-.18, -.135, -.14], [.18, .135, .15], .0036); shell, inside = cut(T, lambda Q: port(Q[:, :3])); shell, seal = cut(shell, lambda Q: port(Q[:, :3]) - .0042); shell = np.concatenate(cut(shell, lambda Q: Q[:, 1]))
    at = lambda T, lift=0.: np.concatenate([T[..., :3] + T[..., 3:] * lift + HEAD, T[..., 3:]], -1)
    # printed from the crown outwards, so nothing pinches where it is seen from above
    c = shell[..., :3] / [.139, .1185, .125]; far = np.arccos(np.clip(c[..., 2] / np.linalg.norm(c, axis=-1), -1, 1)) / (.80 * np.pi) * .49; a = np.arctan2(c[..., 1], c[..., 0]); far = np.minimum(far, .497)
    add('core', 'helmet', 'helmet', at(shell), np.stack([.5 + far * np.cos(a), .5 + far * np.sin(a)], -1)); add('core', 'visor seal', 'dark', at(seal, .0012))
    strip, glass = cut(inside, lambda Q: Q[:, 2] - .040 + .010 * (np.abs(Q[:, 1]) / .1) ** 2); add('core', 'visor', 'glass', at(glass, .0016)); add('core', 'visor strip', 'accent', at(strip, .0018))
    pivot = [made(s['loft'](np.stack([np.stack([.004 + r * np.cos(q), 0 * q + y, -.002 + r * np.sin(q)], -1) for r, y in ((.0165, .108), (.0165, .1215), (.0145, .1235), (.001, .1235))]))) for q in [np.linspace(0, 2 * np.pi, 20, endpoint=False)]][0]
    add('onboardHidden', 'visor pivots', 'rim', both(at(pivot)))

    # ---- shoulders and chest, lying back; the collar on them, its straps to the helmet, the belts over it
    def trunk(P):
        Q = np.stack([P[..., 0], np.abs(P[..., 1]), P[..., 2]], -1); d = smin(ell(P, (.300, 0, .515), (.150, .160, .125)), cone(Q, (.240, .05, .600), (.235, .148, .582), .058, .058), .07); d = smin(d, ell(P, (.45, 0, .455), (.17, .150, .080)), .07); return smin(d, cone(P, (.285, 0, .62), (.305, 0, .70), .070, .058), .04)
    add('core', 'shoulders', 'suit', solid(trunk, [.06, -.26, .36], [.66, .26, .74], .007))
    def yoke(P):
        x, y, z = P[..., 0], np.abs(P[..., 1]), P[..., 2]; ring = np.abs((np.sqrt(((x - .318) / .150) ** 2 + (y / .118) ** 2) - 1) * .125) - .0052; top = .706 - .062 * ss(.20, .33, x); wall = smax(smax(ring, z - top, .006), np.maximum(.600 - z, x - .345), .006)
        t = trunk(P); legs = smax(smax(t - .013, np.abs(y - .083) - .025, .006), np.maximum(.255 - x, x - .475), .008); return smin(wall, np.maximum(legs, -(t + .004)), .016)
    add('core', 'neck collar', 'carbon', solid(yoke, [.14, -.15, .44], [.50, .15, .73], .0036))
    add('core', 'collar straps', 'trim', both(made(tube([(.225, .100, .682), (.262, .108, .694), (.302, .1045, .702)], .0085, .0022, side=(0, 0, 1), n=8, m=8))))
    def belts(P): x, y, z = P[..., 0], np.abs(P[..., 1]), P[..., 2]; t = trunk(P); mid = .083 - .070 * ss(.44, .57, x); over = .0165 - .011 * ss(.45, .50, x); return smax(np.maximum(t - over - .0028, -(t - over + .004)), np.maximum(np.abs(y - mid) - .021, np.maximum(.20 - x, x - .585)), .003)
    add('onboardHidden', 'harness', 'accent', solid(belts, [.18, -.12, .42], [.61, .12, .73], .0036)); add('onboardHidden', 'harness buckle', 'rim', made(ball((.575, 0, .515), (.030, .030, .012), 20, 12, p=3.)))

    # ---- headrest: one padded horseshoe, level with the cockpit's edge, that runs out by the driver's elbows
    def pad(P):
        x, y, z = P[..., 0], np.abs(P[..., 1]), P[..., 2]; X, Y, r = x - .085 - 1., y, .085; qx, qy = np.abs(X) - 1. + r, Y - .1785 + r; path = np.abs(np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r)
        run = ss(.20, .47, x); hz, hy = .060 - .034 * run, .0265 - .010 * run; mid = .7245 - .012 * run; d = ((np.abs(path / hy) ** 2.8 + np.abs((z - mid) / hz) ** 2.8) ** (1 / 2.8) - 1) * hy; seam = np.exp(-((z - mid - hz * .52) / .0022) ** 2) * .0016; return smax(d + seam, x - .455, .02)
    add('core', 'Headrest', 'dark', solid(pad, [.04, -.215, .64], [.48, .215, .80], .0040))

    # ---- the arms at rest, both sides, and the wheel they hold
    rig = json.load(open(os.path.join(B, 'driver.json'))); raw = np.fromfile(os.path.join(B, 'driver_far.bin'), '<f4').reshape(-1, 3, 7); to = lambda T: T[..., [2, 0, 1, 5, 3, 4]]
    for name, tag, k in (('gloves', 'glove', 0), ('arms', 'suit', 1), ('legs', 'suit', 2)): add('onboardHidden', name, tag, both(to(raw[raw[:, 0, 6] == k][..., :6])))
    W, TILT = np.array([.800, 0, .632]), .26; co, si = np.cos(TILT), np.sin(TILT)       # WHEEL_Y, WHEEL_Z and WHEEL_TILT of CockpitMesh.ts
    def world(T):                                        # from the driver's millimetres
        f = lambda v: np.stack([-v[..., 2] * co + v[..., 1] * si, -v[..., 0], v[..., 1] * co + v[..., 2] * si], -1); return np.concatenate([f(T[..., :3]) / 1000 + W, f(T[..., 3:])], -1)
    seg = lambda P, a, b: np.linalg.norm(P - np.array(a) - np.clip((P - np.array(a)) @ (np.array(b) - np.array(a)) / ((np.array(b) - np.array(a)) @ (np.array(b) - np.array(a))), 0, 1)[..., None] * (np.array(b) - np.array(a)), axis=-1)
    G = [(106, 73, 8), (116, 57, 13), (122.5, 33, 16), (124, 6, 16.4), (122.5, -22, 16.4), (116.5, -48, 15), (104, -69, 11), (92, -78, 7.5)]
    def rimmed(P):
        x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]; Q = np.stack([x, y, z], -1); g = np.min([cone(Q, (*a[:2], -4), (*b[:2], -4), a[2], b[2]) for a, b in zip(G, G[1:])], 0); R = np.stack([x, y], -1); face = np.maximum(((x / 82) ** 5 + (np.abs(y) / 83) ** 5) ** .2 - 1, -1) * 82
        arms = np.min([seg(R, a, b) - w for a, b, w in (((60, 66), (108, 72), 10), ((60, -72), (98, -74), 9), ((108, 72), (118, 50), 7), ((98, -74), (112, -56), 7))], 0); plate = smax(smin(face, arms, 8.), np.abs(z + 4.5) - 4.5, 2.); back = smax(((x / 74) ** 4 + (np.abs(y) / 68) ** 4) ** .25 * 74 - 74, np.abs(z + 20) - 13, 6.); screen = smax(np.maximum(x - 61, np.abs(y - 37) - 38), np.abs(z - 2) - 4.5, 2.); return np.minimum(np.minimum(np.minimum(g, plate), back), screen)
    add('onboardHidden', 'steering wheel', 'dark', world(solid(rimmed, np.array([-146., -92, -38]), np.array([146., 92, 16]), 2.4)))
    def lump(x, y, z, r, h, n=12): q = np.linspace(0, 2 * np.pi, n, endpoint=False); return made(s['loft'](np.stack([np.stack([x + k * r * np.cos(q), y + k * r * np.sin(q), 0 * q + zz], -1) for k, zz in ((1., z), (1., z + h * .7), (.8, z + h))])))
    slab = lambda l, b, r, t, z, h=2.: world(made(ball(((l + r) / 2, (b + t) / 2, z), ((r - l) / 2, (t - b) / 2, h), 20, 10, p=9.)))
    add('onboardHidden', 'wheel screen', 'glass', slab(-47.5, 5, 47.5, 58.5, 5.6)); add('onboardHidden', 'shift lights', 'light', slab(-45, 65, 45, 69, 6.6))
    add('onboardHidden', 'wheel buttons', 'accent', world(np.concatenate([lump(x, y, -1, 7, 6) for x, y in ((-92, 63.5), (-71, 41), (71, 41), (0, -72))]))); add('onboardHidden', 'wheel dials', 'rim', world(np.concatenate([lump(x, y, -1, r, h) for x, y, r, h in ((92, 63.5, 7, 6), (-71, 64, 6, 5), (71, 64, 6, 5), (-37, -28, 9, 12), (37, -28, 9, 12), (0, -34, 10, 14), (-52, -61, 9, 12), (52, -61, 9, 12))])))
    add('onboardHidden', 'paddles', 'carbon', world(np.concatenate([slab(-104, -4, -34, 36, -38), slab(34, -4, 104, 36, -38)])))
    add('onboardHidden', 'steering column', 'dark', made(tube([(.835, 0, .616), (1.10, 0, .606)], .024, .024, n=14, m=4)))
    return out
