"""System python: sculpts a 2022-25 style Formula car from scratch -> build/car_shape.npz.
Bodywork is one smooth-blended solid that is then meshed; wings, floor, halo, suspension and wheels are lofted.
Frame: x forward, y left, z up, metres, origin on the ground midway between the axles (axles at x = +-1.8)."""
import numpy as np, os, sys
from scipy.interpolate import PchipInterpolator, CubicSpline
from skimage.measure import marching_cubes
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from config import BUILD
H = float(os.environ.get('CELL', .008)); OUT = {}
def C(*kv):
    k = np.array(sorted(kv), float); f = PchipInterpolator(k[:, 0], k[:, 1]); return lambda x: f(np.clip(x, k[0, 0], k[-1, 0]))
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def smin(a, b, k): h = np.maximum(k - np.abs(a - b), 0) / k; return np.minimum(a, b) - h * h * k * .25
def smax(a, b, k): return -smin(-a, -b, k)
def sup(y, z, a, b, n): return ((np.abs(y) / a) ** n + (np.abs(z) / b) ** n) ** (1 / n)
def put(name, V, F, mat, parent='', smooth=True, N=None, both=False):
    V, F = np.asarray(V, 'f4'), np.asarray(F, 'i4')
    if both:   # mirror to the other side of the car
        W = V * [1, -1, 1]; F = np.concatenate([F, F[:, ::-1] + len(V)]); V = np.concatenate([V, W]); N = None if N is None else np.concatenate([N, N * [1, -1, 1]])
    OUT[name] = dict(V=V.astype('f4'), F=F, mat=mat, parent=parent, smooth=smooth, N=N)
def join(parts):
    V, F, k = [], [], 0
    for v, f in parts: V.append(np.asarray(v, float)); F.append(np.asarray(f) + k); k += len(v)
    return np.concatenate(V), np.concatenate(F)
def quads(n, m, closed=False):
    i = np.arange(n * m).reshape(n, m)
    if closed: i = np.concatenate([i, i[:, :1]], 1)
    return np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)
def outward(V, F):
    P = V[F]; v = sum(np.einsum('ij,ij->i', P[:, 0], np.cross(P[:, i], P[:, i + 1])) for i in range(1, F.shape[1] - 1)).sum(); return V, (F[:, ::-1] if v < 0 else F)
