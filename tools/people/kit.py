"""Race suit, gloves, boots and helmet, cut from whatever body they are given."""
from human import *

NAMES = [b['name'] for b in BASE.meta['bones']]


def share(w, *starts):
    return w[:, [i for i, n in enumerate(NAMES) if n.startswith(starts)]].sum(1)


def noise(p, f, seed=0):
    """Cheap smooth 3-D noise, -1..1."""
    out, r = np.zeros(len(p)), np.random.RandomState(seed)
    for k in range(6):
        d = r.normal(size=3); d /= np.linalg.norm(d)
        out += np.sin(p @ d * f * (1 + .35 * k) + r.uniform(0, 6.28))
    return out / 3.2


def cut(p, w, keep, levels, name):
    """The part of the body `keep` picks out, refined, with its bone weights."""
    f, _ = faces_of(BASE)
    f = [q for q in f if all(keep[i] for i in q)]
    used = np.unique(np.concatenate(f)); back = np.full(len(p), -1); back[used] = np.arange(len(used))
    me = bpy.data.meshes.new(name)
    me.from_pydata((p[used] * .1).tolist(), [], [back[q].tolist() for q in f])
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    big = np.argsort(-w[used], 1)[:, :4]
    for b in np.unique(big):
        g = ob.vertex_groups.new(name=NAMES[b])
        for i in np.nonzero((big == b).any(1) & (w[used][:, b] > .01))[0]:
            g.add([int(i)], float(w[used][i, b]), 'REPLACE')
    if levels:
        s = ob.modifiers.new('s', 'SUBSURF'); s.levels = s.render_levels = levels
        dep = bpy.context.evaluated_depsgraph_get()
        ob.data = bpy.data.meshes.new_from_object(ob.evaluated_get(dep), preserve_all_data_layers=True, depsgraph=dep)
        ob.modifiers.clear()
    return ob


def verts(ob):
    a = np.empty(len(ob.data.vertices) * 3); ob.data.vertices.foreach_get('co', a); return a.reshape(-1, 3)


def group(ob, *starts):
    idx = {g.index for g in ob.vertex_groups if g.name.startswith(starts)}
    return np.array([sum(e.weight for e in v.groups if e.group in idx) for v in ob.data.vertices])


def move(ob, p):
    ob.data.vertices.foreach_set('co', p.ravel()); ob.data.update()


def normals(ob):
    a = np.empty(len(ob.data.vertices) * 3)
    ob.data.vertex_normals.foreach_get('vector', a); return a.reshape(-1, 3)


def relax(ob, p, k, times):
    """Averages neighbours, so cloth spans what a body dips into."""
    e = np.empty(len(ob.data.edges) * 2, int); ob.data.edges.foreach_get('vertices', e); e = e.reshape(-1, 2)
    n = np.bincount(e.ravel(), minlength=len(p))[:, None].clip(1)
    for _ in range(times):
        s = np.zeros_like(p); np.add.at(s, e[:, 0], p[e[:, 1]]); np.add.at(s, e[:, 1], p[e[:, 0]])
        p = p + (s / n - p) * k[:, None]
    return p


def paint(ob, rgb):
    c = ob.data.color_attributes.new('kit', 'FLOAT_COLOR', 'POINT')
    c.data.foreach_set('color', np.c_[rgb, np.ones(len(rgb))].astype('f4').ravel())


def smooth(a, b, x):
    t = ((x - a) / (b - a)).clip(0, 1); return t * t * (3 - 2 * t)


TEAM, ACCENT, PALE, DARK = np.eye(4)[:, :3]          # dark is none of the three


