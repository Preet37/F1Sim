"""The people in the stands: twelve of them, sitting and on their feet, from three sides.

    PEOPLE_DATA=.../ara3d-data/assets python tools/world/people.py <raw folder> [who,who]

Everybody is made up, dressed from the same data as the rest of the game's people
(`tools/people/`). Tops and caps are rendered grey, with a second picture that says
where they are, so that the game can give everybody another colour.
"""
import json, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'people'))
from kit import *
import PIL.Image as I

OUT = Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)
ONLY = sys.argv[2].split(',') if len(sys.argv) > 2 else None
TRY = os.environ.get('TRY')               # every way of holding the arms, small and quick
PX, TIMES = 112, 2                       # pixels to a metre, and how much finer it is rendered
VIEWS = (0, 55, 180)
SIT, STAND = (.92, 1.42), (1.22, 2.24)    # metres
CA, AF, AS = {'caucasian': 1.}, {'african': 1.}, {'asian': 1.}
HAIR = dict(jet=(.012, .010, .009), dark=(.030, .018, .012), brown=(.085, .045, .024), ginger=(.34, .11, .035), blond=(.42, .29, .15), silver=(.5, .49, .48))


def he(**k):
    return {'sex': 'male', 'race': CA, 'ideal': 0., 'muscle': .4, 'wear': 'male_casualsuit01', **k}


def she(**k):
    return {'sex': 'female', 'race': CA, 'wear': 'female_casualsuit01', **k}


CAST = [
    he(old=.2, weight=.5, skin='young_caucasian_male', hair='short02', colour='dark', wear='male_casualsuit02', sit='knees', stand='arms'),
    she(old=.2, weight=.45, skin='young_caucasian_female', hair='long01', colour='blond', wear='female_casualsuit01', sit='clap', stand='wave'),
    he(old=.5, weight=.75, skin='middleage_caucasian_male', hair='short01', cap=1, colour='brown', wear='male_casualsuit04', sit='folded', stand='clap'),
    he(old=.15, weight=.45, race=AS, skin='young_asian_male', hair='short04', colour='jet', wear='male_casualsuit06', sit='phone', stand='phone'),
    she(old=.4, weight=.55, race=AF, skin='middleage_african_female', tone=1.3, hair='bob01', colour='jet', wear='female_casualsuit02', sit='knees', stand='arms'),
    he(old=.25, weight=.5, race=AF, skin='young_african_male', tone=1.35, hair='short01', cap=1, colour='jet', wear='male_casualsuit05', sit='clap', stand='fist'),
    he(old=.75, weight=.6, skin='old_caucasian_male', hair='short01', colour='silver', wear='male_casualsuit03', sit='knees', stand='down'),
    she(old=.15, weight=.4, race=AS, skin='young_asian_female', hair='ponytail01', cap=1, colour='jet', wear='female_sportsuit01', sit='phone', stand='wave'),
    he(old=.3, weight=.6, skin='young_caucasian_male2', tone=.75, hair='short04', colour='jet', wear='male_casualsuit01', sit='folded', stand='arms'),
    she(old=.6, weight=.6, skin='middleage_caucasian_female', hair='bob02', colour='ginger', wear='female_casualsuit02', sit='knees', stand='clap'),
    he(old=.4, weight=.55, skin='middleage_caucasian_male', hair='short02', cap=1, colour='blond', wear='male_casualsuit02', sit='clap', stand='fist'),
    she(old=.3, weight=.5, skin='young_caucasian_female2', tone=.85, hair='ponytail01', colour='brown', wear='female_casualsuit01', sit='folded', stand='down'),
]
# Turns of a right arm, degrees; the left is its mirror image unless there are two.
ARMS = {
    'down': [((6, 0, 46), (-10, 0, 2))],
    'arms': [((-10, 10, -72), (-22, -20, 0))],
    'wave': [((-10, 10, -78), (-30, -10, 0)), ((6, 0, 46), (-10, 0, 2))],
    'fist': [((-30, 0, -45), (-70, -30, -30)), ((0, 0, 44), (-30, 0, 2))],
    'clap': [((-26, -14, 46), (-74, 66, 12))],
    'phone': [((-34, -14, 44), (-88, 56, 10))],
    'folded': [((-10, -14, 44), (-70, 62, 14))],
    'knees': [((-26, -10, 46), (-30, 22, 4))],
}


