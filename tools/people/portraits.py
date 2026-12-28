"""Pictures of people for the menus, rendered in Blender's Cycles.

    PEOPLE_DATA=…/assets python3 tools/people/portraits.py <id,id…|all> <out folder> [scale] [samples]

Everybody here is made up. Clothes that carry a team's colours are rendered
twice, once in black and once in white: the game adds the difference back in
whatever colour the team wears (`src/ui/people/Portrait.ts`).
"""
import sys
from kit import *

sys.path.insert(0, __file__.rsplit('/', 1)[0])
from portrait_cast import CAST

WHO, OUT = sys.argv[1], sys.argv[2].rstrip('/') + '/'
SCALE = float(sys.argv[3]) if len(sys.argv) > 3 else 1
SAMPLES = int(sys.argv[4]) if len(sys.argv) > 4 else 96
S = None
HAIR = dict(jet=(.012, .010, .009), dark=(.030, .018, .012), brown=(.085, .045, .024), chestnut=(.12, .050, .022), ginger=(.34, .11, .035),
            sand=(.30, .19, .10), blond=(.52, .37, .20), pepper=(.16, .15, .145), steel=(.32, .32, .33), silver=(.62, .61, .60))


def nodes(name, rough=.6):
    m = bpy.data.materials.new(name); m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']; p.inputs['Roughness'].default_value = rough
    return m, m.node_tree, p


def image(t, file, data=False):
    n = t.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(DATA + 'textures/' + file, check_existing=True)
    if data:
        n.image.colorspace_settings.name = 'Non-Color'
    return n


def noise_node(t, scale, detail=3, coords=True):
    n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail
    if coords:
        c = t.nodes.new('ShaderNodeTexCoord'); t.links.new(c.outputs['Object'], n.inputs['Vector'])
    return n


def skin_mat(file, spec):
    m, t, p = nodes('skin', .46)
    img = image(t, 'skin_' + file + '.jpg'); out = img.outputs['Color']
    tone = t.nodes.new('ShaderNodeHueSaturation'); tone.inputs['Value'].default_value = spec.get('tone', 1.); tone.inputs['Saturation'].default_value = spec.get('sat', .92)
    t.links.new(out, tone.inputs['Color']); out = tone.outputs['Color']
    # Blood under the skin: cheeks, nose and ears are a little redder than a photograph averaged flat.
    red = t.nodes.new('ShaderNodeMix'); red.data_type = 'RGBA'; red.blend_type = 'MULTIPLY'
    a = t.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'flush'
    k = t.nodes.new('ShaderNodeMath'); k.operation = 'MULTIPLY'; k.inputs[1].default_value = .30; t.links.new(a.outputs['Fac'], k.inputs[0])
    t.links.new(k.outputs[0], red.inputs['Factor']); t.links.new(out, red.inputs[6]); red.inputs[7].default_value = (1, .72, .68, 1); out = red.outputs[2]
    if spec.get('stubble') or spec.get('shadow'):
        # The shadow of a beard, or of a shaved head.
        b = t.nodes.new('ShaderNodeAttribute'); b.attribute_name = 'beard'
        n = noise_node(t, 900, 2); r = t.nodes.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value = .35; r.inputs['From Max'].default_value = .62
        t.links.new(n.outputs['Fac'], r.inputs['Value'])
        k = t.nodes.new('ShaderNodeMath'); k.operation = 'MULTIPLY'; t.links.new(b.outputs['Fac'], k.inputs[0]); t.links.new(r.outputs[0], k.inputs[1])
        k2 = t.nodes.new('ShaderNodeMath'); k2.operation = 'MULTIPLY'; k2.inputs[1].default_value = spec.get('stubble', spec.get('shadow', .5)); t.links.new(k.outputs[0], k2.inputs[0])
        mix = t.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; t.links.new(k2.outputs[0], mix.inputs['Factor']); t.links.new(out, mix.inputs[6])
        c = HAIR[spec.get('colour', 'dark')]; mix.inputs[7].default_value = (*[.5 * x + .03 for x in c], 1); out = mix.outputs[2]
    t.links.new(out, p.inputs['Base Color'])
    p.inputs['Subsurface Weight'].default_value = .16; p.inputs['Subsurface Radius'].default_value = (1, .30, .16); p.inputs['Subsurface Scale'].default_value = .0018
    p.inputs['Specular IOR Level'].default_value = .38
    # Pores, and the finer creases a texture this size cannot hold.
    n = noise_node(t, 620, 4); big = noise_node(t, 95, 3)
    b = t.nodes.new('ShaderNodeBump'); b.inputs['Strength'].default_value = .16; b.inputs['Distance'].default_value = .0011; t.links.new(n.outputs['Fac'], b.inputs['Height'])
    b2 = t.nodes.new('ShaderNodeBump'); b2.inputs['Strength'].default_value = .10; b2.inputs['Distance'].default_value = .002
    t.links.new(big.outputs['Fac'], b2.inputs['Height']); t.links.new(b.outputs['Normal'], b2.inputs['Normal']); t.links.new(b2.outputs['Normal'], p.inputs['Normal'])
    r = t.nodes.new('ShaderNodeMapRange'); r.inputs['To Min'].default_value = .38; r.inputs['To Max'].default_value = .58; t.links.new(big.outputs['Fac'], r.inputs['Value']); t.links.new(r.outputs[0], p.inputs['Roughness'])
    return m