def suit(p, w, rest, levels=2, folds=1., jacket=False, roomy=0.):
    """`p` the body as posed, `rest` the same body standing: paint and cut follow that."""
    J, R = joints(p), joints(rest)
    hand = share(w, 'wrist', 'finger', 'metacarpal'); foot = share(w, 'foot', 'toe'); head = share(w, 'head', 'jaw', 'neck03', 'oris', 'levator', 'risorius', 'tongue', 'special', 'temporalis', 'orbicularis', 'oculi', 'eye')
    top = R['neck01____head'][1] + .62
    keep = (hand < .55) & (foot < .5) & (head < .5) & (rest[:, 1] < top) & (np.arange(len(p)) < 13380)
    ob = cut(p, w, keep, levels, 'suit')
    q, r = verts(ob), verts(cut_rest := cut(rest, w, keep, levels, 'rest'))
    bpy.data.objects.remove(cut_rest)
    arm = group(ob, 'upperarm', 'lowerarm', 'wrist'); leg = group(ob, 'upperleg', 'lowerleg', 'foot')
    neck = smooth(R['neck01____head'][1] * .1 - .015, R['neck01____head'][1] * .1 + .02, r[:, 1]) * (np.abs(r[:, 0]) < .09)
    # Cloth hangs over the hollows of a body. A collar and cuffs hold their shape.
    q = relax(ob, q, .5 * (1 - neck), 190 if levels > 1 else 48)
    if jacket:
        q = hang(q, arm, neck)
    if roomy:
        # Overalls hang from the seat: nothing of what is under them there is to be seen.
        seat = R['upperleg01.L____head'][1] * .1
        q = relax(ob, q, .5 * np.exp(-((r[:, 1] - seat - .01) / .13) ** 2) * (np.abs(r[:, 0]) < .26) * min(1, roomy), 420 if levels > 1 else 105)
    move(ob, q); n = normals(ob)
    loose = .012 + .010 * np.clip(leg, 0, 1) + .006 * np.clip(arm, 0, 1)
    fold = np.zeros(len(q))
    for bone, end, reach, size in (('lowerarm01', 'head', .11, 1.), ('lowerleg01', 'head', .13, 1.1), ('upperleg01', 'head', .15, .8), ('upperarm01', 'head', .13, .7),
                                   ('foot', 'head', .13, 1.3), ('wrist', 'head', .08, .8), ('spine04', 'head', .12, .8)):
        for side in ('.L', '.R') if f'{bone}.L____{end}' in J else ('',):
            at, b = J[f'{bone}{side}____{end}'] * .1, next(x for x in BASE.meta['bones'] if x['name'] == bone + side)
            ax = J[b['tail']] - J[b['head']]; ax = ax / np.linalg.norm(ax)
            d = q - at; near = np.exp(-((d ** 2).sum(1)) / reach ** 2)
            wave = (d @ ax) / .021 + 1.5 * noise(q, 26, 3)
            fold += near * size * (np.abs(np.sin(wave)) ** .7 * 2 - 1.2)
    drape = noise(q * [1, .35, 1], 38, 7) * .5 + noise(q, 17, 9) * .5
    if roomy:
        low = smooth(J['foot.L____head'][1] * .1 + .02, J['lowerleg01.L____head'][1] * .1, q[:, 1]); shin = np.clip(leg, 0, 1)
        loose = loose + roomy * (.009 + .012 * shin * low + .007 * np.clip(arm, 0, 1) + .010 * np.exp(-((r[:, 1] - R['upperleg01.L____head'][1] * .1) / .13) ** 2) * (arm < .3))
        # Long slack creases: down the legs, round the sleeves, slanting across the back.
        crease = 1 - np.abs(noise(q * [1, .55, 1] + [0, 0, .3], 13, 21)) * 2.6
        drape = drape + roomy * 1.5 * np.clip(crease, -.8, 1)
    calm = (1 - neck)
    q = q + n * (loose * (1 - neck * .45) + (fold * .0034 + drape * .0026) * calm * folds)[:, None]
    move(ob, q)
    # --- paint, by where the cloth is on somebody standing still
    x, y, z = np.abs(r[:, 0]), r[:, 1], r[:, 2]
    sh, hip = R['upperarm01.L____head'] * .1, R['upperleg01.L____head'] * .1
    c = np.tile(TEAM, (len(q), 1)).astype(float)

    def on(m, col):
        c[m] = col
    n0 = np.sign(z - (R['spine02____head'][2] * .1 + .01))
    on((y > sh[1] - .02 - (x - .05) * .12) & (y > sh[1] - .06) & (neck < .5), ACCENT)          # yoke
    on((np.abs(y - (sh[1] - .035 + (x - .05) * -.12)) < .006) & (arm < .8), PALE)
    side = (arm < .4) & (x > .155 - .09 * smooth(hip[1] + .05, hip[1] + .3, y) + .09 * smooth(hip[1] + .2, sh[1], y)) & (y > hip[1] - .02) & (y < sh[1] - .12)
    on(side & (np.abs(z) < .075), ACCENT)
    a = arm > .5
    on(a & (z > -.01) & (z < .02 + .12 * smooth(.35, .43, x)) & (y > np.interp(x, [.17, .31, .43], [.52, .37, .28])), PALE)
    on((neck > .5), DARK)
    on(np.abs(y - (hip[1] + .118)) < .021, DARK)                                               # belt
    on((np.abs(y - (hip[1] + .118)) < .015) & (x < .028) & (n0 > 0), PALE)
    on((x < .0045) & (n0 > 0) & (y > hip[1] + .14) & (neck < .5), DARK)                        # zip
    on(group(ob, 'wrist', 'finger', 'metacarpal') > .3, DARK)
    on(group(ob, 'foot') > .35, DARK)
    paint(ob, c)
    return ob


