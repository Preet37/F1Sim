"""The places the story is told in, and the podium. See kit.py for what they are made of.

    SETS_DATA=... python sets.py garage OUT [look|bake] [light] [samples]

`look` renders pictures from the set's own cameras; `bake` works out the light
and writes the files the game loads.
"""
import random
import sys

from kit import *

NAVY, ICE = (.012, .062, .135), (.27, .69, 1.)
WHITE, PALE, GREY, DARK, BLACK = (.78, .79, .80), (.45, .47, .50), (.14, .15, .165), (.035, .038, .045), (.010, .011, .013)
STEEL, RED, WOOD = (.55, .56, .58), (.42, .02, .015), (.20, .105, .05)
WARM, COOL = (1, .70, .42), (.86, .93, 1)


def bird(d, x, y, s, c):
    """The team's mark: a kestrel, hanging in the wind."""
    p = lambda q: [(x + a * s, y + b * s) for a, b in q]
    d.polygon(p([(-1, -.42), (-.35, -.30), (0, -.02), (.35, -.30), (1, -.42), (.42, .02), (.12, .20), (.10, .55), (0, .72), (-.10, .55), (-.12, .20), (-.42, .02)]), c)


def board(text, back=(10, 40, 66), ink=(143, 214, 255), size=150):
    def draw(d, w, h, f):
        d.rectangle((0, 0, w, h), back); bird(d, h * .62, h * .46, h * .33, ink)
        d.text((h * 1.15, h * .5), text, ink, f(size), anchor='lm')
    return draw


def telemetry(seed):
    """A screen of an engineer's: traces, a map, a column of numbers."""
    def draw(d, w, h, f):
        r = random.Random(seed); d.rectangle((0, 0, w, h), (6, 12, 20)); inks = [(90, 200, 255), (255, 190, 70), (110, 235, 140), (255, 95, 85), (220, 225, 235)]
        d.rectangle((0, 0, w, h * .07), (16, 50, 78)); kind = seed % 3
        if kind == 0:
            for k in range(4):
                y0 = h * (.12 + .215 * k); d.rectangle((8, y0, w - 8, y0 + h * .19), (11, 21, 33)); v, pts = .5, []
                for i in range(90):
                    v += (r.random() - .5) * .34; v = min(.95, max(.05, v)) if r.random() > .06 else r.random(); pts.append((8 + (w - 16) * i / 89, y0 + h * .19 * v))
                d.line(pts, inks[k], 3)
        elif kind == 1:
            for k in range(18):
                y = h * (.10 + .049 * k); d.rectangle((8, y, w - 8, y + h * .042), (13, 25, 39) if k % 2 else (9, 18, 28)); d.rectangle((10, y + 3, 18, y + h * .036), inks[r.randrange(5)])
                d.text((26, y + h * .021), f'{k + 1:>2}', (200, 210, 220), f(int(h * .036)), anchor='lm')
                for j in range(5):
                    d.rectangle((w * (.24 + .15 * j), y + h * .012, w * (.24 + .15 * j) + w * r.uniform(.06, .11), y + h * .030), inks[4] if j else inks[r.randrange(3)])
        else:
            a = [(math.cos(t / 40 * math.tau) * (1 + .33 * math.sin(3 * t / 40 * math.tau + seed)), math.sin(t / 40 * math.tau) * (1 + .28 * math.cos(2 * t / 40 * math.tau))) for t in range(41)]
            d.line([(w * .5 + x * w * .3, h * .54 + y * h * .29) for x, y in a], (210, 220, 230), 7, joint='curve')
            for k in range(9):
                x, y = a[(k * 5 + seed) % 40]; d.ellipse((w * .5 + x * w * .3 - 9, h * .54 + y * h * .29 - 9, w * .5 + x * w * .3 + 9, h * .54 + y * h * .29 + 9), inks[k % 4])
    return draw


def monitor(x, y, z, w, seed, turn=0., tilt=0.):
    """A screen on the wall, or on its arm. Faces -y."""
    h = w * .58; a = math.radians(turn)
    box(x, y, z, w, .035, h, paint(BLACK, .35), turn, tip=(tilt, 0))
    sheet(x + math.sin(a) * .0195, y - math.cos(a) * .0195, z + .012, w - .026, h - .024, sign(400, 232, telemetry(seed), lit=1.6), turn)


def poster(x, y, z, w, h, draw, turn=0., px=420, frame=None, lit=0.):
    a = math.radians(turn)
    if frame:
        box(x, y, z - .02, w + .04, .02, h + .04, frame, turn)
    sheet(x + math.sin(a) * .013, y - math.cos(a) * .013, z, w, h, sign(px, int(px * h / w), draw, lit=lit), turn)


def stack(x, y, n, turn=0., hot=(.42, .30, .02)):
    """Racing tyres, on their sides."""
    for i in range(n):
        z = i * .335
        tube(x, y, z, .355, .33, paint((.012, .012, .013), .72), sides=28)
        tube(x, y, z + .325, .31, .012, paint(hot, .6), sides=28, ring=True); tube(x, y, z + .326, .235, .012, paint(DARK, .3, .8), sides=20); tube(x, y, z + .33, .05, .02, paint(STEEL, .25, 1), sides=10)


def cupboards(x, y, n, turn, seed=0, h=.98, top=True):
    """The run of tool drawers along a garage wall. Fronts face -y before `turn`."""
    a = math.radians(turn); r = random.Random(seed); w = .78
    at = lambda u, v: (x + u * math.cos(a) - v * math.sin(a), y + u * math.sin(a) + v * math.cos(a))
    for i in range(n):
        u = (i - (n - 1) / 2) * w
        box(*at(u, .3), .06, w - .008, .6, h - .06, paint(NAVY, .28), turn)
        rows = r.choice(([.14] * 5, [.10, .10, .2, .2], [.7], [.22, .22, .22]))
        z = .11
        for q in rows:
            box(*at(u, -.008), z, w - .05, .022, q - .012, paint((.02, .085, .17), .25), turn); box(*at(u, -.03), z + q - .05, w - .22, .016, .014, paint(STEEL, .2, 1), turn, edge=0); z += q
    if top:
        box(*at(0, .29), h, n * w + .02, .64, .035, paint((.05, .053, .06), .22), turn)


def person(x, y, z, tone, r):
    """Somebody sitting in a stand, seen from a long way off."""
    c = paint(tone, .9); lean = r.uniform(-.05, .05); skin = paint(((.42, .25, .17), (.55, .36, .26), (.20, .11, .07))[r.randrange(3)], .8)
    tube(x, y, z, .13, .34, c, sides=6, top=.20); tube(x + lean * .4, y, z + .34, .20, .10, c, sides=6, top=.07); ball(x + lean, y - .02, z + .57, .105, skin if r.random() < .5 else paint(tones_hair[r.randrange(4)], .9), detail=1)
    if r.random() < .16:
        for sx in (-1, 1):
            rod((x + sx * .17, y, z + .36), (x + sx * .26, y - .03, z + .80), .045, skin, 5)


tones_hair = [(.03, .02, .015), (.10, .05, .025), (.02, .06, .20), (.45, .03, .02)]


# --- the garage ---------------------------------------------------------

