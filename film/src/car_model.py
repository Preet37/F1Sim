"""Blender: assembles build/car_shape.npz into a car with the part names the film animates (STEER_, SPIN_, HUB_, FLAP_, POD, RAINLIGHT_)."""
import bpy, numpy as np, os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from config import BUILD
X0, X1, W = -2.6, 3.2, 4096; S = W / (X1 - X0); HS, HT, HW = int(1.1 * S), int(1.8 * S), 320; HH = 2 * HS + HT + HW
def uv_of(name, V, F, w):
    P = V[F].astype('f8'); n = np.cross(P[:, 1] - P[:, 0], P[:, -1] - P[:, 0]); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12; x, y, z = P[..., 0], P[..., 1], P[..., 2]
    if name.startswith('Tyre'):
        nu, m = 160, len(V) // 160; j = F % m; i = F // m; i = np.where((i == 0) & (i.max(1, keepdims=True) > 100), nu, i); return i / nu, j / (m - 1)
    if name in ('RWMain', 'RWFlap'):
        lo, hi = V[:, 0].min(), V[:, 0].max(); k = (x - lo) / (hi - lo); up = (n[:, 2] > 0)[:, None]; fl = name == 'RWFlap'; b, h = (150, 170) if not fl else (0, 0); r0, r1 = (15, 195) if not fl else (200, 290); v = r0 + (r1 - r0) * k; u = np.where(up, .5 + y, 1.5 - y) * S; return u / W, 1 - (HH - HW + v) / HH
    side = (np.abs(n[:, 2]) < .80) if not name.startswith('FW') or name == 'FWEnd' else np.zeros(len(n), bool)
    if name in ('Body', 'Ducts'): cx, cy = x.mean(1), np.abs(y.mean(1)); side = np.where(cx > .98, np.abs(n[:, 2]) < .72, (np.abs(n[:, 2]) < .985) | (cx < .9))
    left = y.mean(1) > 0; u = np.where(side & left, X1 - x.T, x.T - X0).T * S; v = np.where(side, np.where(left, 0, HS) + (1.1 - z.T) * S, 2 * HS + (.9 - y.T) * S).T; return u / W, 1 - v / HH
