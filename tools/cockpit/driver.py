"""The driver's right arm: a race glove on the grip of the wheel, and the sleeve behind it.

    python3 tools/cockpit/driver.py && node tools/cockpit/bake.mjs

Nothing here is downloaded: the hand is sculpted from its bones (round cones, blended), cut away where the grip is,
and meshed. The left arm is the right one in a mirror, made by the game. Needs numpy, scipy, scikit-image, pillow.

Frame: the wheel as the driver sees it, millimetres: x right, y up, z towards the driver, the middle of the front of
the wheel at the origin (`src/render/WheelLayout.ts`). GRIP, WHEEL and TILT are copies of the numbers in there and in
`CockpitMesh.ts`; `npm run probe:hands` fails if the glove and the grip stop fitting each other."""
import json, os
import numpy as np
from scipy.interpolate import CubicSpline
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..', '..'); BUILD = os.path.join(ROOT, 'film', 'build'); os.makedirs(BUILD, exist_ok=True)
WHEEL, TILT = np.array([0, .632, .800]), .26
SHOULDER = np.array([-.152, .582, .235])                # in the car, metres; the driver's right is -x
UPPER, FORE = 282., 256.                                # shoulder to elbow, elbow to wrist
GRIP = np.array([[106, 73, 8, 8.5], [116, 57, 13, 14.5], [122.5, 33, 16, 18.5], [124, 6, 16.4, 19], [122.5, -22, 16.4, 18.8], [116.5, -48, 15, 17], [104, -69, 11, 12.5], [92, -78, 7.5, 7]], float); GRIP_Z = -4.

def to_view(p):
    q = (np.asarray(p, float) - WHEEL) * 1000; c, s = np.cos(TILT), np.sin(TILT); y = q[..., 1] * c + q[..., 2] * s; z = -q[..., 1] * s + q[..., 2] * c
    return np.stack([-q[..., 0], y, -z], -1)
unit = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def smin(a, b, k): h = np.maximum(k - np.abs(a - b), 0) / k; return np.minimum(a, b) - h * h * k * .25
def cone(P, a, b, ra, rb):
    """A bone: thick at one end, thin at the other, round at both."""
    a, b = np.asarray(a, float), np.asarray(b, float); d = b - a; t = np.clip(((P - a) @ d) / (d @ d), 0, 1); return np.linalg.norm(P - a - t[..., None] * d, axis=-1) - (ra + (rb - ra) * t)

# ---- the grip, for cutting the glove to
def catmull(P, n):
    m = len(P) - 1; at = np.linspace(0, m, n); i = np.minimum(at.astype(int), m - 1); t = (at - i)[:, None]; Q = lambda k: P[np.clip(k, 0, m)]; a, b, c, d = Q(i - 1), Q(i), Q(i + 1), Q(i + 2)
    return .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3), .5 * ((c - a) + 2 * (2 * a - 5 * b + 4 * c - d) * t + 3 * (3 * b - a - 3 * c + d) * t ** 2)
SP, DP = catmull(GRIP, 400); NOUT = unit(np.stack([-DP[:, 1], DP[:, 0]], -1)); SPT = cKDTree(SP[:, :2])
def grip(P):
    i = SPT.query(P[..., :2])[1]; u = ((P[..., :2] - SP[i, :2]) * NOUT[i]).sum(-1); v = P[..., 2] - GRIP_Z; r = np.hypot(u, v) + 1e-6; a = np.arctan2(v, u); f = lambda q: np.abs(q) ** .86
    R = np.hypot(SP[i, 2] * f(np.cos(a)), SP[i, 3] * f(np.sin(a))); along = i / 399.
    ledge = np.maximum(0, np.cos(a - np.pi * .68)) ** 3 * np.exp(-((along - .27) / .10) ** 2); R = R + 3.2 * ledge
    end = np.maximum(SP[0, 1] - 1e3, 0); return (r - R) + end * 0

