"""Builds the safety car: src/render/car/safety.bin and safety.webp.

    python tools/car/safety.py OUT_DIR          (needs bpy, numpy, pillow)
    python tools/car/safety.py OUT_DIR look     pictures of it instead

Shaped after the car that does the job today, without its maker's badge or any
sponsor's: a long bonnet with two black vents, the cabin set well back, a broad
grille of upright bars, a race wing. There is no bar on the roof. The signal
lamps are at the top of the windscreen, in the wing and beside the plate.

Metres. x to the right, y forward, z up; the middle of the wheelbase is y 0.
"""
import gzip, json, math, os, struct, sys
import bpy, numpy as np
from mathutils import Matrix, Vector
from PIL import Image, ImageDraw, ImageFont, ImageOps

HERE = os.path.dirname(os.path.abspath(__file__)); FONT = HERE + '/../../public/assets/fonts/titillium-bold/titillium-bold.ttf'
AXLE, NOSE, TAIL, HALF, R = 1.32, 2.20, -2.22, .985, .345
RED, BLACK, CARBON, STEEL, WHITE, GOLD = (.40, .010, .012), (.012, .012, .014), (.020, .021, .024), (.50, .51, .53), (.80, .80, .80), (.62, .40, .05)


def curve(points):
    """A smooth line through the points that never overshoots them."""
    x, y = (np.array(a, float) for a in zip(*sorted(points))); d = np.diff(y) / np.diff(x)
    m = np.r_[d[0], [0 if a * b <= 0 else 2 * a * b / (a + b) for a, b in zip(d[:-1], d[1:])], d[-1]]

    def at(q):
        q = np.clip(q, x[0], x[-1]); i = np.clip(np.searchsorted(x, q) - 1, 0, len(d) - 1); h = x[i + 1] - x[i]; t = (q - x[i]) / h
        return y[i] * (1 + 2 * t) * (1 - t) ** 2 + m[i] * h * t * (1 - t) ** 2 + y[i + 1] * t * t * (3 - 2 * t) + m[i + 1] * h * t * t * (t - 1)
    return at


def bump(y, at, w):
    return np.exp(-((y - at) / w) ** 2)


# How high, and how wide, each line of the body runs from tail to nose.
SILL = curve([(TAIL, .33), (-2.0, .22), (-1.6, .15), (0, .13), (1.6, .14), (2.0, .16), (NOSE, .19)])
WIDE = curve([(TAIL, .83), (-2.0, .915), (-1.7, .955), (-1.2, .955), (-.5, .905), (.2, .895), (.8, .915), (1.35, .945), (1.7, .935), (1.95, .875), (2.1, .775), (NOSE, .660)])
WAIST = curve([(TAIL, .62), (-1.3, .62), (0, .56), (1.3, .57), (2.0, .50), (NOSE, .44)])
SHOULDER = curve([(TAIL, .850), (-1.9, .895), (-1.3, .910), (-.5, .850), (.4, .820), (1.1, .825), (1.5, .800), (1.8, .745), (2.05, .680), (NOSE, .625)])
DECK = curve([(TAIL, .890), (-1.9, .950), (-1.3, .965), (-.4, .93), (.40, .905), (1.0, .872), (1.5, .815), (1.85, .755), (2.05, .710), (NOSE, .655)])


def body(ny=118, nz=44):
    y = np.r_[np.linspace(TAIL, -2.0, 18)[:-1], np.linspace(-2.0, 1.9, ny - 36), np.linspace(1.9, NOSE, 20)[1:]]
    w, lo, wa, sh, de = WIDE(y), SILL(y), WAIST(y), SHOULDER(y), DECK(y); arch = .052 * bump(y, -AXLE, .52) + .040 * bump(y, AXLE, .50); rise = .030 * bump(y, -AXLE, .5) + .045 * bump(y, AXLE, .42)
    # Down each section: under the sill, up the side, over the shoulder, across the deck.
    px = np.stack([w * .86, w * .975, w + arch * .9, w + arch, w * .955 + arch * .9, w * .84 + arch * .4, w * .62, w * .30, w * 0], 1)
    pz = np.stack([lo, lo + .06, (lo + wa) / 2 + .02, wa, sh - .055 + rise * .3, sh + rise, de + rise * .45, de + .012, de + .016], 1)
    t0 = np.linspace(0, 1, px.shape[1]); t = np.linspace(0, 1, nz); X, Z = np.empty((len(y), nz)), np.empty((len(y), nz))
    for i in range(len(y)):
        X[i], Z[i] = curve(list(zip(t0, px[i])))(t), curve(list(zip(t0, pz[i])))(t)
    # A crease along the side, dying away towards the nose, and a hollow under it.
    along = np.clip((y + 1.0) / .4, 0, 1) * np.clip((1.0 - y) / .5, 0, 1); X -= (along[:, None]) * .030 * np.exp(-((Z - (.30 + .03 * y[:, None])) / .11) ** 2) * (X > .7); X += along[:, None] * .010 * np.exp(-((Z - .60) / .025) ** 2) * (X > .7)
    # The bonnet has a raised middle.
    Z += .020 * np.clip((y[:, None] - .30) / .3, 0, 1) * np.clip((2.10 - y[:, None]) / .4, 0, 1) * 1 / (1 + np.exp((X - .34) / .018)) * (Z > sh[:, None] - .02)
    # Both ends are domed, not cut off flat.
    Y = np.repeat(y[:, None], nz, 1); f = np.array([.975, .94, .88, .78, .62, .40, .03])[:, None]

    def dome(i, d):
        c = (Z[i].min() + Z[i].max()) / 2; return X[i] * f, Y[i] + d * (1 - f ** 5), c + (Z[i] - c) * f
    a, b = dome(0, -.085), dome(-1, .075); return tuple(np.concatenate([p[::-1], q, r]) for p, q, r in zip(a, (X, Y, Z), b))