def loft(P, closed=True, cap=True):
    n, m = P.shape[:2]; V = P.reshape(-1, 3); F = [quads(n, m, closed)]
    if cap and closed:
        for r, fl in ((0, 0), (n - 1, 1)):
            for a in range(m // 2 - 1): q = [r * m + a, r * m + a + 1, r * m + m - 2 - a, r * m + m - 1 - a]; F.append([q[::-1] if fl else q])
    F = np.concatenate(F); c = V.mean(0); return V, outward(V - c, F)[1]
def sheet(P, t):
    """thin panel with real thickness from a mid-surface grid"""
    du, dv = np.gradient(P, axis=0), np.gradient(P, axis=1); n = np.cross(du, dv); n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-12; t = np.asarray(t, float); t = t[..., None] if t.ndim else t
    a, b = P + n * t / 2, P - n * t / 2; N, M = P.shape[:2]; f = quads(N, M); k = N * M; i = np.arange(k).reshape(N, M); e = []
    for r, s in ((i[0], 1), (i[-1], -1), (i[:, 0], -1), (i[:, -1], 1)): q = np.stack([r[:-1], r[1:], r[1:] + k, r[:-1] + k], -1); e.append(q[:, ::s])
    V = np.concatenate([a.reshape(-1, 3), b.reshape(-1, 3)]); return V, outward(V - V.mean(0), np.concatenate([f, (f + k)[:, ::-1], *e]))[1]
def foil(n=22, t=.12, cam=.09):
    """closed inverted aerofoil: (s back from the nose, h up), unit chord"""
    s = (1 - np.cos(np.linspace(0, np.pi, n))) / 2; th = t * 5 * (.2969 * np.sqrt(s) - .126 * s - .3516 * s ** 2 + .2843 * s ** 3 - .1015 * s ** 4) + .004; c = -cam * 4 * s * (1 - s)
    return np.concatenate([s[::-1], s[1:]]), np.concatenate([(c + th)[::-1], (c - th)[1:]])
def wing(y, xle, zle, ch, ang, t=.12, cam=.09, n=22):
    s, h = foil(n, t, cam); y, xle, zle, ch, ang = np.broadcast_arrays(y, xle, zle, ch, ang); a = np.radians(ang)[:, None]; ch = ch[:, None]
    return loft(np.stack([xle[:, None] - ch * (s * np.cos(a) + h * np.sin(a)), np.repeat(y[:, None], len(s), 1), zle[:, None] + ch * (s * np.sin(a) + h * np.cos(a))], -1))
def tube(P, hw, hh, side=(0, 1, 0), n=20, m=60, straight=False, p=2.):
    P = np.asarray(P, float); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; u = np.linspace(0, d[-1], m); X = np.stack([np.interp(u, d, P[:, i]) for i in range(3)], -1) if straight or len(P) < 3 else CubicSpline(d, P)(u)
    T = np.gradient(X, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); S = np.cross(np.cross(T, side), T) if np.ndim(side) == 1 else side; S /= np.linalg.norm(S, axis=1, keepdims=True); U = np.cross(T, S); a = np.linspace(0, 2 * np.pi, n, endpoint=False); ca, sa = np.sign(np.cos(a)) * np.abs(np.cos(a)) ** (2 / p), np.sign(np.sin(a)) * np.abs(np.sin(a)) ** (2 / p)
    w, h = (np.broadcast_to(np.interp(u / d[-1], np.linspace(0, 1, len(np.atleast_1d(q))), np.atleast_1d(q)), m) for q in (hw, hh)); return loft(X[:, None] + S[:, None] * (ca[None, :, None] * w[:, None, None]) + U[:, None] * (sa[None, :, None] * h[:, None, None]))
def arm(a, b, chord=.034, th=.0095): return tube([a, b], chord, th, side=(1, 0, 0), m=6, n=14)
def revolve(r, y, n=128, close=False):
    a = np.linspace(0, 2 * np.pi, n, endpoint=False); r, y = np.asarray(r, float), np.asarray(y, float); P = np.stack([np.cos(a)[:, None] * r, np.repeat(y[None], n, 0), np.sin(a)[:, None] * r], -1); m = len(r); i = np.arange(n * m).reshape(n, m); i = np.concatenate([i, i[:1]]); return P.reshape(-1, 3), np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
def ball(c, r, n=40, m=24, p=2.):
    a, b = np.linspace(0, 2 * np.pi, n, endpoint=False), np.linspace(1e-3, np.pi - 1e-3, m); f = lambda q: np.sign(q) * np.abs(q) ** (2 / p); return loft(np.stack([c[0] + r[0] * f(np.sin(b))[:, None] * f(np.cos(a)), c[1] + r[1] * f(np.sin(b))[:, None] * f(np.sin(a)), c[2] + r[2] * np.repeat(f(np.cos(b))[:, None], n, 1)], -1), True, False)

# ---------- bodywork: nose + monocoque + engine cover + sidepods, blended into one skin
def body(x, y, z):
    y = np.abs(y)
    top = C((3.04, .215), (2.8, .295), (2.5, .385), (2.2, .462), (1.8, .55), (1.4, .612), (1.1, .645), (.8, .652), (0, .652))(x); bot = C((3.04, .150), (2.8, .165), (2.5, .20), (2.2, .245), (1.8, .29), (1.5, .28), (1.25, .20), (1.0, .10), (.6, .06), (0, .06))(x); hw = C((3.04, .104), (2.8, .116), (2.5, .130), (2.2, .146), (1.8, .182), (1.4, .228), (1.1, .268), (.8, .30), (.3, .33), (0, .33))(x); n = C((3., 2.6), (2.2, 3.4), (1.2, 4.5), (0, 4.5))(x)
    q = np.sqrt(np.clip(1 - ((x - 2.90) / .135).clip(0) ** 2, 1e-4, 1)); mid = (top + bot) / 2; d = (sup(y, z - mid, hw * (.35 + .65 * q), (top - bot) / 2 * q, n) - 1) * np.minimum(hw, (top - bot) / 2); d = np.maximum(d, x - 3.03); d = smax(d, -.35 - x, .1)
    rim = np.hypot((y - C((1.12, .20), (.8, .245), (.3, .262), (0, .24), (-.45, .15))(x)) / 1., z - C((1.12, .605), (.8, .652), (.3, .715), (0, .725), (-.45, .68))(x)) - C((1.15, .02), (.9, .048), (.3, .058), (0, .052), (-.45, .008))(x); d = smin(d, smax(rim, np.maximum(x - 1.1, -.45 - x), .05), .07)
    te = C((.08, .988), (-.3, .968), (-.7, .90), (-1.1, .80), (-1.5, .69), (-1.9, .585), (-2.25, .47))(x); we = C((.1, .285), (-.4, .30), (-.9, .255), (-1.4, .175), (-1.8, .115), (-2.25, .075))(x); wt = C((.1, .112), (-.4, .088), (-.9, .05), (-1.5, .03), (-2.2, .025))(x); kk = C((.1, .17), (-.5, .14), (-1.2, .08), (-2.2, .06))(x)
    g = ss(.50, 1., (z - .22) / (te - .22)); e = smax(y - (we * (1 - g) + wt * g), z - te, kk); e = smax(e, C((-2.25, .27), (-1.7, .16), (-1., .06), (0, .06))(x) - z, .06); front = x - (.055 - .22 * (z - .86)); e = smax(smax(e, front, .03), -2.30 - x, .05)
    head = smax(smax(y - .20, z - .80, .08), np.maximum(x - .13, -.3 - x), .05)
    st = C((.92, .598), (.6, .622), (.2, .600), (-.2, .535), (-.6, .442), (-1., .345), (-1.4, .255), (-1.8, .185))(x); sb = C((.92, .43), (.6, .345), (.2, .245), (-.2, .172), (-.6, .122), (-1., .092), (-1.8, .07))(x); so = C((.92, .635), (.6, .71), (.2, .735), (-.2, .722), (-.6, .665), (-1., .565), (-1.4, .43), (-1.8, .30))(x); b = np.maximum((st - sb) / 2, .03)
    crown = .035 * (1 - (y / so) ** 2); p = (sup(y, z - (st + sb) / 2 - crown, so, b, C((.9, 5.), (0, 3.6), (-1.8, 2.6))(x)) - 1) * b; p = smax(p, x - (.985 - .16 * y / .6), .03); p = smax(p, -1.95 - x, .1)
    lo = C((.95, .33), (.4, .385), (-.2, .45), (-.8, .455), (-1.3, .36), (-1.8, .235))(x); l = smax(smax(y - lo, z - np.minimum(st, .42), .12), np.maximum(x - 1.05, -1.95 - x), .1)
    d = smin(smin(d, l, .10), p, .075); d = smin(d, smin(e, head, .05), .085); d = smin(d, smax(sup(y, z - .335, .075, .068, 3.) * .07 - .07, np.maximum(x + 1.6, -2.345 - x), .02), .05)
    duct = np.maximum((sup(y, z - .872, .088, .078, 2.5) - 1) * .078, -.30 - x); inlet = np.maximum((sup(y - .475, z - .533, .140, .052, 4.) - 1) * .052, .62 - x); pit = np.maximum((sup(x - .60 + .03 * ss(.70, .635, z), y, .455 + .03 * ss(.70, .635, z), C((1.06, .13), (.8, .185), (.4, .205), (.1, .19))(x) + .056 * ss(.70, .635, z), 2.7) - 1) * .19, .365 - z)
    louv = np.maximum(np.abs(((x + .10) / .085) % 1 - .5) * .085 - .011, np.maximum(np.abs(y - .47) - .10, np.maximum(np.abs(z - st - .02) - .03, np.maximum(x + .02, -.62 - x))))
    cut = np.minimum(np.minimum(duct, inlet), pit); return smax(smax(d, -cut, .014), -louv, .006), cut, louv
xs, ys, zs = np.arange(-2.42, 3.10, H), np.arange(0, .80 + H, H), np.arange(.03, 1.03, H); D = np.concatenate([body(xs[i:i + 60, None, None], ys[None, :, None], zs[None, None])[0].astype('f4') * np.ones((1, len(ys), len(zs)), 'f4') for i in range(0, len(xs), 60)])
V, F, _, _ = marching_cubes(D, 0.); V = V * H + [xs[0], 0, zs[0]]; e = .003; f = lambda q: body(*q.T)[0]; N = np.stack([f(V + np.eye(3)[i] * e) - f(V - np.eye(3)[i] * e) for i in range(3)], -1); N[V[:, 1] < 1e-6, 1] = 0; N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
if (np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]) * N[F[:, 0]]).sum() < 0: F = F[:, ::-1]
_, cut, lv = body(*V.T); put('Body', V, F, 'PAINT', N=N, both=True); OUT['Body']['ink'] = np.tile((.006 - np.minimum(cut, lv)).astype('f4'), 2)      # > 0 inside the cockpit, inlets and louvres: painted black in the shader, so the edge is clean
xf = np.linspace(-.55, -2.02, 50); spine = C((-.3, .968), (-.7, .90), (-1.1, .80), (-1.5, .69), (-1.9, .585), (-2.25, .47))(xf); tp = np.maximum(C((-.55, .925), (-.8, .892), (-1.95, .742), (-2.02, .70))(xf), spine - .01); put('Fin', *sheet(np.stack([np.stack([xf, 0 * xf, spine - .05 + (tp - spine + .05) * k], -1) for k in np.linspace(0, 1, 8)], 1), .009), 'PAINT')

