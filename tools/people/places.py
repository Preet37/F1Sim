"""The places people talk in: pictures to stand behind a portrait.

Each is a small set built from boxes, lit, and shot well out of focus, the way
a camera sees whatever is behind the person it is looking at. Colours are kept
neutral so the game can wash the team's own colour over them.

    python places.py garage,paddock,office,pitwall,press,kart,road OUT_DIR [samples]
"""
import math
import random
import sys

import bpy
from mathutils import Vector

W, H = 800, 450


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.use_denoising = True
    s.cycles.max_bounces = 5
    s.render.resolution_x, s.render.resolution_y = W, H
    s.view_settings.view_transform = 'AgX'
    s.view_settings.look = 'AgX - Punchy'
    s.world = bpy.data.worlds.new('w')
    s.world.use_nodes = True
    return s


def sky(top, bottom, power):
    """A plain gradient, bright at the horizon."""
    n = bpy.context.scene.world.node_tree
    bg = n.nodes['Background']
    geo, sep, ramp = (n.nodes.new('ShaderNode' + k) for k in ('TexCoord', 'SeparateXYZ', 'ValToRGB'))
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = .48, .85
    ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = (*bottom, 1), (*top, 1)
    half = n.nodes.new('ShaderNodeMath')
    half.operation, half.inputs[1].default_value, half.inputs[2].default_value = 'MULTIPLY_ADD', .5, .5
    n.links.new(geo.outputs['Generated'], sep.inputs[0])
    n.links.new(sep.outputs['Z'], half.inputs[0])
    n.links.new(half.outputs[0], ramp.inputs[0])
    n.links.new(ramp.outputs[0], bg.inputs[0])
    bg.inputs[1].default_value = power


def paint(colour, rough=.5, glow=0.0, metal=0.0):
    key = f'{colour}{rough}{glow}{metal}'
    m = bpy.data.materials.get(key)
    if m:
        return m
    m = bpy.data.materials.new(key)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*colour, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if glow:
        b.inputs['Emission Color'].default_value = (*colour, 1)
        b.inputs['Emission Strength'].default_value = glow
    return m