ROOF = curve([(-1.98, .955), (-1.6, 1.055), (-1.2, 1.180), (-.80, 1.265), (-.45, 1.288), (-.15, 1.250), (.12, 1.145), (.42, .985), (.62, .89)])
CABIN = curve([(-1.98, .50), (-1.6, .60), (-1.1, .70), (-.6, .755), (0, .755), (.35, .70), (.62, .60)])
RAIL = curve([(-1.98, .42), (-1.6, .46), (-1.1, .50), (-.6, .545), (-.3, .545), (.1, .54), (.62, .56)])


def cabin(ny=90, nz=30):
    y = np.linspace(-1.98, .62, ny); base = DECK(y) - .15; top, w, r = np.maximum(ROOF(y), base + .154), CABIN(y), RAIL(y); X, Z = np.empty((ny, nz)), np.empty((ny, nz)); t = np.linspace(0, 1, nz)
    for i in range(ny):
        h = top[i] - base[i]; px = [w[i] + .012, w[i], (w[i] * .55 + r[i] * .45), r[i] + .015, r[i] - .05, r[i] * .5, 0]; k = h - .15; pz = [0, .15 + k * .06, .15 + k * .55, .15 + k * .86, .15 + k * .965, .15 + k * .995, h]
        k = np.linspace(0, 1, 7); X[i], Z[i] = curve(list(zip(k, px)))(t), base[i] + curve(list(zip(k, pz)))(t)
    return X, np.repeat(y[:, None], nz, 1), Z


# --- pieces -------------------------------------------------------------

PIECES = []


def made(name, v, f, look, uv=None, smooth=True, kind='flat'):
    me = bpy.data.meshes.new(name); me.from_pydata(np.asarray(v).tolist(), [], f); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    me.polygons.foreach_set('use_smooth', [smooth] * len(me.polygons)); o['look'], o['kind'] = list(look), kind; PIECES.append(o); return o


def grid(name, X, Y, Z, look, kind='skin', closed=False):
    """Both sides at once, meeting in the middle."""
    ny, nz = X.shape; v = np.concatenate([np.stack([X, Y, Z], -1), np.stack([-X[:, -2::-1], Y[:, -2::-1], Z[:, -2::-1]], -1)], 1); n = v.shape[1]; v = v.reshape(-1, 3)
    f = [(i * n + j, (i + 1) * n + j, (i + 1) * n + j + 1, i * n + j + 1) for i in range(ny - 1) for j in range(n - 1)]
    if closed:
        f += [(i * n, i * n + n - 1, (i + 1) * n + n - 1, (i + 1) * n) for i in range(ny - 1)] + [tuple(range(n)), tuple((ny - 1) * n + j for j in range(n))[::-1]]
    o = made(name, v, f, look, kind=kind); bm_normals(o)
    if closed:
        o.data.set_sharp_from_angle(angle=.9)
    return o, n, ny


def slab(name, pts, x0, x1, look, edge=.006, kind='flat'):
    """A side view, drawn in y and z, given a width."""
    n = len(pts); v = [(x0, *p) for p in pts] + [(x1, *p) for p in pts]; f = [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    o = made(name, v, f, look, smooth=False, kind=kind); bm_normals(o)
    if edge:
        m = o.modifiers.new('b', 'BEVEL'); m.width, m.segments, m.limit_method = edge, 1, 'ANGLE'
    return o


def bm_normals(o):
    import bmesh
    b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(o.data); b.free()


def brick(name, x, y, z, w, d, h, look, edge=.006, turn=(0, 0, 0), kind='flat'):
    o = slab(name, [(-d / 2, -h / 2), (d / 2, -h / 2), (d / 2, h / 2), (-d / 2, h / 2)], -w / 2, w / 2, look, edge, kind); o.matrix_world = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(turn[2]), 4, 'Z') @ Matrix.Rotation(math.radians(turn[0]), 4, 'X') @ Matrix.Rotation(math.radians(turn[1]), 4, 'Y'); return o


def both(make):
    for s in (-1, 1):
        make(s)


def ring(name, r0, r1, x0, x1, look, n=40, at=(0, 0, 0), shape=None):
    """Turned about the axle. `shape` is a list of (radius, x) instead."""
    p = shape or [(r0, x0), (r1, x0), (r1, x1), (r0, x1)]; m = len(p); v = [(x, r * math.cos(a), r * math.sin(a)) for a in np.linspace(0, math.tau, n, endpoint=False) for r, x in p]
    f = [(i * m + j, i * m + (j + 1) % m, ((i + 1) % n) * m + (j + 1) % m, ((i + 1) % n) * m + j) for i in range(n) for j in range(m if not shape else m - 1)]
    o = made(name, np.array(v) + at, f, look); bm_normals(o); o.data.set_sharp_from_angle(angle=.7); return o


def wheel(kind):
    """One wheel, standing at the origin, its face to +x."""
    w = .275 if kind == 'wheel-front' else .315; h = w / 2
    ring('tyre', 0, 0, 0, 0, (*BLACK, .85, 0), 44, shape=[(.242, -h * .9), (.30, -h), (R - .02, -h * .94), (R, -h * .78), (R, h * .78), (R - .02, h * .94), (.30, h), (.242, h * .9)]); ring('rim', 0, 0, 0, 0, (.035, .036, .04, .28, .8), 44, shape=[(.244, h * .90), (.236, h * .92), (.226, h * .80), (.218, -h * .8), (.244, -h * .9)])
    ring('line', .238, .2435, h * .905, h * .935, (*RED, .4, 0), 44); ring('disc', .06, .185, -.012, .012, (.23, .22, .21, .42, .8), 36); brick('caliper', .0, .135, .03, .075, .085, .20, (*GOLD, .3, .1), .012)
    ring('hub', 0, 0, 0, 0, (.04, .04, .045, .3, .8), 18, shape=[(.001, h * .66), (.030, h * .66), (.040, h * .55), (.062, h * .45), (.062, 0)])
    for i in range(10):
        for s in (-1, 1):
            a = i / 10 * math.tau; b = a + s * .11; c, d = (math.cos(a) * .045, math.sin(a) * .045), (math.cos(b) * .230, math.sin(b) * .230); p = np.array([-(d[1] - c[1]), d[0] - c[0]]); p = p / np.linalg.norm(p)
            q = [(h * .52, *(np.array(c) - p * .011)), (h * .52, *(np.array(c) + p * .011)), (h * .84, *(np.array(d) + p * .009)), (h * .84, *(np.array(d) - p * .009))]; q += [(a_ - .032, b_, c_) for a_, b_, c_ in q]
            o = made('spoke', q, [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], (.035, .036, .04, .26, .85), smooth=False); bm_normals(o)