def hang(q, arm, neck):
    """A zipped jacket falls straight from the chest and shoulder blades. It does not follow what is under it."""
    step, half = .01, .34
    xs, ys = np.arange(-half, half + step, step), np.arange(q[:, 1].min(), q[:, 1].max() + step, step)
    torso = (arm < .5) & (np.abs(q[:, 0]) < half); mid = np.median(q[torso, 2]); q = q.copy()
    for way in (1, -1):
        side = torso & ((q[:, 2] - mid) * way > 0)
        a, b = np.round((q[side, 0] + half) / step).astype(int), np.round((q[side, 1] - ys[0]) / step).astype(int)
        g = np.zeros((len(xs), len(ys))); np.maximum.at(g, (a, b), (q[side, 2] - mid) * way)
        top = g.copy()
        for k in range(1, 9):                                    # bridge from one side to the other
            fall = 1.6 * (k * step) ** 2 / .1
            top[k:] = np.maximum(top[k:], g[:-k] - fall); top[:-k] = np.maximum(top[:-k], g[k:] - fall)
        for j in range(len(ys) - 2, -1, -1):                     # and straight down
            top[:, j] = np.maximum(top[:, j], top[:, j + 1] - .0011)
        for _ in range(14):
            pad = np.pad(top, 1, mode='edge'); top = (pad[1:-1, 1:-1] * 2 + pad[2:, 1:-1] + pad[:-2, 1:-1] + pad[1:-1, 2:] + pad[1:-1, :-2]) / 6
        k = (1 - neck[side]) * smooth(.5, .15, arm[side]) * smooth(half, half - .16, np.abs(q[side, 0]))
        now = (q[side, 2] - mid) * way
        fx, fy = ((q[side, 0] + half) / step).clip(0, len(xs) - 1.001), ((q[side, 1] - ys[0]) / step).clip(0, len(ys) - 1.001)
        a, b = fx.astype(int), fy.astype(int); fx, fy = fx - a, fy - b
        sheet = (top[a, b] * (1 - fx) + top[a + 1, b] * fx) * (1 - fy) + (top[a, b + 1] * (1 - fx) + top[a + 1, b + 1] * fx) * fy
        q[side, 2] = mid + way * (now + np.maximum(sheet - now, 0) * k)
    return q


def gloves(p, w, levels=1):
    ob = cut(p, w, share(w, 'wrist', 'finger', 'metacarpal') > .35, levels, 'gloves')
    q = verts(ob); move(ob, relax(ob, q, np.full(len(q), .3), 3) + normals(ob) * .0035)
    paint(ob, np.tile(DARK, (len(q), 1))); return ob


