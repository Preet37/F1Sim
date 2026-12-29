"""Works out the light in a set and writes what the game loads.

    <set>.bin           the shapes, by group, and what each surface is made of
    <set>-prop-*.webp   one picture shared by the scanned models: d colour, n bumps, a (shade, rough, metal)
    <set>-sign.webp     everything printed
    <set>-<light>.webp  light on the big surfaces
    <set>-<light>.bin   light on everything else, by vertex
    <set>-<light>-around.webp   the room seen from where people stand, to light them by
    <set>-<light>-sky.webp      what is above everything outside, where there is an outside
    tile-<name>-d|n.webp        a photographed surface: colour; bumps in red and green, roughness in blue

Light is stored as its square root over RANGE, so eight bits are enough.
"""
import gzip
import math

from kit import *

SKY = 3072                                  # wide enough that a harbour is still a harbour in a wide shot
RANGE, LM, AROUND = 8., 1024, (256, 128)


def join(obs, name):
    """One object out of many, in world space, keeping their materials."""
    dep = C.evaluated_depsgraph_get(); ready = [(o, bpy.data.meshes.new_from_object(o.evaluated_get(dep), depsgraph=dep)) for o in obs]; made = []
    for o, me in ready:
        me.transform(o.matrix_world)
        if o.matrix_world.determinant() < 0:
            me.flip_normals()
        for l in [l for l in me.uv_layers][1:]:
            me.uv_layers.remove(l)
        if me.uv_layers:
            me.uv_layers[0].name = 'uv'
        else:
            me.uv_layers.new(name='uv')
        q = bpy.data.objects.new(name, me); C.collection.objects.link(q); made.append(q)
    bpy.ops.object.select_all(action='DESELECT')
    for q in made:
        q.select_set(True)
    C.view_layer.objects.active = made[0]
    if len(made) > 1:
        bpy.ops.object.join()
    o = C.object; o.name = name
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.quads_convert_to_tris(); bpy.ops.object.mode_set(mode='OBJECT')
    return o