TREE = []


def onto(frame, uv, out):
    """Lays points drawn on a flat view on the bodywork, a little proud of it."""
    at, right, up = (Vector(q) for q in frame); go = up.cross(right).normalized(); v = []
    for a, b in uv:
        p = at + right * a + up * b; hit, n, _, _ = TREE[0].ray_cast(p, go); hit, n = (hit, n) if hit else TREE[0].find_nearest(p)[:2]; n = -n if n.dot(go) > 0 else n; v.append((hit + n * out)[:])
    return v


def shape(pts, n=40):
    """A smooth closed outline through the points."""
    p = np.array(pts, float); m = len(p); t = np.linspace(0, m, n, endpoint=False); i = t.astype(int); f = (t - i)[:, None]; a, b, c, d = (p[(i + k) % m] for k in (-1, 0, 1, 2)); return .5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f ** 2 + (3 * b - a - 3 * c + d) * f ** 3)


def patch(name, frame, outline, look, out=.004, kind='flat', rings=4):
    o = np.asarray(outline, float); c = o.mean(0); n = len(o); uv = [c] + [c + (q - c) * k / rings for k in range(1, rings + 1) for q in o]; v = onto(frame, uv, out)
    f = [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)] + [(1 + (k - 1) * n + i, 1 + k * n + i, 1 + k * n + (i + 1) % n, 1 + (k - 1) * n + (i + 1) % n) for k in range(1, rings) for i in range(n)]
    # The edge turns down to the body, so that it has a thickness.
    v += onto(frame, uv[-n:], -.004); f += [(1 + (rings - 1) * n + i, 1 + rings * n + i, 1 + rings * n + (i + 1) % n, 1 + (rings - 1) * n + (i + 1) % n) for i in range(n)]; q = made(name, v, f, look, kind=kind); face(q, frame); q.data.set_sharp_from_angle(angle=.6); return q


def face(o, frame):
    """Turns every face towards the way it is looked at from."""
    go = Vector(frame[2]).cross(Vector(frame[1])).normalized(); o.data.update()
    if sum(p.normal.dot(go) * p.area for p in o.data.polygons) > 0:
        o.data.flip_normals()


def band(name, frame, path, wide, look, out=.008, kind='flat', n=14):
    """A strip along a line, as wide as `wide` says at each of its points."""
    p = np.array(path, float); t = np.linspace(0, len(p) - 1, n); at = np.stack([np.interp(t, range(len(p)), p[:, k]) for k in (0, 1)], 1); d = np.gradient(at, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); w = np.interp(t, range(len(p)), wide if np.ndim(wide) else [wide] * len(p))[:, None] / 2; q = np.stack([-d[:, 1], d[:, 0]], 1)
    v = onto(frame, np.concatenate([at + q * w, at - q * w]), out); o = made(name, v, [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)], look, kind=kind); face(o, frame); return o


AHEAD = ((0, 3.2, 0), (-1, 0, 0), (0, 0, 1)); BEHIND = ((0, -3.4, 0), (1, 0, 0), (0, 0, 1)); ABOVE = ((0, 0, 2.2), (1, 0, 0), (0, 1, 0))


def beacon(side):
    """The two sides flash in turn."""
    return 'amber' if side > 0 else 'orange'


def beside(s):
    return ((s * 1.6, 0, 0), (0, s, 0), (0, 0, 1))


def car():
    from mathutils.bvhtree import BVHTree
    X, Y, Z = body(); shell, n, ny = grid('body', X, Y, Z, (*RED, .22, 0), closed=True); C2 = cabin(); top, _, _ = grid('cabin', *C2, (*RED, .22, 0)); cut = []
    v, f = [], []
    for o in (shell, top):
        f += [tuple(i + len(v) for i in p.vertices) for p in o.data.polygons]; v += [q.co[:] for q in o.data.vertices]
    SEAM['body'], SEAM['cabin'] = (Y[7:-7, 27], X[7:-7, 27]), (C2[1][:, 14], C2[0][:, 14])
    TREE[:] = [BVHTree.FromPolygons(v, f)]
    for y, r in ((AXLE, R + .036), (-AXLE, R + .036)):
        for s in (-1, 1):
            bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=.62, vertices=56, location=(s * .86, y, R + .012), rotation=(0, math.pi / 2, 0)); cut.append(bpy.context.object)
    for k in cut:
        m = shell.modifiers.new('a', 'BOOLEAN'); m.object, m.operation, m.solver = k, 'DIFFERENCE', 'EXACT'
    bpy.context.view_layer.objects.active = shell
    for m in list(shell.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)
    for k in cut:
        bpy.data.objects.remove(k)
    for y in (AXLE, -AXLE):
        def liner(s, y=y):
            a = np.linspace(-.22, math.pi + .22, 26); r = R + .034; v = [(s * x, y + r * math.cos(q), R + .012 + r * math.sin(q)) for q in a for x in (.60, .93)]; made('liner', v, [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) if s < 0 else (i * 2, i * 2 + 2, i * 2 + 3, i * 2 + 1) for i in range(25)], (*BLACK, .95, 0))
            made('back', [(s * .60, y, R)] + [(s * .60, y + r * math.cos(q), R + .012 + r * math.sin(q)) for q in a], [(0, i + 1, i + 2) if s > 0 else (0, i + 2, i + 1) for i in range(25)], (*BLACK, .95, 0))
        both(liner)
    k = (*CARBON, .35, 0); g = (*BLACK, .10, 0); m = (*BLACK, .6, 0); dark_ = (.004, .004, .005, .8, 0); bright = (*STEEL, .22, .95); w = (*WHITE, 0, 0)
    slab('floor', [(-2.0, .17), (1.95, .13), (1.95, .16), (-2.0, .20)], -.80, .80, (*BLACK, .9, 0), 0)
    front(k, g, m, dark_, bright, w); flanks(k, m, dark_, bright); rear(k, g, m, dark_, w); wing(k)
    # The signal lamps at the top of the windscreen, and what is on the roof.
    for s in (-1, 1):
        for i in range(3):
            x = s * (.245 + i * .100); y = .010 - .10 * abs(x) ** 2; brick('l', x, y, float(ROOF(y)) - .010, .088, .034, .016, w, .003, (-24, 0, 0), kind=beacon(s) if i else 'green')
    for x, y in ((-.16, -.62), (.0, -.55), (.16, -.62)):
        brick('mast', x, y, 1.300, .045, .10, .032, m, .01)
    ring('stalk', .010, .010, 0, 0, m, 8, shape=[(.013, -.03), (.011, .03), (.004, .05), (.002, .34), (.0005, .34)]).matrix_world = Matrix.Translation((.0, -.98, 1.235)) @ Matrix.Rotation(-math.radians(28), 4, 'X') @ Matrix.Rotation(-math.pi / 2, 4, 'Y')