def hair_mat(file, colour):
    m, t, p = nodes('hair', .42)
    img = image(t, file); grey = t.nodes.new('ShaderNodeRGBToBW'); t.links.new(img.outputs['Color'], grey.inputs['Color'])
    r = t.nodes.new('ShaderNodeMapRange'); r.inputs['From Max'].default_value = .30; r.inputs['To Min'].default_value = .22; r.inputs['To Max'].default_value = 1.7; t.links.new(grey.outputs[0], r.inputs['Value'])
    mul = t.nodes.new('ShaderNodeVectorMath'); mul.operation = 'SCALE'; mul.inputs[0].default_value = HAIR[colour]; t.links.new(r.outputs[0], mul.inputs['Scale'])
    # Single hairs, finer than the texture has them.
    c = t.nodes.new('ShaderNodeTexCoord'); long = t.nodes.new('ShaderNodeMapping'); long.inputs['Scale'].default_value = (420, 7, 1); t.links.new(c.outputs['UV'], long.inputs['Vector'])
    n = noise_node(t, 1, 2, False); t.links.new(long.outputs[0], n.inputs['Vector'])
    k = t.nodes.new('ShaderNodeMapRange'); k.inputs['From Min'].default_value = .3; k.inputs['From Max'].default_value = .7; k.inputs['To Min'].default_value = .45; k.inputs['To Max'].default_value = 1.35; t.links.new(n.outputs['Fac'], k.inputs['Value'])
    two = t.nodes.new('ShaderNodeVectorMath'); two.operation = 'SCALE'; t.links.new(mul.outputs[0], two.inputs[0]); t.links.new(k.outputs[0], two.inputs['Scale'])
    t.links.new(two.outputs[0], p.inputs['Base Color']); t.links.new(img.outputs['Alpha'], p.inputs['Alpha'])
    b = t.nodes.new('ShaderNodeBump'); b.inputs['Strength'].default_value = .5; b.inputs['Distance'].default_value = .0012; t.links.new(n.outputs['Fac'], b.inputs['Height']); t.links.new(b.outputs[0], p.inputs['Normal'])
    p.inputs['Roughness'].default_value = .55; p.inputs['Specular IOR Level'].default_value = .22; p.inputs['Anisotropic'].default_value = .6
    return m


def strand_mat(colour):
    m = bpy.data.materials.new('strand'); m.use_nodes = True; t = m.node_tree
    h = t.nodes.new('ShaderNodeBsdfHairPrincipled'); h.parametrization = 'COLOR'; h.inputs['Color'].default_value = (*HAIR[colour], 1)
    h.inputs['Roughness'].default_value = .38; h.inputs['Radial Roughness'].default_value = .5
    t.links.new(h.outputs[0], t.nodes['Material Output'].inputs['Surface'])
    return m


def cloth(name, base=None, file=None, normal=None, rough=.82, weave=1400, paint=False, tint=None):
    m, t, p = nodes(name, rough)
    if file:
        out = image(t, file).outputs['Color']
        if tint:
            mix = t.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'; mix.inputs['Factor'].default_value = 1; t.links.new(out, mix.inputs[6]); mix.inputs[7].default_value = (*tint, 1); out = mix.outputs[2]
        t.links.new(out, p.inputs['Base Color'])
    elif base is not None:
        p.inputs['Base Color'].default_value = (*base, 1)
    w = noise_node(t, weave, 2); b = t.nodes.new('ShaderNodeBump'); b.inputs['Strength'].default_value = .22; b.inputs['Distance'].default_value = .0008; t.links.new(w.outputs['Fac'], b.inputs['Height'])
    if normal:
        n = t.nodes.new('ShaderNodeNormalMap'); n.inputs['Strength'].default_value = .8; t.links.new(image(t, normal, True).outputs['Color'], n.inputs['Color']); t.links.new(n.outputs[0], b.inputs['Normal'])
    t.links.new(b.outputs[0], p.inputs['Normal']); p.inputs['Sheen Weight'].default_value = .25; p.inputs['Specular IOR Level'].default_value = .25
    return m


