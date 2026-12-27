"""film/build/car_shape.npz -> film/build/car_parts.{json,bin}: the film's car, cut up the way the game needs it.

The sculpture is one skin with paint chosen in a shader. A game car is a handful of buckets that can move or come
off, each vertex pinned to a place on the livery sheet. So this cuts every surface along the lines where that changes
(the mouths and the cockpit, painted against bare, seen-from-the-side against seen-from-above, sidepod against tub),
exactly, by splitting triangles, and hands the pieces to bake.mjs to be thinned out.

    CELL=.008 python3 film/src/car_shape.py && python3 tools/car/prepare.py && node tools/car/bake.mjs

Frame is the film's: x forward, y left, z up, metres."""
import json, os, re, sys
import numpy as np
from scipy.interpolate import PchipInterpolator
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'); B = os.path.join(ROOT, 'film', 'build')
D = np.load(os.path.join(B, 'car_shape.npz'), allow_pickle=True); G = lambda n, k: D[f'{n}|{k}']
OUT = []
def C(*kv): k = np.array(sorted(kv), float); f = PchipInterpolator(k[:, 0], k[:, 1]); return lambda x: f(np.clip(x, k[0, 0], k[-1, 0]))
unit = lambda n: n / (np.linalg.norm(n, axis=-1, keepdims=True) + 1e-12)
def tris(F): return F if F.shape[1] == 3 else np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]])
def corners(V, F, N=None, crease=38.):
    """-> (T,3,6): position and normal per corner. Faces within `crease` degrees of each other are one smooth surface."""
    P = V[F].astype(float); fn = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); ok = np.linalg.norm(fn, axis=1) > 1e-12; P, F, fn = P[ok], F[ok], fn[ok]
    if N is not None: return np.concatenate([P, N[F]], -1)
    _, w = np.unique(np.round(V, 6), axis=0, return_inverse=True); w = w.ravel()[F]; u = unit(fn); flat = w.ravel(); face = np.repeat(np.arange(len(F)), 3); order = np.argsort(flat, kind='stable'); start = np.searchsorted(flat[order], flat); cnt = np.bincount(flat)[flat]
    acc = np.zeros((len(flat), 3)); cos = np.cos(np.radians(crease))
    for k in range(min(cnt.max(), 64)):
        m = np.where(k < cnt)[0]; g = face[order[start[m] + k]]; s = (u[g] * u[face[m]]).sum(1) > cos; np.add.at(acc, m[s], fn[g[s]])
    return np.concatenate([P, unit(acc).reshape(-1, 3, 3)], -1)
def cut(T, f):
    """Splits triangles along f = 0 -> (part with f > 0, part with f < 0)."""
    v = f(T.reshape(-1, 6)).reshape(-1, 3); v = np.where(np.abs(v) < 1e-7, 1e-7, v); pos = v > 0; n = pos.sum(1); a, b = [T[n == 3]], [T[n == 0]]
    for want, near, far in ((1, a, b), (2, b, a)):
        m = n == want; t, w = T[m], v[m]
        if not len(t): continue
        odd = np.argmax((w > 0) if want == 1 else (w < 0), 1); i = np.arange(len(t)); o, p, q = odd, (odd + 1) % 3, (odd + 2) % 3; A, Bv, Cv = t[i, o], t[i, p], t[i, q]; wa, wb, wc = w[i, o], w[i, p], w[i, q]
        ab = A + (Bv - A) * (wa / (wa - wb))[:, None]; ac = A + (Cv - A) * (wa / (wa - wc))[:, None]
        for z in (ab, ac): z[:, 3:] = unit(z[:, 3:])
        near.append(np.stack([A, ab, ac], 1)); far += [np.stack([ab, Bv, Cv], 1), np.stack([ab, Cv, ac], 1)]
    return np.concatenate(a), np.concatenate(b)
def emit(bucket, name, tag, T, uv=None):
    """uv: 'side' (x, z), 'top' (x, y), 'wing' (span, chord) metres; flat colours carry none."""
    if not len(T): return
    P = T[..., :3]; U = {None: lambda: 0 * P[..., :2], 'side': lambda: P[..., [0, 2]], 'top': lambda: P[..., :2]}[uv]() if not isinstance(uv, np.ndarray) else uv
    OUT.append(dict(bucket=bucket, name=name, tag=tag, data=np.concatenate([T, U], -1).reshape(-1, 8).astype('<f4')))
