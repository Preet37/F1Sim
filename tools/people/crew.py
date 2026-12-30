"""Packs a person for the game: <who>.bin, <who>-kit.webp and <who>-folds.webp.

    PEOPLE_DATA=.../ara3d-data/assets python crew.py <crew|staff> <out folder>

`crew` is the mechanic who does the stop, in a helmet. `staff` is everybody else:
bare hands and face, a team cap and a headset.

The figure is drawn in the pose it was built in; the game bends it. `staff` bends
at the ten parts `CrewFigure.ts` poses. `crew` has hands and feet and a waist of
its own as well, and a second shape for every finger: shut round a handle.
"""
import sys
from kit import *

WHO, OUT = sys.argv[-2], sys.argv[-1].rstrip('/') + '/'
FONT = os.environ.get('KIT_FONT', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf')
STAFF = WHO == 'staff'
SLOTS = [('upperleg',), ('lowerleg', 'foot', 'toe'), None, ('head', 'jaw', 'neck'), ('upperarm',), ('lowerarm', 'wrist', 'finger', 'metacarpal')]
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
S.render.engine = 'CYCLES'; S.cycles.samples = 4

spec = dict(sex='male', race={'caucasian': .7, 'african': .3}, muscle=.36, ideal=.3, weight=.5)
v, w = body(spec), weights()


def shrink(o, tris):
    n = sum(len(q.vertices) - 2 for q in o.data.polygons)
    if tris < n:
        d = o.modifiers.new('d', 'DECIMATE'); d.ratio = tris / n; d.use_symmetry = True
        bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='d')