# Which part of a ready-made garment is which, told apart by the colour it came in.
STRIPED = lambda r, g, b: r > g * 1.35                      # noqa: E731
JEANS = lambda r, g, b: b > r * 1.25                        # noqa: E731
CUTS = {
    'male_casualsuit03': [(STRIPED, TEAM), (JEANS, DARK)],
    'female_elegantsuit01': [(STRIPED, TEAM), (lambda r, g, b: True, DARK)],
    'male_casualsuit05': [(STRIPED, PALE), (JEANS, DARK), (lambda r, g, b: True, TEAM)],
    'toigo_female_suit': [(lambda r, g, b: r + g + b < .75, TEAM), (lambda r, g, b: r > b * 1.25, None), (lambda r, g, b: True, PALE)],
    'toigo_female_double-breasted_suit': [(lambda r, g, b: r > g * 1.6, ACCENT), (lambda r, g, b: r + g + b > 1.9, PALE), (lambda r, g, b: True, TEAM)],
    'male_elegantsuit01': [(lambda r, g, b: r + g + b > 1.2, PALE), (lambda r, g, b: True, TEAM)],
}
COLLARED = ('male_casualsuit03', 'female_elegantsuit01')


def texture(file):
    have = set(os.listdir(DATA + 'textures')); return next((file + e for e in ('.jpg', '.png') if file + e in have), None)


def team_wear(file, v, M, j):
    """A ready-made shirt or jacket, marked up for the team's two colours."""
    import PIL.Image as I
    k = Pack('proxies/outfit_' + file + '.pack'); f, t = faces_of(k); rest = fit(k, v); uv = k.uvs.reshape(-1, 2)
    im = np.array(I.open(DATA + 'textures/' + texture('outfit_' + file)).convert('RGB').resize((1024, 1024), I.BILINEAR).resize((256, 256), I.BOX), 'f4') / 255
    mid = np.array([uv[q].mean(0) for q in t]); c = im[((1 - mid[:, 1]) * 255).clip(0, 255).astype(int), (mid[:, 0] * 255).clip(0, 255).astype(int)]
    at = np.array([rest[q].mean(0) for q in f]) * .1; neck = j['neck01____head'] * .1
    # One panel of cloth, one colour: go by the panel's average, not by each stripe on it.
    panel = list(range(len(uv)))

    def root(i):
        while panel[i] != i:
            panel[i] = panel[panel[i]]; i = panel[i]
        return i
    for q in t:
        for i in q[1:]:
            panel[root(i)] = root(q[0])
    of = np.array([root(q[0]) for q in t]); collar = np.zeros(len(f), bool)
    for i in np.unique(of):
        c[of == i] = c[of == i].mean(0); a = at[of == i]
        collar[of == i] = file in COLLARED and np.hypot(a[:, 0], a[:, 2] - neck[2]).max() < .15 and a[:, 1].min() > neck[1] - .10
    kit, keep = [], []
    for n, (r, g, b) in enumerate(c):
        col = next((z for test, z in CUTS[file] if test(r, g, b)), CUTS[file][0][1])
        if col is None:
            continue
        if collar[n]:
            col = ACCENT
        keep.append(n); kit.append(col)
    gw = weights(k); worn = ease(skin(rest, gw, M))
    if file in COLLARED:
        high = worn[:, 1] * .1; level = joints(v)['upperarm01.L____head'][1] * .1
        worn = hang(worn * .1, share(gw, 'upperarm', 'lowerarm', 'wrist'), smooth(level - .02, level + .03, high)) * 10
    ob = mesh('team', worn, [f[n] for n in keep], k.uvs, [t[n] for n in keep], None, 1)
    a = ob.data.attributes.new('kit', 'FLOAT_COLOR', 'FACE'); a.data.foreach_set('color', np.c_[np.array(kit, 'f4'), np.ones(len(kit))].astype('f4').ravel())
    ob['tie'] = int(file == 'male_elegantsuit01')
    ob['solid'] = texture('outfit_' + file + '_solid') or ''; ob['normal'] = texture('outfit_' + file + '_normal') or ''
    return ob