def atlas(cells):
    """Where each picture goes. `cells` is {key: (w, h)}; the tallest are placed first."""
    order = sorted(cells, key=lambda k: (-cells[k][1], -cells[k][0], k))
    for side in (512, 1024, 2048, 4096):
        for high in (side // 2, side):
            at, x, y, row = {}, 0, 0, 0
            for k in order:
                w, h = cells[k]
                if x + w > side:
                    x, y, row = 0, y + row, 0
                at[k] = (x, y); x += w; row = max(row, h)
            if y + row <= high and max(w for w, _ in cells.values()) <= side:
                return at, side, high


def props_picture(mats, out, name):
    """Shares one picture between the scanned models. Gives back each material's place in it."""
    cells = {m.name: (json.loads(m['spec'])['cell'],) * 2 for m in mats}
    if not cells:
        return {}, (1, 1)
    at, W, H = atlas(cells); pics = dict(d=Image.new('RGB', (W, H), (128,) * 3), n=Image.new('RGB', (W, H), (128, 128, 255)), a=Image.new('RGB', (W, H), (255, 160, 0)))
    for m in mats:
        spec = json.loads(m['spec']); s = spec['cell']
        for k, f in spec['pics'].items():
            im = Image.open(f).convert('RGB').resize((s, s), Image.LANCZOS)
            if k == 'a' and '_rough' in f:
                g = im.getchannel(0); im = Image.merge('RGB', (Image.new('L', g.size, 255), g, Image.new('L', g.size, 0)))
            pics[k].paste(im, at[m.name])
    pics['d'].save(f'{out}/{name}-prop-d.webp', quality=82, method=6)
    pics['n'].resize((W // 2, H // 2), Image.LANCZOS).save(f'{out}/{name}-prop-n.webp', quality=80, method=6); pics['a'].resize((W // 2, H // 2), Image.LANCZOS).save(f'{out}/{name}-prop-a.webp', quality=76, method=6)
    return {k: (x / W, y / H, cells[k][0] / W, cells[k][1] / H) for k, (x, y) in at.items()}, (W, H)


def signs_picture(out, name):
    if not SIGNS:
        return []
    cells = {i: (im.width + 4, im.height + 4) for i, im in enumerate(SIGNS)}; at, W, H = atlas(cells); sheet_ = Image.new('RGB', (W, H))
    for i, im in enumerate(SIGNS):
        x, y = at[i]; sheet_.paste(im.resize((im.width + 4, im.height + 4)), (x, y)); sheet_.paste(im, (x + 2, y + 2))
    sheet_.save(f'{out}/{name}-sign.webp', quality=86, method=6)
    return [((at[i][0] + 2) / W, (at[i][1] + 2) / H, SIGNS[i].width / W, SIGNS[i].height / H) for i in range(len(SIGNS))]


def store(v):
    return (np.sqrt(np.clip(v, 0, RANGE) / RANGE) * 255 + .5).astype('u1')


def soften(px, cover):
    """Clears the grain from a picture of light, with the filter Cycles has for its own pictures."""
    import ctypes, glob, cv2
    img = np.ascontiguousarray(px, 'f4').copy(); h, w = img.shape[:2]
    # Past the edge of an island goes what is just inside it, so that no wall darkens at a corner.
    _, at = cv2.distanceTransformWithLabels((~cover).astype('u1'), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    colour = np.zeros((at.max() + 1, 3), 'f4'); colour[at[cover]] = img[cover]; img = np.ascontiguousarray(colour[at])
    lib = ctypes.CDLL(glob.glob(os.path.join(bpy.utils.resource_path('LOCAL'), '..', 'lib', 'libOpenImageDenoise.so.*'))[0]); P, Z = ctypes.c_void_p, ctypes.c_size_t
    lib.oidnNewDevice.restype = lib.oidnNewFilter.restype = P; lib.oidnNewDevice.argtypes = [ctypes.c_int]; lib.oidnNewFilter.argtypes = [P, ctypes.c_char_p]; lib.oidnSetSharedFilterImage.argtypes = [P, ctypes.c_char_p, P, ctypes.c_int, Z, Z, Z, Z, Z]
    for f in ('oidnCommitDevice', 'oidnCommitFilter', 'oidnExecuteFilter', 'oidnReleaseFilter', 'oidnReleaseDevice'):
        getattr(lib, f).argtypes = [P]
    lib.oidnGetDeviceError.argtypes = [P, ctypes.POINTER(ctypes.c_char_p)]
    d = lib.oidnNewDevice(1); lib.oidnCommitDevice(d); f = lib.oidnNewFilter(d, b'RT'); out = np.zeros_like(img)
    for name, q in ((b'color', img), (b'output', out)):
        lib.oidnSetSharedFilterImage(f, name, q.ctypes.data, 3, w, h, 0, 0, 0)
    lib.oidnSetFilterBool.argtypes = [P, ctypes.c_char_p, ctypes.c_bool]; lib.oidnSetFilterBool(f, b'hdr', True); lib.oidnCommitFilter(f); lib.oidnExecuteFilter(f); why = ctypes.c_char_p()
    if lib.oidnGetDeviceError(d, ctypes.byref(why)):
        raise RuntimeError(why.value)
    lib.oidnReleaseFilter(f); lib.oidnReleaseDevice(d); return np.clip(out, 0, None)


def bake(name, it, lights, out, samples):
    import time; t0 = time.time(); said = lambda *a: print(f'{time.time() - t0:6.1f}s', *a, flush=True)
    s = C.scene; s.render.bake.use_pass_direct = s.render.bake.use_pass_indirect = True; s.render.bake.use_pass_color = False
    kinds = {}
    for o in [o for o in bpy.data.objects if o.type == 'MESH']:
        kinds.setdefault('big' if o.get('big') else o.data.materials[0]['kind'], []).append(o)
    glow_, glass_ = kinds.pop('glow', []), kinds.pop('glass', [])
    big = join(kinds.pop('big'), 'big'); small = {k: join(v, k) for k, v in sorted(kinds.items())}
    lit = join(glow_, 'glow') if glow_ else None
    said('joined', {k: len(o.data.polygons) for k, o in small.items()}, len(big.data.polygons))
    for o in [o for o in bpy.data.objects if o.type == 'MESH' and o not in (big, lit, *small.values(), *glass_)]:
        bpy.data.objects.remove(o)
    # The big surfaces' own picture of the light. Near ones get more of it.
    me = big.data; lm = me.uv_layers.new(name='lm'); me.uv_layers.active = lm
    bpy.ops.object.select_all(action='DESELECT'); big.select_set(True); C.view_layer.objects.active = big
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(50), island_margin=0, scale_to_bounds=False, correct_aspect=False)
    bpy.ops.object.mode_set(mode='OBJECT'); shrink_far(me, np.mean([it['marks']['a'][:2], it['marks']['driver'][:2]], 0)); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(margin=.004, rotate=False); bpy.ops.object.mode_set(mode='OBJECT')
    said('unwrapped')
    places, _ = props_picture([m for m in small['prop'].data.materials] if 'prop' in small else [], out, name); prints = signs_picture(out, name)
    head, blob = dict(boards=[prints[i] for i in BOARDS], groups=[], tiles=[], marks={k: list(v) for k, v in it['marks'].items()}, lights=lamps_of(it), dims=dims_of(it)), bytearray()

    def put(a):
        blob.extend(b'\0' * (-len(blob) % 4)); at = len(blob); blob.extend(a.tobytes()); return [at, int(a.size)]
    order = {}
    for o in [big, *small.values(), *([lit] if lit else [])]:
        head_groups(o, o.name, head, put, places, prints, order)
    said('packed')
    target = bpy.data.images.new('lm', LM, LM, float_buffer=True); cover = None
    for m in me.materials:
        n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = target; m.node_tree.nodes.active = n; n.select = True
    for light in lights:
        dark(); it['light'](light); s.cycles.samples = samples; s.render.bake.margin = 6
        bpy.ops.object.select_all(action='DESELECT'); big.select_set(True); C.view_layer.objects.active = big; me.uv_layers.active = me.uv_layers['lm']
        s.render.bake.target = 'IMAGE_TEXTURES'; bpy.ops.object.bake(type='DIFFUSE', uv_layer='lm')
        px = np.array(target.pixels[:], 'f4').reshape(LM, LM, 4)[::-1]
        Image.fromarray(store(soften(px[..., :3], px[..., 3] > 0))).save(f'{out}/{name}-{light}.webp', quality=90, method=6)
        said('surfaces lit'); s.render.bake.target = 'VERTEX_COLORS'; buf = bytearray()
        for k, o in small.items():
            a = o.data.color_attributes.get('lit') or o.data.color_attributes.new(name='lit', type='FLOAT_COLOR', domain='CORNER'); o.data.color_attributes.active_color = a
            bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); C.view_layer.objects.active = o; s.cycles.samples = samples * 3
            bpy.ops.object.bake(type='DIFFUSE')
            c = np.empty(len(o.data.loops) * 4, 'f4'); a.data.foreach_get('color', c); buf += store(even(o, c.reshape(-1, 4)[:, :3])[order[k]]).tobytes()
        open(f'{out}/{name}-{light}.bin', 'wb').write(gzip.compress(bytes(buf), 9, mtime=0))
        around(s, it, f'{out}/{name}-{light}-around.webp', samples)
        said('lit', name, light)
    raw = json.dumps(head, separators=(',', ':')).encode(); raw += b' ' * (-len(raw) % 4)
    open(f'{out}/{name}.bin', 'wb').write(gzip.compress(struct.pack('<I', len(raw)) + raw + bytes(blob), 9, mtime=0))


def dims_of(it):
    found = {}
    for light in it['lights']:
        dark(); it['light'](light)
        if DIMS:
            found[light] = list(DIMS[0])
    return found


def lamps_of(it):
    """Every light of a place, whichever of them is being worked out now."""
    found = {}
    for light in it['lights']:
        dark(); it['light'](light); found[light] = [dict(l) for l in LAMPS]
    return found


def lamps_only(name, it, path):
    """Writes the marks and the lamps again, into a place that is already lit."""
    raw = open(path, 'rb').read(); packed = raw[:2] == b'\x1f\x8b'; raw = gzip.decompress(raw) if packed else raw; n = struct.unpack('<I', raw[:4])[0]; head = json.loads(raw[4:4 + n])
    head['lights'] = lamps_of(it); head['dims'] = dims_of(it); head['boards'] = [signs_picture(os.path.dirname(path), name)[i] for i in BOARDS]; head['marks'] = {k: list(v) for k, v in it['marks'].items()}
    new = json.dumps(head, separators=(',', ':')).encode(); new += b' ' * (-len(new) % 4); new = struct.pack('<I', len(new)) + new + raw[4 + n:]
    open(path, 'wb').write(gzip.compress(new, 9, mtime=0) if packed else new); print(name, list(head['lights']))


def shrink_far(me, here):
    """A stand across the pit lane needs less of the picture than the floor under your feet, and the far side of a wall none."""
    eyes = np.array([(here[0] + i * 1.6, here[1] + j * 1.6, k) for i in range(-3, 4) for j in range(-3, 4) for k in (.5, 1.6, 2.5)], 'f4')
    lm = me.uv_layers['lm']
    uv = np.empty(len(me.loops) * 2, 'f4'); lm.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    p = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', p); p = p.reshape(-1, 3); vi = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', vi)
    tri = np.arange(len(vi)).reshape(-1, 3); a = p[vi[tri]]; world_ = np.linalg.norm(np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]), axis=1) / 2
    e1, e2 = uv[tri[:, 1]] - uv[tri[:, 0]], uv[tri[:, 2]] - uv[tri[:, 0]]; drawn = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]) / 2 + 1e-12
    # Faces that touch in the picture are one island; work on them together.
    key = {}; root = list(range(len(tri)))

    def find(i):
        while root[i] != i:
            root[i] = root[root[i]]; i = root[i]
        return i
    for t in range(len(tri)):
        for l in tri[t]:
            k = (int(vi[l]), round(float(uv[l, 0]), 5), round(float(uv[l, 1]), 5)); other = key.setdefault(k, t); root[find(t)] = find(other)
    groups = {}
    for t in range(len(tri)):
        groups.setdefault(find(t), []).append(t)
    for ts in groups.values():
        c = a[ts].reshape(-1, 3); near = np.sqrt((np.clip(np.maximum(c.min(0), -c.max(0)), 0, None)[:2] ** 2).sum()); want = 1 / (1 + max(0, near - 3) * .35)
        out = np.cross(a[ts][:, 1] - a[ts][:, 0], a[ts][:, 2] - a[ts][:, 0]); mid = a[ts].mean(1)
        if ((eyes[:, None] - mid[None]) * out[None]).sum(2).max() <= 0:
            want = .02
        k = want * math.sqrt(world_[ts].sum() / drawn[ts].sum()) * .02; l = tri[ts].ravel(); m = uv[l].mean(0); uv[l] = (uv[l] - m) * k + m
    lm.data.foreach_set('uv', uv.ravel())