# ---- the bones of the hand, about a point on the middle of the grip
O = np.array([123.5, 4, GRIP_Z]); at = lambda *p: O + np.array(p, float)
FINGERS = {
    'index': ([at(29, 27, 3), at(9, 31, -36), at(-16, 31, -45), at(-37, 29, -43.5)], [11.2, 9.8, 8.8, 7.7]),
    'middle': ([at(31.5, 6, 2), at(10, 9, -40), at(-17, 10, -46.5), at(-39, 9.5, -43.5)], [11.4, 10.1, 9.0, 7.9]),
    'ring': ([at(30.5, -14, 4), at(9, -14, -29.5), at(-15, -13, -24), at(-26, -11, -5)], [10.9, 9.5, 8.5, 7.4]),
    'little': ([at(27.5, -32.5, 8), at(12, -34, -24), at(-9, -32, -27), at(-22, -29.5, -15)], [9.9, 8.4, 7.5, 6.6]),
    'thumb': ([at(15, -14, 62), at(5, 14, 40), at(-4, 43, 28), at(-7, 66, 21.5)], [15., 12.8, 10.9, 8.9]),
}
W = at(24, -21, 86)
S = to_view(SHOULDER)
def elbow(S, W, down=np.array([.16, -1., 0])):          # `down` is which way the arm hangs
    d = W - S; L = np.linalg.norm(d); d /= L; a = (UPPER ** 2 - FORE ** 2 + L ** 2) / (2 * L); h = np.sqrt(max(UPPER ** 2 - a * a, 0)); n = down - (down @ d) * d; return S + d * a + n / np.linalg.norm(n) * h
E = elbow(S, W); BACK = unit(E - W)

def sculpt(P, fingers=True):
    """How far outside the glove a point is."""
    hand = None; add = lambda d, k: d if hand is None else smin(hand, d, k)
    # the palm: a bone to each knuckle, and the two pads at its heel
    for (n, (J, R)), c, rc in zip(list(FINGERS.items())[:4], ((20, -6, 76), (24, -14, 78), (26, -23, 77), (26, -32, 74)), (14.5, 15.5, 15.5, 14.)): hand = add(cone(P, at(*c), J[0], rc, R[0] + 1.6), 13)
    hand = add(cone(P, at(25, -41, 60), at(24, -37, 24), 13.5, 11.5), 14)
    T, RT = FINGERS['thumb']; hand = add(cone(P, T[0], T[1], 17.5, 13.2), 16)
    # the wrist, narrower than either side of it, and the cuff that goes on over the sleeve
    hand = add(cone(P, W, W + BACK * 26, 25., 25.5), 16)
    if fingers:
        for n, (J, R) in FINGERS.items():
            f = None
            for i in range(3):
                g = cone(P, J[i], J[i + 1], R[i], R[i + 1]); f = g if f is None else smin(f, g, 3.)
            # a little fuller over each joint, where the seams of the fingers meet
            for i in (1, 2): f = smin(f, np.linalg.norm(P - J[i], axis=-1) - R[i] * 1.02, 3.)
            hand = smin(hand, f, 7. if n != 'thumb' else 11.)
    w = P - W; s = w @ BACK; rad = np.linalg.norm(w - s[..., None] * BACK, axis=-1)
    cuff_r = 27.5 + 11.5 * ss(16, 52, s) + 1.2 * np.exp(-((s - 88) / 4.) ** 2) - 2.2 * np.exp(-((s - 17) / 7.) ** 2); cuff = np.maximum(np.maximum(rad - cuff_r, 6 - s), s - 90); hand = smin(hand, cuff, 9.)
    # cloth gathers at the wrist
    fold = np.exp(-((s - 14) / 20.) ** 2); ang = np.arctan2(w @ unit(np.cross(BACK, [0, 1., 0])), w[..., 1]); hand = hand - .9 * fold * np.sin(s * .62 + 1.3 * np.sin(ang + .6) + .7 * np.sin(2 * ang))
    return np.maximum(hand, -(grip(P) - .25))
def hollow(P):                                          # the sleeve goes up inside the cuff
    w = P - W; s = w @ BACK; return np.maximum(np.linalg.norm(w - s[..., None] * BACK, axis=-1) - (35.5), 70 - s)
glove = lambda P: np.maximum(sculpt(P), -hollow(P))

def mesh(f, lo, hi, h, chunk=24):
    ax = [np.arange(a, b + h, h) for a, b in zip(lo, hi)]; D = np.empty([len(a) for a in ax], 'f4')
    for i in range(0, len(ax[0]), chunk): X = np.stack(np.meshgrid(ax[0][i:i + chunk], ax[1], ax[2], indexing='ij'), -1); D[i:i + chunk] = f(X)
    V, F, _, _ = marching_cubes(D, 0.); V = V * h + np.array(lo)
    for _ in range(2): n = grad(f, V); V -= n * f(V)[:, None]
    N = grad(f, V)
    if (np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]) * N[F[:, 0]]).sum() < 0: F = F[:, ::-1]
    return V, F, N