def garage():
    """The door to the pit lane is at -y. The car stands at x 1.35, nose out."""
    floor = tile('garage_floor', 3.4, (.50, .53, .58), .34)
    box(0, .4, -.1, 10.4, 13.6, .1, floor, big=True)
    wall = paint((.10, .165, .235), .38)
    box(-4.75, .6, 0, .1, 12.2, 3.5, wall, big=True); box(4.75, .6, 0, .1, 12.2, 3.5, wall, big=True)
    box(-3.25, 6.65, 0, 2.9, .1, 3.5, wall, big=True); box(2.1, 6.65, 0, 5.2, .1, 3.5, wall, big=True); box(-1.2, 6.65, 2.25, 1.4, .1, 1.25, wall, big=True)
    box(0, .4, 3.5, 10, 12.6, .1, paint((.03, .034, .04), .8), big=True)
    # Through the back door, a corridor with the lights on.
    box(-1.2, 8.6, -.1, 1.9, 3.8, .1, floor, big=True); box(-2.1, 8.6, 0, .1, 3.8, 2.5, paint(PALE, .7), big=True); box(-.3, 8.6, 0, .1, 3.8, 2.5, paint(PALE, .7), big=True); box(-1.2, 10.5, 0, 1.9, .1, 2.5, paint(PALE, .7), big=True)
    box(-1.2, 8.4, 2.44, .5, 1.6, .04, glow(COOL, 5, 3)); box(-1.2, 8.6, 2.5, 1.9, 3.8, .06, paint(PALE, .8), big=True)
    for sx in (-1.93, -.47):
        box(sx, 6.6, 0, .08, .16, 2.3, paint(STEEL, .35, .8))
    # The team's board across the back, and a line of light under it.
    sheet(1.55, 6.585, 2.32, 5.0, .86, sign(1500, 258, board('KESTREL', size=170), lit=.12, team=True))
    box(1.55, 6.57, 2.25, 5.1, .03, .03, glow(ICE, 7, 3)); box(-4.68, .6, 2.42, .03, 11.6, .03, glow(ICE, 5, 2.4)); box(4.68, .6, 2.42, .03, 11.6, .03, glow(ICE, 5, 2.4))
    for y in (-3.6, -1.2, 1.2, 3.6):
        for sx in (-1, 1):
            box(sx * 4.685, y, .0, .02, .03, 2.42, paint(DARK, .5), edge=0)
    cupboards(1.7, 5.95, 6, 0, 3); cupboards(-4.05, 2.9, 5, 90, 4); cupboards(4.05, -.4, 4, -90, 8); cupboards(4.05, 4.3, 2, -90, 9)
    for i, x in enumerate((-.35, .75, 1.85, 2.95, 4.0)):
        monitor(x, 6.5, 1.34, .98, i + 2)
    for i, y in enumerate((1.55, 2.6, 3.65)):
        monitor(-4.6, y, 1.38, .92, i * 2 + 1, 90)
    monitor(4.6, .2, 1.5, 1.2, 9, -90)
    # Everything somebody put down and meant to put away.
    prop('metal_toolbox', 3.3, 5.95, 1.015, 15, tris=1200); prop('Drill_01', 2.2, 5.85, 1.015, 40, tris=900, cell=128, tip=(90, 0)); prop('clipboard', -.05, 5.8, 1.02, -14, tris=300); prop('spray_paint_bottles', 1.35, 6.05, 1.015, 0, tris=700, cell=128)
    prop('screwdrivers_02', -4.0, 2.3, 1.017, 80, tris=500, cell=128); prop('combination_wrench', -3.95, 2.9, 1.017, 30, tris=300, cell=128); prop('adjustable_wrench', -4.1, 3.3, 1.02, 70, tris=500, cell=128, tip=(90, 0)); prop('industrial_pastic_container', -4.1, 4.35, 1.015, 85, tris=700)
    prop('small_oil_can_01', 4.0, -.9, 1.015, 200, tris=900, cell=128); prop('metal_jerrycan', 4.3, 2.35, 0, 80, tris=1200)
    prop('korean_fire_extinguisher_01', -2.15, 6.35, 0, 180, tris=1400); prop('tool_cart', 3.0, 3.1, 0, 172, tris=3200, cell=512); prop('metal_stool_01', -3.1, 1.2, 0, 20, tris=1200); prop('steel_frame_shelves_01', -4.3, 5.6, 0, 90, tris=1600)
    for i, (y, z) in enumerate(((5.3, .32), (5.85, .32), (5.4, .98), (5.8, 1.62))):
        prop(('plastic_crate_01', 'cardboard_box_01')[i % 2], -4.3, y, z, 90 + i * 7, tris=700)
    prop('portable_generator', 4.15, -3.6, 0, 90, tris=2200, cell=256)
    stack(-4.15, -.55, 4); stack(-4.15, -1.35, 4); stack(-4.1, -2.15, 3, hot=(.30, .02, .015)); stack(-4.15, -2.95, 4, hot=(.30, .02, .015)); stack(3.9, -2.3, 3, hot=(.35, .36, .37))
    # The gantry over the car, with its lamps and hoses.
    k = paint((.05, .054, .06), .35, .5)
    for sx in (.35, 2.35):
        box(sx, .5, 2.86, .07, 7.2, .09, k); box(sx, .5, 2.84, .045, 6.9, .022, glow(COOL, 26, 5.5))
    for y in (-2.8, .5, 3.8):
        box(1.35, y, 2.88, 2.1, .06, .06, k)
        for sx in (.35, 2.35):
            box(sx, y, 2.95, .03, .03, .56, k, edge=0)
    for y in (-1.6, 1.8):
        tube(1.35, y, 1.95, .018, .92, paint((.5, .32, .02), .5), sides=8); tube(1.35, y, 1.8, .03, .17, paint(DARK, .4), sides=10)
    for y in (-2.2, 1.0, 4.2):
        box(-2.9, y, 3.4, .16, 1.9, .05, glow(COOL, 20, 5.5))
    # Lines on the floor, where the car goes.
    for sx in (.22, 2.48):
        box(sx, .3, .001, .05, 6.6, .002, paint((.30, .72, .95), .5), edge=0)
    outside()


def outside():
    """The pit lane, the wall, and a stand full of people a long way off."""
    box(0, -14.8, -.12, 60, 17, .1, tile('asphalt_pit_lane', 4, (.8, .8, .82), .9), big=True)
    box(0, -6.6, -.02, 11, .16, .025, paint((.8, .8, .8), .6), edge=0); box(0, -11.2, -.02, 60, .14, .012, paint((.8, .8, .8), .6), edge=0)
    for sx in (-5.0, 5.0):
        box(sx, -6.5, 0, .5, .7, 3.9, paint(WHITE, .5), big=True); box(sx * 1.5, -6.6, 3.5, 4.5, .4, 1.2, paint(NAVY, .4), big=True)
    box(0, -6.6, 3.45, 10, .4, 1.2, paint(NAVY, .4), big=True); box(0, -6.35, 3.3, 9.6, .3, .2, paint(DARK, .5))
    box(0, -17.6, 0, 60, .35, 1.1, paint(WHITE, .6), big=True); box(0, -17.4, 1.1, 60, .04, .05, paint(STEEL, .4, .8), edge=0)
    # The team's stand on the pit wall.
    box(1.2, -17.0, 2.55, 5.2, 1.7, .10, paint(NAVY, .4)); box(1.2, -17.0, .72, 5, .55, .06, paint(DARK, .3))
    for sx in (-1.3, 3.7):
        box(sx, -17.1, 0, .09, .09, 2.55, paint(DARK, .4))
    for i in range(5):
        monitor(-.6 + i * .92, -17.22, 1.12, .8, i + 20, 180)
    r = random.Random(4); tones = [(.7, .7, .72), (.36, .02, .02), (.02, .06, .24), (.55, .35, .03), (.03, .04, .05), (.02, .17, .11), (.55, .22, .03)]
    for row in range(10):
        box(0, -31 - row * .95, .6 + row * .52, 62, .95, .5, paint(PALE, .8), big=True)
        for i in range(76):
            if r.random() < .82:
                x = -30 + i * .79 + r.uniform(-.2, .2); y = -31 - row * .95; z = 1.1 + row * .52
                person(x, y, z, tones[r.randrange(7)], r)
    box(0, -37, 9.2, 64, 13, .25, paint(DARK, .6), big=True)
    for i in range(9):
        box(-28 + i * 7, -42, 0, .3, .3, 9.2, paint(PALE, .6))


def garage_light(kind):
    if kind == 'day':
        world('autumn_field', .75, 200); sun(158, 40, 3.3, (1, .95, .86), 1); lamp(0, -7.0, 2.2, 8, 3, 160, (.86, .93, 1), at=(-.5, 1, 1), key=True)
    elif kind == 'grey':
        world('farmland_overcast', .62, 0); lamp(0, -7.0, 2.2, 8, 3, 95, (.80, .89, 1), at=(-.5, 1, 1), key=True)
    elif kind == 'dusk':
        # After hours: the big lights are off, and somebody has left one on over the bench.
        dim(COOL, .03); world(plain=(.003, .005, .011)); lamp(0, -24, 14, 30, 2, 2600, (.9, .95, 1), at=(0, -10, 0)); lamp(-2.75, -.3, 2.5, .35, .35, 58, WARM, at=(-1.75, -.5, .9), key=True); lamp(1.2, -5.2, 3.3, 4, .5, 16, (.70, .84, 1), at=(1.2, 0, .4), key=True); return
    else:
        world(plain=(.004, .006, .012)); lamp(0, -24, 14, 30, 2, 9000, (.9, .95, 1), at=(0, -10, 0)); lamp(0, -7.4, 3.2, 7, 1, 45, (.80, .89, 1), at=(-.5, 1, 1), key=True)
    lamp(-2.9, 1, 3.3, .5, 8, 170, COOL, key=True); lamp(1.35, .5, 2.8, 2.2, 6.5, 150, COOL)


# --- Ruth's office ------------------------------------------------------

def photo(kind):
    """What hangs on her wall: her father's cars, drawn as old photographs."""
    def draw(d, w, h, f):
        r = random.Random(kind); d.rectangle((0, 0, w, h), (206, 200, 186)); m = int(w * .09); d.rectangle((m, m, w - m, h - m), (150, 146, 136))
        d.rectangle((m, h * .60, w - m, h - m), (92, 90, 84)); d.polygon([(m, h * .60), (w * .4, h * .47), (w * .75, h * .54), (w - m, h * .42), (w - m, h * .60)], (118, 118, 110))
        if kind % 3 != 2:
            y, x = h * .70, w * (.5 + r.uniform(-.06, .06)); s = w * .25; ink = (34, 34, 36)
            d.polygon([(x - s, y), (x - s * .8, y - s * .24), (x - s * .1, y - s * .30), (x + s * .15, y - s * .16), (x + s * 1.05, y - s * .08), (x + s * 1.05, y)], ink)
            for q in (-.72, .74):
                d.ellipse((x + s * q - s * .25, y - s * .20, x + s * q + s * .25, y + s * .30), (18, 18, 20)); d.ellipse((x + s * q - s * .10, y - s * .05, x + s * q + s * .10, y + s * .15), (140, 138, 130))
            d.ellipse((x - s * .28, y - s * .56, x - s * .02, y - s * .26), (190, 186, 176))
        else:
            for k in range(6):
                x = w * (.22 + .11 * k); q = h * r.uniform(.40, .46); d.ellipse((x - 9, q, x + 9, q + 22), (70, 66, 62)); d.polygon([(x - 17, q + 26), (x + 17, q + 26), (x + 13, h * .78), (x - 13, h * .78)], (40 + 14 * (k % 3),) * 3)
    return draw