# ---------- floor, tunnel inlets, edge wing, diffuser, plank
fw = C((1.38, .36), (1.3, .56), (1.15, .69), (.9, .775), (.5, .80), (-1.1, .80), (-1.28, .74), (-1.42, .555), (-1.6, .54)); xf = np.linspace(1.38, -1.6, 120); v = np.linspace(0, 1, 40); Yf = fw(xf)[:, None] * v; Zf = .062 + .165 * ss(.72, 1.36, xf)[:, None] * ss(.12, .34, Yf) * (1 - .75 * ss(.60, .80, Yf)); put('Floor', *sheet(np.stack([np.repeat(xf[:, None], 40, 1), Yf, Zf], -1), .014), 'CARBON', both=True)
xe = np.linspace(.55, -1.15, 60); put('EdgeWing', *join([sheet(np.stack([np.repeat(xe[:, None], 8, 1), .715 + .088 * np.linspace(0, 1, 8)[None] * np.ones((60, 1)), .098 + .03 * np.linspace(0, 1, 8)[None] ** 2 + .012 * np.sin((xe[:, None] + 1.15) / 1.7 * np.pi)], -1), .006)] + [arm((a, .765, .064), (a, .765, .108), .02, .002) for a in np.linspace(.45, -1.05, 7)]), 'CARBON', both=True)
fen = []
for y0, y1, L in ((.33, .30, .75), (.45, .47, .7), (.565, .62, .62), (.67, .745, .5)): u = np.linspace(0, 1, 24); X = 1.36 - (y0 > .6) * .2 - (y0 > .5) * .08 - L * u; Y = y1 + (y0 - y1) * u ** .5; fen.append(sheet(np.stack([np.stack([X, Y, .03 + (np.interp(X, xf[::-1], .062 + .165 * ss(.72, 1.36, xf)[::-1]) * (1 - .5 * (y0 > .6)) - .03) * k], -1) for k in np.linspace(0, 1, 6)], 1), .006))
put('Fences', *join(fen), 'CARBON', both=True); xd = np.linspace(-1.5, -2.32, 30); zd = .062 + .27 * ((-1.5 - xd) / .82) ** 1.35; wd = C((-1.5, .53), (-2.0, .515), (-2.32, .50))(xd); dif = [sheet(np.stack([np.repeat(xd[:, None], 20, 1), wd[:, None] * np.linspace(0, 1, 20), zd[:, None] - .05 * ss(.75, 1, np.linspace(0, 1, 20))], -1), .012)]
for k in (.36, .68, .99): dif.append(sheet(np.stack([np.stack([xd, wd * k, .035 + (zd - .035) * q], -1) for q in np.linspace(0, 1, 6)], 1), .006))
put('Diffuser', *join(dif), 'CARBON', both=True); put('Plank', *ball((-.1, 0, .042), (1.45, .15, .012), p=8.), 'WOOD')