def boots(p, w, levels=1):
    pack = Pack(entry('shoes', 'shoes02')['file'])
    f, _ = faces_of(pack); q, bw = fit(pack, p) * .1, weights(pack)
    me = bpy.data.meshes.new('boots'); me.from_pydata(q.tolist(), [], f)
    ob = bpy.data.objects.new('boots', me); bpy.context.scene.collection.objects.link(ob)
    for b in np.nonzero(bw.max(0) > .02)[0]:
        g = ob.vertex_groups.new(name=NAMES[b])
        for i in np.nonzero(bw[:, b] > .02)[0]:
            g.add([int(i)], float(bw[i, b]), 'REPLACE')
    low = q[:, 1].min()
    # A race boot is laced up over the ankle, so the sock is fattened into one.
    move(ob, q + normals(ob) * (.006 * smooth(low + .06, low + .1, q[:, 1]))[:, None])
    paint(ob, np.where((q[:, 1] < low + .018)[:, None], PALE, DARK)); return ob


def helmet(p, w, around=56, up=36):
    """A full-face lid, sized off the head it goes on."""
    me_pts, faces, col = [], [], []
    J = joints(p); h = p[(share(w, 'head') > .8) & (np.arange(len(p)) < 13380)] * .1
    skull = h[h[:, 1] > h[:, 1].max() - .16]
    mid = np.array([0, h[:, 1].max() - .100, (skull[:, 2].min() + skull[:, 2].max()) / 2])
    for j in range(up + 1):
        e = -math.pi / 2 * .80 + (math.pi / 2 * 1.80) * j / up
        for i in range(around):
            a = 2 * math.pi * i / around - math.pi        # 0 is straight ahead
            ce, se, front = math.cos(e), math.sin(e), max(0, math.cos(a))
            r = np.array([.129 * math.sin(a) * ce, .143 * se if se > 0 else .152 * se, (.158 if front else .148) * math.cos(a) * ce])
            if se < 0:                                   # chin bar forward, neck drawn in
                r[2] += .030 * front ** 1.5 * min(1, -se * 2.2); r[[0, 2]] *= 1 - .16 * max(0, -se - .45) / .4
            if se > .25: r[2] -= .010 * (se - .25)       # brow falls back
            opening = abs(a) < 1.28 and -.20 - .06 * front < e < .40 - .10 * (1 - front)
            edge = abs(a) < 1.36 and -.27 - .06 * front < e < .47 - .10 * (1 - front)
            if opening: r *= .985
            elif edge: r *= 1.008
            me_pts.append(mid + r)
            spine = abs(math.sin(a) * ce) < .30 and se > .3
            col.append((0, 0, 0) if edge else ACCENT if spine or (-.45 < e < -.30 and abs(a) > .5) else TEAM)
    for j in range(up):
        for i in range(around):
            a, b = j * around + i, j * around + (i + 1) % around; faces.append((a, b, b + around, a + around))
    me = bpy.data.meshes.new('helmet'); me.from_pydata([tuple(x) for x in me_pts], [], faces)
    ob = bpy.data.objects.new('helmet', me); bpy.context.scene.collection.objects.link(ob)
    ob.vertex_groups.new(name='head').add(list(range(len(me_pts))), 1., 'REPLACE')
    paint(ob, np.array(col, float)); return ob


def bare(p, w):
    """Head and hands with nothing on them."""
    keep = share(w, 'spine', 'clavicle', 'shoulder', 'upper', 'lower', 'foot', 'toe', 'pelvis', 'root', 'breast') < .6
    ob = cut(p, w, keep & (np.arange(len(p)) < 13380), 0, 'bare')
    paint(ob, np.ones((len(ob.data.vertices), 3))); return ob