def cup(x, y, z, s, gold):
    m = paint((.75, .50, .16) if gold else (.70, .71, .73), .18, 1)
    tube(x, y, z, .05 * s, .05 * s, paint((.03, .02, .015), .3), sides=14); tube(x, y, z + .05 * s, .012 * s, .09 * s, m, sides=10); tube(x, y, z + .14 * s, .03 * s, .13 * s, m, sides=18, top=.072 * s)
    for sx in (-1, 1):
        rod((x + sx * .06 * s, y, z + .25 * s), (x + sx * .095 * s, y, z + .22 * s), .006 * s, m, 6); rod((x + sx * .095 * s, y, z + .22 * s), (x + sx * .042 * s, y, z + .165 * s), .006 * s, m, 6)


def window(x0, x1, y, z0, z1, blind=.0):
    """An opening in the back wall, with its frame, and slats pulled part of the way down."""
    f = paint((.09, .095, .105), .4, .3)
    for x in (x0, (x0 + x1) / 2, x1):
        box(x, y, z0, .05, .08, z1 - z0, f)
    for z in (z0 - .03, z1 - .02):
        box((x0 + x1) / 2, y, z, x1 - x0 + .05, .09, .05, f)
    n = int((z1 - z0) * blind / .055)
    for i in range(n):
        box((x0 + x1) / 2, y - .07, z1 - .05 - i * .055, x1 - x0 - .02, .045, .004, paint((.70, .68, .63), .5), edge=0, tip=(28, 0))


def office():
    """Ruth sits with her back to the window. The driver's chair is at y -.75."""
    box(0, 0, -.1, 5.6, 5.4, .1, tile('dirty_carpet', 2.2, (.42, .50, .60)), big=True)
    wall = tile('painted_plaster_wall', 2.6, (.86, .84, .79)); panel = tile('oak_wood_planks', 1.8, (.50, .44, .38), .8)
    box(-2.75, 0, 0, .1, 5.4, 2.55, wall, big=True); box(2.75, 0, 0, .1, 5.4, 2.55, wall, big=True); box(0, -2.65, 0, 5.6, .1, 2.55, wall, big=True)
    # The window wall: panelled to the sill.
    box(0, 2.65, 0, 5.6, .1, .92, panel, big=True); box(0, 2.65, 2.22, 5.6, .1, .33, wall, big=True); box(-2.3, 2.65, .92, 1.0, .1, 1.3, wall, big=True); box(2.3, 2.65, .92, 1.0, .1, 1.3, wall, big=True)
    window(-1.8, 1.8, 2.66, .94, 2.22, .34); box(0, 2.57, .90, 3.8, .20, .035, paint(WOOD, .35))
    box(0, 0, 2.55, 5.6, 5.4, .1, paint((.72, .72, .70), .8), big=True)
    for sx in (-2.69, 2.69):
        box(sx, 0, 0, .02, 5.3, .10, paint((.80, .79, .76), .5), edge=0)
    # Her desk, and what is always on it.
    d = tile('oak_wood_planks', 1.3, (.27, .205, .155), .75)
    box(0, .72, .72, 1.75, .82, .042, d, edge=.008); box(-.78, .72, 0, .05, .72, .72, d); box(.78, .72, 0, .05, .72, .72, d); box(0, 1.02, .22, 1.5, .03, .5, d); box(.56, .72, .30, .40, .70, .42, d)
    for k in range(2):
        box(.56, .362, .32 + k * .2, .37, .02, .185, d); tube(.52, .345, .41 + k * .2, .010, .08, paint((.6, .45, .2), .3, 1), lie=1, sides=8)
    prop('desk_lamp_arm_01', -.62, .88, .762, 205, size=.62, tris=2600); prop('stationery_supplies', .66, 1.0, .762, 90, tris=900); prop('binder_notebook', .30, .92, .762, 8, tris=700, size=.6); prop('mantel_clock_01', .05, 1.02, .762, 180, tris=1600, size=.55)
    box(-.10, .62, .7625, .21, .297, .003, paint((.86, .85, .81), .8), 6, edge=0); box(-.115, .625, .7655, .21, .297, .003, paint((.88, .87, .84), .8), -9, edge=0); prop('tea_set_01', -.43, .62, .762, 30, tris=1500, size=.36)
    prop('modern_arm_chair_01', 0, 1.68, 0, 0, tris=2600, cell=512, size=.92); prop('dining_chair_02', .02, -.98, 0, 180, tris=2200, cell=512)
    # The cabinet her father built for cups. It holds paper.
    box(-2.43, .55, 0, .46, 1.7, .78, d); box(-2.62, .55, .78, .06, 1.7, 1.36, d); box(-2.43, .55, 2.10, .46, 1.72, .04, d)
    for sy in (-.29, 1.38):
        box(-2.43, sy, .78, .46, .035, 1.32, d)
    for z in (1.20, 1.64):
        box(-2.43, .55, z, .42, 1.64, .022, d)
    for i in range(3):
        box(-2.40, .0 + i * .36, .78, .22, .305, .055 * (3 + i % 2), paint((.84, .84, .85), .7)); box(-2.29, .0 + i * .36, .80, .004, .26, .05, paint(NAVY, .5), edge=0)
    for i, (y, z, s, g) in enumerate(((-.05, 1.222, .85, 0), (1.12, 1.222, 1.1, 1), (.95, 1.662, .8, 0), (.2, 1.662, 1.0, 1))):
        cup(-2.42, y, z, s, g)
    for i in range(3):
        box(-2.40, .30 + i * .19, 1.222, .24, .15 - .02 * (i % 2), .22 - .03 * i, paint(((.35, .05, .04), (.05, .14, .22), (.40, .34, .22))[i], .6))
    prop('potted_plant_04', -2.42, .62, 1.662, 0, tris=1800)
    for i, (y, z, w, h) in enumerate(((-1.55, 1.30, .50, .40), (-.95, 1.34, .42, .52), (-1.55, 1.82, .50, .36))):
        poster(-2.685, y, z, w, h, photo(i), 90, frame=paint((.05, .035, .025), .35))
    for i, (y, z, w, h) in enumerate(((1.7, 1.28, .62, .48), (.95, 1.30, .46, .58), (.2, 1.28, .62, .48))):
        poster(2.685, y, z, w, h, photo(i + 4), -90, frame=paint((.05, .035, .025), .35))
    prop('sofa_02', 2.25, .75, 0, -90, tris=1800, cell=512); prop('side_table_01', 2.42, -.55, 0, -90, tris=1000)
    tube(2.42, -.55, .55, .07, .20, paint((.12, .20, .22), .3), sides=16, top=.045); tube(2.42, -.55, .78, .16, .20, glow(WARM, 6, 1.6), sides=20, top=.11, ring=True)
    # The door, and its handle.
    box(1.55, -2.585, 0, .92, .05, 2.06, tile('oak_wood_planks', 1.8, (.40, .34, .30), .8)); tube(1.18, -2.54, 1.0, .012, .12, paint(STEEL, .25, 1), lie=1, sides=8)
    prop('calathea_orbifolia_01', -2.2, 2.1, .0, 40, tris=2400, only=None, size=.55); box(-2.2, 2.1, 0, .32, .32, .30, paint((.62, .60, .56), .6))
    prop('drawer_cabinet', -1.2, -2.35, 0, 180, tris=2600, cell=512, size=.8)
    # Outside: the lorries, and the lights of the paddock coming on.
    box(0, 12, -1.3, 60, 20, .1, tile('asphalt_02', 4), big=True)
    for i in range(6):
        box(-12 + i * 4.9, 11 + (i % 2) * 1.5, -1.0, 4.4, 3.4, 3.3 + (i % 3) * .3, paint(((.34, .35, .37), (.03, .07, .12), (.22, .07, .03), (.34, .35, .37), (.04, .11, .09), (.22, .22, .24))[i], .4))
        box(-12 + i * 4.9, 9.25 + (i % 2) * 1.5, 1.5, 4.4, .05, .12, paint(DARK, .3), edge=0); box(-12 + i * 4.9, 9.28 + (i % 2) * 1.5, -.9, 4.2, .05, .7, paint(DARK, .3), edge=0)
        for k in range(3):
            sheet(-13.3 + i * 4.9 + k * 1.2, 9.25 + (i % 2) * 1.5, .5, .75, .8, sign(200, 300, inside(i * 3 + k, False), lit=.8, rough=.1) if (i + k) % 3 else paint(DARK, .2)); box(-13.3 + i * 4.9 + k * 1.2, 9.28 + (i % 2) * 1.5, .46, .82, .03, .88, paint(DARK, .4), edge=0)
    for i in range(12):
        ball(-11 + i * 2, 7.4, 2.35 - .12 * math.sin(i * 1.1) ** 2, .05, glow(WARM, 40, 6), detail=1)


def office_light(kind):
    world('belfast_sunset', .85, 180); sun(12, 7, 1.4, (1, .55, .30), 3); lamp(0, 2.5, 1.7, 3.4, 1.0, 22, (1, .76, .60), at=(0, -.6, .9))
    lamp(-.42, .62, 1.18, .16, .16, 2.2, (1, .74, .44), at=(-.1, .7, .7)); lamp(0, -.4, 2.5, 1.2, 1.2, 62, (1, .90, .80), key=True); lamp(2.42, -.55, 1.05, .2, .2, 7, WARM, at=(2.0, .2, .8))


