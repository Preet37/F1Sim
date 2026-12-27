"""Turns three renders into the two small pictures the game loads."""
import os
import bpy, numpy as np
import PIL.Image as I
from human import DATA


def read(path):
    im = bpy.data.images.load(path, check_existing=False); w, h = im.size
    a = np.array(im.pixels[:], 'f4').reshape(h, w, 4)[::-1]; bpy.data.images.remove(im); os.remove(path)
    return a


def necktie(t, kit):
    """The tie is drawn on the same piece of cloth as the shirt, so it is told apart by where on that piece it lies."""
    def sum_(op, x, y):
        n = t.nodes.new('ShaderNodeMath'); n.operation = op
        for i, v in enumerate((x, y)):
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            else:
                t.links.new(v, n.inputs[i])
        return n.outputs[0]
    uv = t.nodes.new('ShaderNodeUVMap'); uv.uv_map = 'uv'; q = t.nodes.new('ShaderNodeSeparateXYZ'); t.links.new(uv.outputs[0], q.inputs[0]); u, v = q.outputs[0], q.outputs[1]
    k = t.nodes.new('ShaderNodeSeparateColor'); t.links.new(kit, k.inputs[0])
    off = sum_('ABSOLUTE', sum_('SUBTRACT', sum_('SUBTRACT', u, sum_('MULTIPLY', v, .43)), .0144), 0)
    on = sum_('MULTIPLY', sum_('LESS_THAN', off, .024), sum_('MULTIPLY', sum_('GREATER_THAN', v, .81), sum_('LESS_THAN', v, .93)))
    m = t.nodes.new('ShaderNodeMix'); m.data_type = 'RGBA'; t.links.new(sum_('MULTIPLY', on, k.outputs[2]), m.inputs['Factor']); t.links.new(kit, m.inputs[6]); m.inputs[7].default_value = (0, 1, 0, 1)
    return m.outputs[2]


def cloth(shade, zones, solid='', normal='', helmet=False, tie=False):
    """Team clothing with nothing on it but light. `shade` 0 or 1; stripes and trim keep their own colour."""
    m = bpy.data.materials.new('team'); m.use_nodes = True; t = m.node_tree; p = t.nodes['Principled BSDF']
    a = t.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'kit'; s = t.nodes.new('ShaderNodeSeparateColor'); kit = necktie(t, a.outputs['Color']) if tie else a.outputs['Color']; t.links.new(kit, s.inputs[0])
    if helmet:
        return shell(m, t, p, shade, zones)
    if zones:
        e = t.nodes.new('ShaderNodeEmission'); t.links.new(kit, e.inputs[0]); t.links.new(e.outputs[0], t.nodes['Material Output'].inputs[0]); return m
    base = t.nodes.new('ShaderNodeMix'); base.data_type = 'RGBA'; base.inputs[6].default_value = (.016, .017, .02, 1); base.inputs[7].default_value = (.62, .62, .63, 1); t.links.new(s.outputs[2], base.inputs['Factor'])
    add = t.nodes.new('ShaderNodeMath'); add.operation = 'ADD'; add.use_clamp = True; t.links.new(s.outputs[0], add.inputs[0]); t.links.new(s.outputs[1], add.inputs[1])
    team = t.nodes.new('ShaderNodeMix'); team.data_type = 'RGBA'; team.inputs[7].default_value = (.8 * shade,) * 3 + (1,); t.links.new(add.outputs[0], team.inputs['Factor']); t.links.new(base.outputs[2], team.inputs[6])
    out = team.outputs[2]
    if solid:
        # Seams, buttons and wear, from the garment's own grey picture.
        im = t.nodes.new('ShaderNodeTexImage'); im.image = bpy.data.images.load(DATA + 'textures/' + solid, check_existing=True); im.image.colorspace_settings.name = 'Non-Color'
        g = t.nodes.new('ShaderNodeRGBToBW'); t.links.new(im.outputs[0], g.inputs[0]); lift = t.nodes.new('ShaderNodeMapRange'); lift.inputs['From Min'].default_value = .25; lift.inputs['From Max'].default_value = .88; lift.inputs['To Min'].default_value = .2; t.links.new(g.outputs[0], lift.inputs['Value'])
        k = t.nodes.new('ShaderNodeVectorMath'); k.operation = 'SCALE'; t.links.new(out, k.inputs[0]); t.links.new(lift.outputs[0], k.inputs['Scale']); out = k.outputs[0]
    t.links.new(out, p.inputs['Base Color'])
    gloss = t.nodes.new('ShaderNodeAttribute'); gloss.attribute_name = 'gloss'; r = t.nodes.new('ShaderNodeMapRange'); r.inputs['To Min'].default_value = .74; r.inputs['To Max'].default_value = .16
    t.links.new(gloss.outputs['Fac'], r.inputs['Value']); t.links.new(r.outputs[0], p.inputs['Roughness']); t.links.new(gloss.outputs['Fac'], p.inputs['Coat Weight'])
    p.inputs['Specular IOR Level'].default_value = .3
    c = t.nodes.new('ShaderNodeTexCoord'); b = first = None
    for scale, strength, dist in ((1700, .28, .0006), (60, .22, .004), (17, .25, .010)):
        n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = 3; t.links.new(c.outputs['Object'], n.inputs['Vector'])
        q = t.nodes.new('ShaderNodeBump'); q.inputs['Distance'].default_value = dist
        k = t.nodes.new('ShaderNodeMath'); k.operation = 'MULTIPLY_ADD'; k.inputs[1].default_value = -strength; k.inputs[2].default_value = strength; t.links.new(gloss.outputs['Fac'], k.inputs[0]); t.links.new(k.outputs[0], q.inputs['Strength'])
        t.links.new(n.outputs['Fac'], q.inputs['Height'])
        first = q if b is None else first
        if b:
            t.links.new(b.outputs[0], q.inputs['Normal'])
        b = q
    if normal:
        n = t.nodes.new('ShaderNodeNormalMap'); im = t.nodes.new('ShaderNodeTexImage'); im.image = bpy.data.images.load(DATA + 'textures/' + normal, check_existing=True); im.image.colorspace_settings.name = 'Non-Color'
        t.links.new(im.outputs[0], n.inputs['Color']); first.inputs['Normal'].links or t.links.new(n.outputs[0], first.inputs['Normal'])
    t.links.new(b.outputs[0], p.inputs['Normal'])
    return m