def even(o, c):
    """Corners that share a point and a direction share their light."""
    me = o.data; vi = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', vi); n = np.empty(len(me.loops) * 3, 'f4'); me.corner_normals.foreach_get('vector', n); n = n.reshape(-1, 3)
    key = np.c_[vi, (n * 6).round().astype(int)]; _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel(); total = np.zeros((inv.max() + 1, 3)); np.add.at(total, inv, c); return (total / np.bincount(inv)[:, None])[inv]


def head_groups(o, kind, head, put, places, prints, order):
    me = o.data; L = len(me.loops); vi = np.empty(L, int); me.loops.foreach_get('vertex_index', vi); p = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', p); p = p.reshape(-1, 3)[vi]
    n = np.empty(L * 3, 'f4'); me.corner_normals.foreach_get('vector', n); n = n.reshape(-1, 3); uv = np.empty(L * 2, 'f4'); me.uv_layers['uv'].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2).astype('f8')
    slot = np.empty(len(me.polygons), int); me.polygons.foreach_get('material_index', slot); slot = np.repeat(slot, 3); mats = list(me.materials); specs = [json.loads(m['spec']) for m in mats]
    lm = None
    if kind == 'big':
        lm = np.empty(L * 2, 'f4'); me.uv_layers['lm'].data.foreach_get('uv', lm); lm = lm.reshape(-1, 2)
    look = np.zeros((L, 4))
    for i, (m, sp) in enumerate(zip(mats, specs)):
        q = slot == i; k = m['kind']
        if not q.any():
            continue
        if k == 'flat':
            look[q] = [*(np.sqrt(np.clip(sp['c'], 0, 1)) * 255), round(sp['r'] * 15) * 16 + round(sp['m'] * 15)]
        elif k == 'glow':
            look[q] = [*(np.sqrt(np.clip(np.array(sp['c']), 0, 1)) * 255), min(255, sp['p'] * 32)]
        elif k == 'prop':
            x, y, w, h = places[m.name]; f = uv[q].reshape(-1, 3, 2); f = f - np.floor(f.min(1, keepdims=True) + 1e-6); f = np.clip(f.reshape(-1, 2), .002, .998); uv[q] = np.stack([x + f[:, 0] * w, y + (1 - f[:, 1]) * h], 1)
        elif k == 'sign':
            x, y, w, h = prints[sp['at']]; uv[q] = np.stack([x + uv[q][:, 0].clip(0, 1) * w, y + (1 - uv[q][:, 1].clip(0, 1)) * h], 1); look[q] = [0, 0, 0, min(255, sp['lit'] * 64)]
    # In the game x is right, y is up, and what was away from us is -z.
    p = np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1); n = np.stack([n[:, 0], n[:, 2], -n[:, 1]], 1); wanted = {}
    for i, (m, sp) in enumerate(zip(mats, specs)):
        wanted.setdefault(('tile:' + json.dumps(sp, sort_keys=True)) if m['kind'] == 'tile' else m['kind'], []).append(i)
    picks = []
    for g, ids in wanted.items():
        q = np.where(np.isin(slot, ids))[0]
        if not len(q):
            continue
        k = g.split(':')[0]; lo, hi = p[q].min(0), p[q].max(0); span = np.maximum(hi - lo, 1e-4); u0, u1 = uv[q].min(0), uv[q].max(0); us = np.maximum(u1 - u0, 1e-6)
        cols = [((p[q] - lo) / span * 65535).round().astype('<u2'), (n[q] * 127).round().astype('i1').astype('u1'), ((uv[q] - u0) / us * 65535).round().astype('<u2'), look[q].round().astype('u1')]
        if lm is not None:
            cols.append((np.stack([lm[q][:, 0], 1 - lm[q][:, 1]], 1).clip(0, 1) * 65535).round().astype('<u2'))
        every = np.concatenate([c.reshape(len(q), -1).astype('i4') for c in cols], 1); _, first, inv = np.unique(every, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
        # The order the triangles use them in, which packs smaller and draws faster.
        seen = np.full(len(first), -1); rank = []
        for j in inv:
            if seen[j] < 0:
                seen[j] = len(rank); rank.append(j)
        first = first[rank]; inv = seen[inv]; pick = q[first]; picks.append(pick)
        d = dict(kind=k, on=kind, count=len(first), lo=lo.tolist(), span=span.tolist(), u0=u0.tolist(), us=us.tolist(), position=put(np.c_[cols[0][first], np.zeros(len(first), '<u2')].astype('<u2').ravel()), normal=put(np.c_[(n[pick] * 127).round(), np.zeros(len(first))].astype('i1').ravel()), uv=put(cols[2][first].ravel()), index=put(inv.astype('<u2' if len(first) < 65536 else '<u4')), wide=len(first) >= 65536)
        if k in ('flat', 'glow', 'sign'):
            d['look'] = put(cols[3][first].ravel())
        if lm is not None:
            d['lm'] = put(cols[4][first].ravel())
        if k == 'tile':
            d['tile'] = json.loads(g[5:])
        head['groups'].append(d)
    if kind not in ('big', 'glow'):
        order[kind] = np.concatenate(picks)


def squash(px, path, quality=92):
    """Lamps and the sun go far past what a room does, so these keep a wider range."""
    Image.fromarray((np.sqrt(np.sqrt(np.clip(px, 0, 64) / 64)) * 255 + .5).astype('u1')).save(path, quality=quality, method=6)


def extras(name, it, lights, out):
    """The pictures that need no light worked out."""
    for m in [m for m in bpy.data.materials if m.get('kind') == 'tile']:
        tex = json.loads(m['spec'])['tex']; f = f'{out}/tile-{tex}'
        if os.path.exists(f + '-d.webp'):
            continue
        size = (1024, 1024); d = Image.open(f'{DATA}{tex}/d.jpg').convert('RGB').resize(size, Image.LANCZOS); d.save(f + '-d.webp', quality=78, method=6)
        r = next((q for q in ('r', 'a') if os.path.exists(f'{DATA}{tex}/{q}.jpg')), None); n = next((q for q in ('n',) if os.path.exists(f'{DATA}{tex}/{q}.jpg')), None)
        rough = Image.new('L', size, 255) if r is None else Image.open(f'{DATA}{tex}/{r}.jpg').convert('RGB').getchannel(1).resize(size, Image.LANCZOS)
        # Two numbers say which way a bump faces; the third is how rough it is there.
        x, y, _ = (Image.open(f'{DATA}{tex}/{n}.jpg').convert('RGB').resize(size, Image.LANCZOS) if n else Image.new('RGB', size, (128, 128, 255))).split()
        Image.merge('RGB', (x, y, rough)).save(f + '-n.webp', quality=80, method=6)
        print(tex, 'rough', r, 'bumps', n, flush=True)
    for light in lights:
        dark(); it['light'](light); t = C.scene.world.node_tree; e = next((n for n in t.nodes if n.type == 'TEX_ENVIRONMENT'), None); bg = next(n for n in t.nodes if n.type == 'BACKGROUND')
        if e is None:
            print(name, light, 'no sky', [round(v, 4) for v in bg.inputs[0].default_value[:3]], flush=True); continue
        # `h.hdr` is the same photo four times as sharp: too much to light a room with, right for looking at.
        fine = bpy.path.abspath(e.image.filepath).replace('/l.hdr', '/h.hdr'); im = bpy.data.images.load(fine, check_existing=True) if os.path.exists(fine) else e.image; w, h = im.size; px = np.array(im.pixels[:], 'f4').reshape(h, w, 4)[::-1, :, :3]
        turn = next(n for n in t.nodes if n.type == 'MAPPING').inputs[2].default_value[2]
        import cv2
        px = cv2.resize(px, (SKY, SKY // 2), interpolation=cv2.INTER_AREA) * bg.inputs[1].default_value
        # Turned here, so that the game can hang it straight.
        px = np.roll(px, int(round(turn / (2 * math.pi) * SKY)), 1); squash(px, f'{out}/{name}-{light}-sky.webp', 93); print(name, light, 'sky', flush=True)


def around(s, it, path, samples):
    c = bpy.data.cameras.new('p'); c.type = 'PANO'; c.panorama_type = 'EQUIRECTANGULAR'; o = bpy.data.objects.new('p', c); C.collection.objects.link(o); s.camera = o
    a, d = it['marks']['a'], it['marks']['driver']; o.location = ((a[0] + d[0]) / 2, (a[1] + d[1]) / 2, 1.45); o.rotation_euler = (math.pi / 2, 0, 0)
    s.render.resolution_x, s.render.resolution_y = AROUND; s.cycles.samples = samples * 2; s.render.image_settings.file_format = 'HDR'; f = f'/tmp/around-{os.getpid()}.hdr'; s.render.filepath = f; bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(f, check_existing=False); px = np.array(im.pixels[:], 'f4').reshape(AROUND[1], AROUND[0], 4)[::-1, :, :3]; bpy.data.images.remove(im); bpy.data.objects.remove(o)
    squash(px, path)