sd = lambda T: T[..., 1].mean(1)
def sides(bucket, name, T, by_normal=False):
    """The view it is painted from: 'L' is the car seen from its left."""
    k = (T[..., 4].mean(1) if by_normal else sd(T)) > 0; emit(bucket, name, 'sideL', T[k], 'side'); emit(bucket, name, 'sideR', T[~k], 'side')
get = lambda n: corners(G(n, 'V'), tris(G(n, 'F')), G(n, 'N') if G(n, 'N').ndim == 2 else None)

# ---- the body skin
V, F, N, ink = G('Body', 'V').astype(float), tris(G('Body', 'F')), G('Body', 'N').astype(float), G('Body', 'ink'); T = corners(V, F, N)
from scipy.spatial import cKDTree
tree = cKDTree(V)
def inkf(Q):
    d, i = tree.query(Q[:, :3], 3); w = 1 / (d + 1e-6); return (ink[i] * w).sum(1) / w.sum(1) - .0007
dark, paint = cut(T, inkf); pod = C((1.02, .33), (.95, .37), (.55, .405), (0, .385), (-.5, .33), (-1., .265), (-1.5, .20), (-1.95, .14)); podf = lambda Q: np.minimum(np.abs(Q[:, 1]) - pod(Q[:, 0]), np.minimum(1.03 - Q[:, 0], Q[:, 0] + 1.93))
for src, isdark in ((dark, True), (paint, False)):
    p, core = cut(src, podf)
    for bucket, part in (('core', core), ('sidepodL', p[sd(p) < 0]), ('sidepodR', p[sd(p) > 0])):         # the game's "left" bucket is the one at -x
        if isdark: emit(bucket, 'inlets and cockpit', 'dark', part); continue
        up, rest = cut(part, lambda Q: Q[:, 5] - np.where(Q[:, 0] > .98, .72, np.where(np.abs(Q[:, 1]) > .2, .80, .93)) if False else Q[:, 5] - C((1.15, .72), (.95, .80), (.4, .80), (-.2, .84), (-2.3, .88))(Q[:, 0]))
        under, flank = cut(rest, lambda Q: -Q[:, 5] - .80); emit(bucket, 'bodywork', 'top', up, 'top'); emit(bucket, 'bodywork', 'carbon', under); sides(bucket, 'bodywork', flank)
# what is under a lost sidepod: the same sculpture without that term
if not os.path.exists(os.path.join(B, 'bare.npz')):
    src = open(os.path.join(ROOT, 'film/src/car_shape.py')).read(); src = src[:src.index("xs, ys, zs =")].replace('d = smin(smin(d, l, .10), p, .075)', 'd = smin(d, smax(sup(y, z - .27, .36, .20, 3.) * .2 - .2, np.maximum(x - .70, -1.5 - x), .06), .06)')
    ns = {'__file__': os.path.join(ROOT, 'film/src/car_shape.py'), '__name__': 'bare'}; exec(compile(src, 'car_shape', 'exec'), ns); from skimage.measure import marching_cubes
    h = .02; xs, ys, zs = np.arange(-2.0, 1.12, h), np.arange(-.5, .5 + h, h), np.arange(.03, 1.03, h); d = ns['body'](xs[:, None, None], ys[None, :, None], zs[None, None])[0]; v, f, n, _ = marching_cubes(np.asarray(d, float), 0.); np.savez(os.path.join(B, 'bare.npz'), V=v * h + [xs[0], ys[0], zs[0]], F=f)
b = np.load(os.path.join(B, 'bare.npz')); bt = corners(b['V'], b['F'], crease=80)
if (np.cross(bt[:, 1, :3] - bt[:, 0, :3], bt[:, 2, :3] - bt[:, 0, :3]) * (bt[:, 0, :3] - [-.4, 0, .4])).sum() < 0: bt = bt[:, ::-1]; bt[..., 3:] *= -1
bt = cut(bt, lambda Q: np.abs(Q[:, 1]) - .10)[0]; emit('bare', 'under the sidepods', 'carbon', bt)