GRILLE = [(0, .598), (.24, .594), (.40, .575), (.505, .510), (.560, .420), (.575, .345), (.52, .300), (.30, .285), (0, .280)]


def front(k, g, m, dark_, bright, w):
    # The grille: a broad mouth, wider at the bottom, full of upright bars.
    whole = [*GRILLE, *((-x, z) for x, z in GRILLE[-2:0:-1])]; q = np.array(whole); c = q.mean(0); o = np.repeat(np.array(shape(whole, 56)), 1, 0); patch('surround', AHEAD, c + (o - c) * 1.055, k, .004, rings=5); patch('mouth', AHEAD, o, dark_, .009, rings=5)
    x_ = o[:, 0]
    for i in range(-8, 9):
        x = i * .0635; z = [q_[1] for q_, r_ in zip(o, np.roll(o, -1, 0)) if (q_[0] - x) * (r_[0] - x) <= 0]
        if len(z) < 2:
            continue
        lo, hi = min(z) + .010, max(z) - .010; at = np.linspace(lo, hi, 7); mid, l, r = onto(AHEAD, [(x, a) for a in at], .040), onto(AHEAD, [(x - .017, a) for a in at], .008), onto(AHEAD, [(x + .017, a) for a in at], .008); b = made('bar', mid + l + r, [f for j in range(6) for f in ((j, j + 1, 8 + j, 7 + j), (j, 14 + j, 15 + j, j + 1))], (.055, .057, .062, .24, .8), smooth=False); face(b, AHEAD)
    y0 = onto(AHEAD, [(0, .335)], .045)[0][1]; brick('plate', 0, y0, .330, .46, .012, .100, (*BLACK, .35, 0), .003); letters('SAFETY CAR', .046, (0, y0 + .007, .330), 180); badge(y0 + .004, .455, bright)
    # Lower lip, the corner openings with their flicks, the splitter and its two stays.
    for s in (-1, 1):
        patch('corner', AHEAD, shape([(s * a, b) for a, b in ((-.60, .235), (-.655, .345), (-.72, .425), (-.80, .440), (-.845, .390), (-.80, .270), (-.70, .222))]), dark_, .004); band('edge', AHEAD, [(s * a, b) for a, b in ((-.60, .235), (-.655, .345), (-.72, .425), (-.80, .440), (-.845, .390))], .014, k, .012); band('vane', AHEAD, [(s * -.655, .315), (s * -.83, .335)], .020, k, .026)
        a, b = Vector((s * .29, y0 - .03, .30)), Vector((s * .33, 2.345, .108)); d = b - a; ring('stay', 0, 0, 0, 0, bright, 6, shape=[(.0005, 0), (.005, 0), (.005, d.length), (.0005, d.length)]).matrix_world = Matrix.Translation(a) @ d.to_track_quat('X', 'Z').to_matrix().to_4x4()
    band('lip', AHEAD, [(-.66, .205), (.66, .205)], .055, k, .006, n=22); plan('splitter', .070, .020, 0, k); plan('splitter', .100, .012, -.035, k)
    for s in (-1, 1):
        # Headlamps, seen from ahead, outside and above: a teardrop swept back over the wing.
        up = Vector((0, 0, 1)); go = Vector((-s * .52, -.74, -.42)).normalized(); r = go.cross(up).normalized() * 1; u = r.cross(go).normalized(); at = Vector((s * .735, 1.925, .655)) - go * .6; fr = (at, r, u); p = lambda q: [(s * a, b) for a, b in q]
        # In this view + is towards the wing on the right of the car, so mirrored for the left.
        lens = p([(-.215, -.075), (-.150, -.020), (-.02, .045), (.13, .098), (.255, .125), (.262, .098), (.200, .015), (.080, -.052), (-.08, -.090)]); patch('lens', fr, shape(lens, 44), g, .007)
        band('brow', fr, p([(-.180, -.055), (-.120, -.014), (-.005, .040), (.12, .083), (.225, .108)]), [.010, .016, .017, .015, .006], w, .012, kind='head', n=18); band('foot', fr, p([(-.180, -.055), (-.105, -.072), (-.02, -.066)]), [.010, .012, .004], w, .012, kind='head', n=8)
        for i in range(3):
            c = (-.055 + i * .070, -.030 + i * .027); patch('beam', fr, p([(c[0] + a, c[1] + b) for a, b in ((-.024, -.018), (.022, -.010), (.026, .018), (-.020, .008))]), w, .011, kind='head', rings=1)
        # The bonnet's two long outlets, and the slits over the wheel.
        v = p([(.170, 1.300), (.165, .800), (.215, .640), (.360, .560), (.470, .580), (.500, .700), (.420, 1.000), (.320, 1.420), (.250, 1.500), (.190, 1.450)]); patch('outlet', ABOVE, shape(v, 44), k, .010); patch('hole', ABOVE, shape([(s * a, b) for a, b in ((.200, .800), (.225, .665), (.355, .590), (.450, .605), (.465, .700), (.430, .800), (.32, .84))], 26), dark_, .013)
        for i in range(5):
            y = 1.60 - i * .070; band('slit', ABOVE, [(s * .660, y + .012), (s * .800, y - .020)], [.030, .022], dark_, .003, n=6); band('hood', ABOVE, [(s * .660, y + .032), (s * .800, y - .002)], [.014, .010], (*RED, .25, 0), .014, n=6)
    patch('scoop', ABOVE, shape([(-.115, .84), (-.10, .76), (.10, .76), (.115, .84), (0, .865)], 24), dark_, .004)