def attribute(ob, name, values):
    a = ob.data.attributes.new(name, 'FLOAT', 'POINT'); a.data.foreach_set('value', np.asarray(values, 'f4'))


def grow(ob, group_name, count, length, thick, colour, seed, comb=(0, 0, 0), rough=.012, slot=None):
    ob.data.materials.append(strand_mat(colour)); slot = len(ob.data.materials)
    ob.modifiers.new(group_name, 'PARTICLE_SYSTEM'); ps = ob.particle_systems[-1]; ps.seed = seed; s = ps.settings
    s.type = 'HAIR'; s.count = count; s.hair_length = length; s.hair_step = 3; s.render_step = 3; s.material = slot
    s.use_advanced_hair = True          # how far it leaves the skin is the length; the comb is a share of that
    out = s.normal_factor; s.object_align_factor = [k * out for k in comb]; s.factor_random = out * .25
    s.child_type = 'INTERPOLATED'; s.rendered_child_count = 14; s.child_length = 1; s.clump_factor = .12; s.roughness_1 = .002; s.roughness_2 = rough; s.child_parting_factor = 0
    s.root_radius = thick; s.tip_radius = thick * .35; s.radius_scale = 1; s.length_random = .45
    ps.vertex_group_density = group_name; ps.vertex_group_length = group_name


def head_masks(p, J):
    """Where a beard, a moustache, a scalp and a blush go, on the undeformed head. `p` in metres, y up, z forward."""
    eye = (J['eye.L____head'] + J['eye.R____head']) * .05
    q = p - eye; x, y, z = np.abs(q[:, 0]), q[:, 1], q[:, 2]
    head = p[:, 1] > J['neck01____head'][1] * .1 + .01
    mouth = np.sqrt((x / .034) ** 2 + ((y + .072) / .0125) ** 2)
    jaw = smooth(-.050, -.068, y) * smooth(-.150, -.128, y) * smooth(-.098, -.082, z)
    side = smooth(.050, .060, x) * smooth(.012, -.004, y) * smooth(-.090, -.078, z) * smooth(-.052, -.064, z)
    beard = np.maximum(jaw * np.maximum(smooth(.024, .038, x), smooth(-.076, -.084, y)), side) * smooth(1.0, 1.25, mouth) * head
    tache = smooth(-.046, -.052, y) * smooth(-.066, -.060, y) * smooth(.040, .030, x) * smooth(1.0, 1.15, mouth) * (z > -.01) * head
    # Hairline: up the temple, over the forehead, behind the ear and down to the nape.
    line = np.interp(z, [-.17, -.10, -.075, -.045, -.018, .02], [-.095, -.055, .004, .040, .060, .064]) + np.where(z > -.03, .010 * smooth(.045, .0, x), 0)
    scalp = smooth(0, .012, y - line) * head
    front = smooth(-.03, .0, z)
    blush = (.8 * np.exp(-(((x - .040) / .020) ** 2 + ((y + .040) / .020) ** 2)) + .55 * np.exp(-((x / .015) ** 2 + ((y + .036) / .016) ** 2))) * front + .7 * smooth(.066, .074, x) * smooth(.045, .03, np.abs(y + .02))
    return np.clip(np.maximum(beard, tache), 0, 1), np.clip(tache, 0, 1), np.clip(scalp, 0, 1), np.clip(blush, 0, 1) * head


ARMS = {
    'raised': {'clavicle': (0, 0, -16), 'upperarm01': (-.7, 19, -105), 'lowerarm01': (-50.5, -57, 9)},
    'folded': {'clavicle': (0, 0, 2), 'upperarm01': (-16, -14, 38), 'lowerarm01': (-62, -52, -30)},
    # Bone turns, degrees. The left is mirrored from the right.
    'down': {'clavicle': (0, 0, 3), 'upperarm01': (6, 0, 46), 'lowerarm01': (-10, 0, 2)},
}


def turns_of(spec):
    t = {}
    for bone, a in ARMS[spec.get('arms', 'down')].items():
        t[bone + '.R'] = a; t[bone + '.L'] = (a[0], -a[1], -a[2])
    lean = spec.get('turn', 0)
    t['neck01'] = (spec.get('nod', 0) * .4, lean * .3, 0); t['head'] = (spec.get('nod', 0) * .6, lean * .7, spec.get('tilt', 0))
    t.update(spec.get('turns', {}))
    return t