def material(kind, k):
    n = {'PAINT': f'PAINT_{k}', 'TYRE': f'TYRE_{k}', 'RAINLAMP': f'RAINLAMP_{k}'}.get(kind, f'{kind}_{k}')
    if n in bpy.data.materials: return bpy.data.materials[n]
    m = bpy.data.materials.new(n); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; q = lambda **kw: [setattr(b.inputs[a.replace('_', ' ')], 'default_value', (*v, 1) if isinstance(v, tuple) else v) for a, v in kw.items()]; img = lambda f, c='sRGB': (lambda i: (setattr(i.image, 'colorspace_settings', None) if False else None, i)[1])(t.nodes.new('ShaderNodeTexImage'))
    def tex(f, c='sRGB'): i = t.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(os.path.join(BUILD, 'tex', f), check_existing=True); i.image.colorspace_settings.name = c; return i.outputs[0]
    acc = {'A': (.42, .62, .02), 'B': (.02, .16, .75)}[k]
    if kind == 'PAINT': mx = t.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; at = t.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'ink'; mr = t.nodes.new('ShaderNodeMapRange'); mr.inputs[1].default_value = .0002; mr.inputs[2].default_value = .0014; t.links.new(at.outputs['Fac'], mr.inputs[0]); t.links.new(mr.outputs[0], mx.inputs['Factor']); I = [i for i in mx.inputs if i.type == 'RGBA']; t.links.new(tex(f'livery_{k}.png'), I[0]); I[1].default_value = (.004, .004, .004, 1); t.links.new([o for o in mx.outputs if o.type == 'RGBA'][0], b.inputs['Base Color']); q(Roughness=.32, Coat_Weight=1., Coat_Roughness=.04, Specular_IOR_Level=.5)
    elif kind == 'TYRE':
        t.links.new(tex('tyre_col.png'), b.inputs['Base Color']); bp = t.nodes.new('ShaderNodeBump'); bp.inputs['Distance'].default_value = .008; bp.inputs['Strength'].default_value = .9; t.links.new(tex('tyre_hgt.png', 'Non-Color'), bp.inputs['Height']); t.links.new(bp.outputs[0], b.inputs['Normal']); q(Roughness=.55, Coat_Weight=.35, Coat_Roughness=.22, Coat_IOR=1.33)
    elif kind == 'CARBON':
        c = t.nodes.new('ShaderNodeTexCoord'); w = t.nodes.new('ShaderNodeTexChecker'); w.inputs['Scale'].default_value = 170.; w.inputs[1].default_value = (.010, .010, .011, 1); w.inputs[2].default_value = (.020, .020, .022, 1); t.links.new(c.outputs['Object'], w.inputs[0]); t.links.new(w.outputs[0], b.inputs['Base Color']); q(Roughness=.38, Coat_Weight=1., Coat_Roughness=.06)
    elif kind == 'RAINLAMP':
        t.nodes.clear(); o = t.nodes.new('ShaderNodeOutputMaterial'); e = t.nodes.new('ShaderNodeEmission'); e.name = 'LAMP'; e.inputs[0].default_value = (1, .012, .008, 1); e.inputs[1].default_value = .1; t.links.new(e.outputs[0], o.inputs[0])
    else: q(**dict(BLACK=dict(Base_Color=(.004,) * 3, Roughness=.8), HALO=dict(Base_Color=(.012, .012, .014), Roughness=.30, Coat_Weight=1., Coat_Roughness=.05), RIM=dict(Base_Color=(.030, .031, .034), Roughness=.30, Metallic=.8, Coat_Weight=.2), COVER=dict(Base_Color=(.014, .014, .015), Roughness=.34, Coat_Weight=.7, Coat_Roughness=.1), ACCENT=dict(Base_Color=acc, Roughness=.3, Coat_Weight=.6), WOOD=dict(Base_Color=(.10, .07, .045), Roughness=.7), MIRROR=dict(Base_Color=(.7, .72, .75), Metallic=1., Roughness=.05), VISOR=dict(Base_Color=(.012, .014, .02), Roughness=.05, Metallic=.6, Coat_Weight=1.), SUIT=dict(Base_Color=(.05, .05, .055), Roughness=.8), HELMET=dict(Base_Color={'A': (.75, .78, .78), 'B': (.80, .62, .03)}[k], Roughness=.2, Coat_Weight=1., Coat_Roughness=.03), TCAM=dict(Base_Color={'A': (.012, .012, .013), 'B': (.72, .88, .02)}[k], Roughness=.35, Coat_Weight=1.))[kind])
    if kind == 'HELMET':      # crown stripe, side flashes and a dark chin, drawn in the helmet's own coordinates
        c = t.nodes.new('ShaderNodeTexCoord'); sp = t.nodes.new('ShaderNodeSeparateXYZ'); t.links.new(c.outputs['Object'], sp.inputs[0]); M = lambda op, a, v=None: (lambda n: ([t.links.new(q, n.inputs[i]) if hasattr(q, 'links') else setattr(n.inputs[i], 'default_value', q) for i, q in enumerate((a, v)) if q is not None], n.outputs[0])[1])((lambda n: (setattr(n, 'operation', op), n)[1])(t.nodes.new('ShaderNodeMath')))
        x, y, z = sp.outputs; ax = M('ABSOLUTE', x); crown = M('LESS_THAN', ax, .022); edge = M('LESS_THAN', M('ABSOLUTE', M('SUBTRACT', ax, .034)), .006); fl = M('LESS_THAN', M('ABSOLUTE', M('SUBTRACT', M('ADD', z, M('MULTIPLY', y, .55)), .012)), .020); chin = M('LESS_THAN', z, -.062); prev = b.inputs['Base Color'].default_value[:]; src = None
        for f, col in ((M('MAXIMUM', fl, crown), {'A': (0, .23, .20, 1), 'B': (.80, .10, .01, 1)}[k]), (edge, (.02, .02, .025, 1)), (chin, (.02, .02, .025, 1))):
            mx = t.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; I = [i for i in mx.inputs if i.type == 'RGBA']; t.links.new(f, mx.inputs['Factor']); I[1].default_value = col
            if src is None: I[0].default_value = prev
            else: t.links.new(src, I[0])
            src = [o for o in mx.outputs if o.type == 'RGBA'][0]
        t.links.new(src, b.inputs['Base Color'])
    return m