def box(x, y, z, w, d, h, mat, turn=0.0):
    """Standing on z, centred on x and y."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z + h / 2), rotation=(0, 0, turn))
    o = bpy.context.object
    o.scale = (w, d, h)
    o.data.materials.append(mat)
    return o


def tube(x, y, z, r, h, mat, lie=False):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h, vertices=40, location=(x, y, z + h / 2),
                                        rotation=(math.pi / 2, 0, 0) if lie else (0, 0, 0))
    o = bpy.context.object
    o.data.materials.append(mat)
    bpy.ops.object.shade_smooth()
    return o


def ball(x, y, z, r, mat, squash=1.0):
    bpy.ops.mesh.primitive_ico_sphere_add(radius=r, subdivisions=3, location=(x, y, z))
    o = bpy.context.object
    o.scale = (1, 1, squash)
    o.data.materials.append(mat)
    bpy.ops.object.shade_smooth()
    return o


def lamp(x, y, z, w, d, power, colour=(1, 1, 1), at=None):
    l = bpy.data.lights.new('l', 'AREA')
    l.shape, l.size, l.size_y, l.energy, l.color = 'RECTANGLE', w, d, power, colour
    o = bpy.data.objects.new('l', l)
    o.location = (x, y, z)
    if at:
        o.rotation_euler = (Vector(at) - Vector((x, y, z))).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.collection.objects.link(o)


def sun(angle, height, power, colour):
    l = bpy.data.lights.new('s', 'SUN')
    l.energy, l.color, l.angle = power, colour, .02
    o = bpy.data.objects.new('s', l)
    o.rotation_euler = (math.radians(90 - height), 0, math.radians(angle))
    bpy.context.collection.objects.link(o)


def camera(z=1.5, lens=30, focus=1.6, stop=.95, look=(0, 8, 1.45), x=0.0):
    c = bpy.data.cameras.new('c')
    c.lens, c.dof.use_dof, c.dof.focus_distance, c.dof.aperture_fstop = lens, True, focus, stop
    o = bpy.data.objects.new('c', c)
    o.location = (x, 0, z)
    o.rotation_euler = (Vector(look) - Vector((x, 0, z))).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.collection.objects.link(o)
    bpy.context.scene.camera = o


WHITE, PALE, GREY, DARK, BLACK = (.72, .74, .77), (.42, .44, .48), (.16, .17, .19), (.045, .05, .06), (.012, .013, .016)
SCREEN, WARM, SKYBLUE = (.25, .55, .9), (1, .72, .42), (.35, .55, .8)


def tyres(x, y, n, turn=0.0):
    for i in range(n):
        tube(x, y, i * .34, .36, .32, paint(BLACK, .8))
        tube(x, y, i * .34 + .02, .22, .285, paint(PALE, .3, metal=.6))


def wheel(x, y, r=.36, w=.36):
    tube(x, y, r - w / 2, r, w, paint(BLACK, .7), lie=True).rotation_euler[2] = math.pi / 2
    tube(x, y, r - w / 2, r * .6, w + .02, paint(PALE, .25, metal=.8), lie=True).rotation_euler[2] = math.pi / 2


def car(x, y, body):
    """Nose towards the camera. Only ever seen as a blur, so only the big shapes."""
    start = len(bpy.data.objects)
    p, k = paint(body, .22), paint(BLACK, .35)
    for sx in (-.76, .76):
        wheel(x + sx, y, .36, .32)
        wheel(x + sx, y + 3.4, .36, .40)
    box(x, y - .2, .22, .34, 2.6, .30, p)
    box(x, y + 1.9, .10, 1.46, 2.2, .52, p)
    box(x, y + 2.5, .55, .5, 2.2, .52, p)
    box(x, y - 1.05, .10, 1.9, .5, .05, p)
    for sx in (-.94, .94):
        box(x + sx, y - 1.0, .08, .04, .6, .28, p)
        box(x + sx * .55, y + 4.1, .5, .04, .5, .5, k)
    box(x, y + 4.1, .86, 1.04, .4, .06, p)
    for sx in (-.28, .28):
        box(x + sx, y + 1.3, .78, .05, .9, .05, k)
    box(x, y + .85, .70, .05, .05, .2, k)
    return start


def garage():
    sky((.02, .02, .03), (.02, .02, .03), .3)
    box(0, 7, -.1, 16, 16, .1, paint((.10, .105, .115), .14))
    box(0, 10, 0, 16, .1, 4.2, paint((.20, .215, .24), .45))
    for i in range(-6, 7):
        box(i * 1.25, 9.92, 0, .04, .06, 3.2, paint(DARK, .5))
    # A stripe of light along the wall, and one along the floor.
    box(0, 9.86, 3.2, 16, .05, .10, paint((.9, .95, 1), .5, 14))
    box(0, 9.86, .02, 16, .05, .05, paint((.9, .95, 1), .5, 8))
    for i, x in enumerate((-6.2, -5.1, -4.0, -2.9, 3.0, 4.1, 5.2)):
        box(x, 9.3, 0, 1.04, .7, 1.05, paint(DARK, .3))
        for k in range(4):
            box(x, 8.93, .12 + k * .24, .92, .03, .19, paint((.5, .04, .03) if (i + k) % 5 == 0 else GREY, .3))
            box(x, 8.9, .2 + k * .24, .4, .03, .025, paint(WHITE, .2, metal=1))
    for x, w in ((-5.4, 1.2), (-3.9, 1.2), (3.6, 1.2), (5.1, 1.2)):
        box(x, 9.5, 1.55, w, .06, .72, paint(BLACK, .3))
        box(x, 9.46, 1.59, w - .08, .02, .64, paint((.03, .08, .16), .4, 1.5))
        for k in range(5):
            box(x - .1 + .05 * k, 9.44, 1.68 + k * .11, w * (.75 - .1 * k), .01, .03, paint((.35, .8, 1) if k % 2 else (1, .75, .3), .4, 9))
    tyres(-2.2, 7.9, 4)
    tyres(-1.45, 8.3, 3)
    tyres(2.35, 8.1, 4)
    car(.9, 6.6, (.34, .36, .40))
    for x in (-3.1, 0, 3.1):
        box(x, 6.4, 3.05, .16, 5.4, .05, paint((.95, .97, 1), .5, 12))
        lamp(x, 6.4, 3.0, .5, 5.4, 70, (.93, .97, 1))
    camera(look=(0, 8, 1.62), z=1.55, stop=.5)


def paddock():
    sky((.07, .15, .42), (1.0, .50, .24), .5)
    sun(-62, 13, 3.2, (1, .74, .48))
    box(0, 14, -.1, 60, 40, .1, paint((.13, .13, .14), .5))
    # Two rows of motorhomes with lit windows, and an avenue between them.
    for side, base in ((-1, -5.8), (1, 6.0)):
        for i in range(4):
            y = 8 + i * 7.2
            box(base * 1.15, y, 0, 5, 6.4, 6.2 - i * .3, paint(WHITE if i % 2 else GREY, .3))
            for level in (0.5, 3.4):
                for k in range(4):
                    box(base * 1.15 - side * 2.52, y - 2.3 + k * 1.5, level, .06, 1.25, 1.9, paint(WARM, .3, .9 if (i + k + int(level)) % 3 else .12))
            box(base * 1.15 - side * 2.7, y, 2.75, .7, 6.4, .12, paint(DARK, .4))
    r = random.Random(3)
    for i in range(9):
        x, y = r.choice((-1, 1)) * r.uniform(1.9, 2.9), 7 + i * 2.6
        tube(x, y, 0, .16, .5, paint(DARK, .5))
        ball(x, y, .95, .5, paint((.05, .13, .04), .8), 1.1)
    for i in range(7):
        x = r.uniform(-1.4, 1.4)
        tone = r.choice((WHITE, DARK, GREY, PALE))
        y = 9 + i * 2.4
        tube(x, y, 0, .17, 1.45, paint(tone, .7))
        ball(x, y, 1.62, .125, paint((.45, .28, .2), .6))
    for i in range(10):
        ball(-2.6 + (i % 2) * 5.2, 7 + i * 2.2, 3.1, .07, paint(WARM, .3, 60))
    camera(look=(0, 10, 2.1), z=1.55, stop=.7)


def office():
    sky((.45, .62, .95), (.95, .92, .88), 1.0)
    box(0, 4, -.1, 12, 10, .1, paint((.10, .075, .06), .35))
    box(0, 4, 3.0, 12, 10, .1, paint(WHITE, .8))
    box(-6, 4, 0, .1, 10, 3, paint(PALE, .8))
    box(6, 4, 0, .1, 10, 3, paint(PALE, .8))
    # The far wall is glass, looking down on the garages.
    for x in (-5.4, -3.2, -1.0, 1.2, 3.4, 5.6):
        box(x, 7.5, 0, .09, .12, 3, paint(BLACK, .4))
    box(0, 7.5, 0, 12, .12, .5, paint(DARK, .5))
    box(0, 7.5, 2.75, 12, .12, .3, paint(DARK, .5))
    for i in range(7):
        box(-9 + i * 3.1, 19, -4, 2.9, 5, 6.1 + (i % 3) * .5, paint(WHITE if i % 2 else PALE, .6))
        box(-9 + i * 3.1, 16.4, -1.5, 2.2, .1, 2.0, paint(DARK, .3))
    # A desk with a lamp, a shelf of trophies.
    box(2.6, 5.4, .72, 2.6, 1.1, .06, paint((.16, .10, .06), .3))
    box(1.5, 5.4, 0, .08, .9, .72, paint(BLACK, .4))
    box(3.7, 5.4, 0, .08, .9, .72, paint(BLACK, .4))
    box(2.4, 5.6, .8, .72, .05, .44, paint(BLACK, .3))
    tube(3.5, 5.5, .78, .03, .5, paint(BLACK, .3))
    tube(3.5, 5.5, 1.22, .19, .22, paint(WARM, .5, 5))
    for k in range(3):
        box(-4.4, 6.9, .8 + k * .62, 2.4, .4, .04, paint((.16, .10, .06), .4))
        for j in range(4):
            gold = (j + k) % 2 == 0
            tube(-5.3 + j * .55, 6.85, .85 + k * .62, .05 + .03 * (j % 2), .2 + .12 * ((j * 7 + k) % 3) / 2,
                 paint((.8, .58, .22) if gold else WHITE, .2, metal=1))
    lamp(-1.5, 3.4, 2.9, 3, 2, 60, (1, .93, .85))
    camera(look=(0, 7, 1.6), z=1.45, stop=.7)


def pitwall():
    sky((.10, .16, .34), (.72, .42, .36), .55)
    box(0, 20, -.1, 90, 60, .1, paint((.05, .05, .055), .45))
    box(0, 7.4, 0, 40, .3, 1.05, paint(WHITE, .5))
    for i in range(20):
        box(-19 + i * 2, 7.24, .3, 1, .02, .3, paint((.5, .03, .03) if i % 2 else WHITE, .5))
    # The stand: a roof on posts, stools, a row of screens.
    box(.3, 6.7, 2.7, 6.4, 1.7, .12, paint(DARK, .4))
    for x in (-2.8, 3.4):
        box(x, 7.1, 0, .1, .1, 2.7, paint(DARK, .4))
    box(.3, 6.9, .98, 6.2, .5, .06, paint(GREY, .3))
    for i in range(6):
        x = -2.2 + i * 1.0
        box(x, 7.0, 1.1, .86, .05, .52, paint(BLACK, .3))
        box(x, 6.96, 1.13, .8, .02, .46, paint((.02, .06, .14), .4, 1.4))
        for k in range(4):
            tone = ((.3, .85, 1), (1, .75, .25), (.4, 1, .5), (1, .3, .25))[(i + k) % 4]
            box(x - .12 + .05 * k, 6.94, 1.18 + k * .10, .5 - .08 * ((i + k) % 3), .01, .04, paint(tone, .4, 7))
        box(x, 7.0, 1.72, .86, .05, .42, paint(BLACK, .3))
        box(x, 6.96, 1.75, .8, .02, .36, paint((.10, .22, .40) if i % 2 else (.03, .10, .16), .4, 1.8))
    lamp(.3, 6.2, 2.65, 6, .6, 70, (.95, .97, 1))
    # Across the track, a full grandstand under lights.
    r = random.Random(5)
    for row in range(9):
        box(0, 24 + row * .9, row * .55, 60, .9, .5, paint(PALE, .7))
        for i in range(70):
            c = r.choice((WHITE, (.6, .06, .05), (.05, .12, .45), (.75, .5, .08), DARK, (.05, .3, .2)))
            ball(-29 + i * .83 + r.uniform(-.2, .2), 24 + row * .9, row * .55 + .85, .26, paint(c, .8), 1.3)
    box(0, 29, 7.2, 60, 9, .3, paint(DARK, .5))
    for i in range(12):
        ball(-27 + i * 4.9, 25, 6.9, .22, paint((1, .95, .85), .3, 90))
    camera(look=(0, 9, 1.75), z=1.5)


def press():
    sky((.02, .02, .03), (.02, .02, .03), .3)
    box(0, 5, -.1, 14, 14, .1, paint((.05, .052, .06), .6))
    # A plain board of panels, not a sponsor's name in sight.
    for i in range(-5, 6):
        for k in range(8):
            tone = (.070, .094, .150) if (i + k) % 2 else (.050, .068, .112)
            box(i * 1.1, 6.6, k * .56, 1.10, .06, .56, paint(tone, .5))
    for x in (-3.1, 3.2):
        tube(x, 5.6, 0, .03, 2.3, paint(BLACK, .4))
        box(x, 5.6, 2.2, .75, .12, .5, paint((1, .97, .92), .5, 9), .3 if x < 0 else -.3)
        lamp(x, 5.3, 2.4, .8, .5, 60, (1, .97, .92), at=(0, 6.6, 1.4))
    lamp(0, 2, 3.4, 4, 2, 110, (.95, .97, 1), at=(0, 6.6, 1.4))
    r = random.Random(9)
    for i in range(6):
        x = r.choice((-1, 1)) * r.uniform(1.5, 4.4)
        box(x, 4.4 + r.uniform(0, .8), 1.25, .34, .4, .26, paint(BLACK, .4))
        tube(x, 4.2 + r.uniform(0, .5), 1.27, .09, .3, paint(DARK, .2), lie=True)
        ball(x + .12, 4.0, 1.56, .025, paint((1, .05, .03), .3, 60))
    camera(look=(0, 6, 1.5), stop=.7)


def kart():
    sky((.22, .42, .85), (.98, .86, .68), .95)
    sun(-50, 22, 4.0, (1, .86, .66))
    box(0, 25, -.1, 120, 90, .1, paint((.07, .17, .035), .9))
    box(0, 11, -.08, 120, 6.5, .1, paint((.085, .085, .09), .6))
    for i in range(40):
        box(-20 + i, 7.6, .02, 1, .35, .05, paint((.55, .03, .03) if i % 2 else WHITE, .6))
    # Walls of old tyres, some painted.
    r = random.Random(2)
    for i in range(34):
        for k in range(3):
            tube(-12 + i * .72, 15.2, k * .24, .33, .23, paint(WHITE if (i // 3) % 3 == 0 and k == 1 else (.5, .04, .03) if (i // 3) % 3 == 1 and k == 1 else BLACK, .8))
    box(-6.5, 19, 0, 6, 4, 2.6, paint(WHITE, .7))
    box(-6.5, 18.6, 2.6, 6.6, 5, .15, paint((.35, .05, .04), .6))
    for k in range(3):
        box(-8.3 + k * 1.8, 16.97, .9, 1.1, .05, 1.0, paint(DARK, .2))
    for i in range(16):
        x = -22 + i * 3 + r.uniform(-.8, .8)
        tube(x, 30, 0, .2, 2, paint((.08, .05, .03), .8))
        ball(x, 30 + r.uniform(-2, 2), 3.6, r.uniform(1.5, 2.4), paint((.045 + r.uniform(0, .03), .12, .03), .9), 1.25)
    for x in (3.0, 9):
        tube(x, 17, 0, .06, 5.5, paint(PALE, .4))
        box(x, 17, 5.3, .9, .2, .35, paint(WHITE, .4))
    camera(look=(0, 12, 1.9), z=1.45, stop=.45)


def road():
    """From the passenger's seat, looking across at whoever is driving. The road is off to the right."""
    sky((.16, .28, .55), (1, .66, .40), 1.1)
    sun(200, 9, 3.2, (1, .70, .42))
    box(0, 60, -.1, 300, 116, .1, paint((.10, .17, .045), .9))
    box(0, 4.2, -.06, 300, 5, .1, paint((.075, .075, .085), .7))
    box(0, 6.6, .02, 300, .14, .02, paint(WHITE, .6))
    r = random.Random(4)
    # Fields, a row of poplars, and one farm with its lights on.
    for i in range(9):
        box(0, 14 + i * 7, 0, 300, 3.2, .05, paint((.30, .25, .07) if i % 2 else (.07, .13, .035), .9))
    for i in range(26):
        x, tall = -40 + i * 3.4 + r.uniform(-1.1, 1.1), r.uniform(.8, 1.25)
        tube(x, 24, 0, .16, 2, paint((.07, .05, .03), .8))
        ball(x, 24, 4.2 * tall, 1.0 * tall, paint((.035, .075 + r.uniform(0, .03), .025), .9), 3.9)
    box(-9, 44, 0, 9, 6, 3.6, paint((.30, .12, .07), .8))
    box(-9, 44, 3.6, 10, 6.8, 2.2, paint((.10, .045, .035), .8))
    for x in (-11.4, -9, -6.6):
        box(x, 40.9, 1.1, .9, .1, 1.2, paint((1, .78, .42), .5, 6))
    for x in (-3.4, 4.6):
        tube(x, 7.6, 0, .07, 1.1, paint(WHITE, .5))
    # The inside of the van.
    trim, seat, line = paint((.030, .033, .040), .7), paint((.050, .055, .066), .85), paint((.16, .17, .19), .4)
    box(0, 1.20, .0, 4, .12, .96, trim)
    box(0, 1.13, .90, 4, .10, .07, line)
    box(0, 1.10, 1.66, 4, .7, .4, trim)
    box(-.78, 1.18, .9, .24, .12, .9, trim)
    box(1.22, 1.16, .84, .13, .12, 1.0, trim).rotation_euler[1] = -.55
    box(-.50, .78, .2, .26, .56, .92, seat)
    ball(-.47, .78, 1.27, .17, seat, .80)
    box(1.25, .6, .2, .8, 1.6, .72, trim)
    bpy.ops.mesh.primitive_torus_add(major_radius=.20, minor_radius=.018, location=(.60, .74, 1.02), rotation=(0, math.radians(62), 0))
    bpy.context.object.data.materials.append(paint(BLACK, .4))
    lamp(.6, -.3, 1.5, .8, .4, 5, (1, .86, .70), at=(0, 1.1, 1.0))
    camera(look=(.12, 4, 1.27), z=1.25, lens=24, focus=.80, stop=.85)


PLACES = dict(garage=garage, paddock=paddock, office=office, pitwall=pitwall, press=press, kart=kart, road=road)

if __name__ == '__main__':
    names, out = sys.argv[1].split(','), sys.argv[2]
    for name in names:
        scene = reset()
        scene.cycles.samples = int(sys.argv[3]) if len(sys.argv) > 3 else 96
        PLACES[name]()
        scene.render.image_settings.file_format = 'WEBP'
        scene.render.image_settings.quality = 82
        scene.render.filepath = f'{out}/{name}.webp'
        bpy.ops.render.render(write_still=True)
        print('done', name, flush=True)