def grad(f, V, e=.35): return unit(np.stack([f(V + np.eye(3)[i] * e) - f(V - np.eye(3)[i] * e) for i in range(3)], -1))

# ---- charts: each finger, the palm with its cuff, and the sleeve are tubes about a curve; u goes round, v along
class Curve:
    def __init__(self, P, ref, n=400):
        P = np.asarray(P, float); q = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; c = CubicSpline(q, P); t = np.linspace(0, q[-1], n); self.p = c(t); self.len = np.r_[0, np.cumsum(np.linalg.norm(np.diff(self.p, axis=0), axis=1))]; self.t = unit(np.gradient(self.p, axis=0))
        u = np.empty_like(self.p); r = np.asarray(ref, float)                          # carried along without twisting
        for i in range(n): r = r - (r @ self.t[i]) * self.t[i]; r /= np.linalg.norm(r); u[i] = r
        self.u, self.w, self.tree = u, np.cross(self.t, u), cKDTree(self.p)
    def of(self, P):
        i = self.tree.query(P)[1]; d = P - self.p[i]; s = self.len[i] + (d * self.t[i]).sum(-1); return s, np.arctan2((d * self.w[i]).sum(-1), (d * self.u[i]).sum(-1)), np.linalg.norm(d, axis=-1)
    def at(self, s, a, r):
        s = np.asarray(s, float); f = lambda X: np.stack([np.interp(s, self.len, X[:, k]) for k in range(3)], -1); t, u = unit(f(self.t)), f(self.u); u = unit(u - (u * t).sum(-1, keepdims=True) * t); w = np.cross(t, u); over = np.clip(s, None, 0) + np.clip(s - self.len[-1], 0, None)
        return f(self.p) + over[..., None] * t + r[..., None] * (np.cos(a)[..., None] * u + np.sin(a)[..., None] * w)

# ---- the glove
STEP = float(os.environ.get('STEP', 1.5)); lo = np.array([70, -75, -72.]); hi = np.array([215, 95, 190.])
ends = np.array([W, W + BACK * 95]); lo = np.minimum(lo, ends.min(0) - 48); hi = np.maximum(hi, ends.max(0) + 48)
V, F, N = mesh(glove, lo, hi, STEP); print('glove', len(V), len(F))
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
_, lab = connected_components(coo_matrix((np.ones(len(F) * 2), (np.r_[F[:, 0], F[:, 1]], np.r_[F[:, 1], F[:, 2]])), shape=(len(V),) * 2)); big = np.bincount(lab).argmax(); F = F[lab[F[:, 0]] == big]

names = list(FINGERS); KN = {n: np.array(J) for n, (J, R) in FINGERS.items()}; across = unit(KN['little'][0] - KN['index'][0])
curves = {}
for n, J in KN.items():
    back = J[0] - np.array([0, 0, 0.]) ; out = unit(np.cross(across, J[1] - J[0])) if n != 'thumb' else np.array([.35, -.1, 1.]); out = out * np.sign(out @ np.array([1., 0, .8])); curves[n] = Curve(np.r_[J, [J[3] + unit(J[3] - J[2]) * 9]], out)
MID = (KN['index'][0] + KN['middle'][0] + KN['ring'][0] + KN['little'][0]) / 4
palm = Curve([MID + unit(MID - W) * 6, (MID * .5 + W * .5) + np.array([-1., 0, 0]), W, W + BACK * 45, W + BACK * 100], [1., .2, 0]); PALM, CUFF = 'palm', 'cuff'; cuffc = Curve([W + BACK * q for q in (0, 30, 60, 100)], [1., .2, 0]); SPLIT = 12.
def bone_sdf(P, n):
    J, R = FINGERS[n]; f = None
    for i in range(3): g = cone(P, J[i], J[i + 1], R[i], R[i + 1]); f = g if f is None else smin(f, g, 3.)
    return f