# ---------- front wing: four elements that sweep back and up into curved endplates
y = np.linspace(.0, .972, 60); D_ = C((0, .535), (.12, .535), (.5, .50), (.80, .42), (.972, .37)); Hh = C((0, .215), (.12, .215), (.5, .20), (.8, .155), (.972, .125)); xl = C((0, 3.035), (.2, 3.02), (.6, 2.945), (.972, 2.83)); zl = C((0, .118), (.2, .112), (.5, .086), (.8, .080), (.972, .092)); fwg = []
for i, (u0, u1) in enumerate(((0, .27), (.285, .52), (.53, .765), (.775, 1.))):
    yy = y if i == 0 else np.linspace(.085, .966, 56); x0, x1 = xl(yy) - D_(yy) * u0, xl(yy) - D_(yy) * u1; z0, z1 = zl(yy) + Hh(yy) * u0 ** 1.45 - (.017 if i else 0), zl(yy) + Hh(yy) * u1 ** 1.45; put(f'FW{i}', *wing(yy, x0, z0, np.hypot(x0 - x1, z1 - z0), np.degrees(np.arctan2(z1 - z0, x0 - x1)), .13 if i == 0 else .09, .07), 'PAINT' if i in (1, 2) else 'CARBON', both=True)
u = np.linspace(0, 1, 40); X = 2.865 - .47 * u; tp = C((0, .115), (.15, .165), (.4, .265), (.7, .335), (.93, .345), (1, .315))(u); w = np.linspace(0, 1, 18); Pe = np.stack([np.repeat(X[:, None], 18, 1), .972 + .026 * u[:, None] ** 1.6 - .03 * ss(.55, 1, w) * u[:, None], .042 + (tp[:, None] - .042) * w], -1); put('FWEnd', *sheet(Pe, .009), 'PAINT', both=True)
k8 = np.linspace(0, 1, 8)[None]; put('FWFoot', *join([sheet(np.stack(np.broadcast_arrays(X[:, None], .935 + .062 * k8 + .02 * u[:, None], .046 + .012 * (2 * k8 - 1) ** 2), -1), .006), wing(np.linspace(.99, 1.0, 2), 2.62, .20, .15, 18., .08)] + [arm((xl(a) - .30, a, .10), (xl(a) - .36, a, .235), .022, .002) for a in (.36, .66)]), 'CARBON', both=True)