def cap(p, w):
    """A peaked team cap with a headset over it. Returns [cap, headset]."""
    J = joints(p); eye = (J['eye.L____head'] + J['eye.R____head']) * .05
    q = p[:13380] * .1; sel = q[:, 1] > eye[1] - .02
    lo, hi = q[sel].min(0), q[sel].max(0); mid = np.array([0, eye[1] + .028, (lo[2] + hi[2]) / 2 - .004])
    half = np.array([min((hi[0] - lo[0]) / 2 + .004, .084), hi[1] - mid[1] + .012, (hi[2] - lo[2]) / 2 + .004])
    n, m = 40, 10
    ring = [(mid + half * [math.sin(t) * math.cos(u), math.sin(u), math.cos(t) * math.cos(u)]).tolist() for u in np.linspace(-.10, math.pi / 2 - .02, m) for t in np.linspace(0, 2 * math.pi, n, endpoint=False)]
    f = [[a * n + b, a * n + (b + 1) % n, (a + 1) * n + (b + 1) % n, (a + 1) * n + b] for a in range(m - 1) for b in range(n)] + [list(range((m - 1) * n, m * n))]
    k = len(ring); wide = 13
    for thick in (0, -.004):                                 # the peak, both faces
        for r in np.linspace(0, 1, 5):
            for t in np.linspace(-1, 1, wide):
                a = t * 1.05
                ring.append([mid[0] + half[0] * math.sin(a) * (1 + .06 * r), mid[1] - .008 + thick - .020 * r - .016 * (t * t) * (.4 + r), mid[2] + half[2] * math.cos(a) + r * .068 * math.cos(t * 1.45) ** .6])
    side = 5 * wide
    for s_ in (0, 1):
        for a in range(4):
            for b in range(wide - 1):
                c = k + s_ * side + a * wide + b; q4 = [c, c + wide, c + wide + 1, c + 1]; f.append(q4 if s_ else q4[::-1])
    for b in range(wide - 1):
        c = k + 4 * wide + b; f.append([c, c + 1, c + side + 1, c + side])
    out = []

    def make(name, v, faces, col):
        me = bpy.data.meshes.new(name); me.from_pydata(v, [], faces); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
        o.vertex_groups.new(name='head').add(list(range(len(v))), 1, 'REPLACE'); paint(o, col); out.append(o)
    make('cap', ring, f, np.array([ACCENT if i >= k else TEAM for i in range(len(ring))]))
    v, f = [], []
    for sx in (-1, 1):                                       # the cups
        base = len(v)
        for x, r in ((.0, .036), (.022, .037), (.030, .028), (.031, .001)):
            for t in np.linspace(0, 2 * math.pi, 14, endpoint=False):
                v.append([sx * (half[0] - .008 + x), mid[1] - .040 + r * math.sin(t), mid[2] - .004 + r * .85 * math.cos(t)])
        for a in range(3):
            for b in range(14):
                q4 = [base + a * 14 + b, base + a * 14 + (b + 1) % 14, base + (a + 1) * 14 + (b + 1) % 14, base + (a + 1) * 14 + b]; f.append(q4 if sx < 0 else q4[::-1])
    base = len(v)
    for t in np.linspace(-.25, math.pi + .25, 20):           # and the band
        for dr, dz in ((0, -.011), (.007, -.011), (.007, .011), (0, .011)):
            v.append([(half[0] + .006 + dr) * math.cos(t), mid[1] + (half[1] + .006 + dr) * math.sin(t), mid[2] - .004 + dz])
    f += [[base + a * 4 + b, base + a * 4 + (b + 1) % 4, base + a * 4 + 4 + (b + 1) % 4, base + a * 4 + 4 + b] for a in range(19) for b in range(4)]
    base = len(v)
    for r, sz in ((0, .004), (1, .006)):                     # the microphone
        at = np.array([-half[0] * (1 - .55 * r), mid[1] - .055 - .035 * r, mid[2] + .01 + r * (half[2] + .012)])
        v += [(at + d).tolist() for d in np.array([[0, sz, 0], [sz, 0, 0], [0, -sz, 0], [-sz, 0, 0]])]
    f += [[base + b, base + (b + 1) % 4, base + 4 + (b + 1) % 4, base + 4 + b] for b in range(4)] + [[base + 4, base + 5, base + 6, base + 7]]
    make('headset', v, f, np.array([DARK] * len(v)))
    return out


def upright(ob):
    """Data frame to Blender's."""
    q = verts(ob); move(ob, np.stack([q[:, 0], -q[:, 2], q[:, 1]], 1)); ob.data.shade_smooth(); return ob