BASE = {'index': 15., 'middle': 15., 'ring': 14., 'little': 13., 'thumb': 34.}    # how far from the knuckle the finger's own cloth starts
C = V[F].mean(1); owner = np.where((C - W) @ BACK > SPLIT, 6, 5); near = np.where(owner == 6, 0, 2.6)
for k, n in enumerate(names): d = bone_sdf(C, n); s = curves[n].of(C)[0]; m = (np.abs(d) < near) & (s > BASE[n]); owner[m] = k; near[m] = np.abs(d)[m]
# loose triangles go with their neighbours
for _ in range(6):
    vote = np.zeros([len(V), 7])
    for c in range(3): np.add.at(vote, (F[:, c], owner), 1)
    owner = (vote[F].sum(1) + 1.5 * np.eye(7)[owner]).argmax(1)

# ---- the sheet: 2048 x 1024. [x, y, w, h], millimetres along x
SW, SH = 2048, 1024; M = .42                                                 # M: how far a tube's print runs past its own seam
RECT = {n: (4, 4 + k * 203, 452, 197) for k, n in enumerate(names)}; RECT[PALM] = (464, 4, 380, 1016); RECT[CUFF] = (852, 4, 312, 1016); RECT['sleeve'] = (1172, 4, 872, 1016)
SPAN = {n: (BASE[n] - 6, curves[n].len[-1] + 3) for n in names}; SPAN[PALM] = (-14, palm.of((W + BACK * (SPLIT + 26))[None])[0][0]); SPAN[CUFF] = (SPLIT - 9, 95.)
ALL = {**curves, PALM: palm, CUFF: cuffc}; order = names + [PALM, CUFF]
def sheet_uv(n, s, a): x, y, w, h = RECT[n]; a0, a1 = SPAN[n]; return np.stack([(x + (s - a0) / (a1 - a0) * w) / SW, 1 - (y + (a + np.pi + M) / (2 * np.pi + 2 * M) * h) / SH], -1)
pos, nor, uv, own, src = [], [], [], [], []
for k, n in enumerate(order):
    f = F[owner == k]; s, a, _ = ALL[n].of(V[f]); a = a.copy(); wide = a.max(1) - a.min(1) > np.pi; w = a[wide]; w[w < 0] += 2 * np.pi; up = w.mean(1) > np.pi + .0; w[up & (w.max(1) > np.pi + M)] -= 2 * np.pi; a[wide] = w; a = np.clip(a, -np.pi - M, np.pi + M)
    pos.append(V[f]); nor.append(N[f]); uv.append(sheet_uv(n, s, a)); own.append(np.full(len(f), k)); src.append(s)
pos, nor, uv, s_, own = [np.concatenate(q) for q in (pos, nor, uv, src, own)]

# ---- the sleeve: a tube from inside the cuff, round the elbow and up to the shoulder
bend = 46.; e1, e2 = E + unit(W - E) * bend, E + unit(S - E) * bend
arm = Curve([W + BACK * 70, W * .5 + E * .5, e1, E * .6 + (e1 + e2) * .2, e2, S * .5 + E * .5, S], np.cross(BACK, unit(S - E)), 500); LEN = arm.len[-1]; ELBOW = arm.of(E[None])[0][0]
RECTW = RECT['sleeve']
rng = np.random.default_rng(4); PH = rng.uniform(0, 6.28, 40)
def radius(s, a):
    base = np.interp(s, [0, 30, 95, ELBOW - 30, ELBOW, ELBOW + 40, LEN - 90, LEN], [33.5, 36.5, 41, 46, 48, 48, 52, 55]); oval = 1 + .05 * np.cos(2 * (a - .4)); return base * oval
def waves(seed, lo, hi, most, n=26):
    """A field of creases round a tube: no direction, no rhythm. -1..1."""
    g = np.random.default_rng(seed); k, m, ph = g.uniform(lo, hi, n), g.integers(-most, most + 1, n), g.uniform(0, 6.28, n)
    return lambda s, a: sum(np.cos(k[i] * s + m[i] * a + ph[i]) for i in range(n)) / np.sqrt(n * .5)
F1_, F2_, F3_, F4_ = waves(3, .035, .085, 3), waves(8, .09, .19, 5), waves(5, .015, .05, 2), waves(12, .20, .42, 9)
ridged = lambda n: (1 - np.minimum(np.abs(n), 1)) ** 2
def folds(s, a):
    """Cloth pushed together: most inside the elbow and above the cuff, little along the forearm."""
    near = lambda c, w: np.exp(-((s - c) / w) ** 2); inner = .5 + .5 * np.cos(a - INNER); busy = .30 + .9 * near(ELBOW, 62) * (.45 + .75 * inner) + .55 * near(20, 42) + .45 * near(LEN * .86, 60)
    return busy * (4.6 * ridged(F1_(s, a)) - 1.3 + 2.0 * ridged(F2_(s, a)) * ss(-.4, .8, F3_(s, a))) - 2.2 * near(ELBOW, 30) * inner
