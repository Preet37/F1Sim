"""The fittings: everything bolted to the sculpture that is too fine to sculpt.

Each entry is (bucket, name, tag, vertices, faces). `s` is the sculptor's own toolbox (`film/src/car_shape.py`), so
these are drawn with the same tubes and sheets, in the same frame: x forward, y left, z up, metres."""
import numpy as np

def parts(s, G):
    tube, ball, sheet, arm, revolve, join, body, ss = (s[k] for k in ('tube', 'ball', 'sheet', 'arm', 'revolve', 'join', 'body', 'ss'))
    out = []; add = lambda bucket, name, tag, vf: out.append((bucket, name, tag, np.asarray(vf[0], float), np.asarray(vf[1])))
    flip = lambda vf: (np.asarray(vf[0]) * [1, -1, 1], np.asarray(vf[1])[:, ::-1])
    both = lambda vf: join([vf, flip(vf)])
    inside = lambda p: body(*np.asarray(p, float)[:, None])[0][0] < 0
    def top(x, y, z0=1.0):
        for z in np.arange(z0, .05, -.001):
            if inside((x, y, z)): return z
        raise ValueError((x, y))
    def flank(x, z):
        for y in np.arange(.80, .02, -.001):
            if inside((x, y, z)): return y
        raise ValueError((x, z))
    def normal(p, e=.004): p = np.asarray(p, float); g = np.array([body(*(p + d)[:, None])[0][0] - body(*(p - d)[:, None])[0][0] for d in np.eye(3) * e]); return g / np.linalg.norm(g)
    def along_x(prof, c, n=40):     # revolve about the car's length: prof is [(radius, x)]
        V, F = revolve([r for r, _ in prof], [x for _, x in prof], n); return np.stack([V[:, 1], V[:, 0], V[:, 2]], -1) + c, F
    def stud(p, n, r, h, k=8):      # a flat round head, sunk half into what it holds
        a = np.linspace(0, 2 * np.pi, k, endpoint=False); u = np.cross(n, [0, 0, 1.] if abs(n[2]) < .8 else [1., 0, 0]); u /= np.linalg.norm(u); w = np.cross(n, u); ring = np.cos(a)[:, None] * u + np.sin(a)[:, None] * w
        return s['loft'](np.stack([p - n * .003 + ring * r, p + n * h * .5 + ring * r, p + n * h + ring * r * .8]))

    # ---- back of the car: tailpipe, wastegates, crash-structure lamp surround
    add('core', 'exhaust', 'rim', along_x([(.0465, -1.95), (.0465, -2.385), (.0445, -2.392), (.0415, -2.388), (.0410, -2.24)], [0, 0, .455], 48))
    add('core', 'exhaust bore', 'dark', along_x([(.044, -2.255), (.02, -2.25), (.0005, -2.25)], [0, 0, .455], 32))
    add('core', 'wastegates', 'rim', both(along_x([(.0165, -1.95), (.0165, -2.33), (.0135, -2.332), (.0130, -2.27), (.0005, -2.27)], [0, .066, .432], 20)))
    # ---- floor: stays, the row of fins ahead of the rear tyre
    stays = [arm((x, flank(x, z) - .02, z), (x - .05, .775, .066), .006, .0035) for x, z in ((-.62, .34), (-.88, .30), (-1.08, .26))]
    add('core', 'floor stays', 'rim', both(join(stays)))
    fins = []
    for y in (.60, .645, .69, .735): x = np.linspace(-.98, -1.17, 9); q = np.linspace(0, 1, 5); fins.append(sheet(np.stack([np.stack([x, y + .035 * ((x + .98) / -.19) ** 2, .060 + (.018 + .062 * ((x + .98) / -.19) ** .7) * k], -1) for k in q], 1), .004))
    add('core', 'floor fins', 'carbon', both(join(fins)))
    # ---- nose: cameras, tow loop
    cam = []
    for x in (2.36,): y = flank(x, .37); cam += [ball((x, y + .030, .372), (.052, .026, .017), 24, 14, p=3.4), arm((x - .005, y - .02, .372), (x - .005, y + .03, .372), .030, .007)]
    add('core', 'nose cameras', 'trim', both(join(cam)))
    # ---- mirrors: outer stay and a shelf vane
    zt = top(.78, .58, .69); add('core', 'mirror stays', 'carbon', both(join([arm((.90, .622, .712), (.78, .58, zt - .015), .022, .005), arm((.925, .50, .776), (.915, .655, .772), .034, .004), arm((.915, .655, .772), (.905, .661, .735), .030, .004)])))
    # ---- intakes: the splitter in the airbox and in each sidepod mouth
    q = np.linspace(0, 1, 5); add('core', 'airbox splitter', 'carbon', sheet(np.stack([np.stack([np.linspace(.015, -.26, 7), 0 * q[0] + np.zeros(7), .785 + .175 * k + np.zeros(7)], -1) for k in q], 1), .007))
    for sg, b in ((1, 'sidepodR'), (-1, 'sidepodL')):
        v = join([sheet(np.stack([np.stack([np.linspace(.90, .66, 7), np.full(7, y), .474 + .118 * k + np.zeros(7)], -1) for k in q], 1), .006) for y in (.43, .52)])
        add(b, f'inlet vanes {"L" if sg > 0 else "R"}', 'carbon', v if sg > 0 else flip(v))
    # ---- quarter-turn fasteners along the panel joints
    heads = {'core': [], 'sidepodL': [], 'sidepodR': []}
    spots = [(x, .30 + .02 * np.sin(x * 9)) for x in np.linspace(.62, -.02, 5)] + [(x, .56) for x in np.linspace(.70, .10, 5)] + [(.76, y) for y in (.36, .44, .52, .60)]
    for x, y in spots:
        p = np.array([x, y, top(x, y, .70)]); n = normal(p); v = stud(p, n, .0075, .0014); r = y > .42
        heads['sidepodR' if r else 'core'].append(v); heads['sidepodL' if r else 'core'].append(flip(v))
    for x in np.linspace(1.98, 1.0, 7):
        z = .50 if x < 1.6 else .44; p = np.array([x, flank(x, z), z]); v = stud(p, normal(p), .0070, .0014); heads['core'] += [v, flip(v)]
    for x, z in ((-.62, .80), (-.95, .72), (-1.25, .62), (-1.52, .54)): p = np.array([x, flank(x, z), z]); v = stud(p, normal(p), .0070, .0014); heads['core'] += [v, flip(v)]
    for b, h in heads.items(): add(b, f'fasteners {b}', 'rim', join(h))
    # ---- cockpit: harness, and the face of the steering wheel
    strap = tube([(.20, .075, .665), (.30, .085, .700), (.42, .075, .655), (.52, .035, .585)], .021, .0035, side=(0, 1, 0), n=8, m=18)
    add('onboardHidden', 'harness', 'accent', join([strap, flip(strap), tube([(.46, 0, .60), (.56, 0, .575)], .03, .010, n=10, m=6)]))
    box = lambda c, r, p=8.: ball(c, r, 20, 12, p=p)
    add('onboardHidden', 'wheel screen', 'glass', box((.781, 0, .618), (.006, .052, .026)))
    add('onboardHidden', 'shift lights', 'light', box((.781, 0, .6475), (.005, .048, .0030)))
    but = [(y, z) for y in (.074, .094) for z in (.582, .606, .630)]
    add('onboardHidden', 'wheel buttons', 'accent', both(join([stud(np.array([.783, y, z]), np.array([-1., 0, 0]), .0062, .006) for y, z in but[::2]])))
    add('onboardHidden', 'wheel dials', 'rim', join([both(join([stud(np.array([.783, y, z]), np.array([-1., 0, 0]), .0062, .006) for y, z in but[1::2]]))] + [stud(np.array([.784, y, .574]), np.array([-1., 0, 0]), .0115, .010, 14) for y in (-.036, 0, .036)]))
    add('onboardHidden', 'paddles', 'carbon', both(arm((.822, .03, .612), (.830, .112, .625), .004, .020)))
    # ---- wings: flap adjusters, pressure gills in the rear endplate
    adj = []
    for n in ('FW2', 'FW3'):
        V = G(n, 'V'); m = V[np.abs(V[:, 1] - .30) < .02]; p = m[np.argmax(m[:, 2] - .4 * np.abs(m[:, 0] - m[:, 0].mean()))]; adj.append(ball((p[0], .30, p[2] - .002), (.030, .006, .009), 14, 10))
    add('frontFlap', 'flap adjusters', 'rim', both(join(adj)))
    yy = s['C']((0, .405), (.2, .452), (.45, .492), (.75, .505), (.88, .500), (.96, .487), (1, .468))
    gill = [arm((-2.085 - .010 * i, yy((z - .30) / .645) + .003, z), (-2.225 - .010 * i, yy((z - .30) / .645) + .003, z - .012), .0045, .0055) for i, z in enumerate(np.linspace(.735, .865, 6))]
    add('rearWing', 'endplate gills', 'carbon', both(join(gill)))
    # ---- wheels: swept ribs over the cover, its fasteners, the ducts that feed the brakes
    for t, w in (('F', .33), ('R', .44)):
        o = w / 2 - .012; pr = np.array([(.078, o - .062), (.085, o - .050), (.116, o - .044), (.120, o - .036), (.162, o - .028), (.165, o - .024), (.198, o - .017)]); f = lambda r: np.interp(r, pr[:, 0], pr[:, 1]); ribs = []; bolts = []
        r = np.linspace(.080, .199, 12); lift = .0045 * np.sin(np.pi * (r - .080) / .119) ** .5
        for a0 in np.linspace(0, 2 * np.pi, 10, endpoint=False):
            a = a0 + .42 * ((r - .08) / .119) ** 1.3; h = [-.004, .0 + .35, 1.]
            ribs.append(sheet(np.stack([np.stack([np.cos(a) * r, f(r) + (lift * k if k > 0 else k), np.sin(a) * r], -1) for k in h], 1), .0045 + .004 * (r[:, None] - .08) / .119 * np.ones((1, 3))))
            c = a0 + .62; bolts.append(stud(np.array([np.cos(c) * .186, f(.186), np.sin(c) * .186]), np.array([0, 1., 0]), .0042, .0022, 6))
        add('wheel' + t, f'cover ribs {t}', 'rimFace', join(ribs)); add('wheel' + t, f'cover bolts {t}', 'hub', join(bolts))
    add('uprightF', 'brake scoop F', 'carbon', join([tube([(.205, -.232, .035), (.12, -.222, .035), (.02, -.185, .02)], [.030, .028, .020], [.075, .070, .05], m=14, n=18, p=4.)] + [arm((-.06 - .02 * i, -.200, z), (-.06 - .02 * i, -.252, z + .008), .030, .003) for i, z in enumerate((.115, .080, .045))]))
    add('uprightF', 'scoop mouth', 'dark', ball((.2035, -.232, .035), (.004, .026, .070), 20, 12, p=4.))
    zz = (-.115, -.075, -.035, .055, .095, .135)
    add('uprightR', 'brake winglets R', 'carbon', join([arm((-.150, -.255, z), (-.165, -.330, z + .008), .034, .003) for z in zz] + [arm((-.165, -.330, -.125), (-.165, -.330, .155), .036, .003), tube([(.20, -.300, .045), (.12, -.290, .045), (.03, -.255, .03)], [.028, .026, .02], [.07, .065, .05], m=14, n=18, p=4.)]))
    add('uprightR', 'scoop mouth', 'dark', ball((.1985, -.300, .045), (.004, .024, .065), 20, 12, p=4.))
    return out