def turns_of(spec, sitting, seed):
    r = np.random.RandomState(seed); t = {}
    way = ARMS[spec['sit' if sitting else 'stand']]
    for side, m in (('R', 1), ('L', -1)):
        up, low = way[0] if side == 'R' else way[-1]
        k = r.uniform(-5, 5)
        t['upperarm01.' + side] = (up[0] + k, up[1] * m, (up[2] + k) * m); t['lowerarm01.' + side] = (low[0], low[1] * m, low[2] * m)
        t['clavicle.' + side] = (0, 0, (-14 if up[2] < 0 else 3) * m)
        if sitting:
            apart = r.uniform(3, 9)
            t['upperleg01.' + side] = (-84, -apart * m, 0); t['lowerleg01.' + side] = (82 + r.uniform(-14, 10), 0, 0)
        else:
            t['upperleg01.' + side] = (0, 0, -4 * m)
    t['spine03'] = ((9 if spec['sit'] in ('knees', 'phone') else 3) if sitting else 0, r.uniform(-7, 7), r.uniform(-3, 3))
    t['neck01'] = (r.uniform(-6, 8), r.uniform(-14, 14), 0)
    return t


def nodes(name):
    m = bpy.data.materials.new(name); m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']; p.inputs['Roughness'].default_value = .9; p.inputs['Specular IOR Level'].default_value = .1
    return m, m.node_tree, p


FOLDER = {f: d for d in ('web/textures/', 'textures/') if os.path.isdir(DATA + d) for f in os.listdir(DATA + d)}


def image(t, name):
    file = next(name + e for e in ('.jpg', '.png') if name + e in FOLDER)
    n = t.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(DATA + FOLDER[file] + file, check_existing=True); return n


def times(t, a, k):
    n = t.nodes.new('ShaderNodeVectorMath'); n.operation = 'SCALE'; t.links.new(a, n.inputs[0])
    if isinstance(k, (int, float)):
        n.inputs['Scale'].default_value = k
    else:
        t.links.new(k, n.inputs['Scale'])
    return n.outputs[0]


def fact(t, name):
    a = t.nodes.new('ShaderNodeAttribute'); a.attribute_name = name; return a.outputs['Fac']


def clothes(v, M, file):
    """An outfit whose top is grey: the panels of it that lie above the hips."""
    k = Pack('proxies/outfit_' + file + '.pack'); f, t = faces_of(k); rest = fit(k, v); uv = k.uvs.reshape(-1, 2)
    m, tr, p = nodes('cloth'); im = image(tr, 'outfit_' + file)
    panel = list(range(len(uv)))

    def root(i):
        while panel[i] != i:
            panel[i] = panel[panel[i]]; i = panel[i]
        return i
    for q in t:
        for i in q[1:]:
            panel[root(i)] = root(q[0])
    of = np.array([root(q[0]) for q in t]); at = np.array([rest[q].mean(0) for q in f])
    hip = joints(v)['upperleg01.L____head'][1]; top = np.zeros(len(f))
    for i in np.unique(of):
        s = of == i; top[s] = at[s, 1].mean() > hip + .6
    ob = mesh('top', skin(rest, weights(k), M), f, k.uvs, t, m, 1)
    ob.data.attributes.new('top', 'FLOAT', 'FACE').data.foreach_set('value', top.astype('f4'))
    mix = tr.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; tr.links.new(fact(tr, 'top'), mix.inputs['Factor']); tr.links.new(im.outputs[0], mix.inputs[6]); mix.inputs[7].default_value = (.5, .5, .5, 1)
    tr.links.new(mix.outputs[2], p.inputs['Base Color'])
    return ob