INNER = 0.
_, INNER, _ = arm.of((E + unit((S + W) / 2 - E) * 40)[None]); INNER = INNER[0]
surf = lambda s, a: arm.at(s, a, radius(s, a) + folds(s, a))
NS, NA = 150, 72; gs = np.linspace(0, LEN, NS); ga = np.linspace(-np.pi, np.pi, NA + 1); GS, GA = np.meshgrid(gs, ga, indexing='ij'); P = surf(GS, GA)
ds, da = 1.2, .03; GN = unit(np.cross(surf(GS, GA + da) - surf(GS, GA - da), surf(np.clip(GS + ds, 0, LEN), GA) - surf(np.clip(GS - ds, 0, LEN), GA))); GN *= np.sign((GN * (P - arm.at(GS, GA, 0 * GS))).sum(-1))[..., None]
def sleeve_uv(s, a): x, y, w, h = RECTW; return np.stack([(x + (a + np.pi) / (2 * np.pi) * (w - 8) + 4) / SW, 1 - (y + s / LEN * (h - 8) + 4) / SH], -1)
GU = sleeve_uv(GS, GA); i, j = np.meshgrid(np.arange(NS - 1), np.arange(NA), indexing='ij'); q = np.stack([i * (NA + 1) + j, (i + 1) * (NA + 1) + j, i * (NA + 1) + j + 1, (i + 1) * (NA + 1) + j + 1], -1).reshape(-1, 4); T = np.r_[q[:, [0, 1, 2]], q[:, [2, 1, 3]]]
fl = lambda X: X.reshape(-1, X.shape[-1])[T]
sp, sn, su, ss_ = fl(P), fl(GN), fl(GU), GS.reshape(-1)[T]
if (np.cross(sp[:, 1] - sp[:, 0], sp[:, 2] - sp[:, 0]) * sn[:, 0]).sum() < 0: sp, sn, su, ss_ = [x[:, ::-1] for x in (sp, sn, su, ss_)]

# ---- the legs, under the wheel: the same cloth on a thicker tube, and they do not move
leg = Curve([to_view(np.array(p)) for p in ((-.062, .380, .12), (-.078, .380, .40), (-.092, .402, .68), (-.084, .388, .98))], [0, 1., 0], 300); LL = leg.len[-1]
def lsurf(s, a): t = s / LL; return leg.at(s, a, np.interp(t, [0, .35, .66, .78, 1], [64, 64, 62, 60, 52]) + 1.35 * folds(np.abs(t * 1.05 - .25) * LEN, a + 2.))
lg, la = np.linspace(0, LL, 110), np.linspace(-np.pi, np.pi, 65); LG, LA = np.meshgrid(lg, la, indexing='ij'); LP = lsurf(LG, LA); LN = unit(np.cross(lsurf(LG, LA + da) - lsurf(LG, LA - da), lsurf(np.clip(LG + ds, 0, LL), LA) - lsurf(np.clip(LG - ds, 0, LL), LA))); LN *= np.sign((LN * (LP - leg.at(LG, LA, 0 * LG))).sum(-1))[..., None]
LU = sleeve_uv(np.abs(LG / LL * 1.05 - .25) * LEN, LA); i, j = np.meshgrid(np.arange(109), np.arange(64), indexing='ij'); q = np.stack([i * 65 + j, (i + 1) * 65 + j, i * 65 + j + 1, (i + 1) * 65 + j + 1], -1).reshape(-1, 4); LT = np.r_[q[:, [0, 1, 2]], q[:, [2, 1, 3]]]
lp, ln, lu = [X.reshape(-1, X.shape[-1])[LT] for X in (LP, LN, LU)]
if (np.cross(lp[:, 1] - lp[:, 0], lp[:, 2] - lp[:, 0]) * ln[:, 0]).sum() < 0: lp, ln, lu = [x[:, ::-1] for x in (lp, ln, lu)]