def shell(m, t, p, shade, zones):
    """Lacquer and a dark visor. The third colour of the zone picture is the helmet's."""
    def value(name):
        a = t.nodes.new('ShaderNodeAttribute'); a.attribute_name = name; return a.outputs['Fac']
    if zones:
        c = t.nodes.new('ShaderNodeCombineColor'); e = t.nodes.new('ShaderNodeEmission')
        if zones == 'map':
            t.links.new(value('az'), c.inputs[0]); t.links.new(value('el'), c.inputs[1])
        t.links.new(value('visor' if zones == 'map' else 'shell'), c.inputs[2]); t.links.new(c.outputs[0], e.inputs[0]); t.links.new(e.outputs[0], t.nodes['Material Output'].inputs[0]); return m
    mix = t.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.inputs[6].default_value = (.010, .011, .013, 1); mix.inputs[7].default_value = (.8 * shade,) * 3 + (1,)
    t.links.new(value('shell'), mix.inputs['Factor']); t.links.new(mix.outputs[2], p.inputs['Base Color'])
    p.inputs['Roughness'].default_value = .24; p.inputs['Coat Weight'].default_value = 1; p.inputs['Coat Roughness'].default_value = .03
    return m


def curve(x):
    """Linear light to a stored byte: a soft shoulder, then the usual screen gamma."""
    x = np.maximum(x, 0); return np.where(x <= .0031308, x * 12.92, 1.055 * np.minimum(x, 1) ** (1 / 2.4) - .055)


def save(a, path, q):
    I.fromarray((a.clip(0, 1) * 255 + .5).astype('u1')).save(path, quality=q, method=6, exact=False)


def finish(name, spec, painted, out, samples, render):
    tmp = out + name + '-tmp'
    S = bpy.context.scene

    def dress(shade, zones=False):
        for o in painted:
            m = cloth(shade, zones, o.get('solid', ''), o.get('normal', ''), bool(o.get('helmet')), bool(o.get('tie')))
            o.data.materials.clear(); o.data.materials.append(m)
    dress(0); render(tmp + '0.exr', samples); dark = read(tmp + '0.exr')
    alpha = dark[..., 3:]
    save(np.concatenate([curve(dark[..., :3] / np.maximum(alpha, 1e-3) * spec.get('gain', 1.)), alpha], -1), out + name + '.webp', 84)
    if not painted:
        return
    dress(1); render(tmp + '1.exr', samples); white = read(tmp + '1.exr')
    # Which colour goes where: everything else is black, and hides what is behind it.
    black = bpy.data.materials.new('black'); black.use_nodes = True; t = black.node_tree; e = t.nodes.new('ShaderNodeEmission'); e.inputs[1].default_value = 0; t.links.new(e.outputs[0], t.nodes['Material Output'].inputs[0])
    for o in S.collection.objects:
        if o.type in ('MESH', 'CURVE') and o not in painted:
            for i, m in enumerate(o.data.materials):
                if m.name.startswith(('hair', 'lash', 'brow')):
                    continue
                if m.name.startswith('lens'):
                    o.hide_render = True
                o.data.materials[i] = black
        elif o.type == 'LIGHT':
            o.hide_render = True
    S.world.node_tree.nodes['Background'].inputs[1].default_value = 0
    S.cycles.use_denoising = False
    dress(0, True); render(tmp + '2.exr', 24); zone = read(tmp + '2.exr')[..., :3].clip(0, 1)
    gain = np.maximum(white[..., :3] - dark[..., :3], 0).mean(-1) / .8 / np.maximum(alpha[..., 0], 1e-3) * spec.get('gain', 1.)
    share = zone / np.maximum(alpha, 1e-3); lid = any(o.get('helmet') for o in painted)
    strips = np.concatenate([curve(gain * share[..., k]) for k in range(3 if lid else 2)], 1)
    save(strips, out + name + '-team.webp', 80)
    if lid:
        # Where on the shell each pixel is. One sample each and no blur, or a bearing of nought would be averaged with one of a full turn.
        S.render.filter_size = .01; S.cycles.pixel_filter_type = 'BOX'
        dress(0, 'map'); render(tmp + '3.exr', 1); a = read(tmp + '3.exr')
        I.fromarray((a[..., :3].clip(0, 1) * 255 + .5).astype('u1')).save(out + name + '-shell.webp', lossless=True, quality=100, method=6)
