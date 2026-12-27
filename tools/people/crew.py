"""Packs a person for the game: <who>.bin, <who>-kit.webp and <who>-folds.webp.

    PEOPLE_DATA=.../ara3d-data/assets python crew.py <crew|staff> <out folder>

`crew` is the mechanic who does the stop, in a helmet. `staff` is everybody else:
bare hands and face, a team cap and a headset.

The figure is drawn in the pose it was built in; the game bends it at the ten
parts `CrewFigure.ts` already poses.
"""
import sys
from kit import *

WHO, OUT = sys.argv[-2], sys.argv[-1].rstrip('/') + '/'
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


STAFF = WHO == 'staff'


def parts(fine):
    ps = [suit(v, w, v, 2 if fine else 1), boots(v, w)]
    if STAFF:
        ps += [*cap(v, w), *([] if fine else [bare(v, w)])]
    else:
        ps += [gloves(v, w), helmet(v, w, 72, 48)]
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
high = join(fine)
low = {}
ps = parts(False)
for o, k in zip(ps, (.58, .06, .06, .05, .25) if STAFF else (.70, .06, .13, .11)):
    shrink(o, 5200 * k)
low['near'] = join(ps)

# Paint and folds, off the fine figure onto the light one.
near = low['near']
bpy.ops.object.select_all(action='DESELECT'); near.select_set(True); bpy.context.view_layer.objects.active = near
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(70), island_margin=.006, correct_aspect=True, scale_to_bounds=False)
bpy.ops.object.mode_set(mode='OBJECT')
far = low['far'] = near.copy(); far.data = near.data.copy(); bpy.context.scene.collection.objects.link(far); shrink(far, 1700); far.hide_render = True

lm = bpy.data.materials.new('low'); lm.use_nodes = True; near.data.materials.append(lm)
hold = lm.node_tree.nodes.new('ShaderNodeTexImage'); lm.node_tree.nodes.active = hold
bpy.ops.object.select_all(action='DESELECT'); high.select_set(True); near.select_set(True); bpy.context.view_layer.objects.active = near
S.render.bake.use_selected_to_active = True; S.render.bake.cage_extrusion = .012 if STAFF else .03; S.render.bake.max_ray_distance = .03 if STAFF else .07; S.render.bake.margin = 6
import PIL.Image as I
for file, kind in (('kit', 'EMIT'), ('folds', 'NORMAL')):
    im = bpy.data.images.new(file, 1024, 1024); im.colorspace_settings.name = 'Non-Color'; hold.image = im
    bpy.ops.object.bake(type=kind)
    px = np.array(im.pixels[:]).reshape(1024, 1024, 4)[::-1, :, :3]
    I.fromarray((px.clip(0, 1) * 255 + .5).astype('u1')).save(OUT + WHO + '-' + file + '.webp', quality=88, method=6)

J = joints(v)
ground = min(verts(near)[:, 2])
R = lambda k: (J[k] * .1 - [0, ground, 0]).tolist()
rest = {'hip': ((np.array(R('upperleg01.L____head')) + R('upperleg01.R____head')) / 2).tolist(),
        **{k: [R(f'{b}.R____head'), R(f'{b}.L____head')] for k, b in (('knee', 'lowerleg01'), ('ankle', 'foot'), ('shoulder', 'upperarm01'), ('elbow', 'lowerarm01'), ('hand', 'wrist'))},
        'neck': R('neck01____head')}
blob, meta = b'', {'rest': rest, 'lods': []}


def put(arr):
    global blob
    blob += b'\0' * (-len(blob) % 4); at = len(blob); blob += arr.tobytes(); return [at, arr.size]


for name in ('near', 'far'):
    ob = low[name]; me = ob.data; me.calc_loop_triangles()
    p = verts(ob); p = np.stack([p[:, 0], p[:, 2] - ground, -p[:, 1]], 1)
    g = {x.index: x.name for x in ob.vertex_groups}
    sw = np.zeros((len(p), 10))
    for i, vert in enumerate(me.vertices):
        for x in vert.groups:
            nm = g[x.group]; side = 1 if nm.endswith('.L') else 0
            hit = next((k for k, s in enumerate(SLOTS) if s and nm.startswith(s)), 2)
            sw[i, [0 + side, 2 + side, 4, 5, 6 + side, 8 + side][hit]] += x.weight
    order = np.argsort(-sw, 1)[:, :4]; k = np.take_along_axis(sw, order, 1); k /= k.sum(1, keepdims=True).clip(1e-6)
    loops = np.array([t.loops for t in me.loop_triangles]).ravel()
    vi = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', vi)
    uv = np.empty(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    nn = np.empty(len(me.vertices) * 3); me.vertex_normals.foreach_get('vector', nn); nn = nn.reshape(-1, 3); nn = np.stack([nn[:, 0], nn[:, 2], -nn[:, 1]], 1)
    kit = np.empty(len(me.vertices) * 4); me.color_attributes['kit'].data.foreach_get('color', kit); kit = kit.reshape(-1, 4)
    key = np.c_[vi[loops], (uv[loops] * 4096).round().astype(int)]
    uniq, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    pick, src = loops[first], uniq[:, 0]
    meta['lods'].append({'verts': len(uniq), 'position': put(p[src].astype('<f4').ravel()), 'normal': put((nn[src] * 127).round().astype('i1').ravel()),
                         'uv': put((np.stack([uv[pick][:, 0], 1 - uv[pick][:, 1]], 1).clip(0, 1) * 65535).round().astype('<u2').ravel()),
                         'slot': put(order[src].astype('u1').ravel()), 'share': put((k[src] * 255).round().astype('u1').ravel()), 'kit': put(np.c_[kit[src][:, :3].clip(0, 1) * 255, 255. * (kit[src][:, :3].min(1) > .9)].round().astype('u1').ravel()), 'index': put(inv.ravel().astype('<u2'))})
    print(name, len(uniq), 'verts', len(inv) // 3, 'tris')
head = json.dumps(meta, separators=(',', ':')).encode(); head += b' ' * (-len(head) % 4)
open(OUT + WHO + '.bin', 'wb').write(struct.pack('<I', len(head)) + head + blob)