def badge(y, z, look):
    """Nobody's: a ring with a chevron through it."""
    ring('badge', 0, 0, 0, 0, look, 28, shape=[(.062, -.004), (.066, .004), (.072, .004), (.076, -.004)]).matrix_world = Matrix.Translation((0, y, z)) @ Matrix.Rotation(math.pi / 2, 4, 'Z')
    for q in (0, -.034):
        slab('mark', [(-.052, q - .012), (0, q + .034), (.052, q - .012), (.052, q + .006), (0, q + .052), (-.052, q + .006)], -.004, .004, look, 0).matrix_world = Matrix.Translation((0, y, z)) @ Matrix.Rotation(math.pi / 2, 4, 'Z')


def plan(name, reach, thick, drop, look):
    x = np.linspace(-.93, .93, 41); y = [onto(AHEAD, [(-q * .90, .21)], 0)[0][1] for q in x]; y = np.array(y); y = np.minimum(y + reach, 2.36 - .22 * np.abs(x / .93) ** 3.2 + (reach - .07)); pts = [*zip(x, y), (.94, 1.70), (-.94, 1.70)]; n = len(pts); z = .118 + drop; v = [(a, b, z) for a, b in pts] + [(a, b, z + thick) for a, b in pts]; o = made(name, v, [tuple(range(n)), tuple(range(n, 2 * n))[::-1]] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], look, smooth=False); bm_normals(o)


def flanks(k, m, dark_, bright):
    for s in (-1, 1):
        fr = beside(s); p = lambda q: [(s * a, b) for a, b in q]
        # Behind the front wheel: an outlet with two fins, and a black panel below it.
        patch('outlet', fr, shape(p([(.905, .690), (.905, .560), (.800, .565), (.690, .600), (.690, .640), (.800, .672)]), 26), dark_, .003); band('fin', fr, p([(.925, .652), (.60, .640)]), [.016, .006], bright, .016); band('fin', fr, p([(.915, .598), (.66, .604)]), [.014, .006], bright, .012)
        patch('panel', fr, p([(.930, .185), (.935, .40), (.860, .385), (.640, .235), (.600, .185)]), k, .005, rings=3)
        slab('sill', [(-.90, .10), (.96, .09), (.90, .130), (-.78, .155), (-.96, .30)], s * .86, s * .985, k, .006); brick('stalk', s * .84, .230, .925, .16, .045, .020, k, .005, (0, -s * 14, 0)); mirror(s); brick('handle', s * .912, -.66, .735, .012, .17, .018, m, .004)


def rear(k, g, m, dark_, w):
    for s in (-1, 1):
        # Lamps: slim, wide, running round the corner.
        patch('lens', BEHIND, shape([(s * a, b) for a, b in ((.36, .742), (.44, .772), (.66, .783), (.865, .790), (.895, .765), (.84, .728), (.62, .712), (.43, .712))], 40), (.05, .004, .005, .12, 0), .006); band('lamp', BEHIND, [(s * .43, .748), (s * .66, .758), (s * .86, .766)], [.010, .016, .012], w, .012, kind='tail', n=16); band('lamp', BEHIND, [(s * .50, .727), (s * .80, .737)], [.006, .008], w, .012, kind='tail', n=12)
        patch('slot', BEHIND, shape([(s * a, b) for a, b in ((.735, .560), (.800, .585), (.845, .540), (.835, .420), (.775, .350), (.755, .440))], 26), dark_, .004)
        for x in (.50, .615):
            o = ring('pipe', 0, 0, 0, 0, (.10, .10, .11, .22, .9), 24, shape=[(.044, 0), (.047, .10), (.040, .10), (.038, .02), (.0005, .02)]); o.matrix_world = Matrix.Translation((s * x, TAIL - .015, .325)) @ Matrix.Rotation(-math.pi / 2, 4, 'Z') @ Matrix.Diagonal((1, 1.12, .82, 1))
        y = onto(BEHIND, [(s * .33, .54)], .004)[0][1]; brick('l', s * .345, y, .540, .11, .014, .045, w, .004, kind=beacon(-s))
    y = onto(BEHIND, [(0, .54)], .010)[0][1]; brick('frame', 0, y + .004, .540, .555, .014, .128, (.75, .22, .01, .4, 0), .004); brick('plate', 0, y, .540, .535, .018, .108, (*BLACK, .3, 0), .003); letters('SAFETY CAR', .054, (0, y - .009, .540), 0, (.85, .36, .02)); letters('KRONOS', .072, (0, onto(BEHIND, [(0, .665)], .004)[0][1], .665))
    band('shelf', BEHIND, [(-.80, .455), (.80, .455)], .020, k, .020, n=26)
    slab('undertray', [(-1.80, .13), (-2.33, .285), (-2.34, .31), (-1.80, .16)], -.78, .78, k, .003); brick('valance', 0, TAIL - .055, .325, 1.46, .05, .16, m, .02)
    for i in range(6):
        slab('fin', [(-1.86, .10), (-2.34, .14), (-2.36, .31), (-1.86, .16)], -.405 + i * .162 - .005, -.405 + i * .162 + .005, k, 0)