def join(obs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.join(); return bpy.context.object



def fingers(p, w, bend, thumb, together=.6):
    """Where every point of the body goes when the fingers curl: degrees at the three joints."""
    J, M = joints(p), {n: np.eye(4) for n in NAMES}
    for s, x in (('L', 1), ('R', -1)):
        at = lambda b: J[f'{b}.{s}____head']
        back = np.cross(at('finger2-1') - at('wrist'), at('finger5-1') - at('wrist')) * x
        back /= np.linalg.norm(back)
        mid = at('finger3-2') - at('finger3-1'); mid /= np.linalg.norm(mid)
        for f in range(1, 6):
            m = np.eye(4)
            for k in (1, 2, 3):
                b = f'finger{f}-{k}.{s}'; h = J[b + '____head']; d = J[b + '____tail'] - h if b + '____tail' in J else mid
                d = d / np.linalg.norm(d); r = Matrix()
                if f > 1:
                    if k == 1:                          # side by side first
                        flat = d - back * (d @ back); flat /= np.linalg.norm(flat); r = Matrix.Rotation(-math.asin(float(np.cross(mid, flat) @ back)) * together, 4, Vector(back))
                        d = np.array((r @ Vector((*d, 0))).to_3d())
                    r = Matrix.Rotation(math.radians(bend[k - 1]), 4, Vector(np.cross(d, -back))) @ r
                else:                                   # the thumb comes across the palm
                    if k == 1:
                        r = Matrix.Rotation(math.radians(thumb[0]) * x, 4, Vector(mid)) @ Matrix.Rotation(math.radians(thumb[3]) * x, 4, Vector(back))
                    else:
                        r = Matrix.Rotation(math.radians(thumb[k - 1]) * x, 4, Vector(back))
                m = m @ np.array(Matrix.Translation(Vector(h)) @ r @ Matrix.Translation(-Vector(h))); M[b] = m
    return np.array([M[n] for n in NAMES])


def lid(p, w, around=88, up=60):
    """A mechanic's helmet: a round shell, a chin bar, a visor that stands proud of it."""
    J = joints(p); h = p[(share(w, 'head') > .8) & (np.arange(len(p)) < 13380)] * .1
    skull = h[h[:, 1] > h[:, 1].max() - .16]
    mid = np.array([0, h[:, 1].max() - .102, (skull[:, 2].min() + skull[:, 2].max()) / 2])
    pts, col = [], []; soft = lambda a, b, x: smooth(a, b, np.float64(x))
    for j in range(up + 1):
        e = -math.pi / 2 * .84 + (math.pi / 2 * 1.84) * j / up
        for i in range(around):
            a = 2 * math.pi * i / around - math.pi
            ce, se, ahead = math.cos(e), math.sin(e), max(0, math.cos(a))
            wide = abs(math.sin(a)) ** 3
            r = np.array([.118 * math.sin(a) * ce, .130 * se if se > 0 else .150 * se, (.143 if ahead else .141) * math.cos(a) * ce])
            low = soft(.05, .75, -se)
            r[0] *= 1 + .05 * wide * math.exp(-((e + .28) / .30) ** 2) - .10 * low            # cheeks, then in at the neck
            r[2] += .034 * ahead ** 2 * low - .020 * (1 - ahead) * low
            r[2] -= .012 * soft(.35, .95, se) * ahead                                        # the brow falls back
            r[2] -= .010 * math.exp(-((e - .55) / .25) ** 2) * (1 if math.cos(a) < 0 else 0) * abs(math.cos(a))
            up_, down = .47 - .15 * (1 - ahead) ** 2, -.27 + .10 * (1 - ahead) ** 2
            visor = soft(1.55, 1.49, abs(a)) * soft(down - .035, down + .035, e) * soft(up_ + .035, up_ - .035, e)
            r *= 1 + .030 * visor
            crest = soft(.030, .016, abs(r[0])) * soft(.45, .75, e) * .006                 # a rib over the top
            r *= 1 + crest / max(.05, np.linalg.norm(r))
            pts.append(mid + r); col.append((0, 0, 0) if visor > .5 else TEAM)
    f = [(j * around + i, j * around + (i + 1) % around, (j + 1) * around + (i + 1) % around, (j + 1) * around + i) for j in range(up) for i in range(around)]
    n = len(pts)
    # Where the neck goes in: a dark roll of padding, not an open bowl.
    for k, (q, drop) in enumerate(((.90, -.006), (.72, .004), (.55, .030))):
        for i in range(around):
            b = pts[i]; pts.append(np.array([mid[0] + (b[0] - mid[0]) * q, b[1] + drop, mid[2] + (b[2] - mid[2]) * q])); col.append((0, 0, 0))
    for k in range(3):
        a0, b0 = (0 if k == 0 else n + (k - 1) * around), n + k * around
        f += [(a0 + (i + 1) % around, a0 + i, b0 + i, b0 + (i + 1) % around) for i in range(around)]
    me = bpy.data.meshes.new('lid'); me.from_pydata([tuple(x) for x in pts], [], f)
    ob = bpy.data.objects.new('lid', me); bpy.context.scene.collection.objects.link(ob)
    ob.vertex_groups.new(name='head').add(list(range(len(pts))), 1., 'REPLACE')
    paint(ob, np.array(col, float)); return ob, mid


def pads(ob):
    """Knee pads under the cloth, and the pocket of the radio on the hip."""
    R = joints(v); q, n = verts(ob), normals(ob); d = np.zeros(len(q))
    for s, x in (('L', 1), ('R', -1)):
        k = R[f'lowerleg01.{s}____head'] * .1
        u = np.stack([(q[:, 0] - k[0]) / .062, (q[:, 1] - k[1] + .01) / .098], 1); r = (np.abs(u) ** 3).sum(1) ** (1 / 3)
        d += .010 * smooth(1.06, .92, r) * (n[:, 2] > .15)
    h = R['upperleg01.L____head'] * .1
    r = np.maximum(np.abs(q[:, 1] - h[1] - .165) / .058, np.abs(q[:, 2] + .035) / .036)
    d += .020 * smooth(1.05, .95, r) * (q[:, 0] < -.05) * (np.abs(q[:, 0]) < .24)
    move(ob, q + n * d[:, None])


def parts(fine):
    ps = [suit(v, w, v, 2 if fine else 1, roomy=0. if STAFF else 1.), boots(v, w)]
    if STAFF:
        ps += [*cap(v, w), *([] if fine else [bare(v, w)])]
    else:
        if fine:
            pads(ps[0])
        ps += [gloves(v, w, 2 if fine else 1), lid(v, w)[0] if fine else lid(v, w, 48, 32)[0]]
    return [upright(o) for o in ps]


def lit(name, build):
    """A material that is only its colour."""
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree; e = n.nodes.new('ShaderNodeEmission')
    n.links.new(e.outputs[0], n.nodes['Material Output'].inputs[0]); n.links.new(build(n), e.inputs[0]); return m


def attribute(n):
    a = n.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'kit'; return a.outputs[0]


def picture(file):
    def build(n):
        t = n.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(DATA + 'textures/' + file)
        t.image.colorspace_settings.name = 'Non-Color'; return t.outputs[0]
    return build


fine = parts(True)
painted = lit('kit', attribute)
for o in fine:
    o.data.materials.append(painted)
if STAFF:
    # The real skin and eyes, for the light head and hands to be painted from.
    keep = share(w, 'spine', 'clavicle', 'shoulder', 'upper', 'lower', 'foot', 'toe', 'pelvis', 'root', 'breast') < .6
    f, t = faces_of(BASE); pick = [i for i, q in enumerate(f) if all(keep[k] and k < 13380 for k in q)]
    fine.append(mesh('skin', v, [f[i] for i in pick], BASE.uvs, [t[i] for i in pick], lit('skin', picture('skin_young_caucasian_male.jpg'))))
    k = Pack('proxies/eyes_high-poly.pack'); f, t = faces_of(k)
    fine.append(mesh('eyes', fit(k, v), f, k.uvs, t, lit('eyes', picture('eyes_brown.png'))))
    dep = bpy.context.evaluated_depsgraph_get()
    for o in fine[-2:]:
        o.data = bpy.data.meshes.new_from_object(o.evaluated_get(dep), depsgraph=dep); o.modifiers.clear()
else:
    for k, o in enumerate(fine):                                 # which piece it is: suit, boots, gloves, lid
        c = o.data.color_attributes.new('part', 'FLOAT_COLOR', 'POINT')
        c.data.foreach_set('color', np.tile([(k + .5) / 4, 0, 0, 1], (len(o.data.vertices), 1)).astype('f4').ravel())
high = join(fine)
low = {}
ps = parts(False)
for o, k in zip(ps, (3016, 312, 312, 260, 1300) if STAFF else (4600, 560, 2000, 1500)):
    shrink(o, k)
low['near'] = join(ps)

# Paint and folds, off the fine figure onto the light one.
near = low['near']
bpy.ops.object.select_all(action='DESELECT'); near.select_set(True); bpy.context.view_layer.objects.active = near
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(70), island_margin=.006, correct_aspect=True, scale_to_bounds=False)
bpy.ops.object.mode_set(mode='OBJECT')
far = low['far'] = near.copy(); far.data = near.data.copy(); bpy.context.scene.collection.objects.link(far); shrink(far, 1700 if STAFF else 2300); far.hide_render = True