# ---------- rear wing: one flowing shape, sides rolling into the plane; beam wing; swan neck; DRS pod
y = np.linspace(0, .478, 40); r = (y / .478); put('RWMain', *wing(y, -2.02 - .015 * r ** 2, .795 + .045 * ss(.25, 1, r), .285, 11. + 3 * (1 - r), .10, .10), 'PAINT', both=True)
put('RWFlap', *(lambda v, f: (v - [-2.27, 0, .88], f))(*wing(y * .985, -2.268, .862 + .022 * ss(.25, 1, r), .165, 33., .09, .06)), 'PAINT', parent='FLAP_R', both=True)
w = np.linspace(0, 1, 44); Zr = .30 + .645 * w; yy = C((0, .405), (.2, .452), (.45, .492), (.75, .505), (.88, .500), (.96, .487), (1, .468))(w); fr = C((0, -2.10), (.25, -2.02), (.6, -1.985), (.85, -1.985), (.95, -2.03), (1, -2.12))(w); rr = C((0, -2.24), (.2, -2.33), (.36, -2.455), (.9, -2.462), (1, -2.43))(w); u = np.linspace(0, 1, 24); put('RWEnd', *sheet(np.stack([np.stack([fr + (rr - fr) * k, yy, Zr], -1) for k in u], 1), .010), 'PAINT', both=True)
y = np.linspace(0, .425, 24); r = y / .425; put('Beam', *join([wing(y, -2.03, .405 + .05 * r ** 2, .17, 16., .10), wing(y, -2.16, .468 + .05 * r ** 2, .14, 34., .09)]), 'CARBON', both=True)
q = np.linspace(0, 1, 30); a = np.pi * (.98 - 1.02 * q); sw = np.stack([-2.055 + .0 * q, 0 * q, .40 + 0 * q], -1); path = [(-2.13, 0, .36), (-2.05, 0, .52), (-1.985, 0, .70), (-1.975, 0, .82), (-2.04, 0, .888), (-2.13, 0, .862), (-2.17, 0, .835)]; put('Swan', *join([tube(path, .008, [.052, .045, .04, .04, .036, .034, .03], m=50), ball((-2.235, 0, .918), (.095, .026, .028), p=2.4)]), 'CARBON')