def wing(k):
    """Black, as wide as the car, held by two legs, with a smaller flap over the middle."""
    x = np.linspace(-.90, .90, 31); c = curve([(-.20, .004), (-.12, .020), (0, .028), (.12, .020), (.185, .005)]); t = np.r_[np.linspace(-.20, .185, 12), np.linspace(.185, -.20, 12)[1:-1]]; up = np.r_[np.ones(12), -np.ones(10)]; v = []
    for q in x:
        drop = .055 * max(0, (abs(q) - .55) / .35) ** 2; v += [(q, -2.02 + a, 1.255 - drop - .26 * a + u * float(c(a)) / 2 - .35 * a * a) for a, u in zip(t, up)]
    n = len(t); o = made('aero', v, [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(30) for j in range(n)] + [tuple(range(n)), tuple(30 * n + j for j in range(n))[::-1]], k); bm_normals(o); o.data.set_sharp_from_angle(angle=.8)
    slab('flap', [(-2.29, 1.355), (-2.17, 1.318), (-2.165, 1.330), (-2.29, 1.372)], -.56, .56, k, .002)
    for s in (-1, 1):
        slab('hold', [(-2.26, 1.36), (-2.26, 1.27), (-2.12, 1.26), (-2.15, 1.34)], s * .56 - .005, s * .56 + .005, k, 0); slab('end', [(-2.28, 1.31), (-2.27, 1.17), (-2.10, 1.13), (-1.86, 1.12), (-1.79, 1.17), (-1.86, 1.25)], s * .895, s * .910, k, .004); slab('leg', [(-1.62, .93), (-1.98, .92), (-2.10, 1.03), (-2.11, 1.21), (-2.02, 1.245), (-1.93, 1.23), (-1.92, 1.14), (-1.80, 1.04)], s * .50 - .009, s * .50 + .009, k, .003)
    for i in range(8):
        q = (i - 3.5) * .185; brick('l', q, -2.236, 1.258, .165, .020, .048, (*WHITE, 0, 0), .003, (14, 0, 0), kind='green' if i in (3, 4) else beacon(q))


def letters(text, size, at, turn=0, look=WHITE):
    c = bpy.data.curves.new('t', 'FONT'); c.body, c.font, c.size, c.align_x, c.align_y, c.extrude, c.resolution_u = text, bpy.data.fonts.load(os.path.abspath(FONT)), size * 1.42, 'CENTER', 'CENTER', .004, 2; t = bpy.data.objects.new('t', c); bpy.context.collection.objects.link(t); bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(t.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(t); o = bpy.data.objects.new('letters', me); bpy.context.collection.objects.link(o); o['look'], o['kind'] = [*look, .4, 0], 'flat'; o.matrix_world = Matrix.Translation(at) @ Matrix.Rotation(math.radians(turn), 4, 'Z') @ Matrix.Rotation(math.pi / 2, 4, 'X'); PIECES.append(o)


def mirror(s):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=1, location=(0, 0, 0)); o = bpy.context.object; o.scale = (.105, .075, .058); bpy.ops.object.transform_apply(scale=True)
    for v in o.data.vertices:
        v.co.y = max(v.co.y, -.030)
    o.matrix_world = Matrix.Translation((s * .965, .205, .955)) @ Matrix.Rotation(-s * .12, 4, 'Z'); o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons)); o.data.set_sharp_from_angle(angle=.9); o['look'], o['kind'] = [*BLACK, .2, 0], 'flat'; PIECES.append(o)


# --- paint --------------------------------------------------------------

S = 2048


RIGHT, LEFT, PLAN = 592, 1182, 1614     # where each view's ground line, or middle, is in the picture