lm = bpy.data.materials.new('low'); lm.use_nodes = True; near.data.materials.append(lm)
hold = lm.node_tree.nodes.new('ShaderNodeTexImage'); lm.node_tree.nodes.active = hold
bpy.ops.object.select_all(action='DESELECT'); high.select_set(True); near.select_set(True); bpy.context.view_layer.objects.active = near
S.render.bake.use_selected_to_active = True; S.render.bake.cage_extrusion = .012 if STAFF else .03; S.render.bake.max_ray_distance = .03 if STAFF else .07; S.render.bake.margin = 6
import PIL.Image as I, PIL.ImageDraw as D, PIL.ImageFont as F


def baked(kind, size, name='x', samples=4):
    im = bpy.data.images.new(name, size, size, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; hold.image = im
    S.cycles.samples = samples; bpy.ops.object.bake(type=kind)
    return np.array(im.pixels[:], 'f4').reshape(size, size, 4)[::-1]


def halve(a):
    return (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4


def word(text, x, y, high, slant=.18):
    """Letters on a flat plane, `high` metres tall, centred on nought."""
    f = F.truetype(FONT, 200); l, t, r, b = f.getbbox(text); im = I.new('L', (r - l + 20, b - t + 20)); D.Draw(im).text((10 - l, 10 - t), text, 255, font=f); a = np.array(im, 'f4') / 255
    k = (b - t) / high; u, q = ((x + y * slant) * k + a.shape[1] / 2).round().astype(int), (a.shape[0] / 2 - y * k).round().astype(int)
    on = (u >= 0) & (u < a.shape[1]) & (q >= 0) & (q < a.shape[0]); out = np.zeros(x.shape, 'f4'); out[on] = a[q[on], u[on]]; return out


def dress(place, part):
    """The kit, one point of it at a time: red the team, green the accent, blue the pale trim. Alpha is how it shines."""
    R = joints(v); at = lambda b: R[b] * .1
    x, y, z = place[..., 0], place[..., 2], -place[..., 1]; ax = np.abs(x); c = np.zeros((*x.shape, 3), 'f4'); shine = np.zeros(x.shape, 'f4')
    sh, hip, knee, foot, el, wr = (at(b + '.L____head') for b in ('upperarm01', 'upperleg01', 'lowerleg01', 'foot', 'lowerarm01', 'wrist'))
    front = z > at('spine02____head')[2] + .01
    def put(m, col, k=1.):
        m = np.clip(m, 0, 1)[..., None] * k; c[:] = c * (1 - m) + np.asarray(col, 'f4') * m
    edge = lambda d, soft=.0008: smooth(-soft, soft, d)               # inside where d is above nothing
    line = lambda d, half: edge(half - np.abs(d))
    suit_, boot, glove, shell = (part == k for k in range(4))
    # The trousers end in one line round the leg, whichever of the two is on the outside there.
    low = y - place[..., 2][boot].min() if boot.any() else y; hem = low - .150 - .010 * (z - foot[2]) / .05
    trouser = (suit_ | boot) & (y < knee[1]); suit_, boot = (suit_ & ~trouser) | (trouser & (hem > 0)), (boot & ~trouser) | (trouser & (hem <= 0))
    # --- the suit
    put(suit_, TEAM)
    arm_dir = (wr - sh) / np.linalg.norm(wr - sh); rel = np.stack([ax - sh[0], y - sh[1], z - sh[2]], -1); along = rel @ arm_dir; off = rel - along[..., None] * arm_dir; armlen = np.linalg.norm(wr - sh)
    arm = (ax > sh[0] - .01) & (y > hip[1] + .02) & (along > -.02) & (np.linalg.norm(off, axis=-1) < .12)
    upper = np.cross(arm_dir, [0, 0, 1.]); upper = upper * np.sign(upper[1]); lift = off @ upper
    leg = y < hip[1] - .02; body_ = ~arm & ~leg
    yoke = y - (sh[1] - .062 - (ax - .05) * .10 + .055 * smooth(.09, .0, ax) * np.where(front, -1, 1))
    put(suit_ & ~leg & (along < .13), ACCENT, edge(yoke)[..., None] * 1.); put(suit_ & ~leg & (along < .13), PALE, line(yoke + .006, .0035)[..., None])
    # Down the side of the trunk and the leg, in one sweep.
    legmid = np.interp(y, [foot[1], knee[1], hip[1], sh[1]], [foot[0], knee[0], hip[0] + .02, sh[0]])
    centre = np.interp(y, [foot[1], knee[1], hip[1], sh[1]], [foot[2], knee[2], hip[2], sh[2]])
    out = np.where(leg, ax - legmid, ax - .085); half = np.interp(y, [foot[1], knee[1], hip[1], hip[1] + .25, sh[1] - .1], [.022, .030, .040, .058, .085])
    d = half - np.abs(z - centre + .01); side = (out > .02) & (y < sh[1] - .10) & ~arm
    put(suit_ & side, ACCENT, edge(d)[..., None]); put(suit_ & side, PALE, line(d - .004, .0028)[..., None])
    # Sleeves: a band round the arm, a stripe along the top of it, the maker's name.
    a = suit_ & arm
    put(a, ACCENT, edge(along - armlen * .70)[..., None]); put(a, PALE, line(along - armlen * .69, .004)[..., None]); put(a & (lift > 0) & (along > .05) & (along < armlen * .66), PALE, line(z - sh[2] - .004 - .10 * (along - .1), .0045)[..., None])
    put(a & front & (np.abs(along - .17) < .07), PALE, word('KRONOS', np.sign(x) * (along - .17), lift - .012, .022)[..., None])
    # Belt, zip, pockets, the seams.
    belt = y - hip[1] - .118; put(suit_ & body_, (0, 0, 0), line(belt, .021)[..., None]); put(suit_ & body_ & front, PALE, (line(belt, .013) * line(ax, .024))[..., None]); put(suit_ & body_ & front, (0, 0, 0), (line(belt, .008) * line(ax, .017))[..., None])
    put(suit_ & body_ & front & (belt > .022), (0, 0, 0), line(ax, .0032)[..., None])
    for px, py, pw, ph in ((.085, hip[1] + .035, .050, .0), (.075, sh[1] - .150, .042, .0)):
        put(suit_ & front & ~arm, np.array(TEAM) * .35, (line(y - py - (ax - px) * .25, .0018) * line(ax - px, pw))[..., None])
    put(suit_ & leg, np.array(TEAM) * .45, line(z - centre, .0016)[..., None] * (out < 0)[..., None])
    put(suit_ & ~front & body_, np.array(TEAM) * .45, line(x, .0014)[..., None] * (belt > .03)[..., None])
    # Names on the chest and across the back.
    put(suit_ & body_ & front, PALE, word('NORDVEK', x, y - sh[1] + .108, .027)[..., None])
    put(suit_ & body_ & front & (x > 0), PALE, word('SPECTRA', x - .072, y - hip[1] - .195, .014)[..., None])
    put(suit_ & body_ & ~front, PALE, word('NORDVEK', -x, y - sh[1] + .140, .028)[..., None]); put(suit_ & body_ & ~front, PALE, word('TITAN', -x, y - sh[1] + .200, .022)[..., None])
    # Knee pads.
    k = np.maximum(np.abs(ax - knee[0]) / .058, np.abs(y - knee[1] + .01) / .094); r = (np.abs((ax - knee[0]) / .060) ** 3 + np.abs((y - knee[1] + .01) / .096) ** 3) ** (1 / 3)
    kn = suit_ & leg & (z > knee[2] + .012); put(kn, (0, 0, 0), smooth(1.02, .99, r)[..., None]); put(kn, PALE, line(r - 1.03, .025)[..., None] * .9); put(kn & (np.abs(((y - knee[1]) % .030) - .015) < .0014), ACCENT, smooth(.94, .90, r)[..., None] * .8)
    put(suit_, (0, 0, 0), smooth(armlen * .955, armlen * .965, along)[..., None] * arm[..., None]); neck = at('neck01____head')
    put(suit_ & (np.hypot(ax, z - neck[2]) < .085), (0, 0, 0), smooth(neck[1] - .006, neck[1] - .002, y)[..., None])
    shine[kn & (r < 1)] = .22
    # --- boots
    put(boot, (0, 0, 0)); put(suit_ & (y < knee[1]), (0, 0, 0), line(hem - .004, .0035)[..., None] * .8); put(boot, PALE, (line(low - .016, .0045))[..., None]); put(boot, TEAM, (line(low - .075 - (z - foot[2]) * .30, .010) * (low > .03))[..., None]); shine[boot] = .42
    # --- gloves: dark palms, the team's colour over the knuckles, a pale strap
    index, little = at('finger2-1.L____head'), at('finger5-1.L____head'); rel = np.stack([ax, y, z], -1) - wr; fwd = (index + little) / 2 - wr; reach = np.linalg.norm(fwd); fwd = fwd / reach
    back = np.cross(index - wr, little - wr); back /= np.linalg.norm(back); fa, fb = rel @ fwd, rel @ back; across = rel @ np.cross(fwd, back)
    put(glove, (0, 0, 0)); outer = glove & (fb > .004); put(outer, TEAM, (edge(fa - reach * .30) * edge(reach * 1.02 - fa))[..., None]); put(outer, (0, 0, 0), (line(fa - reach * .62, .002) + line(across, .0016))[..., None]); put(outer & (fa > reach * 1.1), TEAM, (line((fa - reach * 1.35) , .010))[..., None] * .9); put(glove, PALE, line(fa - .012, .0055)[..., None]); shine[glove] = .16
    # --- the helmet
    _, mid = lid(v, w, 8, 4); q = np.stack([x, y, z], -1) - mid; el_ = np.arctan2(q[..., 1], np.hypot(q[..., 0], q[..., 2])); az = np.arctan2(np.abs(q[..., 0]), q[..., 2]); ahead = np.clip(np.cos(az), 0, 1)
    top, bottom = .47 - .15 * (1 - ahead) ** 2, -.27 + .10 * (1 - ahead) ** 2; vis = np.minimum(np.minimum(top - el_, el_ - bottom), (1.53 - az) * .8)
    # The team's own colour, a pale band over the crown, dark round the back of the neck and up behind the visor.
    put(shell, TEAM); crown = edge(el_ - .5) + (az > 1.6) * edge(el_ + .1); band = .030 + .012 * np.clip(q[..., 2] / .14, -1, 1)
    sweep = el_ - (.40 - .62 * (az - 1.45)); behind = edge(az - 1.40, .01)
    put(shell, ACCENT, (behind * smooth(.004, -.004, sweep))[..., None]); put(shell, PALE, (behind * line(sweep, .030))[..., None]); put(shell, ACCENT, (behind * line(sweep - .075, .018))[..., None])
    put(shell, ACCENT, (edge(band + .010 - ax) * np.clip(crown, 0, 1))[..., None]); put(shell, PALE, (edge(band - ax) * np.clip(crown, 0, 1))[..., None])
    put(shell, ACCENT, (edge(-.40 - el_, .01))[..., None])
    # Over the visor a dark strip with the maker on it.
    strip = (az < 1.0) & (el_ > top) & (el_ < top + .20); put(shell & strip, (0, 0, 0)); put(shell & strip, PALE, word('NORDVEK', q[..., 0], (el_ - top - .115) * .14, .013)[..., None])
    put(shell, (0, 0, 0), smooth(-.075, -.045, vis)[..., None]); gl = shell & (vis > .0); put(gl, np.array(ACCENT) * .35)
    for k in (-1, 0, 1):
        put(shell & (az < .42), (0, 0, 0), (line(el_ + .50 + k * .055, .013) * edge(.30 - np.abs(az), .01))[..., None])
    pivot = np.hypot(q[..., 2] + .000, q[..., 1] - .010); put(shell & (ax > .10), (0, 0, 0), edge(.018 - pivot)[..., None]); put(shell & (ax > .10), PALE, line(pivot - .013, .0016)[..., None]); put(shell, (0, 0, 0), smooth(-1.10, -1.14, el_)[..., None])
    shine[shell] = .72; shine[gl] = 1.; shine[shell & (vis <= 0) & (vis > -.06)] = .3; return np.concatenate([c, shine[..., None]], -1)


if STAFF:
    for file, kind in (('kit', 'EMIT'), ('folds', 'NORMAL')):
        px = baked(kind, 1024)[..., :3]
        I.fromarray((px.clip(0, 1) * 255 + .5).astype('u1')).save(OUT + WHO + '-' + file + '.webp', quality=88, method=6)
else:
    n = painted.node_tree; e = next(q for q in n.nodes if q.type == 'EMISSION'); colour = next(q for q in n.nodes if q.type == 'VERTEX_COLOR')
    S.render.bake.margin = 0; colour.layer_name = 'part'; raw = baked('EMIT', 3072, 'part'); on = raw[..., 3] > .5; part = np.where(on, (raw[..., 0] * 4).astype(int), -1)
    g = n.nodes.new('ShaderNodeNewGeometry'); add = n.nodes.new('ShaderNodeVectorMath'); add.inputs[1].default_value = (3, 3, 3); n.links.new(g.outputs['Position'], add.inputs[0]); n.links.new(add.outputs[0], e.inputs[0]); place = baked('EMIT', 3072, 'place')[..., :3] - 3
    S.render.bake.margin = 6; kit = dress(place, part) * on[..., None]; k = halve(np.repeat(on[..., None].astype('f4'), 4, -1)); kit = halve(kit) / k.clip(1e-3); full = k[..., 0] > .01
    for _ in range(6):                                           # past the edge of every piece, or the joins show
        m = np.zeros_like(kit); t = np.zeros(full.shape, 'f4')
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            r = np.roll(full, (dy, dx), (0, 1)); m += np.roll(kit, (dy, dx), (0, 1)) * r[..., None]; t += r
        grow = ~full & (t > 0); kit[grow] = m[grow] / t[grow][:, None]; full |= grow
    # Never quite clear: a browser throws the colour of a clear pixel away.
    img = np.concatenate([kit[..., :3], .5 + .5 * kit[..., 3:]], -1); I.fromarray((img.clip(0, 1) * 255 + .5).astype('u1'), 'RGBA').save(OUT + WHO + '-kit.webp', quality=86, method=6)
    folds = baked('NORMAL', 1024, 'folds')[..., :3]; dark = baked('AO', 1024, 'ao', 48)[..., 0]
    I.fromarray((np.dstack([folds[..., :2], dark]).clip(0, 1) * 255 + .5).astype('u1')).save(OUT + WHO + '-folds.webp', quality=88, method=6)

J = joints(v)
ground = min(verts(near)[:, 2])
R = lambda k: (J[k] * .1 - [0, ground, 0]).tolist()
rest = {'hip': ((np.array(R('upperleg01.L____head')) + R('upperleg01.R____head')) / 2).tolist(),
        **{k: [R(f'{b}.R____head'), R(f'{b}.L____head')] for k, b in (('knee', 'lowerleg01'), ('ankle', 'foot'), ('shoulder', 'upperarm01'), ('elbow', 'lowerarm01'), ('hand', 'wrist'))},
        'neck': R('neck01____head')}
if not STAFF:
    rest |= {k: [R(f'{b}.R____head'), R(f'{b}.L____head')] for k, b in (('leg', 'upperleg01'), ('index', 'finger2-1'), ('middle', 'finger3-1'), ('little', 'finger5-1'), ('toe', 'toe2-1'))} | {'waist': R('spine04____head'), 'head': R('head____head')}
blob, meta = b'', {'rest': rest, 'lods': []}


def put(arr):
    global blob
    blob += b'\0' * (-len(blob) % 4); at = len(blob); blob += arr.tobytes(); return [at, arr.size]


for name in ('near', 'far'):
    ob = low[name]; me = ob.data; me.calc_loop_triangles()
    p = verts(ob); p = np.stack([p[:, 0], p[:, 2] - ground, -p[:, 1]], 1)
    g = {x.index: x.name for x in ob.vertex_groups}
    sw = np.zeros((len(p), 15))
    for i, vert in enumerate(me.vertices):
        for x in vert.groups:
            nm = g[x.group]; side = 1 if nm.endswith('.L') else 0
            hit = next((k for k, s in enumerate(SLOTS) if s and nm.startswith(s)), 2)
            if not STAFF:                                # hands, feet and the hips move by themselves
                hit = 6 if nm.startswith(('wrist', 'finger', 'metacarpal')) else 7 if nm.startswith(('foot', 'toe')) else 8 if nm.startswith(('pelvis', 'root', 'spine05')) else hit
            sw[i, [0 + side, 2 + side, 4, 5, 6 + side, 8 + side, 10 + side, 12 + side, 14][hit]] += x.weight
    order = np.argsort(-sw, 1)[:, :4]; k = np.take_along_axis(sw, order, 1); k /= k.sum(1, keepdims=True).clip(1e-6)
    loops = np.array([t.loops for t in me.loop_triangles]).ravel()
    vi = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', vi)
    uv = np.empty(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    nn = np.empty(len(me.vertices) * 3); me.vertex_normals.foreach_get('vector', nn); nn = nn.reshape(-1, 3); nn = np.stack([nn[:, 0], nn[:, 2], -nn[:, 1]], 1)
    kit = np.empty(len(me.vertices) * 4); me.color_attributes['kit'].data.foreach_get('color', kit); kit = kit.reshape(-1, 4)
    key = np.c_[vi[loops], (uv[loops] * 4096).round().astype(int)]
    uniq, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    pick, src = loops[first], uniq[:, 0]; more = {}
    if not STAFF:
        # The two shapes of a hand: open, as it takes hold of a tyre, and shut round a handle.
        fw = np.zeros((len(p), len(NAMES)))
        for i, vert in enumerate(me.vertices):
            for x in vert.groups:
                fw[i, NAMES.index(g[x.group])] += x.weight
        rest_w = 1 - fw.sum(1); d = p + [0, ground, 0]; shape = lambda *a: skin(d * 10, fw, fingers(v, w, *a)) * .1 + rest_w[:, None] * d - [0, ground, 0]
        flat, shut = shape((14, 20, 14), (8, 10, 12, 6), .75), shape((62, 80, 46), (42, 26, 34, 24), .9); p = flat
        turn = lambda q: q / np.linalg.norm(q, axis=1, keepdims=True).clip(1e-9); tri = vi[loops].reshape(-1, 3)
        def facing(q):
            t = np.cross(q[tri[:, 1]] - q[tri[:, 0]], q[tri[:, 2]] - q[tri[:, 0]]); o = np.zeros_like(q)
            for a in range(3):
                np.add.at(o, tri[:, a], t)
            return turn(o)
        hand = sw[:, 10:12].sum(1) > .5; nn = nn.copy(); nn[hand] = facing(flat)[hand]; after = np.where(hand[:, None], facing(shut), nn)
        more = {'shut': put(((shut - flat)[src] / .15 * 32767).round().clip(-32767, 32767).astype('<i2').ravel()), 'shutNormal': put((after[src] * 127).round().astype('i1').ravel())}
        px = np.asarray(img); uvp = uv[pick]; kv = px[((1 - uvp[:, 1]) * 1023.99).clip(0, 1023).astype(int), (uvp[:, 0] * 1023.99).clip(0, 1023).astype(int), :3]
        kit = np.zeros((len(me.vertices), 4)); kit[src, :3] = kv
    meta['lods'].append({'verts': len(uniq), 'position': put(p[src].astype('<f4').ravel()), 'normal': put((nn[src] * 127).round().astype('i1').ravel()),
                         'uv': put((np.stack([uv[pick][:, 0], 1 - uv[pick][:, 1]], 1).clip(0, 1) * 65535).round().astype('<u2').ravel()),
                         'slot': put(order[src].astype('u1').ravel()), 'share': put((k[src] * 255).round().astype('u1').ravel()), 'kit': put(np.c_[kit[src][:, :3].clip(0, 1) * 255, 255. * (STAFF & (kit[src][:, :3].min(1) > .9))].round().astype('u1').ravel()), 'index': put(inv.ravel().astype('<u2')), **more})
    print(name, len(uniq), 'verts', len(inv) // 3, 'tris')
head = json.dumps(meta, separators=(',', ':')).encode(); head += b' ' * (-len(head) % 4)
open(OUT + WHO + '.bin', 'wb').write(struct.pack('<I', len(head)) + head + blob)