# ---------- halo, mirrors, T-camera, driver
h = [(.075, .262, .742), (.32, .292, .812), (.58, .272, .862), (.80, .175, .888), (.915, .07, .893), (.937, 0, .893)]; h = h + [(a, -b, c) for a, b, c in h[-2::-1]]; put('Halo', *join([tube(h, .040, .027, side=(0, 0, 1), m=120, p=2.4), tube([(.945, 0, .885), (1.02, 0, .80), (1.10, 0, .69), (1.13, 0, .63)], .013, [.045, .035, .038, .06], m=30)]), 'HALO')
put('Mirror', *join([ball((.905, .575, .735), (.052, .098, .038), p=6.5)]), 'PAINT', both=True); put('MirrorArm', *join([arm((.90, .56, .715), (.86, .45, .612), .02, .006), arm((.92, .52, .73), (.95, .25, .655), .016, .005)]), 'CARBON', both=True); put('Glass', *ball((.857, .575, .735), (.008, .088, .030), p=5.), 'MIRROR', both=True)
put('TCam', *join([ball((-.035, 0, 1.052), (.052, .125, .023), p=5.), arm((-.02, 0, .97), (-.03, 0, 1.05), .045, .014)]), 'TCAM'); put('Antenna', *join([tube([(1.32, 0, .60), (1.30, 0, .78)], .003, .003, m=5, side=(1, 0, 0)), arm((1.50, 0, .595), (1.49, 0, .665), .02, .003)]), 'CARBON')
helm = ball((0, 0, 0), (.138, .118, .132), 72, 48, 2.25); v = helm[0]; v[:, 0] += np.where(v[:, 2] < -.03, .02 * ss(-.03, -.1, v[:, 2]) * (v[:, 0] > 0), 0); put('Helmet', v, helm[1], 'HELMET', parent='POD'); put('Visor', *(lambda P: sheet(P, .003))(np.stack([np.stack([.1425 * np.cos(a) * np.sqrt(np.clip(1 - (zz / .150) ** 2, 0, 1)), .1215 * np.sin(a) * np.sqrt(np.clip(1 - (zz / .150) ** 2, 0, 1)), zz + 0 * a], -1) for a in [np.linspace(-1.55, 1.55, 40)] for zz in np.linspace(-.032, .046, 10)])), 'VISOR', parent='POD')
put('Collar', *join([ball((-.02, 0, -.135), (.12, .15, .06)), ball((-.05, 0, -.25), (.13, .2, .13), p=2.6)]), 'SUIT', parent='POD'); put('Wheel', *join([ball((.80, 0, .60), (.02, .135, .052), p=4.)]), 'BLACK'); put('Gloves', *ball((.775, .125, .605), (.045, .035, .045)), 'SUIT', both=True); put('Headrest', *join([ball((.31, .185, .70), (.20, .035, .075), p=3.5)]), 'BLACK', both=True)