# --- the paddock --------------------------------------------------------

def inside(kind, low):
    """What is behind a window: a lounge from the pavement, or a ceiling and the tops of things from below. Out of focus, with the sky on the glass."""
    from PIL import ImageFilter
    def draw(d, w, h, f):
        r = random.Random(kind * 7 + low); on = r.random() < .8; k = 1. if on else .22
        ink = lambda *c: tuple(int(min(255, v * k)) for v in c); wall = r.choice(((176, 150, 118), (150, 146, 140), (188, 166, 138), (120, 130, 138)))
        im = Image.new('RGB', (w, h), ink(*wall)); g = ImageDraw.Draw(im); top, foot = (h * .24, h * .74) if low else (h * .62, h * 1.1); a, b = w * .16, w * .84
        g.polygon([(0, 0), (w, 0), (b, top), (a, top)], ink(150, 142, 130)); g.polygon([(0, 0), (a, top), (a, foot), (0, h)], ink(*(int(v * .72) for v in wall))); g.polygon([(w, 0), (b, top), (b, foot), (w, h)], ink(*(int(v * .82) for v in wall)))
        g.polygon([(0, h), (w, h), (b, foot), (a, foot)], ink(74, 58, 46))
        for i in range(3):
            y = top * (.12 + i * .32); q = .34 - .08 * i
            for x in (.5 - q * .62, .5 + q * .62):
                g.ellipse((w * x - 13 + i * 3, y - 5 + i, w * x + 13 - i * 3, y + 6 - i), ink(255, 236, 196))
        if r.random() < .6:
            x = w * r.uniform(.24, .5); g.rectangle((x, top + (foot - top) * .16, x + w * .30, top + (foot - top) * .50), ink(24, 46, 70)); g.rectangle((x + 5, top + (foot - top) * .20, x + w * .30 - 5, top + (foot - top) * .46), ink(84, 150, 196))
        else:
            for j in range(3):
                y = top + (foot - top) * (.16 + .2 * j); g.rectangle((a + 8, y, b - 8, y + 4), ink(70, 52, 38))
                for i in range(9):
                    x = a + 12 + (b - a - 30) * i / 9; g.rectangle((x, y - r.uniform(10, 26), x + r.uniform(7, 15), y), ink(*r.choice(((120, 40, 34), (40, 60, 92), (200, 190, 170), (60, 74, 60)))))
        if low:
            g.rounded_rectangle((w * .08, h * .66, w * .60, h * .86), 14, ink(66, 70, 78)); g.rounded_rectangle((w * .08, h * .58, w * .60, h * .70), 12, ink(80, 85, 94))
            for _ in range(r.choice((0, 1, 1, 2))):
                x, s = w * r.uniform(.3, .8), h * .055; y = h * r.uniform(.40, .46); c = ink(*r.choice(((34, 40, 54), (150, 150, 154), (92, 30, 26)))); g.ellipse((x - s * .72, y - s * 2, x + s * .72, y - s * .1), ink(120, 82, 62)); g.rounded_rectangle((x - s * 1.5, y, x + s * 1.5, y + h * .22), 12, c); g.rectangle((x - s * 1.0, y + h * .21, x + s * 1.0, y + h * .44), ink(26, 28, 36))
        im = im.filter(ImageFilter.GaussianBlur(3.2)); g = ImageDraw.Draw(im)
        if not low and r.random() < .55:
            for y in range(0, int(h * r.uniform(.4, .95)), 9):
                g.rectangle((0, y, w, y + 5), ink(196, 188, 172))
        # The sky, on the glass.
        sky = Image.new('RGB', (w, h), (120, 146, 176)); mask = Image.new('L', (w, h)); q = ImageDraw.Draw(mask); q.rectangle((0, 0, w, h), 26); q.polygon([(w * .30, 0), (w * .72, 0), (w * .22, h), (-w * .2, h)], 62); q.polygon([(w * .82, 0), (w * .94, 0), (w * .44, h), (w * .32, h)], 52)
        d._image.paste(Image.composite(sky, im, mask.filter(ImageFilter.GaussianBlur(5))))
    return draw


PANES = {}


def motorhome(side, y, w, tone, r, h=6.0, name=None):
    """A team's house on wheels: glass below, windows above, an awning, a light over the door."""
    x = side * 7.6; f = x - side * 2.6; white = paint(tone, .32); k = paint((.05, .055, .065), .3, .4)
    turn = 90 if side < 0 else -90
    box(x, y, 0, 5.2, w - .5, h, white, big=True); box(f - side * .04, y, 3.0, .12, w - .5, .16, paint(DARK, .4)); box(f, y, h - .1, .5, w - .3, .18, k)
    n = max(3, int((w - 1.2) / 1.3)); q = (w - 1.2) / n
    for i in range(n):
        u = y - (w - 1.2) / 2 + q * (i + .5)
        for z, t in ((.12, 2.62), (3.45, 1.9)):
            low = z < 1; which = (r.randrange(7), low)
            if which not in PANES:
                PANES[which] = sign(200, 400 if low else 300, inside(*which), lit=.55, rough=.08)
            box(f - side * .012, u, z, .05, q - .10, t, k); sheet(f - side * .042, u, z + .05, q - .2, t - .1, PANES[which], turn)
    box(f - side * 1.15, y, 2.86, 2.4, w * .62, .07, white)
    for s in (-1, 1):
        box(f - side * 2.25, y + s * w * .29, 0, .07, .07, 2.86, k)
    box(f - side * 1.15, y, 2.83, 1.2, w * .4, .02, glow(WARM, 5, 2.4), edge=0)
    if name:
        sheet(f - side * .14, y, h - 1.0 if h > 6 else 5.42, 3.2, .55, sign(700, 120, name, lit=.7, team=True), turn)


def bush(x, y, s, r):
    """Clipped box, in its tub."""
    box(x, y, 0, .52 * s, .52 * s, .46 * s, paint((.10, .105, .115), .5)); prop('shrub_03', x, y, .42 * s, r.uniform(0, 360), size=.72 * s, tris=1400)
    for k in range(2):
        prop('shrub_03', x, y, .42 * s, r.uniform(0, 360), size=.72 * s, tris=1400)


def paddock():
    """An avenue between the motorhomes. People stand near the middle and come from the far end."""
    r = random.Random(11); box(0, 12, -.1, 24, 46, .1, tile('clean_asphalt', 5, (.75, .76, .80), .8), big=True); box(0, 8, .0, 2.5, 34, .012, tile('herringbone_concrete_tile', 1.6, (.80, .79, .76)), big=True)
    motorhome(-1, 2.2, 8.4, (.06, .14, .23), r, 6.2, board('KESTREL', size=62)); motorhome(1, 3.4, 8.0, (.72, .73, .75), r); motorhome(-1, 11.2, 8.8, (.72, .73, .75), r, 5.7); motorhome(1, 12.0, 8.4, (.60, .19, .03), r, 6.2); motorhome(-1, 20.6, 9, (.05, .20, .16), r); motorhome(1, 21, 9, (.62, .63, .66), r, 5.6)
    motorhome(-1, -7, 8.6, (.70, .71, .73), r); motorhome(1, -5.8, 8.6, (.36, .02, .02), r)
    prop('outdoor_table_chair_set_01', -3.3, 3.1, 0, 20, tris=2600, cell=512); prop('outdoor_table_chair_set_01', -3.2, .6, 0, -12, tris=2600, cell=512); prop('outdoor_table_chair_set_01', 3.3, 4.6, 0, 170, tris=2600, cell=512)
    for x, y in ((-2.1, 5.6), (2.2, 6.6), (-2.1, 9.2), (2.2, 10.4), (-2.1, 14), (2.2, 15), (-2.2, -1.7), (2.35, 1.1)):
        bush(x, y, r.uniform(.95, 1.15), r)
    prop('CoffeeCart_01', 3.5, 8.2, 0, -90, tris=3000, cell=512); prop('metal_trash_can', -2.2, 7.4, 0, 90, tris=1400)
    stack(-4.0, 6.7, 4); stack(-4.05, 7.55, 3); prop('industrial_storage_cart', 2.9, 13.2, 0, 80, tris=2200)
    # Lights on a wire, all the way down, and the harbour at the end of it.
    for s in (-1, 1):
        last = None
        for i in range(17):
            y = -4 + i * 1.6; z = 4.1 - .42 * math.sin((i % 4) / 4 * math.pi); p = (s * 2.55, y, z)
            if last:
                rod(last, p, .008, paint(BLACK, .5), 4)
            last = p; ball(p[0], p[1], z - .06, .045, glow(WARM, 30, 6), detail=1)
    for i in range(7):
        y = 15 + i * 2.1; x = r.uniform(-1.2, 1.2); walker(x, y, r)
    for i in range(3):
        walker(r.choice((-3.4, 3.4)), 10 + i * 2.2, r)
    box(0, 34.2, 0, 24, .1, .9, paint(WHITE, .5)); box(0, 60, -.6, 160, 50, .1, paint((.03, .08, .11), .12), big=True)
    for i in range(9):
        x = -28 + i * 7 + r.uniform(-1, 1); y = 44 + r.uniform(0, 8); box(x, y, -.4, 2.2, 7, 1.6, paint(WHITE, .3)); box(x, y + 1, 1.2, 1.6, 3.4, 1.1, paint((.06, .07, .09), .2)); tube(x, y, 1.2, .05, 9, paint(PALE, .4), sides=5)