EASE = {'neck': 0., 'by': 0.}


def ease(p):
    """Shoulders that slope. Arms turned down from a T leave the caps standing up like padding."""
    t = smooth(.6, 1.9, np.abs(p[:, 0])) * smooth(EASE['neck'] + .5, EASE['neck'] - .1, p[:, 1]); out = p.copy()
    out[:, 0] *= 1 - EASE['by'] * t; out[:, 1] -= 2.6 * EASE['by'] * t
    return out


def build(spec):
    race = max(spec['race'], key=spec['race'].get)
    v = body(spec)
    for unit, k in {**dict(zip(('mouth-corner-puller', 'eye-left-slit', 'eye-right-slit'), [spec.get('smile', .3)] * 3)), **spec.get('face', {})}.items():
        name = f'expression/units/{race}/{unit}'
        i, d = target(name); np.add.at(v, i, d * k)
    w = weights(); M = pose(v, turns_of(spec)); j = joints(v)
    EASE.update(neck=j['neck01____head'][1], by=0 if spec.get('wear') == 'race' else .10 if spec['sex'] == 'male' else .05)
    p = ease(skin(v, w, M)); q = v[:13380] * .1
    beard, tache, scalp, blush = head_masks(q, j)
    # Head, neck and hands only. There is never a body under the clothes to be seen.
    cover = share(w, 'spine', 'clavicle', 'shoulder', 'upper', 'lower', 'foot', 'toe', 'pelvis', 'root', 'breast') < .5
    if spec.get('wear') != 'overalls':
        cover |= (v[:, 1] > j['upperarm01.L____head'][1] - spec.get('open', .1)) & (np.abs(v[:, 0]) < .9)      # an open collar
    # The lining of the mouth is left out too: it is wider than the face is deep, and shows through beside the nose.
    f, t = faces_of(BASE); uv = BASE.uvs.reshape(-1, 2)
    lining = lambda q: uv[q, 1].max() < .135 and uv[q, 0].min() > .75 and uv[q, 0].max() < .93
    keep = [i for i, a in enumerate(f) if max(a) < 13380 and all(cover[k] for k in a) and not lining(t[i])]
    ob = mesh('body', p, [f[i] for i in keep], BASE.uvs, [t[i] for i in keep], skin_mat(spec['skin'], spec), 2)
    pad = lambda a: np.r_[a, np.zeros(len(v) - len(a))]
    style = spec.get('beard', 'none'); low = {'none': 0 * beard, 'stubble': beard, 'full': beard, 'moustache': tache, 'goatee': np.maximum(tache, beard * smooth(.034, .024, np.abs(q[:, 0])))}[style]
    attribute(ob, 'flush', pad(blush)); attribute(ob, 'beard', pad(np.maximum(low, scalp * (.75 if spec.get('hair') in ('shaved', 'crop') else 0))))
    if spec.get('wear') == 'race':
        bpy.data.objects.remove(ob)
    seed = spec.get('seed', 1)
    if style in ('full', 'moustache', 'goatee'):
        g = ob.vertex_groups.new(name='beard'); [g.add([int(i)], float(low[i]), 'REPLACE') for i in np.nonzero(low > .02)[0]]
        grow(ob, 'beard', 5200 if style == 'full' else 2200, spec.get('beard_mm', 9) / 1000, .00006, spec.get('beard_colour', spec.get('colour', 'dark')), seed, comb=(0, -.2, -1.1), rough=.0025)
    if spec.get('hair') in ('shaved', 'crop'):
        g = ob.vertex_groups.new(name='scalp'); [g.add([int(i)], float(scalp[i]), 'REPLACE') for i in np.nonzero(scalp > .02)[0]]
        mm = 3 if spec['hair'] == 'shaved' else spec.get('hair_mm', 16)
        grow(ob, 'scalp', 11000, mm / 1000, .00006, spec.get('colour', 'dark'), seed + 5, comb=(0, -.9, .25) if mm > 6 else (0, 0, -.2), rough=.0004 * mm / 3)

    def worn(kind, file, m, sub=1):
        k = Pack('proxies/' + file + '.pack'); a, b = faces_of(k)
        return mesh(kind, ease(skin(fit(k, v), weights(k), M)), a, k.uvs, b, m, sub)
    if spec.get('headset'):
        for o in cap(p, w)[1:]:
            q = verts(o); upright(o); m, t, pr = nodes('headset', .35); pr.inputs['Base Color'].default_value = (.03, .032, .036, 1); o.data.materials.append(m)
            b = o.modifiers.new('b', 'BEVEL'); b.width = .002; b.segments = 2
        bpy.data.objects.remove(bpy.data.objects['cap'])
    bare = spec.get('wear') != 'race'
    if bare and spec.get('hair') not in (None, 'none', 'shaved', 'crop'):
        h = spec['hair']; tex = next(x for x in sorted(os.listdir(DATA + 'textures')) + sorted(os.listdir(DATA + 'web/textures')) if x.startswith('hair_' + h + '.'))
        worn('hair', 'hair_' + h, hair_mat(tex, spec.get('colour', 'dark')))
    if bare:
        m, tr, pr = nodes('eye', .02); im = image(tr, 'eyes_' + spec.get('eyes', 'brown') + '.png'); tr.links.new(im.outputs['Color'], pr.inputs['Base Color']); tr.links.new(im.outputs['Alpha'], pr.inputs['Alpha']); pr.inputs['Coat Weight'].default_value = .6
        worn('eye', 'eyes_high-poly', m, 0)
        brow = spec.get('brow', '001'); worn('brow', 'eyebrows_eyebrow' + brow, hair_mat('eyebrows_eyebrow' + brow + '.png', spec.get('brow_colour', 'dark' if spec.get('colour', 'dark') in ('jet', 'dark', 'pepper') else 'brown')))
        worn('lash', 'eyelashes_eyelashes01', hair_mat('eyelashes_eyelashes01.png', 'jet'))
    painted = []
    wear = spec.get('wear') or ('male_casualsuit03' if spec['sex'] == 'male' else 'female_elegantsuit01')
    if isinstance(wear, str) and wear in CUTS:
        painted.append(team_wear(wear, v, M, j))
    elif wear == 'race':
        # A driver. Never without the helmet: the ones on the grid carry real people's names.
        o = suit(p, w, v, 3, spec.get('folds', 1.5), jacket=True); upright(o); painted.append(o)
        g = gloves(p, w, 2); upright(g); painted.append(g)
        posed = lid(p, v, w, M); painted.append(posed)
        if spec.get('arms') == 'raised':
            trophy(joints(p))
    elif wear == 'overalls':
        o = suit(p, w, v, 3, spec.get('folds', 1.9), jacket=True); upright(o); painted.append(o)
        assert np.ptp(verts(o)[:, 2]) > .9, 'the clothes did not come out the right size'
    else:
        for part in wear:
            file, tint = part if isinstance(part, tuple) else (part, None)
            have = set(os.listdir(DATA + 'textures')) | set(os.listdir(DATA + 'web/textures'))
            nm = 'outfit_' + file + '_normal.jpg'; tx = next(x for x in ('outfit_' + file + e for e in ('.jpg', '.png')) if x in have)
            worn('wear', 'outfit_' + file, cloth(file, file=tx, normal=nm if nm in have else None, tint=tint))
    if spec.get('glasses'):
        glasses(v, M, w, spec)
    return v, p, painted, j