def picture():
    """The skin, unrolled: the right side, the left side, then the plan from above.

    The alpha says how smooth: glass and lacquer most of all, wrapped panels less."""
    im = Image.new('RGB', (S, S), tuple(int(255 * c ** (1 / 2.2)) for c in RED)); sh = Image.new('L', (S, S), 50); d, e = ImageDraw.Draw(im), ImageDraw.Draw(sh); f = lambda n: ImageFont.truetype(FONT, n)
    px = S / 4.7; top = lambda x, y: ((y + 2.35) * px, PLAN + x * px); black, white, line, glass = (16, 16, 18), (232, 233, 235), (52, 3, 4), (9, 10, 12)

    def poly(p, c, shine):
        d.polygon(p, c); e.polygon(p, shine)

    def words(t, at, size, turn, flip=False):
        w = int(d.textlength(t, f(size))) + 8; q = Image.new('L', (w, int(size * 1.2)), 0); ImageDraw.Draw(q).text((w / 2, size * .6), t, 255, f(size), anchor='mm'); q = (q.transpose(Image.FLIP_LEFT_RIGHT) if flip else q).rotate(turn, expand=True); im.paste(Image.new('RGB', q.size, white), (int(at[0] - q.width / 2), int(at[1] - q.height / 2)), q)
    for ground in (RIGHT, LEFT):
        # Black below a rising line, the canopy, the cut lines, the words.
        side = lambda y, z: ((y + 2.35) * px, ground - z * px); way = lambda c, w, *p: d.line([side(*q) for q in p], c, w, joint='curve')
        poly([side(-2.4, .05), side(2.4, .05), side(2.4, .175), side(1.0, .19), side(-.2, .20), side(-.95, .22), side(-2.4, .30)], black, 90)
        # A white flash on the haunch: four blades swept back from the door.
        for tip, root, back in (((-.30, .56), (-1.10, .90), (-1.60, .92)), ((-.42, .47), (-1.02, .74), (-1.72, .90)), ((-.46, .37), (-.98, .56), (-1.80, .84)), ((-.62, .28), (-.98, .40), (-1.86, .74))):
            a, b, c = (np.array(q) for q in (tip, root, back)); t = np.linspace(0, 1, 24)[:, None]; mid = (1 - t) ** 2 * a + 2 * t * (1 - t) * b + t * t * c; w = .052 * np.sin(np.pi * np.clip(t * .82, 0, 1)) ** .8; poly([side(y, z + q) for (y, z), q in zip(mid, w[:, 0])] + [side(y, z - q * .55) for (y, z), q in zip(mid[::-1], w[::-1, 0])], white, 60)
        poly([side(*p) for p in ((-1.42, .975), (-.7, .955), (0, .930), (.70, .905), (.70, 1.35), (-.86, 1.35), (-1.08, 1.215), (-1.28, 1.09))], glass, 8)
        way(black, 26, (-1.34, .992), (-1.06, 1.140), (-.78, 1.222), (-.45, 1.236), (-.18, 1.200), (.10, 1.085), (.36, .935)); way((30, 31, 34), 6, (-1.30, .985), (-1.02, 1.130), (-.75, 1.200), (-.45, 1.212), (-.20, 1.176), (.06, 1.070), (.32, .930)); way(black, 18, (-.82, .94), (-.78, 1.22))
        way(line, 5, (.36, .90), (.42, .70), (.38, .42), (.30, .20), (-.74, .20), (-.90, .40), (-.94, .70), (-.86, .93)); way(line, 4, (-1.78, .92), (-1.80, .60), (-1.98, .55)); words('SAFETY CAR', side(-.02, .725), 62, 0, ground == LEFT); words('KRONOS', side(-.10, .385), 104, 0, ground == LEFT); words('AXION', side(-1.98, .50), 30, 0, ground == LEFT)
    # Windscreen and roof are one dark piece; then the rear glass and the boot lid.
    poly([top(-.80, .70), top(.80, .70), top(.80, -.92), top(0, -.98), top(-.80, -.92)], black, 34); poly([top(-.80, .68), top(-.80, .36), top(-.52, .02), top(0, .06), top(.52, .02), top(.80, .36), top(.80, .68)], glass, 8)
    poly([top(-.42, -1.04), top(0, -1.08), top(.42, -1.04), top(.37, -1.78), top(-.37, -1.78)], glass, 8); poly([top(-.52, -1.84), top(.52, -1.84), top(.46, -2.35), top(-.46, -2.35)], black, 50)
    way = lambda c, w, *p: d.line([top(*q) for q in p], c, w, joint='curve')
    way(line, 5, (-.76, .52), (-.74, 1.70), (-.60, 2.02), (0, 2.08), (.60, 2.02), (.74, 1.70), (.76, .52)); way(line, 5, (-.72, -1.80), (.72, -1.80))
    for i in range(5):
        way((20, 21, 24), 5, (-.36 + .01 * i, -1.16 - i * .14), (.36 - .01 * i, -1.16 - i * .14))
    # On the bonnet to be read from ahead, across the windscreen's dark band, and on the roof from behind.
    words('KRONOS', top(0, 1.88), 88, 90); words('SAFETY CAR', top(0, 1.645), 56, 90); words('AXION', top(0, .10), 44, 90); words('SAFETY CAR', top(0, -.50), 78, 270); im.putalpha(ImageOps.invert(sh)); return im


SEAM = {}


def unroll(p, n, on, middle):
    """Which picture each corner takes, and where in it. The line between side and plan runs along the shoulder and the roof rail."""
    px = 1 / 4.7; y, x = SEAM[on]; inside = (middle[:, 1] > y[0]) & (middle[:, 1] < y[-1]); plan = np.where(inside, (np.abs(middle[:, 0]) < np.interp(middle[:, 1], y, x)) & (n[:, 2] > 0), n[:, 2] > .72)
    return np.stack([(p[:, 1] + 2.35) * px, np.where(plan, PLAN / S + p[:, 0] * px, np.where(middle[:, 0] > 0, RIGHT, LEFT) / S - p[:, 2] * px)], 1)