def walker(x, y, r):
    """Somebody else, on their way somewhere."""
    top = paint(((.65, .66, .68), (.02, .05, .12), (.05, .05, .06), (.45, .12, .02), (.30, .02, .02))[r.randrange(5)], .85); leg = paint(((.02, .025, .04), (.03, .03, .033), (.12, .10, .07))[r.randrange(3)], .9); skin = paint(((.46, .28, .20), (.20, .11, .07))[r.random() < .3], .7); a = r.uniform(-.14, .14)
    for s in (-1, 1):
        rod((x + s * .085, y + s * a, .03), (x + s * .095, y, .88), .068, leg, 8); rod((x + s * .235, y - s * a * 1.3, .86), (x + s * .20, y, 1.42), .042, top, 7); ball(x + s * .235, y - s * a * 1.3, .82, .045, skin, detail=1); box(x + s * .085, y + s * a - .04, 0, .095, .26, .07, paint(BLACK, .6))
    tube(x, y, .84, .150, .34, top, sides=12, top=.165); tube(x, y, 1.18, .165, .22, top, sides=12, top=.20); tube(x, y, 1.40, .20, .09, top, sides=12, top=.065); tube(x, y, 1.47, .052, .09, skin, sides=8); ball(x, y - .01, 1.64, .098, skin, 1.22); ball(x, y + .015, 1.675, .103, paint(tones_hair[r.randrange(4)], .9), 1.08)


def paddock_light(kind):
    if kind == 'day':
        world('simons_town_harbour', 2.1, 170); sun(-38, 46, 6.2, (1, .95, .87), 1); lamp(0, 1, 7, 6, 8, 120, (.80, .90, 1))
    elif kind == 'dusk':
        world('venice_sunset', 1.1, 185); sun(-24, 9, 2.1, (1, .58, .32), 2); lamp(-1.2, -2, 3.4, 1.4, 1.4, 34, (1, .80, .60), at=(0, .8, 1.3), key=True)
    else:
        world(plain=(.006, .010, .024)); lamp(-1.6, -1.4, 4.0, .7, .7, 95, (1, .83, .62), at=(0, .8, 1.2), key=True); lamp(2.5, 9, 4.2, 1, 1, 130, (1, .80, .58), at=(0, 8, 0)); lamp(0, 24, 7, 6, 2, 420, (.85, .92, 1), at=(0, 12, 0)); lamp(2.6, 1.4, 2.7, 1.8, 3.0, 34, WARM, key=True)


# --- the medical centre -------------------------------------------------

def medical():
    """Ivan's bed has its head against the left wall. The window is behind it."""
    box(0, 0, -.1, 5.6, 5.4, .1, tile('old_linoleum_flooring_01', 2.4, (.78, .86, .88), .5), big=True); wall = paint((.70, .74, .74), .6); low = paint((.27, .44, .47), .45)
    for x, y, w, d in ((-2.75, 0, .1, 5.4), (2.75, 0, .1, 5.4), (0, -2.65, 5.6, .1)):
        box(x, y, 1.0, w, d, 1.6, wall, big=True); box(x, y, 0, w, d, 1.0, low, big=True)
    box(0, 2.65, 0, 5.6, .1, 1.0, low, big=True); box(-1.95, 2.65, 1.0, 1.7, .1, 1.6, wall, big=True); box(2.05, 2.65, 1.0, 1.5, .1, 1.6, wall, big=True); box(.1, 2.65, 2.2, 2.4, .1, .4, wall, big=True)
    window(-1.1, 1.3, 2.66, 1.0, 2.2, .22); box(0, 0, 2.6, 5.6, 5.4, .1, paint((.74, .76, .76), .8), big=True); box(0, 2.58, .97, 5.5, .05, .06, paint((.78, .80, .80), .5))
    # The bed, and what holds him up in it.
    m = paint((.62, .64, .66), .3, .6); x0, y0 = -1.55, .95
    for sx in (-.92, .92):
        for sy in (-.38, .38):
            tube(x0 + sx, y0 + sy, .10, .018, .36, m, sides=8); ball(x0 + sx, y0 + sy, .055, .05, paint(DARK, .4), detail=1)
    box(x0, y0, .44, 2.02, .90, .06, m); box(x0 + .28, y0, .50, 1.42, .86, .15, paint((.80, .82, .83), .75), edge=.03); box(x0 - .732, y0, .781, .84, .86, .15, paint((.80, .82, .83), .75), edge=.03, tip=(0, 42))
    spread = paint((.22, .42, .48), .9); cloth(x0 + .50, y0, .65, 1.02, .90, .27, spread, seed=4); cloth(x0 + .02, y0, .665, .20, .90, .16, paint((.84, .86, .87), .85), seed=9, folds=.8)
    soft(x0 - .81, y0, 1.045, .36, .64, .16, paint((.86, .87, .88), .85), tip=(0, 42))
    for sx in (-1.03, 1.03):
        box(x0 + sx, y0, .35, .03, .92, .55 if sx > 0 else .85, m)
    # A rail with a curtain, a monitor on a stand, a drip, a trolley.
    for i in range(26):
        x = .02 + (i % 2) * .035; y = 2.5 - i * .058; box(x, y, .28, .05, .062, 2.0, paint((.36, .56, .60), .85), 28 if i % 2 else -28, edge=0)
    rod((.03, 2.6, 2.31), (.03, -.35, 2.31), .013, m); rod((.03, -.35, 2.31), (-2.7, -.35, 2.31), .013, m)
    tube(-2.35, 1.75, .05, .016, 1.5, m, sides=8); monitor(-2.32, 1.72, 1.25, .46, 0, 50); tube(-2.48, .22, .04, .012, 1.95, m, sides=8); box(-2.48, .20, 1.62, .11, .035, .22, paint((.72, .78, .80), .2)); rod((-2.48, .20, 1.62), (-2.15, .55, .95), .004, paint((.7, .75, .78), .3), 5)
    prop('side_table_tall_01', -.35, 1.95, 0, 0, tris=1400); prop('medical_box', 2.25, .62, .925, 80, tris=1200); prop('medical_tape', 2.2, .15, .925, 0, tris=300, cell=128)
    tube(-.35, 1.95, .765, .033, .11, paint((.55, .66, .70), .1), sides=12)
    cupboards(2.36, .55, 3, -90, 2, .89); box(2.52, .55, 1.55, .34, 2.2, .62, paint((.72, .74, .75), .4))
    for i in range(3):
        box(2.345, -.18 + i * .73, 1.57, .012, .70, .58, paint((.80, .82, .83), .35)); box(2.33, .08 + i * .73, 1.62, .016, .02, .16, paint(STEEL, .3, 1), edge=0)
    prop('wheelchair_01', 1.75, 1.95, 0, 200, tris=3600, cell=512); prop('metal_stool_02', -2.3, -.55, 0, 0, tris=1200); prop('wall_clock', 1.6, 2.57, 1.72, 180, tris=900, stand=False) ; prop('vintage_crutches_01', 2.55, -1.2, 0, 90, tris=1200)
    prop('plastic_monobloc_chair_01', -2.2, -1.5, 0, 60, tris=1200)
    def eye(d, w, h, f):
        d.rectangle((0, 0, w, h), (232, 234, 232))
        for i, t in enumerate(('E', 'FP', 'TOZ', 'LPED', 'PECFD', 'EDFCZP')):
            d.text((w / 2, h * (.13 + .15 * i + .02 * (i == 0))), ' '.join(t), (24, 26, 28), f(int(w * (.34, .23, .16, .12, .09, .07)[i])), anchor='mm')
    poster(-2.685, -1.4, 1.25, .38, .56, eye, 90, px=300)
    def care(d, w, h, f):
        d.rectangle((0, 0, w, h), (38, 104, 112)); d.rectangle((w * .42, h * .14, w * .58, h * .54), (238, 242, 242)); d.rectangle((w * .30, h * .26, w * .70, h * .42), (238, 242, 242)); d.text((w / 2, h * .74), 'MEDICAL', (238, 242, 242), f(int(w * .16)), anchor='mm'); d.text((w / 2, h * .88), 'CENTRE', (238, 242, 242), f(int(w * .16)), anchor='mm')
    poster(2.685, -1.35, 1.35, .5, .62, care, -90, px=300)
    box(1.3, -2.585, 0, .95, .05, 2.08, paint((.66, .70, .70), .4)); box(1.3, -2.55, 1.35, .28, .02, .45, glow(COOL, 2, 1.4), edge=0)
    box(-1.2, .4, 2.575, .62, 1.24, .03, glow(COOL, 7, 4)); box(1.3, -.8, 2.575, .62, 1.24, .03, paint((.70, .72, .72), .4))
    box(0, 13, -1.3, 60, 20, .1, tile('asphalt_02', 4), big=True); r = random.Random(2)
    for i in range(16):
        ball(-14 + i * 1.9, 12 + r.uniform(0, 6), r.uniform(.4, 5), .10, glow((WARM, COOL, (1, .35, .2))[i % 3], 30, 6), detail=1)
    box(-5, 14, -1.2, 8, 3, 4, paint((.10, .11, .13), .5)); box(6, 15, -1.2, 9, 3, 5, paint((.14, .14, .16), .5))