def make(k, coll=None):
    coll = coll or bpy.context.scene.collection; d = np.load(os.path.join(BUILD, 'car_shape.npz'), allow_pickle=True); names = sorted({q.split('|')[0] for q in d.files}); new = []; E = {}
    def empty(n, loc, par=None): o = bpy.data.objects.new(n, None); coll.objects.link(o); o.parent = par; o.location = loc; E[n] = o; new.append(o); return o
    root = empty('CAR', (0, 0, 0)); empty('POD', (0, -.33, .772), root); empty('FLAP_R', (0, 2.27, .88), root)      # Blender side: y_b = -x, x_b = y
    for t, x, y in (('FL', 1.8, .80), ('FR', 1.8, -.80), ('RL', -1.8, .78), ('RR', -1.8, -.78)): h = empty(('STEER_' if t[0] == 'F' else 'HUB_') + t, (y, -x, .36), root); empty('SPIN_' + t, (0, 0, 0), h)
    def add(n, par, flip=False, tag=''):
        g = lambda q: d[f'{n}|{q}']; V = g('V').astype('f8').copy(); F = g('F'); N = g('N'); N = N.copy() if N.ndim == 2 else None; w = str(g('mat')); u, v = uv_of(n, V, F, None)
        if flip: V = V * [1, -1, 1]; F = F[:, ::-1]; u, v = u[:, ::-1], v[:, ::-1]
        m = bpy.data.meshes.new(n); B = lambda q: np.stack([q[:, 1], -q[:, 0], q[:, 2]], -1); c = F.shape[1]; m.vertices.add(len(V)); m.vertices.foreach_set('co', B(V).astype('f4').ravel()); m.loops.add(F.size); m.loops.foreach_set('vertex_index', F.astype('i4').ravel()); m.polygons.add(len(F)); m.polygons.foreach_set('loop_start', np.arange(len(F), dtype='i4') * c); l = m.uv_layers.new(name='UV'); l.data.foreach_set('uv', np.stack([u, v], -1).astype('f4').ravel()); m.materials.append(material(w, k)); m.update(calc_edges=True)
        if f'{n}|ink' in d.files: m.attributes.new('ink', 'FLOAT', 'POINT').data.foreach_set('value', d[f'{n}|ink'])
        if N is not None: m.shade_smooth(); m.normals_split_custom_set_from_vertices(B(N).tolist())
        elif bool(g('smooth')): m.shade_smooth(); m.set_sharp_from_angle(angle=math.radians(38))
        o = bpy.data.objects.new(n + tag, m); coll.objects.link(o); o.parent = par; new.append(o); return o
    for n in names:
        p = str(d[f'{n}|parent'])
        if p in ('F', 'R'):
            for sd in 'LR': add(n, E[f'SPIN_{p}{sd}'], sd == 'R', '_' + p + sd)
        elif p in ('HF', 'HR'):
            for sd in 'LR': add(n, E[('STEER_F' if p == 'HF' else 'HUB_R') + sd], sd == 'R', '_' + sd)
        else: add(n, E[p] if p else root)
    return root, new