def build(spec, sitting, seed):
    v = body(spec); w = weights(); M = pose(v, turns_of(spec, sitting, seed)); p = skin(v, w, M)
    # Under the clothes the body is a little thinner than it is, so that none of it shows through.
    f, t = faces_of(BASE); keep = [i for i, q in enumerate(f) if max(q) < 13380]
    n = np.zeros((len(p), 3)); q4 = np.array([f[i] if len(f[i]) == 4 else [*f[i], f[i][-1]] for i in keep])
    a = np.cross(p[q4[:, 2]] - p[q4[:, 0]], p[q4[:, 3]] - p[q4[:, 1]])
    for k in range(4):
        np.add.at(n, q4[:, k], a)
    n /= np.linalg.norm(n, axis=1, keepdims=True).clip(1e-9)
    bare = share(w, 'head', 'jaw', 'neck', 'wrist', 'finger', 'metacarpal', 'eye', 'oculi', 'orbicularis', 'levator', 'oris', 'risorius', 'temporalis', 'tongue', 'special').clip(0, 1)
    arm = share(w, 'lowerarm').clip(0, 1)
    p2 = p - n * (.12 * (1 - bare) * (1 - .6 * arm))[:, None]
    m, tr, pr = nodes('skin'); tr.links.new(times(tr, image(tr, 'skin_' + spec['skin']).outputs[0], spec.get('tone', 1.)), pr.inputs['Base Color'])
    mesh('body', p2, [f[i] for i in keep], BASE.uvs, [t[i] for i in keep], m, 1)

    def worn(kind, file, m):
        k = Pack('proxies/' + file + '.pack'); a, b = faces_of(k); return mesh(kind, skin(fit(k, v), weights(k), M), a, k.uvs, b, m, 1)
    m, tr, pr = nodes('hair'); im = image(tr, 'hair_' + spec['hair']); grey = tr.nodes.new('ShaderNodeRGBToBW'); tr.links.new(im.outputs[0], grey.inputs[0])
    r = tr.nodes.new('ShaderNodeMapRange'); r.inputs['From Max'].default_value = .3; r.inputs['To Min'].default_value = .5; r.inputs['To Max'].default_value = 1.8; tr.links.new(grey.outputs[0], r.inputs[0])
    c = tr.nodes.new('ShaderNodeRGB'); c.outputs[0].default_value = (*HAIR[spec['colour']], 1)
    tr.links.new(times(tr, c.outputs[0], r.outputs[0]), pr.inputs['Base Color']); tr.links.new(im.outputs['Alpha'], pr.inputs['Alpha'])
    worn('hair', 'hair_' + spec['hair'], m)
    m, tr, pr = nodes('eye'); im = image(tr, 'eyes_brown'); tr.links.new(im.outputs[0], pr.inputs['Base Color']); tr.links.new(im.outputs['Alpha'], pr.inputs['Alpha']); worn('eye', 'eyes_high-poly', m)
    clothes(v, M, spec['wear'])
    k = CATALOG['shoes'][seed % len(CATALOG['shoes'])]
    if True:
        m, tr, pr = nodes('shoe'); tr.links.new(image(tr, k['material']['diffuse'].rsplit('.', 1)[0]).outputs[0], pr.inputs['Base Color']); worn('shoe', k['file'].split('/')[1][:-5], m)
    if spec.get('cap'):
        c, head = cap(v, w)
        bpy.data.objects.remove(head); q = verts(c) * 10; q = (np.c_[q, np.ones(len(q))] @ np.array(M[NAMES.index('head')]).T)[:, :3] * .1
        move(c, q); upright(c); m, tr, pr = nodes('cap'); pr.inputs['Base Color'].default_value = (.5, .5, .5, 1); c.data.materials.append(m); c.name = 'cap'
    return p[:13380, 1].min() * .1 - .02


def only(name, build_colour):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; e = t.nodes.new('ShaderNodeEmission')
    t.links.new(e.outputs[0], t.nodes['Material Output'].inputs[0]); build_colour(t, e.inputs[0]); return m


