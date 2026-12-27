"""What a set is built with: rooms, boxes, scanned props, printed signs, and light.

Everything the camera sees belongs to one of five groups, and each group is one
draw in the game:

    tile    a surface with a repeating photographed material (one per material)
    flat    painted things: colour, roughness and metal on the vertex
    prop    scanned models, sharing one picture between them
    sign    printed things: posters, screens, labels, sharing another
    glow    lamps: only their colour

Light is worked out here, in Blender, and carried as numbers. The big plain
surfaces hold it in a picture (`lm`), everything else on its vertices.

SETS_DATA is a folder with one folder for each Poly Haven asset in it.
"""
import json, math, os, random, struct, sys
import bpy, bmesh, numpy as np
from mathutils import Matrix, Vector
from PIL import Image, ImageDraw, ImageFont

DATA = os.environ['SETS_DATA'].rstrip('/') + '/'
FONTS = os.path.join(os.path.dirname(__file__), '../../public/assets/fonts/')
C = bpy.context
# How long each scanned thing is, in metres: https://api.polyhaven.com/assets?type=models
CATALOG = {k: max(v.get('dimensions') or [1000]) / 1000 for k, v in json.load(open(DATA + 'models.json')).items()}


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = C.scene
    s.render.engine = 'CYCLES'; s.cycles.use_denoising = True; s.cycles.max_bounces = 6; s.cycles.sample_clamp_indirect = 4
    s.cycles.sample_clamp_indirect = 6
    s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'
    s.world = bpy.data.worlds.new('w'); s.world.use_nodes = True
    KEYS.clear(); SIGNS.clear(); LAMPS.clear()
    return s


KEYS, SIGNS, LAMPS, DIMS = {}, [], [], []
BOARDS = []


# --- materials ----------------------------------------------------------

def bsdf(name):
    m = bpy.data.materials.new(name); m.use_nodes = True
    return m, m.node_tree, m.node_tree.nodes['Principled BSDF']


def picture(t, path, data=False):
    n = t.nodes.new('ShaderNodeTexImage')
    n.image = bpy.data.images.load(path, check_existing=True)
    if data:
        n.image.colorspace_settings.name = 'Non-Color'
    return n