def medical_light(kind):
    world(plain=(.010, .016, .035)); lamp(-1.2, .4, 2.55, .6, 1.2, 62, (.90, .96, 1), key=True); lamp(1.3, -.8, 2.5, .6, .9, 12, (.90, .96, 1)); lamp(.1, 2.9, 1.7, 2.2, 1.0, 9, (.55, .70, 1), at=(-.5, .5, .8)); lamp(-2.3, 1.5, 1.6, .3, .3, 4, WARM, at=(-1.3, .9, .7), key=True)


# --- Walt's kart track --------------------------------------------------

def kart(x, y, turn, tone=(.42, .03, .02), n='7'):
    """An old one, that has been mended more often than washed."""
    a = math.radians(turn); at = lambda u, v, z: (x + u * math.cos(a) - v * math.sin(a), y + u * math.sin(a) + v * math.cos(a), z)
    t = paint((.30, .31, .32), .35, .9); p = paint(tone, .38)
    for s in (-1, 1):
        rod(at(s * .30, -.78, .12), at(s * .30, .62, .12), .016, t); rod(at(s * .60, -.30, .10), at(s * .60, .42, .10), .016, t)
        rod(at(s * .30, -.35, .12), at(s * .60, -.30, .10), .014, t); rod(at(s * .30, .45, .12), at(s * .60, .42, .10), .014, t); box(*at(s * .56, .06, .07), .16, .74, .16, p, turn, edge=.03)
        for v, r, w in ((-.55, .125, .12), (.52, .135, .19)):
            q = at(s * (.56 + w / 2) - w / 2 * 0, v, 0); o = tube(0, 0, 0, r, w, paint((.014, .014, .015), .8), sides=20); o.matrix_world = Matrix.Translation(at(s * .60 - w / 2, v, r)) @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Rotation(math.pi / 2, 4, 'Y')
            o = tube(0, 0, 0, r * .52, w + .012, paint(STEEL, .3, .9), sides=14); o.matrix_world = Matrix.Translation(at(s * .60 - w / 2 - .006, v, r)) @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Rotation(math.pi / 2, 4, 'Y')
    rod(at(-.6, .52, .135), at(.6, .52, .135), .015, t); rod(at(-.5, -.55, .125), at(.5, -.55, .125), .013, t); box(*at(0, -.18, .085), .56, .95, .012, t, turn)
    box(*at(0, -.88, .06), .98, .20, .17, p, turn, edge=.05); box(*at(0, -.60, .20), .30, .40, .22, p, turn, edge=.05, tip=(-18, 0)); sheet(*at(0, -.812, .26), .20, .20, sign(120, 120, lambda d, w, h, f: (d.rectangle((0, 0, w, h), (232, 226, 206)), d.text((w / 2, h / 2), n, (20, 20, 22), f(110), anchor='mm'))), turn)
    s = paint((.03, .03, .033), .5)
    box(*at(0, .22, .10), .36, .40, .05, s, turn, edge=.02); box(*at(0, .42, .12), .38, .05, .50, s, turn, edge=.02, tip=(-16, 0))
    for e in (-1, 1):
        box(*at(e * .19, .24, .12), .03, .36, .20, s, turn, edge=.012)
    rod(at(0, -.42, .16), at(0, -.16, .52), .011, t); o = tube(0, 0, 0, .145, .022, s, sides=22, ring=False); o.matrix_world = Matrix.Translation(at(0, -.165, .515)) @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Rotation(math.radians(35), 4, 'X')
    box(*at(.36, .34, .13), .22, .30, .24, paint((.20, .20, .21), .4, .8), turn, edge=.02); tube(*at(.40, .10, .20), .05, .24, paint((.33, .24, .16), .5, .7), sides=10)