def scene():
    bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene
    S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.render.film_transparent = True; S.render.threads_mode = 'FIXED'; S.render.threads = 2
    S.cycles.max_bounces = 3; S.cycles.transparent_max_bounces = 16; S.cycles.use_denoising = False
    S.view_settings.view_transform = 'Standard'; S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'RGBA'
    w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; t = w.node_tree
    c = t.nodes.new('ShaderNodeTexCoord'); s = t.nodes.new('ShaderNodeSeparateXYZ'); t.links.new(c.outputs['Generated'], s.inputs[0])
    r = t.nodes.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value = -.4; r.inputs['From Max'].default_value = .9; r.inputs['To Min'].default_value = .45; r.inputs['To Max'].default_value = 1.75; t.links.new(s.outputs[2], r.inputs[0])
    t.links.new(r.outputs[0], t.nodes['Background'].inputs[0])
    return S


def shoot(S, name, size, low, yaw):
    c = bpy.data.objects.get('c')
    if not c:
        c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); S.collection.objects.link(c); S.camera = c; c.data.type = 'ORTHO'
    w, h = size; c.data.ortho_scale = h; c.data.sensor_fit = 'VERTICAL'
    a = math.radians(yaw); mid = Vector((0, -.12 if h < 2 else 0, low + h / 2 - .02))
    c.location = mid + Vector((math.sin(a) * 6, -math.cos(a) * 6, .9)); c.rotation_euler = (mid - c.location).to_track_quat('-Z', 'Y').to_euler()
    S.render.resolution_x, S.render.resolution_y = round(w * PX * TIMES), round(h * PX * TIMES)
    S.cycles.samples = 16; S.render.filepath = str(OUT / f'{name}.png'); bpy.ops.render.render(write_still=True)
    # The same again, only to say what is a top and what is a cap.
    was = {}
    for o in bpy.data.objects:
        if o.type == 'MESH':
            was[o] = o.data.materials[0]
            kind = o.name.split('.')[0]
            if kind == 'hair':
                p = was[o].node_tree.nodes['Principled BSDF']; keep = p.inputs['Base Color'].links[0].from_socket; col = tuple(p.inputs['Emission Color'].default_value)
            o.data.materials[0] = MASK(kind)
    S.cycles.samples = 6; S.view_settings.view_transform = 'Raw'; S.render.filepath = str(OUT / f'{name}-mask.png'); bpy.ops.render.render(write_still=True)
    S.view_settings.view_transform = 'Standard'
    for o, m in was.items():
        o.data.materials[0] = m


def MASK(kind):
    def paint_it(t, sock):
        if kind == 'top':
            k = t.nodes.new('ShaderNodeCombineColor'); t.links.new(fact(t, 'top'), k.inputs[0]); t.links.new(k.outputs[0], sock)
        else:
            sock.default_value = (0, 1, 0, 1) if kind == 'cap' else (0, 0, 0, 1)
    return only(kind, paint_it)


if TRY:
    TIMES = 1.5
    for n, (what, way) in enumerate([('sit', w) for w in ('folded', 'knees', 'clap', 'phone')] + [('stand', w) for w in ('down', 'arms', 'wave', 'fist', 'clap', 'phone')]):
        S = scene(); spec = {**CAST[int(TRY)], what: way}; low = build(spec, what == 'sit', 5)
        for i in (0, 1):
            shoot(S, f'try-{n}-{i}', SIT if what == 'sit' else STAND, low, VIEWS[i])
    sys.exit()
for n, spec in enumerate(CAST):
    if ONLY and str(n) not in ONLY:
        continue
    for what, size in (('sit', SIT), ('stand', STAND)):
        S = scene(); low = build(spec, what == 'sit', n * 7 + (what == 'sit'))
        for i, yaw in enumerate(VIEWS):
            shoot(S, f'{n:02d}-{what}-{i}', size, low, yaw)
    print('done', n, flush=True)