def tile(name, metres=2., tint=(1, 1, 1), rough=1., metal=None):
    """A photographed surface that repeats every so many metres."""
    key = f'tile|{name}|{metres}|{tint}|{rough}|{metal}'
    if key in KEYS:
        return KEYS[key]
    m, t, b = bsdf(key)
    d = picture(t, f'{DATA}{name}/d.jpg')
    mix = t.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'; mix.inputs[0].default_value = 1
    mix.inputs[7].default_value = (*tint, 1)
    t.links.new(d.outputs[0], mix.inputs[6]); t.links.new(mix.outputs[2], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = .6 * rough
    KEYS[key] = m
    m['kind'], m['spec'] = 'tile', json.dumps(dict(tex=name, metres=metres, tint=tint, rough=rough, metal=metal))
    return m


def paint(colour, rough=.5, metal=0.):
    key = f'flat|{colour}|{rough}|{metal}'
    if key not in KEYS:
        m, t, b = bsdf(key)
        b.inputs['Base Color'].default_value = (*colour, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
        m['kind'], m['spec'] = 'flat', json.dumps(dict(c=colour, r=rough, m=metal)); KEYS[key] = m
    return KEYS[key]


def glow(colour, power=4., seen=None):
    """Lights the room by `power`; the camera sees `seen` of it."""
    key = f'glow|{colour}|{power}'
    if key not in KEYS:
        m, t, b = bsdf(key)
        b.inputs['Base Color'].default_value = (0, 0, 0, 1); b.inputs['Emission Color'].default_value = (*colour, 1); b.inputs['Emission Strength'].default_value = power
        m['kind'], m['spec'] = 'glow', json.dumps(dict(c=colour, p=seen or min(power, 6.))); KEYS[key] = m
    return KEYS[key]


def glass(tint=(.75, .85, .9)):
    if 'glass' not in KEYS:
        m, t, b = bsdf('glass'); b.inputs['Base Color'].default_value = (*tint, 1); b.inputs['Transmission Weight'].default_value = 1; b.inputs['Roughness'].default_value = 0; b.inputs['IOR'].default_value = 1.02
        m['kind'], m['spec'] = 'glass', '{}'; KEYS['glass'] = m
    return KEYS['glass']


def sign(w, h, draw, lit=0., rough=.55, team=False):
    """Something printed. `draw(d, w, h, font)` paints it; `lit` makes it a screen; `team` is painted again for whoever's room it is."""
    im = Image.new('RGB', (w, h)); d = ImageDraw.Draw(im)
    draw(d, w, h, lambda size, face='titillium-bold': font(face, size))
    path = f'/tmp/sign-{os.getpid()}-{len(SIGNS)}.png'; im.save(path)
    m, t, b = bsdf(f'sign|{len(SIGNS)}'); p = picture(t, path)
    t.links.new(p.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = rough
    if lit:
        t.links.new(p.outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = lit
    m['kind'], m['spec'] = 'sign', json.dumps(dict(at=len(SIGNS), lit=lit, r=rough)); SIGNS.append(im)
    if team:
        BOARDS.append(len(SIGNS) - 1)
    return m


def font(face, size):
    return ImageFont.truetype(f'{FONTS}{face}/{face}.ttf', size)


# --- shapes -------------------------------------------------------------

def add(name, verts, faces, mat, smooth=False):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.materials.append(mat)
    o = bpy.data.objects.new(name, me); C.collection.objects.link(o)
    if smooth:
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    return o


def place(o, x, y, z, turn=0., tip=(0, 0)):
    o.matrix_world = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(turn), 4, 'Z') @ Matrix.Rotation(math.radians(tip[0]), 4, 'X') @ Matrix.Rotation(math.radians(tip[1]), 4, 'Y')
    return o


def box(x, y, z, w, d, h, mat, turn=0., edge=.006, tip=(0, 0), big=False):
    """Standing on z, centred on x and y. `big` ones carry their light in the picture."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=(w, d, h), verts=bm.verts); bmesh.ops.translate(bm, vec=(0, 0, h / 2), verts=bm.verts)
    if not big:
        for axis, size in enumerate((w, d, h)):
            n = min(12, int(size / .35))
            for k in range(1, n + 1 if n else 0):
                at = (k / (n + 1) - .5) * size + (h / 2 if axis == 2 else 0); no = [0, 0, 0]; no[axis] = 1; co = [0, 0, 0]; co[axis] = at
                bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no)
        if edge and min(w, d, h) > edge * 3:
            sharp = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > .5]
            bmesh.ops.bevel(bm, geom=sharp, offset=edge, segments=1, affect='EDGES', profile=.5)
    me = bpy.data.meshes.new('b'); bm.to_mesh(me); bm.free(); me.materials.append(mat)
    o = bpy.data.objects.new('b', me); C.collection.objects.link(o); o['big'] = big
    if not big:
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); m = o.modifiers.new('n', 'WEIGHTED_NORMAL'); m.keep_sharp = True; m.weight = 90
    return place(o, x, y, z, turn, tip)


def sheet(x, y, z, w, h, mat, turn=0., flat=False, big=False, cut=1):
    """An upright rectangle facing -y, standing on z; `flat` lies facing up, centred."""
    n = max(1, cut); g = [(-w / 2 + w * i / n, 0, h * j / n) for j in range(n + 1) for i in range(n + 1)]
    f = [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(n) for i in range(n)]
    if flat:
        g = [(a, c - h / 2, 0) for a, _, c in g]
    o = add('s', g, f, mat); uv = o.data.uv_layers.new(name='uv')
    for l in o.data.loops:
        i = l.vertex_index; uv.data[l.index].uv = ((i % (n + 1)) / n, (i // (n + 1)) / n)
    o['big'] = big
    return place(o, x, y, z, turn)


def tube(x, y, z, r, h, mat, lie=0, turn=0., sides=20, top=None, ring=False):
    """Upright; `lie` 1 along x, 2 along y (z is then the lowest point)."""
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=not ring, segments=sides, radius1=r, radius2=r if top is None else top, depth=h, matrix=Matrix.Translation((0, 0, h / 2)))
    n = int(h / .4)
    for k in range(1, n + 1):
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, h * k / (n + 1)), plane_no=(0, 0, 1))
    me = bpy.data.meshes.new('t'); bm.to_mesh(me); bm.free(); me.materials.append(mat)
    o = bpy.data.objects.new('t', me); C.collection.objects.link(o)
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.set_sharp_from_angle(angle=.6)
    if lie:
        o.matrix_world = Matrix.Translation((x, y, z + r)) @ Matrix.Rotation(math.radians(turn), 4, 'Z') @ (Matrix.Rotation(math.pi / 2, 4, 'Y') if lie == 1 else Matrix.Rotation(-math.pi / 2, 4, 'X')) @ Matrix.Translation((0, 0, -h / 2))
        return o
    return place(o, x, y, z, turn)


def rod(a, b, r, mat, sides=8):
    a, b = Vector(a), Vector(b); d = b - a
    o = tube(0, 0, 0, r, d.length, mat, sides=sides); o.matrix_world = Matrix.Translation(a) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    return o


def ball(x, y, z, r, mat, squash=1., detail=2):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=detail, radius=r); me = bpy.data.meshes.new('o'); bm.to_mesh(me); bm.free(); me.materials.append(mat)
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    o = bpy.data.objects.new('o', me); C.collection.objects.link(o); o.matrix_world = Matrix.Translation((x, y, z)) @ Matrix.Diagonal((1, 1, squash, 1)); return o


def soft(x, y, z, w, d, h, mat, turn=0., tip=(0, 0)):
    """Something stuffed: a pillow. Standing on z, like a box."""
    n = 20; v, f = [], []
    for side in (1, -1):
        for j in range(n + 1):
            for i in range(n + 1):
                a, b = i / n * 2 - 1, j / n * 2 - 1; e = max(0, (1 - a ** 4) * (1 - b ** 4)) ** .42; pull = 1 - .07 * (1 - abs(b)) * abs(a) ** 3
                v.append((a * w / 2 * pull, b * d / 2 * (1 - .05 * (1 - abs(a)) * abs(b) ** 3), h / 2 + side * h / 2 * e * (1 + .05 * math.sin(7 * a + 3 * b) * math.sin(5 * b - 2 * a))))
    for s in range(2):
        for j in range(n):
            for i in range(n):
                q = [s * (n + 1) ** 2 + k for k in (j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i)]; f.append(q if s == 0 else q[::-1])
    return place(add('p', v, f, mat, True), x, y, z, turn, tip)


def cloth(x, y, z, w, d, drop, mat, turn=0., seed=0, folds=1.):
    """Something laid over a thing `w` by `d` whose top is at z, hanging `drop` down its two long sides."""
    r = random.Random(seed); wave = [(r.uniform(3, 11), r.uniform(-7, 7), r.uniform(0, 6.28), r.uniform(.002, .006)) for _ in range(9)]; hang = [(r.uniform(5, 16), r.uniform(0, 6.28)) for _ in range(4)]
    n, m = 40, 44; full = d + drop * 2; v = []
    for j in range(m + 1):
        t = (j / m - .5) * full; over = max(0, abs(t) - d / 2); s = 1 if t > 0 else -1
        for i in range(n + 1):
            u = (i / n - .5) * w; up = folds * sum(a * math.sin(p * u + q * t + k) for p, q, k, a in wave); bend = min(1, over / .05)
            out = folds * bend * (.012 + .016 * sum(math.sin(p * u + k) for p, k in hang) / 4 * min(1, over / .18))
            v.append((u, (s * (d / 2 + out + .012 * bend)) if over else t, up * (1 - bend) + .008 - over + .012 * bend * (1 - bend)))
    f = [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(m) for i in range(n)]
    return place(add('c', v, f, mat, True), x, y, z, turn)


STOCK = {}


def prop(name, x, y, z=0., turn=0., size=1., tris=1500, cell=256, only=None, tip=(0, 0), stand=True, tint=None):
    """A scanned model, stood on z with its middle at x, y. `cell` is its share of the picture."""
    key = (name, only, tris)
    if key not in STOCK or STOCK[key].name not in bpy.data.meshes:
        before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{DATA}{name}/{name}.gltf')
        new = [o for o in bpy.data.objects if o not in before]; meshes = [o for o in new if o.type == 'MESH' and (only is None or only in o.name)]
        bpy.ops.object.select_all(action='DESELECT')
        for o in meshes:
            o.select_set(True)
        C.view_layer.objects.active = meshes[0]
        bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        if len(meshes) > 1:
            bpy.ops.object.join()
        o = C.object; n = sum(len(p.vertices) - 2 for p in o.data.polygons)
        if n > tris:
            m = o.modifiers.new('d', 'DECIMATE'); m.ratio = tris / n; bpy.ops.object.modifier_apply(modifier='d')
        p = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get('co', p); p = p.reshape(-1, 3); lo, hi = p.min(0), p.max(0)
        o.data.transform(Matrix.Translation((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2] if stand else -(lo[2] + hi[2]) / 2)))
        # Some of them come in centimetres.
        o.data.transform(Matrix.Scale(CATALOG[name] / max(hi - lo), 4) if only is None and not .8 < CATALOG[name] / max(hi - lo) < 1.25 else Matrix())
        for m in o.data.materials:
            pics = {}
            for n in m.node_tree.nodes:
                if n.type == 'TEX_IMAGE' and n.image:
                    f = bpy.path.abspath(n.image.filepath); k = 'd' if '_diff' in f else 'n' if '_nor' in f else 'a' if '_arm' in f or '_rough' in f else None
                    if k:
                        pics[k] = f
            m['kind'], m['spec'] = 'prop', json.dumps(dict(pics=pics, cell=cell, key=f'{name}/{m.name}'))
        me = o.data; me.use_fake_user = True; STOCK[key] = me
        for q in [q for q in bpy.data.objects if q not in before]:
            bpy.data.objects.remove(q)
    o = bpy.data.objects.new(name, STOCK[key]); C.collection.objects.link(o)
    place(o, x, y, z, turn, tip); o.scale = (size,) * 3
    return o


def wrap():
    """Lays the photographed surfaces on, by the metre, from whichever side each face looks."""
    C.view_layer.update()
    for o in bpy.data.objects:
        if o.type != 'MESH' or o.data.materials[0].get('kind') != 'tile':
            continue
        me = o.data; metres = json.loads(me.materials[0]['spec'])['metres']; uv = me.uv_layers.get('uv') or me.uv_layers.new(name='uv')
        w = o.matrix_world; turn = w.to_3x3().normalized()
        for f in me.polygons:
            n = turn @ f.normal; k = max(range(3), key=lambda i: abs(n[i]))
            for l in f.loop_indices:
                q = w @ me.vertices[me.loops[l].vertex_index].co
                uv.data[l].uv = ((q.x, q.y) if k == 2 else (q.y, q.z) if k == 0 else (q.x, q.z)); uv.data[l].uv /= metres


# --- light --------------------------------------------------------------

def world(hdri=None, power=1., turn=0., plain=(0, 0, 0)):
    t = C.scene.world.node_tree; t.nodes.clear(); out = t.nodes.new('ShaderNodeOutputWorld'); bg = t.nodes.new('ShaderNodeBackground'); t.links.new(bg.outputs[0], out.inputs[0])
    if hdri:
        e = t.nodes.new('ShaderNodeTexEnvironment'); e.image = bpy.data.images.load(f'{DATA}{hdri}/l.hdr', check_existing=True)
        m = t.nodes.new('ShaderNodeMapping'); m.inputs[2].default_value[2] = math.radians(turn); c = t.nodes.new('ShaderNodeTexCoord')
        t.links.new(c.outputs['Generated'], m.inputs[0]); t.links.new(m.outputs[0], e.inputs[0]); t.links.new(e.outputs[0], bg.inputs[0])
    else:
        bg.inputs[0].default_value = (*plain, 1)
    bg.inputs[1].default_value = power


def lamp(x, y, z, w, d, power, colour=(1, 1, 1), at=None, key=False):
    """A soft lamp. `key` ones also light the people in the game."""
    l = bpy.data.lights.new('l', 'AREA'); l.shape, l.size, l.size_y, l.energy, l.color = 'RECTANGLE', w, d, power, colour
    o = bpy.data.objects.new('l', l); o.location = (x, y, z)
    o.rotation_euler = ((Vector(at) - Vector((x, y, z))) if at else Vector((0, 0, -1))).to_track_quat('-Z', 'Y').to_euler()
    C.collection.objects.link(o); o['variant'] = True; o.visible_camera = False
    if key:
        LAMPS.append(dict(at=[x, y, z], to=list(at or (x, y, 0)), power=power, c=list(colour), size=max(w, d)))
    return o


def sun(turn, height, power, colour, soft=1.5, key=True):
    """From the compass direction `turn`, 0 is +y, 90 is +x."""
    l = bpy.data.lights.new('s', 'SUN'); l.energy, l.color, l.angle = power, colour, math.radians(soft)
    o = bpy.data.objects.new('s', l); a, h = math.radians(turn), math.radians(height)
    d = Vector((math.sin(a) * math.cos(h), math.cos(a) * math.cos(h), math.sin(h))); o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); C.collection.objects.link(o); o['variant'] = True
    if key:
        LAMPS.append(dict(sun=list(d), power=power, c=list(colour)))


def dim(colour, share):
    """Turns down every lit thing of a colour, for as long as this light lasts."""
    for m in KEYS.values():
        if m.get('kind') == 'glow' and tuple(round(v, 3) for v in json.loads(m['spec'])['c']) == tuple(round(v, 3) for v in colour):
            b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Emission Strength']; m['full'] = b.default_value; b.default_value *= share
    DIMS.append([*colour, share])


def dark():
    """Takes the last light away, ready for another."""
    for m in KEYS.values():
        if m.get('full') is not None:
            next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Emission Strength'].default_value = m['full']; del m['full']
    DIMS.clear()
    for o in [o for o in bpy.data.objects if o.get('variant')]:
        bpy.data.objects.remove(o)
    LAMPS.clear()