def shed():
    """Tin walls, one big door open on the track. People stand by the bench, with the door behind them."""
    box(0, 0, -.1, 8.4, 7.4, .1, tile('hangar_concrete_floor', 3, (.80, .76, .70)), big=True); tin = tile('worn_corrugated_iron', 2.2, (.86, .90, .92)); timber = tile('wood_planks_grey', 1.6, (.85, .74, .62))
    box(-4.1, 0, 0, .06, 7.4, 3.2, tin, big=True); box(4.1, 0, 0, .06, 7.4, 3.2, tin, big=True); box(0, -3.65, 0, 8.4, .06, 3.2, tin, big=True)
    box(-3.1, 3.65, 0, 2.2, .06, 3.2, tin, big=True); box(3.3, 3.65, 0, 1.8, .06, 3.2, tin, big=True); box(.2, 3.65, 2.65, 4.5, .06, .55, tin, big=True); 
    for x, w in ((-3.0, 2.4), (0, 2.0), (3.0, 2.4)):
        box(x, 0, 3.2, w, 7.5, .05, tin, big=True)
    for x in (-1.4, 1.4):
        # Two strips of clear roofing, gone milky.
        box(x, 0, 3.21, .8, 7.5, .02, glow((.90, .95, 1), 1.6, 1.5)); box(x, 0, 3.17, .03, 7.5, .03, timber)
    for y in (-3.5, -1.2, 1.2, 3.5):
        for sx in (-4.0, 4.0):
            box(sx, y, 0, .09, .10, 3.2, timber)
        box(0, y, 3.03, 8.1, .09, .16, timber)
    for sx in (-2.02, 2.42):
        box(sx, 3.6, 0, .12, .12, 2.7, timber)
    box(.2, 3.6, 2.6, 4.56, .12, .13, timber)
    # The bench down the left, with a life's worth of things on it.
    b = tile('wood_planks_grey', 1.2, (.70, .55, .42), .8); box(-3.62, .5, .86, .78, 3.7, .06, b)
    for y in (-1.2, .5, 2.2):
        for sx in (-3.9, -3.34):
            box(sx, y, 0, .08, .08, .86, b)
    box(-3.62, .5, .30, .66, 3.5, .03, b); prop('bench_vice_01', -3.42, 1.95, .92, 90, tris=1300); prop('vintage_electric_kettle', -3.66, -.45, .92, 60, tris=2000); prop('cassette_player', -3.85, .15, .92, 80, tris=1000); prop('oil_tin', -3.82, 1.45, .92, 30, tris=700, cell=128); prop('can_rusted', -3.6, 1.35, .92, 0, tris=600, cell=128)
    prop('metal_toolbox', -3.6, .85, .92, 75, tris=1400); prop('combination_wrench', -3.36, .52, .925, 100, tris=300, cell=128); prop('screwdrivers_02', -3.4, .35, .925, 60, tris=500, cell=128); prop('small_oil_can_01', -3.85, 1.12, .92, 20, tris=900, cell=128); prop('garden_gloves_01', -3.45, 1.28, .925, 10, tris=700)
    for i, (y, c) in enumerate(((-.78, (.55, .06, .04)), (-.92, (.70, .68, .60)))):
        tube(-3.55 + i * .1, y, .92, .042, .095, paint(c, .35), sides=14)
    # Tools on a board, each in its painted outline; and the wall of letters.
    box(-4.02, 1.2, 1.35, .03, 1.7, .95, paint((.32, .22, .13), .85)); r = random.Random(8)
    for i in range(9):
        y = .5 + (i % 5) * .32 + (i // 5) * .1; z = 1.9 - (i // 5) * .45; h = .18 + .06 * (i % 3); box(-3.985, y, z, .018, .028, h, paint(STEEL, .35, 1)); box(-3.985, y, z + h - .02, .02, .07 + .02 * (i % 2), .05, paint((STEEL, (.35, .03, .02), (.02, .03, .05))[i % 3], .4, .5))
    def letter(seed):
        def draw(d, w, h, f):
            q = random.Random(seed); d.rectangle((0, 0, w, h), (238, 234, 222)); d.rectangle((w * .1, h * .06, w * .38, h * .10), ((30, 60, 100), (120, 30, 26), (40, 90, 60))[seed % 3])
            for k in range(9):
                d.line((w * .1, h * (.20 + .062 * k), w * q.uniform(.62, .9), h * (.20 + .062 * k)), (120, 118, 112), max(2, int(h * .010)))
            d.line([(w * (.1 + .05 * k), h * (.86 + .03 * math.sin(k * 2.2 + seed))) for k in range(8)], (30, 40, 110), 3)
        return draw
    for i in range(3):
        poster(-4.03 + .02, -1.75 + i * .42, 1.45 + .07 * (i % 2), .27, .36, letter(i), 90, px=200, frame=paint((.10, .06, .03), .4))
    def rules(d, w, h, f):
        d.rectangle((0, 0, w, h), (26, 38, 34)); d.text((w * .5, h * .12), 'SUNDAY', (236, 234, 224), f(int(h * .13)), anchor='mm')
        for i, t in enumerate(('1  Helmets on', '2  Hands off the tyres', '3  Nobody is last', '4  Tea is in the tin')):
            d.text((w * .09, h * (.32 + .17 * i)), t, (226, 224, 212), f(int(h * .085), 'titillium'), anchor='lm')
    poster(3.98, .9, 1.35, 1.25, .92, rules, -90, px=520, frame=timber)
    def name(d, w, h, f):
        d.rectangle((0, 0, w, h), (238, 230, 206)); d.rectangle((0, 0, w, h * .10), (166, 28, 22)); d.rectangle((0, h * .90, w, h), (166, 28, 22)); d.text((w / 2, h * .40), 'HARGREAVES', (30, 34, 44), f(int(h * .38)), anchor='mm'); d.text((w / 2, h * .73), 'KARTING  ·  SUNDAYS', (166, 28, 22), f(int(h * .17)), anchor='mm')
    poster(3.98, -1.35, 1.75, 1.7, .62, name, -90, px=760)
    kart(1.9, 1.35, 24); kart(2.75, -1.25, -62, (.03, .12, .26), '19'); prop('painted_wooden_cabinet', -3.0, -3.25, 0, 180, tris=1300, cell=512); prop('painted_wooden_bench', 1.0, -3.2, 0, 180, tris=600, cell=512); prop('standing_chalkboard_01', 3.35, 2.75, 0, -40, tris=1200, cell=512)
    r = random.Random(5)
    for i, (x, y, n) in enumerate(((3.6, .35, 4), (3.65, -.25, 3), (-2.45, 3.2, 5), (-2.95, 3.25, 4))):
        for k in range(n):
            tube(x + r.uniform(-.02, .02), y + r.uniform(-.02, .02), k * .145, .14, .14, paint((.016, .016, .017), .85), sides=18); tube(x, y, k * .145 + .138, .075, .01, paint((.10, .10, .11), .7), sides=12)
    prop('old_tyre', 3.8, -2.6, 0, 70, tris=900, tip=(0, 0)); prop('metal_jerrycan', 2.2, -3.1, 0, 20, tris=1300); prop('tire_pump', -2.7, 2.75, 0, 10, tris=1100, cell=128); prop('wooden_crate_01', -3.6, -1.7, 0, 88, tris=1000); prop('wooden_broom', 3.93, 2.05, 0, 90, tris=700, cell=128); prop('wooden_stool_01', -2.75, -.35, 0, 15, tris=1200); prop('painted_wooden_chair_01', -2.9, -1.75, 0, 120, tris=700, cell=512); prop('wooden_ladder', -1.0, -3.3, 0, 178, tris=1300)
    prop('hanging_industrial_lamp', -.2, .3, 2.22, 0, tris=1600, size=.72); ball(-.2, .3, 2.32, .04, glow(WARM, 30, 6), detail=1)
    track()


def track():
    """What the big door is open on: the last corner, and the field behind it."""
    box(0, 40, -.16, 130, 76, .1, tile('leafy_grass', 3.2, (.80, .86, .70)), big=True); road = tile('asphalt_02', 3.5, (.95, .95, .97))
    box(.3, 5.2, -.115, 6.5, 3.2, .1, tile('hangar_concrete_floor', 3, (.80, .76, .70)), big=True); box(0, 11.5, -.13, 90, 6.4, .1, road, big=True); box(17, 26, -.128, 6.4, 34, .1, road, big=True); box(-3, 33, -.129, 46, 6, .1, road, big=True)
    for i in range(44):
        box(-22 + i, 8.15, -.03, 1, .34, .05, paint((.48, .03, .025) if i % 2 else WHITE, .7), edge=0); box(-22 + i, 14.85, -.03, 1, .34, .05, paint(WHITE if i % 2 else (.48, .03, .025), .7), edge=0)
    r = random.Random(2)
    for i in range(58):
        for k in range(3):
            tube(-19 + i * .66 + r.uniform(-.03, .03), 17.3 + r.uniform(-.04, .04), -.06 + k * .21, .31, .20, paint(WHITE if (i // 3) % 4 == 0 and k == 1 else (.45, .03, .025) if (i // 3) % 4 == 2 and k == 1 else (.017, .017, .018), .85), sides=12)
    box(-9.5, 21.5, -.06, 5.2, 3, 2.5, paint((.72, .71, .66), .7)); box(-9.5, 21.4, 2.44, 5.8, 3.8, .12, paint((.33, .05, .04), .6)); box(-9.5, 19.98, .8, 2.6, .03, .9, paint((.04, .05, .06), .15))
    for x in (4.2, 9.4):
        tube(x, 18.6, -.06, .05, 4.6, paint(PALE, .4), sides=8)
    def banner(d, w, h, f):
        d.rectangle((0, 0, w, h), (238, 230, 206)); d.text((w / 2, h / 2), 'HARGREAVES KARTING', (166, 28, 22), f(int(h * .62)), anchor='mm')
    sheet(6.8, 18.58, 3.4, 5.1, .78, sign(820, 126, banner)); hedge(r)


def hedge(r):
    for i in range(60):
        x = -36 + i * 1.25; ball(x, 41 + r.uniform(-.5, .5), .55 + r.uniform(-.1, .15), 1.0 + r.uniform(-.12, .2), paint((.055 + r.uniform(0, .02), .10 + r.uniform(0, .03), .025), .95), 1.0, detail=2)


def shed_light(kind):
    if kind == 'day':
        world('straw_rolls_field_01', 1.0, 90); sun(-46, 27, 4.4, (1, .90, .74), 1); lamp(.2, 3.4, 1.5, 4.2, 2.4, 60, (.93, .96, 1), at=(-.4, -.5, 1), key=True)
    else:
        world('straw_rolls_field_01', .42, 90); sun(-58, 8, 3.4, (1, .55, .27), 2); lamp(.2, 3.4, 1.5, 4.2, 2.4, 30, (1, .74, .54), at=(-.4, -.5, 1), key=True)
    lamp(-.2, .3, 2.2, .3, .3, 40, (1, .74, .46), key=True); lamp(-1.4, 0, 3.15, .8, 7, 120 if kind == 'day' else 30, (.92, .96, 1) if kind == 'day' else (1, .74, .60), key=True); lamp(1.4, 0, 3.15, .8, 7, 120 if kind == 'day' else 30, (.92, .96, 1) if kind == 'day' else (1, .74, .60))


# --- where people stand, and where to look from -------------------------

# --- the podium ---------------------------------------------------------

BRANDS = (('CARBIDE', (12, 58, 92), (255, 255, 255)), ('ORBITAL', (150, 22, 28), (255, 255, 255)), ('AERONOVA', (222, 82, 26), (22, 22, 26)), ('KRONOS', (236, 238, 242), (24, 26, 32)), ('NORDVEK', (24, 44, 120), (255, 255, 255)), ('SPECTRA', (74, 32, 122), (255, 255, 255)), ('HYPERDRIVE', (14, 124, 122), (255, 255, 255)))


def podium():
    """A balcony over the pit lane, six metres up. The crowd is out at -y, and the game puts it there."""
    dark = paint((.030, .034, .042), .5); trim = paint(STEEL, .25, 1); carpet = paint((.16, .165, .175), .95); white = paint(WHITE, .45)
    box(0, .1, -.35, 12, 5.8, .35, carpet, big=True); box(0, -2.84, -.62, 12.3, .16, .70, white, big=True)
    # The steps: the winner in the middle, second on their right.
    def step(x, w, h, n):
        box(x, .55, 0, w, 1.5, h, white, big=True); box(x, .55, h, w + .02, 1.52, .025, dark); box(x, -.215, .02, w - .06, .02, h - .05, dark)
        k = min(.40, h - .10); sheet(x, -.232, (h - k) / 2 + .01, k * 1.2, k, sign(192, 160, lambda d, a, b, f: (d.rectangle((0, 0, a, b), (32, 35, 41)), d.text((a / 2, b * .52), n, (240, 242, 245), f(int(b * .98)), anchor='mm')), lit=.25))
    step(0, 1.60, .74, '1'); step(-1.62, 1.60, .52, '2'); step(1.62, 1.60, .36, '3')
    # Behind them: the name of the place, and who paid for it.
    def wall(x, y, turn, w, cols, seed):
        a = math.radians(turn); at = lambda u, v: (x + u * math.cos(a) - v * math.sin(a), y + u * math.sin(a) + v * math.cos(a))
        box(*at(0, .06), 0, w, .12, 3.7, dark, turn, big=True); r = random.Random(seed); cw = w / cols
        for j in range(6):
            for i in range(cols):
                n, back, ink = BRANDS[(i * 2 + j * 3 + seed) % 7]
                draw = lambda d, a_, b_, f, n=n, ink=ink: (d.rectangle((0, 0, a_, b_), (26, 29, 35)), d.text((a_ / 2, b_ * .5), n, (226, 230, 236), f(int(b_ * (.46 if len(n) < 9 else .40))), anchor='mm'))
                sheet(*at((i - (cols - 1) / 2) * cw, -.006), .16 + j * .435, cw - .10, .36, SIGNS_OF(n, draw), turn)
    kept = {}
    def SIGNS_OF(n, draw):
        if n not in kept:
            kept[n] = sign(320, 96, draw, lit=.12)
        return kept[n]
    wall(0, 2.35, 0, 7.2, 5, 0); wall(-4.55, 1.55, 32, 2.6, 2, 2); wall(4.55, 1.55, -32, 2.6, 2, 4)
    sheet(0, 2.32, 2.80, 6.9, .78, sign(1700, 192, board('F1 SIM', size=120), lit=.5, team=True))
    box(0, 2.31, 2.74, 7.1, .03, .03, glow(ICE, 7, 3)); box(0, 2.31, 3.62, 7.1, .03, .03, glow(ICE, 7, 3))
    # The roof over it, with its lamps.
    box(0, .75, 3.9, 11.6, 4.3, .22, white, big=True); box(0, -1.42, 3.78, 11.7, .10, .42, dark, big=True); box(0, -1.48, 3.84, 11.6, .03, .05, glow(ICE, 6, 2.6))
    for sx in (-5.5, 5.5):
        box(sx, -1.2, 0, .24, .24, 3.9, trim); box(sx, 2.6, 0, .3, .3, 3.9, white, big=True)
    for i in range(5):
        box(-4 + i * 2, .2, 3.86, 1.1, .16, .04, glow(COOL, 16, 5))
    # The rail, and glass under it.
    box(0, -2.70, 1.06, 11.9, .09, .05, trim)
    for i in range(9):
        x = -5.9 + i * 1.475; box(x, -2.70, 0, .05, .06, 1.06, trim)
    for i in range(3):
        n = BRANDS[(i * 3 + 1) % 7]; sheet(-3.7 + i * 3.7, -2.925, -.56, 3.5, .58, sign(720, 118, lambda d, a, b, f, n=n: (d.rectangle((0, 0, a, b), n[1]), d.text((a / 2, b * .5), n[0], n[2], f(int(b * .74)), anchor='mm')), lit=.1))
    # The tables that the cups wait on.
    for x in (-4.1, 4.1):
        box(x, 1.0, 0, .9, .5, .92, white); box(x, 1.0, .92, .98, .58, .03, dark)
    # Down there: the pit lane, its wall, the straight, and the stand on the other side.
    g = -6.4; box(0, -9, g - .3, 170, 12, .3, tile('asphalt_pit_lane', 4, (.8, .8, .82), .9), big=True); box(0, -28, g - .3, 170, 26, .3, tile('asphalt_02', 5, (.62, .63, .66), .9), big=True)
    box(0, -4.0, g, 170, 1.2, 5.2, white, big=True); box(0, -15.2, g, 170, .4, 1.1, white, big=True); box(0, -41.5, g, 170, .5, 1.2, white, big=True)
    # The building it belongs to: two floors of glass on either side, and a roof along the top.
    pane = paint((.035, .055, .075), .08)
    for sx in (-1, 1):
        box(sx * 46, 3.2, -.35, 79.6, 4.6, .35, white, big=True); box(sx * 46, 4.2, 3.9, 80, 8, .4, white, big=True); box(sx * 46, 4.6, 0, 79.6, .3, 3.9, pane, big=True)
        for i in range(27):
            box(sx * (7.2 + i * 3), 4.40, 0, .10, .16, 3.9, trim)
        box(sx * 46, .95, 1.02, 79.6, .06, .06, trim, edge=0); box(sx * 46, .95, 0, 79.6, .02, 1.0, paint((.30, .40, .45), .1), edge=0)
        box(sx * 5.95, 2.6, 0, .16, 4.2, 3.9, white, big=True)
    box(0, 5.6, 4.3, 172, 9, .5, dark, big=True); box(0, 1.08, 4.42, 172, .08, .10, glow(ICE, 3, 1.6), edge=0)
    for i in range(17):
        box(-80 + i * 10, -4.62, g, 7.6, .06, 3.7, paint((.02, .022, .026), .3)); box(-80 + i * 10, -4.63, g + .1, 3.4, .06, 2.4, paint((.16, .17, .19), .5, .3)); box(-80 + i * 10, -4.64, g + 3.35, 7.2, .04, .10, glow(COOL, 9, 3), edge=0); box(-80 + i * 10, -4.62, g + 4.0, 9.4, .05, .7, paint(BRANDS[i % 7][1] and tuple((v / 255) ** 2.2 for v in BRANDS[i % 7][1]), .5))
    for row in range(14):
        box(0, -45 - row * 1.0, g, 150, 1.0, 1.6 + row * .62, paint((.30, .32, .35), .85), big=True)
    box(0, -54, g + 14.2, 154, 17, .3, white, big=True)
    for i in range(12):
        box(-77 + i * 14, -60, g, .5, .5, 14.2, trim)
    for i in range(9):
        n, back, ink = BRANDS[(i * 2) % 7]; box(-68 + i * 17, -41.2, g + .12, 16.4, .05, 1.0, paint(tuple((v / 255) ** 2.2 for v in back), .5))
    box(0, -120, g - .6, 500, 118, .3, tile('leafy_grass', 9, (.5, .55, .42), 1), big=True)


def podium_light(kind):
    if kind == 'day':
        world('kloofendal_48d_partly_cloudy_puresky', 1.25, 120); sun(-28, 44, 5.4, (1, .95, .87), 1); lamp(0, -2.2, 3.4, 8, 1.2, 120, (.95, .97, 1), at=(0, .8, 1.4), key=True)
    elif kind == 'grey':
        world('overcast_soil_puresky', 1.1, 60); lamp(0, -2.2, 3.4, 8, 1.2, 160, (.95, .97, 1), at=(0, .8, 1.4), key=True)
    else:
        world(plain=(.005, .008, .018)); lamp(0, -2.2, 3.4, 8, 1.2, 260, (.96, .97, 1), at=(0, .8, 1.4), key=True); lamp(-34, -36, 22, 16, 3, 24000, (.92, .95, 1), at=(-10, -30, -6)); lamp(34, -36, 22, 16, 3, 24000, (.92, .95, 1), at=(10, -30, -6))


SETS = dict(
    podium=dict(build=podium, light=podium_light, lights=('day', 'grey', 'night'),
                marks=dict(driver=(0, .45, 180), a=(-1.62, .45, 180), b=(1.62, .45, 180), door=(4.4, 1.9, 230)),
                eyes=[((1.4, -7.5, .4), (0, .5, 1.7), 30), ((-3.2, -2.2, 1.3), (.3, .6, 1.9), 26), ((1.5, 3.2 - 1.2, 3.0), (-.6, -14, -3.5), 20), ((0, -30, 0), (0, .5, 1.6), 40)]),
    garage=dict(build=garage, light=garage_light, lights=('day', 'grey', 'night', 'dusk'),
                marks=dict(driver=(-1.55, -1.55, 0), a=(-1.75, .45, 180), b=(-.55, .75, 205), door=(-1.2, 8.3, 180)),
                eyes=[((-1.1, -3.1, 1.62), (-1.75, .45, 1.5), 40), ((-2.7, 1.9, 1.7), (-1.5, -1.6, 1.45), 35), ((-4.0, -4.3, 1.9), (1.2, 2.6, 1.0), 24)]),
    office=dict(build=office, light=office_light, lights=('dusk',),
                marks=dict(driver=(.02, -.92, 0, 1), a=(0, 1.55, 180, 1), b=(1.35, .15, 150), door=(1.5, -2.2, 0)),
                eyes=[((.5, -2.1, 1.35), (-.05, 1.5, 1.1), 32), ((-.75, 1.9, 1.35), (.1, -1.2, 1.0), 30), ((2.3, -2.2, 1.7), (-1.2, 1.2, 1.0), 22)]),
    paddock=dict(build=paddock, light=paddock_light, lights=('day', 'dusk', 'night'),
                 marks=dict(driver=(0, -1.1, 0), a=(-.15, .75, 180), b=(.95, 1.0, 205), door=(-.6, 9.5, 180)),
                 eyes=[((.5, -2.9, 1.6), (-.2, .9, 1.5), 40), ((-1.0, 2.3, 1.65), (0, -1.2, 1.5), 35), ((2.0, -4.2, 1.9), (-1.0, 5, 1.6), 24)]),
    medical=dict(build=medical, light=medical_light, lights=('night',),
                 marks=dict(driver=(-1.2, -.62, 0), a=(-1.75, .95, 200, 1), b=(-.42, 1.05, 200), door=(1.3, -2.2, 0)),
                 eyes=[((-.7, -1.9, 1.55), (-1.6, .95, 1.1), 35), ((-.6, 1.9, 1.5), (-1.0, -.8, 1.4), 32), ((2.2, -2.2, 1.7), (-1.4, 1.2, .9), 22)]),
    shed=dict(build=shed, light=shed_light, lights=('dusk', 'day'),
              marks=dict(driver=(-.65, -1.35, 0), a=(-1.15, .55, 175), b=(.05, .85, 200), door=(.3, 5.5, 180)),
              eyes=[((-.2, -2.9, 1.6), (-1.0, .7, 1.45), 38), ((-1.7, 1.9, 1.65), (-.5, -1.4, 1.4), 32), ((3.4, -3.0, 1.9), (-1.6, 1.6, 1.0), 22)]),
)

if __name__ == '__main__':
    name, out, job = sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else 'look'
    lights = sys.argv[4].split(',') if len(sys.argv) > 4 else SETS[name]['lights']; samples = int(sys.argv[5]) if len(sys.argv) > 5 else 32
    it = SETS[name]; scene = reset(); it['build'](); wrap()
    print(name, sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.data.objects if o.type == 'MESH'), 'triangles', len(bpy.data.objects), 'pieces', flush=True)
    if job == 'look':
        scene.cycles.samples = samples; scene.render.resolution_x, scene.render.resolution_y = 960, 540
        for light in lights:
            dark(); it['light'](light)
            for i, (at, to, lens) in enumerate(it['eyes']):
                c = bpy.data.cameras.new('c'); c.lens = lens; o = bpy.data.objects.new('c', c); o.location = at; o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); C.collection.objects.link(o); scene.camera = o
                scene.render.filepath = f'{out}/{name}-{light}-{i}.png'; bpy.ops.render.render(write_still=True); print('looked', light, i, flush=True)
    elif job == 'head':
        import pack
        pack.lamps_only(name, it, f'{out}/{name}.bin')
    else:
        import pack
        pack.extras(name, it, lights, out)
        if job == 'bake':
            pack.bake(name, it, lights, out, samples)