# ---- everything else
sides('core', 'shark fin', get('Fin'), True)
for n, tag in (('Floor', 'carbon'), ('EdgeWing', 'carbon'), ('Fences', 'carbon'), ('Diffuser', 'carbon'), ('Plank', 'plank'), ('MirrorArm', 'carbon'), ('Glass', 'glass'), ('Antenna', 'trim'), ('Mirror', 'body'), ('Headrest', 'dark')): emit('core', n, tag, get(n))
for n, corner, arms in (('SuspF', 'front', ('upper-front', 'upper-rear', 'lower-front', 'lower-rear', 'pushrod', 'trackrod')), ('SuspR', 'rear', ('upper-front', 'upper-rear', 'lower-front', 'lower-rear', 'pullrod', 'toelink', 'driveshaft'))):
    V_, F_ = G(n, 'V'), G(n, 'F'); half = len(V_) // 2; at_ = 0
    for a in arms:
        m = 100 if a == 'driveshaft' else 84
        for o, side in ((0, 'R'), (half, 'L')): k = F_[(F_ >= at_ + o).all(1) & (F_ < at_ + o + m).all(1)]; assert len(k); emit('core', f'{corner} {a} {side}', 'trim', corners(V_, tris(k)))
        at_ += m
    assert at_ == half, (n, at_, half)
h = get('Halo')
# a slimmer fairing than the film's: this hoop is looked past for a whole race
path = np.array([(.075, .262, .742), (.32, .292, .812), (.58, .272, .862), (.80, .175, .888), (.915, .07, .893), (.937, 0, .893)]); path = np.concatenate([path, path[-2::-1] * [1, -1, 1]]); from scipy.interpolate import CubicSpline
q_ = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]; dense = CubicSpline(q_, path)(np.linspace(0, q_[-1], 400)); from scipy.spatial import cKDTree
near, k = cKDTree(dense).query(h[..., :3]); h[..., :3] += np.where(near < .048, .33, 0)[..., None] * (dense[k] - h[..., :3])
crown, under = cut(h, lambda Q: np.minimum(Q[:, 5] - .55, .925 - Q[:, 0])); emit('core', 'halo crown', 'halo', crown); emit('core', 'halo', 'trim', under)
POD = np.array([.33, 0, .772])
def at(T, o): T = T.copy(); T[..., :3] += o; return T
helm = get('Helmet'); helm = np.concatenate(cut(helm, lambda Q: Q[:, 1])); c = helm[..., :3] / [.138, .118, .132]; r = np.linalg.norm(c, axis=-1); a = np.arctan2(c[..., 1], c[..., 0]); s = np.where(helm[..., 1].mean(1) > 0, 1, -1)[:, None]; a = np.where(np.abs(helm[..., 1]) < 1e-6, np.where(c[..., 0] < 0, np.pi * s, 0), a)
emit('core', 'helmet', 'helmet', at(helm, POD), np.stack([.5 + a / 2 / np.pi, .5 + np.arcsin(np.clip(c[..., 2] / r, -1, 1)) / np.pi], -1))
# the visor's outer skin only: the driver's own camera is inside
vis = get('Visor'); vis = vis[(vis[..., :2] * vis[..., 3:5]).sum((1, 2)) > 0]; emit('core', 'visor', 'glass', at(vis, POD)); emit('core', 'shoulders', 'suit', at(get('Collar'), POD))
emit('onboardHidden', 'steering wheel', 'dark', get('Wheel')); emit('onboardHidden', 'gloves', 'glove', get('Gloves')); emit('onboardHidden', 'camera pod', 'accent', get('TCam'))
def limb(pts, rad, n=12):
    P = np.array(pts, float); a = np.linspace(0, 2 * np.pi, n, endpoint=False); R = []
    for i in range(len(P)):
        d = P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]; d /= np.linalg.norm(d); u = np.cross(d, [0, 0, 1.]); u /= np.linalg.norm(u); w = np.cross(u, d); R.append(P[i] + rad[i] * (np.cos(a)[:, None] * u + np.sin(a)[:, None] * w))
    V = np.concatenate(R); F = np.array([(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(P) - 1) for j in range(n)]); T = corners(V, tris(F))
    c = T[:, 0, :3] - P[np.argmin(((T[:, 0, None, :3] - P) ** 2).sum(-1), 1)]
    if (np.cross(T[:, 1, :3] - T[:, 0, :3], T[:, 2, :3] - T[:, 0, :3]) * c).sum() < 0: T = T[:, ::-1]; T[..., 3:] *= -1
    return T