def lid(p, v, w, M):
    """The helmet, carrying where on the shell each point is so the game can paint any design on it."""
    a, u = 160, 110; J = joints(v)
    h = v[(share(w, 'head') > .8) & (np.arange(len(v)) < 13380)] * .1; skull = h[h[:, 1] > h[:, 1].max() - .16]
    mid = np.array([0, h[:, 1].max() - .100, (skull[:, 2].min() + skull[:, 2].max()) / 2 + .006])
    az = np.tile(np.arange(a) / a, u + 1); el = np.repeat(np.arange(u + 1) / u, a); turn = 2 * math.pi * az - math.pi
    y = -.152 + .290 * np.sin(math.pi / 2 * el)
    up = np.maximum(y, 0) / .138; down = np.maximum(-y, 0) / .15; front = np.maximum(0, np.cos(turn))
    size = (1 - up.clip(0, 1) ** 2.35) ** (1 / 2.15) * (1 - .19 * down ** 1.9)
    cs, sn = np.cos(turn), np.sin(turn); k = 2 / 2.25; sq = lambda x: np.sign(x) * np.abs(x) ** k
    q = np.stack([.127 * sq(sn) * size, y, np.where(cs > 0, .150, .152) * sq(cs) * size], 1)
    q[:, 2] += .026 * front ** 2 * smooth(.0, .75, down) - .010 * front * up ** 2                                      # chin bar out, brow back
    q[:, 2] -= .022 * np.maximum(0, -cs) ** 2 * smooth(.35, 1, down)                                                     # tucked in at the nape
    wide = np.abs(turn); top, low = .046 - .012 * smooth(.5, 1.3, wide), -.040 + .012 * smooth(.4, 1.3, wide)
    visor = (wide < 1.30) & (y < top) & (y > low); rim = (wide < 1.36) & (y < top + .010) & (y > low - .010)
    n = np.stack([sn, 0 * sn, cs], 1); q += n * np.where(visor, -.0015, np.where(rim, .0022, 0))[:, None]
    ridge = np.exp(-((y - top - .016) / .006) ** 2) * smooth(1.2, .9, wide); q += n * (ridge * .003)[:, None]
    f = [[r * a + i, r * a + (i + 1) % a, (r + 1) * a + (i + 1) % a, (r + 1) * a + i] for r in range(u) for i in range(a)]
    me = bpy.data.meshes.new('lid'); o = bpy.data.objects.new('lid', me); S.collection.objects.link(o)
    me.from_pydata((q + mid).tolist(), [], f)
    for name, value in (('az', az), ('el', (y + .152) / .290), ('shell', (~rim).astype(float)), ('visor', visor.astype(float)), ('gloss', np.ones(len(q)))):
        attribute(o, name, value)
    move(o, skin_one((q + mid) * 10, np.array(M[NAMES.index('head')])) * .1); upright(o); o['helmet'] = 1
    s = o.modifiers.new('s', 'SUBSURF'); s.levels = s.render_levels = 1
    return o