def main(out, look):
    bpy.ops.wm.read_factory_settings(use_empty=True); groups, meta = {}, dict(axle=AXLE, r=R, half=HALF - .150, groups=[]); blob = bytearray(); sets = []
    for part, make in (('car', car), ('wheel-front', lambda: wheel('wheel-front')), ('wheel-rear', lambda: wheel('wheel-rear'))):
        PIECES.clear(); make(); sets.append((part, list(PIECES)))
        for o in PIECES:
            for m in list(o.modifiers):
                bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.context.view_layer.update()
    if look:
        return show(out, sets)
    for part, pieces in sets:
        for kind in ('skin', 'flat', 'amber', 'orange', 'green', 'head', 'tail'):
            P, N, W, L = [], [], [], []
            for o in [o for o in pieces if o['kind'] == kind]:
                me = o.data; me.calc_loop_triangles(); w = o.matrix_world; vi = np.array([t.vertices[:] for t in me.loop_triangles]).ravel(); li = np.array([t.loops[:] for t in me.loop_triangles]).ravel(); p = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', p); nn = np.empty(len(me.loops) * 3); me.corner_normals.foreach_get('vector', nn)
                M = np.array(w); p = (p.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3])[vi]; q = nn.reshape(-1, 3)[li] @ np.linalg.inv(M[:3, :3]); q /= np.linalg.norm(q, axis=1, keepdims=True); P.append(p); N.append(q); c = o['look']
                if kind == 'skin':
                    fn = np.cross(p[1::3] - p[0::3], p[2::3] - p[0::3]); fn /= np.linalg.norm(fn, axis=1, keepdims=True).clip(1e-9); W.append(unroll(p, np.repeat(fn, 3, 0), o.name, np.repeat(p.reshape(-1, 3, 3).mean(1), 3, 0)))
                L.append(np.tile([*(np.sqrt(np.array(c[:3])) * 255), round(c[3] * 15) * 16 + round(c[4] * 15)], (len(p), 1)))
            if not P:
                continue
            P, N, L = np.concatenate(P), np.concatenate(N), np.concatenate(L); uv = np.concatenate(W) if kind == 'skin' else np.zeros((len(P), 2))
            # To the game's frame: x right, y up, nose to +z.
            P, N = np.stack([-P[:, 0], P[:, 2], P[:, 1]], 1), np.stack([-N[:, 0], N[:, 2], N[:, 1]], 1); lo, span = P.min(0), np.maximum(P.max(0) - P.min(0), 1e-4)
            cols = [((P - lo) / span * 65535).round().astype('<u2'), (N * 127).round().astype('i1'), (uv.clip(0, 1) * 65535).round().astype('<u2'), L.round().astype('u1')]; key = np.concatenate([c.astype('i4') for c in cols], 1); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)

            def put(a):
                blob.extend(b'\0' * (-len(blob) % 4)); at = len(blob); blob.extend(a.tobytes()); return [at, int(a.size)]
            z = np.zeros((len(first), 1)); meta['groups'].append(dict(part=part, kind=kind, lo=lo.tolist(), span=span.tolist(), position=put(np.c_[cols[0][first], z].astype('<u2').ravel()), normal=put(np.c_[cols[1][first], z].astype('i1').ravel()), uv=put(cols[2][first].ravel()), look=put(cols[3][first].ravel()), index=put(inv.ravel().astype('<u2')))); print(part, kind, len(first), 'points', len(inv) // 3, 'triangles')
    head = json.dumps(meta, separators=(',', ':')).encode(); head += b' ' * (-len(head) % 4); open(f'{out}/safety.bin', 'wb').write(gzip.compress(struct.pack('<I', len(head)) + head + bytes(blob), 9, mtime=0)); picture().save(f'{out}/safety.webp', quality=88, method=6)


def show(out, sets):
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = 12; s.cycles.use_denoising = True; s.render.resolution_x, s.render.resolution_y = 900, 420; s.view_settings.view_transform = 'AgX'; mats = {}; im = picture(); im.convert('RGB').save(out + '/skin.png'); ImageOps.invert(im.getchannel('A')).save(out + '/shine.png')

    def mat(k, c):
        if (k, c) in mats:
            return mats[k, c]
        m = bpy.data.materials.new('m'); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; mats[k, c] = m; b.inputs['Base Color'].default_value = (*c[:3], 1); b.inputs['Roughness'].default_value = max(.05, c[3]); b.inputs['Metallic'].default_value = c[4]
        if k == 'skin':
            for f, i, cs in (('skin.png', 'Base Color', 'sRGB'), ('shine.png', 'Roughness', 'Non-Color')):
                q = t.nodes.new('ShaderNodeTexImage'); q.image = bpy.data.images.load(f'{out}/{f}', check_existing=True); q.image.colorspace_settings.name = cs; t.links.new(q.outputs[0], b.inputs[i])
            b.inputs['Coat Weight'].default_value = .6
        elif k in ('amber', 'orange', 'green', 'head', 'tail'):
            b.inputs['Emission Color'].default_value = dict(amber=(1, .35, .01, 1), orange=(1, .35, .01, 1), green=(.05, 1, .2, 1), head=(.9, .95, 1, 1), tail=(1, .02, .02, 1))[k]; b.inputs['Emission Strength'].default_value = 6 if k != 'green' else .2
        return m
    for part, pieces in sets:
        for o in pieces:
            o.data.materials.clear(); o.data.materials.append(mat(o['kind'], tuple(round(x, 4) for x in o['look'])))
            if o['kind'] == 'skin':
                uv = o.data.uv_layers.new(name='uv'); uv.active_render = True
                for f in o.data.polygons:
                    k_ = len(f.vertices); q = unroll(np.array([o.data.vertices[v].co[:] for v in f.vertices]), np.tile(f.normal[:], (k_, 1)), o.name, np.tile(f.center[:], (k_, 1)))
                    for l, a in zip(f.loop_indices, q):
                        uv.data[l].uv = (a[0], 1 - a[1])
            if part != 'car':
                y = AXLE if part == 'wheel-front' else -AXLE; base = o.matrix_world.copy(); o.matrix_world = Matrix.Translation((HALF - .150, y, R)) @ base; q = o.copy(); bpy.context.collection.objects.link(q); q.matrix_world = Matrix.Translation((-(HALF - .150), y, R)) @ Matrix.Rotation(math.pi, 4, 'Z') @ base
    bpy.ops.mesh.primitive_plane_add(size=60); bpy.context.object.data.materials.append(mat('flat', (.09, .09, .095, .6, 0))); w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; t = w.node_tree; e = t.nodes.new('ShaderNodeTexEnvironment'); e.image = bpy.data.images.load(os.environ['SKY']); t.links.new(e.outputs[0], t.nodes['Background'].inputs[0]); t.nodes['Background'].inputs[1].default_value = .9
    for i, (at, to, lens) in enumerate((((3.3, 5.0, 1.45), (0, .45, .55), 48), ((3.2, -5.0, 1.8), (0, -.35, .6), 48), ((7.4, 0, 1.0), (0, 0, .62), 50), ((-1.2, 6.2, 2.9), (0, .5, .5), 48))):
        c = bpy.data.cameras.new('c'); c.lens = lens; o = bpy.data.objects.new('c', c); o.location = at; o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o); s.camera = o; s.render.filepath = f'{out}/safety-{i}.png'; bpy.ops.render.render(write_still=True)


main(sys.argv[1], len(sys.argv) > 2)