# ---- the bones. hand, two for each finger that pulls a paddle, four that share the twist of the forearm, one above the elbow
BONES = ['hand', 'index1', 'index2', 'middle1', 'middle2', 'fore0', 'fore1', 'fore2', 'fore3', 'upper', 'seat']
wg = np.zeros([len(pos), 3, 11])
for k, n in ((0, 'index'), (1, 'middle')):
    m = own == k; L = curves[n].len[-1]; s = s_[m]; l1 = np.linalg.norm(KN[n][1] - KN[n][0]); a = ss(-6, 16, s - 6); b = ss(-9, 9, s - l1); wg[m, :, 1 + 2 * k] = a * (1 - b); wg[m, :, 2 + 2 * k] = b; wg[m, :, 0] = 1 - a * (1 - b) - b
m = own >= 2; q = (pos[m] - W) @ BACK
def fore(q, L=FORE):
    """Twist along the forearm: bone 0 is at the wrist, 3 at the elbow."""
    t = np.clip(q / L, 0, 1) * 3; w = np.zeros(q.shape + (4,)); i = np.minimum(t.astype(int), 2); f = t - i
    np.put_along_axis(w, i[..., None], (1 - f)[..., None], -1); np.put_along_axis(w, i[..., None] + 1, f[..., None], -1); return w
b = ss(2, 48, q); wg[m, :, 0] = 1 - b; wg[m, :, 5:9] = fore(q) * b[..., None]
ws = np.zeros([len(sp), 3, 11]); q = (sp - W) @ BACK; b = ss(ELBOW - 52, ELBOW + 52, ss_); ws[..., 5:9] = fore(q) * (1 - b)[..., None]; ws[..., 9] = b

# ---- into the car, metres
c, s = np.cos(TILT), np.sin(TILT); ROT = np.array([[-1, 0, 0], [0, c, s], [0, s, -c]])
car = lambda p: (np.asarray(p) @ ROT.T) / 1000 + WHEEL
assert np.allclose(car(to_view(SHOULDER)), SHOULDER)
json.dump({'bones': BONES, 'shoulder': SHOULDER.tolist(), 'elbow': car(E).tolist(), 'wrist': car(W).tolist(), 'upper': UPPER / 1000, 'fore': FORE / 1000,
           'fingers': {n: [car(p).tolist() for p in KN[n]] for n in names}, 'counts': [len(pos) * 3, len(sp) * 3, len(lp) * 3]}, open(os.path.join(BUILD, 'driver.json'), 'w'))
wl = np.zeros([len(lp), 3, 11]); wl[..., 10] = 1; P_ = np.r_[pos, sp, lp]; N_ = np.r_[nor, sn, ln]; U_ = np.r_[uv, su, lu]; G_ = np.r_[wg, ws, wl]
np.concatenate([car(P_), N_ @ ROT.T, U_, G_], -1).astype('f4').tofile(os.path.join(BUILD, 'driver.bin')); print('sleeve', len(sp), 'arm', LEN, 'elbow', car(E))

# ---- print and relief
Kk = 2                                                                            # surfaces are found at half size and stretched
R_ = np.full([SH, SW], .8, 'f4'); G = np.zeros([SH, SW], 'f4'); B = np.zeros([SH, SW], 'f4'); Hh = np.zeros([SH, SW], 'f4'); TX = np.ones([SH, SW, 2], 'f4')
def up(X, h, w): return np.asarray(Image.fromarray(X.astype('f4')).resize((w, h), Image.BICUBIC))
line = lambda d, w: np.exp(-(d / w) ** 2)
def stitch(d, along, off=2.3, pitch=3.0): return line(np.abs(d) - off, .42) * (np.sin(along * 2 * np.pi / pitch) > -.35)
def blocked(P, N):
    """Light that does not get in between the fingers and the wheel."""
    o = 0; w = 0
    for d, k in ((3, 1.), (7, .8), (14, .6), (26, .45)): Q = P + N * d; f = np.minimum(glove(Q), np.minimum(grip(Q) - 0, 60)); o = o + k * np.clip(1 - f / d, 0, 1); w += k
    return 1 - o / w