def skin_one(q, m):
    return (np.c_[q, np.ones(len(q))] @ m.T)[:, :3]


def trophy(J):
    """A plain silver cup between the hands. Nobody's in particular."""
    a, b = J['wrist.L____head'] * .1, J['wrist.R____head'] * .1; at = (a + b) / 2 + [0, .03, .02]
    prof = [(.0, -.05), (.052, -.05), (.052, -.035), (.03, -.028), (.014, -.01), (.012, .03), (.03, .05), (.062, .085), (.078, .14), (.082, .20), (.086, .205), (.078, .207), (.07, .15), (.0, .10)]
    n = 48; pts, f = [], []
    for r, y in prof:
        pts += [(at + [r * math.sin(t), y, r * math.cos(t)]).tolist() for t in np.linspace(0, 2 * math.pi, n, endpoint=False)]
    for i in range(len(prof) - 1):
        f += [[i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k] for k in range(n)]
    m, t, pr = nodes('silver', .16); pr.inputs['Metallic'].default_value = 1; pr.inputs['Base Color'].default_value = (.86, .85, .82, 1)
    me = bpy.data.meshes.new('cup'); me.from_pydata(to_world(np.array(pts) * 10).tolist(), [], f); me.materials.append(m); o = bpy.data.objects.new('cup', me); S.collection.objects.link(o); me.shade_smooth()