# ---------- suspension
put('SuspF', *join([arm((2.12, .15, .465), (1.83, .63, .505)), arm((1.50, .20, .545), (1.79, .63, .505)), arm((2.10, .13, .285), (1.83, .63, .215)), arm((1.42, .20, .295), (1.79, .63, .215)), arm((1.74, .175, .515), (1.80, .60, .245), .026, .010), arm((1.98, .15, .40), (1.945, .63, .405), .026, .008)]), 'CARBON', both=True)
put('SuspR', *join([arm((-1.42, .15, .47), (-1.78, .56, .505)), arm((-2.02, .06, .44), (-1.82, .56, .505)), arm((-1.36, .20, .25), (-1.78, .56, .215)), arm((-2.05, .06, .30), (-1.82, .56, .215)), arm((-1.60, .13, .30), (-1.79, .54, .47), .024, .010), arm((-1.98, .06, .36), (-1.95, .56, .37), .024, .008), tube([(-1.8, .06, .36), (-1.8, .58, .36)], .028, .028, side=(1, 0, 0), m=5)]), 'CARBON', both=True)

# ---------- wheels (local frame: axle along y, outer face on +y for the left side)
def wheels(tag, w):
    hw = w / 2; k = np.array([(.232, .395), (.238, .455), (.252, .488), (.278, .503), (.305, .500), (.328, .484), (.344, .452), (.3535, .405), (.3580, .335), (.3598, .20), (.36, 0)]); s = np.r_[0, np.cumsum(np.hypot(*np.diff(k * [1, w], axis=0).T))]; q = np.linspace(0, s[-1], 34); f = PchipInterpolator(s, k); half = f(q); r = np.r_[half[:, 0], half[-2::-1, 0]]; y = np.r_[half[:, 1], -half[-2::-1, 1]] * w; put(f'Tyre{tag}', *revolve(r, y, 160), 'TYRE', parent=tag)
    o = hw - .012; put(f'Rim{tag}', *join([revolve([.236, .236, .231, .222, .214, .206], [o - .05, o - .012, o - .002, o - .002, o - .012, o - .018]), revolve([.234, .228, .20, .05, .001], [-o + .03, -o + .012, -o + .03, -o + .05, -o + .05])]), 'RIM', parent=tag)
    put(f'Cover{tag}', *join([revolve([.206, .198, .165, .162, .120, .116, .085, .078, .060], [o - .018, o - .017, o - .024, o - .028, o - .036, o - .044, o - .050, o - .062, o - .064])]), 'COVER', parent=tag); put(f'Band{tag}', *revolve([.2295, .2275, .2255, .2235], [o - .0005, o + .0010, o + .0010, o - .0015]), 'ACCENT', parent=tag); put(f'Nut{tag}', *join([revolve([.060, .042, .040, .034, .026, .024, .001], [o - .064, o - .060, o - .036, o - .024, o - .024, o - .034, o - .034], 6), revolve([.075, .072, .062], [o - .061, o - .055, o - .062], 64)]), 'RIM', parent=tag)
wheels('F', .33); wheels('R', .44)
a = np.radians(np.linspace(28, 128, 50)); w = np.linspace(0, 1, 14); rad = C((28, .30), (45, .385), (75, .402), (110, .398), (128, .33))(np.degrees(a)); brow = sheet(np.stack([np.stack([np.cos(a) * (.265 + (rad - .265) * k), -.182 + .0 * a + .055 * ss(.80, 1, k) * np.sin(np.pi * (a - a[0]) / (a[-1] - a[0])), np.sin(a) * (.265 + (rad - .265) * k)], -1) for k in w], 1), .006); drum = lambda i, o, R_: revolve([.02, R_ * .97, R_, R_, .06], [i, i, i + .012, o, o], 72); put('Brow', *join([brow, drum(-.215, -.135, .215)]), 'CARBON', parent='HF'); put('DrumR', *drum(-.27, -.19, .215), 'CARBON', parent='HR')
put('RAINLIGHT_0', *ball((-2.352, 0, .335), (.008, .052, .046), p=6.), 'RAINLAMP'); put('RAINLIGHT_1', *ball((-2.466, .503, .70), (.006, .009, .095), p=5.), 'RAINLAMP', both=True)
np.savez(os.path.join(BUILD, 'car_shape.npz'), **{f'{n}|{k}': (v if v is not None else np.zeros(0)) for n, d in OUT.items() for k, v in d.items()}); A = np.concatenate([d['V'] for d in OUT.values() if d['parent'] == '']); print('CAR parts', len(OUT), 'faces', sum(len(d['F']) for d in OUT.values()), 'size', A.min(0).round(2), A.max(0).round(2))