for n in order:
    x, y, w, h = RECT[n]; a0, a1 = SPAN[n]; f = (lambda P, n=n: np.maximum(bone_sdf(P, n), -(grip(P) - .25))) if n in names else (lambda P: sculpt(P, False))
    s = a0 + (np.arange(w // Kk) + .5) * Kk / w * (a1 - a0); a = -np.pi - M + (np.arange(h // Kk) + .5) * Kk / h * (2 * np.pi + 2 * M); A, Sx = np.meshgrid(a, s, indexing='ij'); r = np.full(A.shape, 1.5)
    for _ in range(26): r = np.clip(r - f(ALL[n].at(Sx, A, r)) * .85, .5, 60)
    Q = ALL[n].at(Sx, A, r); ao = blocked(Q, grad(f, Q)); ww, hh = w // Kk * Kk, h // Kk * Kk
    sl = (slice(y, y + hh), slice(x, x + ww)); AO = np.clip(up(gaussian_filter(ao, 1.2), hh, ww), 0, 1); S_ = up(Sx, hh, ww); A_ = up(A, hh, ww); rr = up(r, hh, ww); X, Y, Z = [up(Q[..., i], hh, ww) for i in range(3)]
    A_ = (A_ + np.pi) % (2 * np.pi) - np.pi; mmx, mmy = (a1 - a0) / w, (2 * np.pi + 2 * M) / h * rr; TX[sl] = np.stack([np.full_like(mmy, mmx), np.maximum(mmy, .05)], -1)
    # knitted cloth, a fine rib along the hand
    knit = .5 + .5 * np.sin(A_ * np.round(2 * np.pi * np.median(rr) / 1.15)) * np.sin(S_ * 2 * np.pi / 1.3); height = .10 * knit; shade = .88 + .12 * knit; acc = np.zeros_like(S_); lit = np.zeros_like(S_)
    if n in names:
        J, R = FINGERS[n]; l1, l2 = np.linalg.norm(np.diff(KN[n], axis=0), axis=1)[:2]; back = ss(.35, .75, np.cos(A_))
        # seams up both sides, sewn on the outside as race gloves are
        for a_s in (1.45, -1.45): d = (A_ - a_s) * rr; height += .75 * line(d, .8) - .35 * line(np.abs(d) - 1.6, .5); shade *= 1 - .35 * line(np.abs(d) - 1.6, .7); lit += stitch(d, S_, 0.0, 2.6) * .8
        for q, g in ((l1, 1.), (l1 + l2, .8)):                                    # cloth folded over the joints
            for o in (-6, -2.2, 2.2, 6): height += g * .55 * line(S_ - q - o - .8 * np.sin(A_ * 2 + o), 1.0) * (.35 + .65 * back) * (1 - .25 * abs(o) / 6)
        d = S_ - BASE[n]; height += .5 * line(d - 1.5, .9); shade *= 1 - .3 * line(d, 1.0)
        # silicone where it holds the wheel
        hx = np.cos(S_ * 2 * np.pi / 4.2) * np.cos(A_ * np.round(np.median(rr) * 2 * np.pi / 4.2)); grippy = ss(.1, .3, -np.cos(A_)); height += .35 * grippy * ss(.0, .35, hx); shade *= 1 - .25 * grippy * ss(.0, .35, hx)
        lit *= ss(BASE[n] - 1, BASE[n] + 5, S_) * ss(SPAN[n][1] - 7, SPAN[n][1] - 12, S_)
    else:
        q = (np.stack([X, Y, Z], -1) - W) @ BACK if n == PALM else S_; back = ss(-.1, .5, np.cos(A_ - .0)); L = palm.of(W[None])[0][0]
        # the back of the hand: a padded panel with ribs, piped in the team's colour
        u = S_ / L; v = A_ * rr; edge = np.maximum(np.abs(v + 2) - (27 - 9 * u), np.abs(S_ - L * .43) - L * .36) if n == PALM else np.full_like(S_, 99.); inside = ss(1.2, -1.2, edge); lit += .92 * inside; height += .9 * ss(1.5, -2.5, edge)
        for o in (-8, 0, 8): height += .8 * line(v + 2 - o * (1 - .25 * u), 1.7) * ss(0, -6, edge); 
        acc += line(edge - 1.8, 1.1); height += .7 * line(edge - 1.8, 1.1); lit += stitch(edge - 5.2, v + S_, 0, 2.8) * .8 * (np.abs(edge) < 9)
        hx = np.cos(S_ * 2 * np.pi / 5.) * np.cos(A_ * np.round(2 * np.pi * 34 / 5.)); grippy = ss(.25, .5, -np.cos(A_)) * ss(14, -4, q); height += .35 * grippy * ss(.0, .35, hx); shade *= 1 - .25 * grippy * ss(.0, .35, hx)
        # wrist: elastic; then the cuff, a band of the team's colour and a bound hem
        el = line(q - 15, 9); height += el * .7 * np.sin(q * 2 * np.pi / 2.6); shade *= 1 - .18 * el * (np.sin(q * 2 * np.pi / 2.6) < 0)
        band = ss(40, 41, q) * ss(66, 65, q); acc += band * .95; lit += ss(34.2, 35, q) * ss(38.4, 37.6, q) * .9; height += .35 * (line(q - 40, .8) + line(q - 66, .8)); lit += stitch(q - 82.5, v, 0, 2.8) * .9; height += .5 * line(q - 85, 2.2)
        for a_s in (1.9, -1.9): d = (A_ - a_s) * rr; height += .7 * line(d, .8) * ss(28, 34, q); shade *= 1 - .3 * line(np.abs(d) - 1.5, .7) * ss(28, 34, q)
    R_[sl] = shade * (.30 + .70 * AO ** .9); G[sl] = np.clip(acc, 0, 1); B[sl] = np.clip(lit, 0, 1); Hh[sl] = height
# the sleeve: Nomex twill, a seam down the outside, a stripe of the second colour beside it
x, y, w, h = RECTW; S_, A_ = np.meshgrid((np.arange(h) + .5 - 4) / (h - 8) * LEN, -np.pi + (np.arange(w) + .5 - 4) / (w - 8) * 2 * np.pi, indexing='ij'); S_ = np.clip(S_, 0, LEN); rr = radius(S_, A_); v = lambda a0: ((A_ - a0 + np.pi) % (2 * np.pi) - np.pi) * rr
big = folds(S_, A_); fine = .55 * ridged(F4_(S_, A_)) * ss(-.6, .9, F1_(S_ + 90, A_)) + .35 * ridged(F2_(S_ + 200, A_)) * ss(.8, -.6, F3_(S_, A_))
for i in range(0): t = S_ * (.32 + .09 * i) + PH[i] + 1.6 * np.sin(A_ * (1 + i % 2) + PH[i + 3]) + .8 * np.sin(3 * A_ + PH[i + 9] + S_ * .02); fine = fine + .26 * (1 - np.abs(np.sin(t))) ** 2 * (.5 + .5 * np.sin(A_ * (1 + i % 3) + S_ * .03 * (i - 2) + PH[i + 20]))
_, OUT, _ = arm.of((E * .5 + W * .5 + np.array([45., 12., 0]))[None]); OUT = OUT[0]
seam = v(OUT); tw = np.sin((S_ * 1.0 + A_ * 50) * 2 * np.pi / 2.4); height = fine * .55 + .05 * tw + .8 * line(seam, 1.0) - .4 * line(np.abs(seam) - 2.4, .8); shade = (.93 + .04 * tw) * (1 - .22 * line(np.abs(seam) - 2.4, .8)) * np.clip(.93 + .045 * big, .70, 1.05) * np.clip(.95 + .10 * (fine - .25), .85, 1.04)
sl = (slice(y, y + h), slice(x, x + w)); R_[sl] = np.clip(shade, 0, 1); G[sl] = ss(16.6, 16, np.abs(seam)) * ss(12.0, 12.6, np.abs(seam)); B[sl] = stitch(seam, S_, 5.2, 3.4) * .5; Hh[sl] = height; TX[sl] = np.stack([2 * np.pi / (w - 8) * rr, np.full_like(rr, LEN / (h - 8))], -1)
gy, gx = np.gradient(Hh); nx, ny = -gx / TX[..., 0], gy / TX[..., 1]; nz = 1 / np.sqrt(nx ** 2 + ny ** 2 + 1); nrm = np.stack([nx * nz, ny * nz, nz], -1) * .5 + .5
OUTD = os.path.join(ROOT, 'src', 'render', 'car'); im = lambda X: Image.fromarray((np.clip(X, 0, 1) * 255 + .5).astype('u1'))
im(np.stack([R_, G, B], -1)).save(os.path.join(OUTD, 'driver.webp'), quality=88, method=6); im(nrm).save(os.path.join(OUTD, 'driverRelief.webp'), quality=86, method=6)
im(np.stack([R_, G, B], -1)).save(os.path.join(BUILD, 'driver.png')); print('painted')