def glasses(v, M, w, spec):
    J = joints(v); parts = []
    m, t, pr = nodes('frame', .28); pr.inputs['Base Color'].default_value = (*spec.get('frame', (.02, .02, .022)), 1); pr.inputs['Coat Weight'].default_value = .4
    if spec['glasses'] == 'thin':
        pr.inputs['Base Color'].default_value = (.5, .48, .45, 1); pr.inputs['Metallic'].default_value = 1
    g, gt, gp = nodes('lens', .0); gp.inputs['Transmission Weight'].default_value = 1; gp.inputs['IOR'].default_value = 1.02; gp.inputs['Alpha'].default_value = .12
    head = np.array(M[NAMES.index('head')])
    r = .0010 if spec['glasses'] == 'thin' else .0016
    sq = 2.0 if spec['glasses'] == 'round' else 3.6
    wx, hy = (.0225, .0215) if spec['glasses'] == 'round' else (.0250, .0165)
    def place(a):
        a = np.asarray(a) * 10; a = (np.c_[a, np.ones(len(a))] @ head.T)[:, :3]; return to_world(a)
    def tube(pts, rad, closed=False):
        c = bpy.data.curves.new('g', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = rad; c.bevel_resolution = 3
        s = c.splines.new('POLY'); q = place(pts); s.points.add(len(q) - 1); s.points.foreach_set('co', np.c_[q, np.ones(len(q))].ravel()); s.use_cyclic_u = closed
        o = bpy.data.objects.new('g', c); c.materials.append(m); S.collection.objects.link(o)
    eyes = {}
    for s_ in 'LR':
        e = J[f'eye.{s_}____head'] * .1; sgn = np.sign(e[0]); c = e + [sgn * .0015, -.003, .030]; eyes[s_] = c
        a = np.linspace(0, 2 * math.pi, 48, endpoint=False); cs, sn = np.cos(a), np.sin(a)
        ring = np.stack([c[0] + wx * np.sign(cs) * np.abs(cs) ** (2 / sq), c[1] + hy * np.sign(sn) * np.abs(sn) ** (2 / sq), c[2] - np.abs((c[0] + wx * cs) * 10) ** 2 * .0035], 1)
        tube(ring, r, True)
        me = bpy.data.meshes.new('lens'); me.from_pydata(place(ring).tolist(), [], [list(range(48))]); me.materials.append(g); o = bpy.data.objects.new('lens', me); S.collection.objects.link(o)
        out = c + [sgn * wx, hy * .35, -.004]; tube([out, out + [sgn * .004, .0, -.012], [sgn * .076, out[1] - .001, e[2] - .045], [sgn * .077, out[1] - .008, e[2] - .085]], r * .9)
    a, b = eyes['L'], eyes['R']; mid = (a + b) / 2
    tube([[np.sign(a[0]) * (abs(a[0]) - wx), a[1] + .004, a[2]], mid + [0, .007, .002], [np.sign(b[0]) * (abs(b[0]) - wx), b[1] + .004, b[2]]], r)


def light(j, p):
    eye = to_world(((j['eye.L____head'] + j['eye.R____head']) / 2)[None])[0]
    w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; b = w.node_tree.nodes['Background']; b.inputs[0].default_value = (.62, .72, .90, 1); b.inputs[1].default_value = .22

    def area(loc, e, size, col=(1, 1, 1), at=(0, 0, -.12)):
        l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.size = size; l.color = col
        o = bpy.data.objects.new('l', l); o.location = Vector(eye) + Vector(loc); S.collection.objects.link(o)
        o.rotation_euler = (Vector(eye) + Vector(at) - o.location).to_track_quat('-Z', 'Y').to_euler()
    area((-1.05, -1.35, .75), 34, .75, (1, .955, .90))      # key, high and to the left
    area((1.5, -1.0, .05), 7.5, 1.6, (.86, .92, 1))         # fill
    area((1.0, 1.15, .75), 42, .6, (.90, .95, 1))           # rim, from behind
    area((-1.2, 1.0, .3), 16, .5, (1, .97, .93))
    return eye


def camera(eye, drop, height, w, h, yaw=0.):
    c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); S.collection.objects.link(o); S.camera = o
    dist = 2.6; c.sensor_fit = 'VERTICAL'; c.sensor_height = 24; c.lens = 24 * dist / height
    a = math.radians(yaw); at = Vector((eye[0] * .5, eye[1] + .03, eye[2] - drop)); o.location = at + Vector((math.sin(a) * dist, -math.cos(a) * dist, .03)); o.rotation_euler = (at - o.location).to_track_quat('-Z', 'Y').to_euler()
    S.render.resolution_x, S.render.resolution_y = round(w * SCALE), round(h * SCALE)


COLOURS = [TEAM, ACCENT]


def zone(ob):
    """Which of the team's two colours each point of the clothes wears."""
    c = np.array([a.color[:3] for a in ob.data.color_attributes[0].data])
    return c


def render(path, samples):
    S.cycles.samples = samples; S.render.filepath = path; bpy.ops.render.render(write_still=True)


def shoot(name, spec):
    global S
    bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene
    import kit; kit.S = S
    v, p, painted, j = build(spec)
    jp = {k: p[i].mean(0) for k, i in BASE.meta['joints'].items()}
    eye = light(jp, p)
    S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.use_denoising = True; S.render.film_transparent = True
    S.cycles.max_bounces = 6; S.cycles.transparent_max_bounces = 24; S.cycles.seed = 3
    S.view_settings.view_transform = 'Raw'; S.render.image_settings.file_format = 'OPEN_EXR'; S.render.image_settings.color_mode = 'RGBA'; S.render.image_settings.color_depth = '16'
    camera(eye, spec.get('drop', .15), spec.get('height', .64), 640, 720, spec.get('yaw', 0))
    return painted, eye


if __name__ == '__main__':
    from portrait_paint import finish
    for name in (list(CAST) if WHO == 'all' else WHO.split(',')):
        painted, eye = shoot(name, CAST[name])
        finish(name, CAST[name], painted, OUT, SAMPLES, render)
        print('done', name, flush=True)