for s in (1, -1): emit('onboardHidden', 'arms', 'suit', limb([(.26, .15 * s, .59), (.36, .165 * s, .555), (.48, .17 * s, .535), (.62, .15 * s, .565), (.77, .125 * s, .60)], [.055, .050, .047, .041, .034]))
emit('onboardHidden', 'steering column', 'dark', limb([(.79, 0, .60), (1.10, 0, .60)], [.024, .024]))
# 2026: a flap that opens needs a slot to open, and the whole assembly has to sit under y = 0.945. The main plane comes
# down, the flap goes behind and above its trailing edge with a 12 mm gap, five degrees steeper than it was sculpted.
DROP, LE, STEEP = .074, np.array([-2.2905, 0, .800]), np.radians(5)
def drop_main(T): T = T.copy(); T[..., 2] -= DROP; return T
def bend_swan(T): T = T.copy(); z = T[..., 2]; T[..., 2] = np.where(z > .6, .6 + (z - .6) * .655, z); return T
def place_flap(T):
    T = T.copy(); r = np.abs(T[..., 1]) / (.478 * .985); k = np.clip((r - .25) / .75, 0, 1); k = k * k * (3 - 2 * k); x, z = T[..., 0] - .002, T[..., 2] + .018 - .022 * k; c, s = np.cos(STEEP), np.sin(STEEP)
    T[..., 0], T[..., 2] = LE[0] + x * c + z * s, LE[2] + .045 * k - x * s + z * c; a, b = T[..., 3].copy(), T[..., 5].copy(); T[..., 3], T[..., 5] = a * c + b * s, -a * s + b * c; return T
def slim(T): T = T.copy(); y = T[..., 1]; T[..., 1] = np.sign(y) * np.minimum(np.abs(y), .996 + (np.abs(y) - .996).clip(0) * 0); return T
emit('frontWing', 'front wing element 1', 'carbon', get('FW0')); emit('frontWing', 'foot', 'carbon', slim(get('FWFoot'))); sides('frontWing', 'front endplate', get('FWEnd'), True)
for n, bucket, o in (('FW1', 'frontWing', 0), ('FW2', 'frontFlap', 1), ('FW3', 'frontFlap', 1)):
    up, dn = cut(get(n), lambda Q: Q[:, 5] - .05); name = f'front wing element {int(n[2]) + 1}'; emit(bucket, name, 'top', up, 'top') if n != 'FW3' else emit(bucket, name, 'carbon', up); emit(bucket, name, 'carbon', dn)
def wing(name, T, bucket, y0): up, dn = cut(T, lambda Q: Q[:, 5]); x0 = T[..., 0].max(); emit(bucket, name, 'rearWing', up, np.stack([up[..., 1], y0 + x0 - up[..., 0]], -1)); emit(bucket, name, 'carbon', dn)
wing('rear main plane', drop_main(get('RWMain')), 'rearWing', 0.); wing('DRS flap', place_flap(get('RWFlap')), 'flap', .31)
sides('rearWing', 'rear endplate', get('RWEnd'), True); emit('rearWing', 'beam wing', 'carbon', get('Beam')); emit('rearWing', 'swan neck', 'carbon', bend_swan(get('Swan')))
# wheels: local to the hub, axle along y, outer face at +y
for t in 'FR':
    for n, tag in (('Rim', 'rimLip'), ('Cover', 'rimFace'), ('Band', 'rimBand'), ('Nut', 'hub')): emit('wheel' + t, n + t, tag, get(n + t))
def reach(T): T = T.copy(); q = (np.hypot(T[..., 0], T[..., 2]) < .24) & (T[..., 1] > (T[np.hypot(T[..., 0], T[..., 2]) < .24][:, 1].mean())); T[..., 1] += q * .03; return T   # the drum runs on into the back of the wheel
emit('uprightF', 'brow and drum', 'carbon', reach(get('Brow'))); emit('uprightR', 'drum', 'carbon', reach(get('DrumR')))
# the fittings, drawn with the sculptor's own tools
src = open(os.path.join(ROOT, 'film/src/car_shape.py')).read(); toolbox = {'__file__': os.path.join(ROOT, 'film/src/car_shape.py'), '__name__': 'toolbox'}; exec(compile(src[:src.index("xs, ys, zs =")], 'car_shape', 'exec'), toolbox)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from details import parts
for bucket, name, tag, V_, F_ in parts(toolbox, G): emit(bucket, name, tag, corners(V_, tris(F_)))
at0 = 0; idx = []
with open(os.path.join(B, 'car_parts.bin'), 'wb') as f:
    for o in OUT: d = o.pop('data'); f.write(d.tobytes()); idx.append(dict(o, start=at0, count=len(d))); at0 += len(d)
json.dump(idx, open(os.path.join(B, 'car_parts.json'), 'w')); print('pieces', len(idx), 'triangles', at0 // 3)
