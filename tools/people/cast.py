"""The people of the story, for the game: `public/assets/story/people/`.

    PEOPLE_DATA=…/assets python3 tools/people/cast.py <who,who…|all> <out folder> [head]

Everybody is made up; none is meant to be anybody. Who they are is in
`src/story/cast.ts`. `head` skips the clothes, for looking at a face quickly.
"""
import subprocess, sys, tempfile, time
from figure import *
from hair import *
from tiles import BROWS
from outfits import *

HERE = os.path.dirname(os.path.abspath(__file__))
CA, AF, AS = {'caucasian': 1.}, {'african': 1.}, {'asian': 1.}
mix = dict


def face(**k):
    """Shape names with the folder left off; a leading `both_` means both sides, `l_` or `r_` one."""
    out = {}
    for name, v in k.items():
        n = name.replace('_', '-')
        for side in ('l-', 'r-') if n.startswith('both-') else ('',):
            m = side + n[5:] if side else n; part = m[2:] if m[:2] in ('l-', 'r-') else m
            folder = 'armslegs' if part.startswith('upperarm') else 'eyes' if part.startswith('eye-') else 'ears' if part.startswith('ear') else 'cheek' if part.startswith('cheek') and m[:2] in ('l-', 'r-') else part.split('-')[0]
            if folder == 'eyebrows':
                folder = 'eyebrows'
            out[f'{folder}/{m}'] = v
    for n in out:
        assert n in TARGETS.meta['targets'], n
    return out


def layers(*rows, fine=False):
    """(how many, how wide, steps, off the head, depth, mess, share of the length) from the scalp outwards."""
    return [dict(count=n, wide=w, steps=k, off=o, depth=d, mess=m, long=l, thick=i < len(rows) - 1 and not fine) for i, (n, w, k, o, d, m, l) in enumerate(rows)]


CAST = {
    'you': dict(sex='male', race=CA, old=.10, ideal=.3, muscle=.52, weight=.42, skin='young_caucasian_male', seed=2, wear='driver', helmet=True, shape={}),
    'owen': dict(
        sex='male', race=CA, old=.36, ideal=0., muscle=.40, weight=.40, skin='middleage_caucasian_male', seed=3, wear='team', complexion=(.44, .262, .186),
        eyes='grey', eye_tone=.66, eye_sat=.55, brow='004', brow_rgb=(.045, .034, .027), brow_a=.85,
        hair=dict(comb=cropped(top=.040, side=.021, back=.024, lift=.40, front=.30, across=.95), rgb=(.034, .024, .018), light=(.30, .285, .27), tone=two_tone(.07, .34), fall=.10, layers=layers(
            (620, .0085, 2, .0006, .50, .10, 1.), (640, .0075, 2, .0016, .78, .14, 1.), (300, .0062, 3, .0028, 1., .20, 1.1)), edging=dict(count=340)),
        hairline=-.009, hair_rgb=(.034, .026, .021), beard=.62, beard_rgb=(.06, .052, .047), scalp=.92, tired=.7, lines=.85, flush=.8,
        shape=face(head_rectangular=.35, head_oval=.35, nose_hump_incr=.45, nose_scale_vert_incr=.35, nose_point_down=.2, both_cheek_volume_decr=.5, both_cheek_bones_incr=.35, chin_height_incr=.15, both_eye_bag_incr=.35, mouth_scale_horiz_incr=.15,
                   l_eye_trans_in=.05, both_eye_height2_incr=.45, both_eye_corner2_down=.25, eyebrows_angle_up=.55, mouth_angles_up=.45, forehead_scale_vert_decr=.45, mouth_laugh_lines_in=.35, l_ear_flap_incr=.2, r_ear_flap_incr=.3, both_upperarm_muscle_incr=.45, both_upperarm_fat_incr=.25)),
    'ruth': dict(
        sex='female', race=CA, old=.74, ideal=.25, muscle=.40, weight=.42, skin='old_caucasian_female', seed=5, wear='principal', complexion=(.50, .315, .235),
        eyes='blue', eye_tone=.80, eye_sat=.8, brow='006', brow_rgb=(.16, .145, .13), brow_a=.75, lash=.55,
        hair=dict(comb=bob(-.020), cut=level(-.088, rise=.012), rgb=(.20, .195, .19), light=(.50, .49, .48), tone=two_tone(.45, .25), fall=.62, cling=.55, turn=.30, puff=.012, drape=.4, layers=layers(
            (450, .0118, 5, .0010, .58, .05, 1.), (480, .0102, 5, .0030, .84, .07, 1.), (240, .0080, 6, .0048, 1., .10, 1.)), edging=dict(count=420, long=.022)), gloss=1.3,
        hairline=-.017, hair_rgb=(.34, .32, .30), scalp=.80, tired=.45, lines=1.1, flush=.8,
        shape=face(head_oval=.4, head_diamond=.3, both_cheek_bones_incr=.55, nose_hump_incr=.15, nose_point_up=.1, nose_width2_decr=.3, chin_prominent_incr=.25, chin_width_decr=.2, both_eye_height2_incr=.3, eyebrows_trans_up=.25, eyebrows_angle_up=.2,
                   mouth_angles_up=.35, mouth_upperlip_volume_incr=.2, neck_double_decr=.4)),
    'ivan': dict(
        sex='male', race=CA, old=.24, ideal=.3, muscle=.78, weight=.60, skin='young_caucasian_male', seed=7, wear='teammate', complexion=(.42, .245, .165),
        eyes='brownlight', eye_tone=.62, eye_sat=.75, brow='004', brow_rgb=(.020, .015, .012), brow_a=1., brow_heavy=.45,
        hair=dict(comb=cropped(top=.0075, side=.0055, back=.006, lift=.9, across=.2, forward=1.), rgb=(.018, .013, .011), light=(.05, .04, .034), tone=two_tone(.05), fall=0., layers=layers(
            (1300, .0060, 1, .0002, .70, .30, 1.), (1300, .0052, 1, .0004, .9, .36, 1.), fine=True), edging=dict(count=520, long=.006, a=.7)), gloss=.5,
        hairline=-.002, hair_rgb=(.022, .017, .015), beard=.52, beard_rgb=(.040, .033, .029), scalp=.97, scalp_even=.86, tired=.35, lines=.5, flush=.8,
        shape=face(head_square=.65, head_scale_horiz_incr=.2, chin_width_incr=.55, chin_bones_incr=.6, nose_hump_incr=.35, nose_width2_incr=.4, nose_curve_convex=.2, nose_scale_horiz_incr=.2, eyebrows_trans_down=.35, both_eye_height2_incr=.42,
                   neck_scale_horiz_incr=.5, mouth_scale_horiz_incr=.3, mouth_angles_up=.35, mouth_lowerlip_volume_incr=.25, l_ear_flap_incr=.3)),
    'hanne': dict(
        sex='female', race=CA, old=.32, ideal=.3, muscle=.42, weight=.44, skin='middleage_caucasian_female', seed=17, wear='writer', complexion=(.52, .325, .24),
        eyes='deepblue', eye_tone=1.1, eye_sat=.7, brow='002', brow_rgb=(.17, .115, .066), brow_a=.75, lash=.8,
        hair=dict(comb=bob(.004, fringe=-.030), cut=level(-.128, .026, rise=.016), rgb=(.34, .225, .100), light=(.62, .47, .27), tone=two_tone(.34), fall=.62, cling=.55, turn=.35, puff=.011, drape=.7, root=1.6, layers=layers(
            (410, .0128, 6, .0010, .55, .04, 1.), (430, .0108, 6, .0028, .82, .05, 1.), (200, .0084, 6, .0044, 1., .08, 1.)), edging=dict(count=360, long=.020)), gloss=1.5,
        hairline=-.010, hair_rgb=(.24, .160, .080), scalp=.75, tired=.3, lines=.45, flush=.9,
        shape=face(head_rectangular=.25, head_oval=.2, both_cheek_bones_incr=.35, chin_prominent_incr=.25, nose_scale_vert_incr=.2, nose_point_up=.2, nose_scale_horiz_decr=.2, both_eye_scale_incr=.12, both_eye_height2_incr=.3, mouth_angles_up=.35, mouth_scale_horiz_incr=.2, eyebrows_trans_up=.15, eyebrows_angle_up=.35)),
    'rory': dict(
        sex='male', race=CA, old=.06, ideal=.5, muscle=.55, weight=.42, skin='young_caucasian_male2', seed=11, wear='rival', complexion=(.52, .32, .235),
        eyes='lightblue', brow='002', brow_rgb=(.15, .092, .048), brow_a=.85,
        hair=dict(comb=cropped(top=.066, side=.036, back=.040, part_side=-1, forward=.55, across=.95, lift=.62), rgb=(.21, .125, .058), light=(.50, .34, .175), tone=two_tone(.30), fall=.18, wave=.55, waves=120., puff=.010, layers=layers(
            (560, .0095, 4, .0008, .52, .12, 1.), (560, .0085, 4, .0024, .80, .18, 1.), (280, .0070, 5, .0042, 1., .26, 1.1)), edging=dict(count=360)), gloss=1.2,
        hairline=-.004, hair_rgb=(.17, .105, .052), beard=.10, beard_rgb=(.20, .13, .08), scalp=.8, tired=.12, lines=.12, flush=1.2,
        shape=face(head_oval=.55, head_invertedtriangular=.35, both_cheek_bones_incr=.4, chin_cleft_incr=.35, chin_width_decr=.15, nose_point_up=.3, nose_hump_decr=.3, nose_width2_decr=.2, both_eye_height2_incr=.35, both_eye_scale_incr=.15,
                   mouth_scale_horiz_incr=.35, mouth_angles_up=.75, mouth_lowerlip_volume_incr=.3, eyebrows_trans_up=.2, eyebrows_angle_up=.3)),
    'dominic': dict(
        sex='male', race=CA, old=.42, ideal=.35, muscle=.48, weight=.50, skin='middleage_caucasian_male', seed=19, wear='agent', complexion=(.42, .25, .172),
        eyes='green', eye_tone=.9, eye_sat=.6, brow='004', brow_rgb=(.028, .021, .017), brow_a=.95, brow_heavy=.15,
        hair=dict(comb=slicked(lift=.08, rise=.17), rgb=(.024, .017, .013), light=(.24, .23, .22), tone=two_tone(.02, .45), fall=.10, cling=.55, puff=.004, layers=layers(
            (560, .0110, 5, .0006, .60, .03, 1.), (480, .0098, 5, .0018, .85, .04, 1.), (200, .0076, 5, .0030, 1., .06, 1.)), edging=dict(count=360)), gloss=2.0,
        hairline=.003, hair_rgb=(.024, .019, .016), beard=.34, beard_rgb=(.050, .043, .038), scalp=.92, tired=.35, lines=.6, flush=.9,
        shape=face(head_diamond=.4, head_rectangular=.2, chin_cleft_incr=.5, chin_prominent_incr=.3, nose_greek_incr=.25, nose_point_width_decr=.3, both_cheek_bones_incr=.25, both_eye_height2_incr=.35, eyebrows_angle_up=.35, mouth_angles_up=.5, mouth_scale_horiz_incr=.2, mouth_upperlip_volume_decr=.2)),
    'walt': dict(
        sex='male', race=CA, old=.92, ideal=0., muscle=.34, weight=.54, skin='old_caucasian_male', seed=13, wear='veteran', complexion=(.46, .265, .185),
        eyes='lightblue', eye_tone=.85, eye_sat=.7, brow='010', brow_rgb=(.27, .255, .235), brow_a=.9, lash=.5,
        hair=dict(comb=cropped(top=.036, side=.022, back=.026, forward=.25, across=1.1, lift=.35), rgb=(.165, .160, .152), light=(.40, .39, .38), tone=two_tone(.45, .3), fall=.15, puff=.004, layers=layers(
            (620, .0090, 2, .0006, .55, .12, 1.), (620, .0080, 3, .0018, .82, .17, 1.), (280, .0066, 3, .0030, 1., .24, 1.1)), edging=dict(count=380)),
        hairline=.010, hair_rgb=(.26, .25, .24), beard=.42, beard_rgb=(.30, .29, .28), scalp=.55, tired=.6, lines=1.3, flush=1.5,
        shape=face(head_round=.2, nose_volume_incr=.45, nose_hump_incr=.35, nose_scale_horiz_incr=.2, both_ear_scale_incr=.35, both_ear_lobe_incr=.5, both_eye_bag_incr=.55, both_eye_corner2_down=.3, eyebrows_angle_up=.45, both_eye_height2_incr=.3,
                   mouth_angles_up=.5, mouth_laugh_lines_in=.55, chin_jaw_drop_incr=.2, neck_double_incr=.3)),
}

# The career's own people, after their pictures in the menus (`portrait_cast.py`): the same faces, in smaller files.
CAST.update({
    'engineer': dict(
        light=True, sex='female', race=mix(caucasian=.75, african=.25), old=.18, ideal=.35, muscle=.42, weight=.44, skin='young_caucasian_female2', seed=23, wear='engineer', complexion=(.46, .285, .200),
        eyes='brownlight', eye_tone=.55, eye_sat=.8, brow='002', brow_rgb=(.030, .022, .017), brow_a=.72, lash=.95,
        hair=dict(comb=pulled((0, .038, -.180)), rgb=(.020, .014, .011), light=(.095, .062, .042), tone=two_tone(.10), fall=.02, cling=.9, puff=.002, tail=dict(at=(0, .038, -.180), long=.23, count=90), drape=.5, layers=layers(
            (330, .0150, 5, .0006, .70, .02, 1.), (240, .0120, 5, .0020, 1., .03, 1.)), edging=dict(count=420, long=.034, mess=.10), edge=3.), gloss=1.6,
        hairline=.000, hair_rgb=(.014, .010, .008), scalp=1., tired=.25, lines=.2, flush=.8,
        shape=face(nose_hump_incr=.25, head_oval=.4, chin_width_decr=.3, mouth_scale_horiz_incr=.3, both_eye_height2_incr=.3, both_eye_scale_incr=.1, mouth_angles_up=.3, eyebrows_trans_up=.15, eyebrows_angle_up=.55)),
    'mechanic': dict(
        light=True, sex='male', race=CA, old=.52, ideal=.1, muscle=.48, weight=.58, skin='middleage_caucasian_male', seed=29, wear='mechanic', complexion=(.38, .215, .140),
        eyes='brownlight', eye_tone=.50, eye_sat=.8, brow='010', brow_rgb=(.040, .034, .030), brow_a=.95, brow_heavy=.2,
        hair=dict(comb=cropped(top=.034, side=.016, back=.020, forward=.7, across=.5, lift=.45), rgb=(.050, .046, .043), light=(.30, .29, .28), tone=two_tone(.32, .35), fall=.12, layers=layers(
            (640, .0105, 3, .0006, .60, .10, 1.), (560, .0088, 3, .0020, 1., .15, 1.)), edging=dict(count=280)),
        hairline=.004, hair_rgb=(.060, .054, .050), beard=.75, beard_rgb=(.095, .088, .082), scalp=.9, tired=.5, lines=.9, flush=1.1,
        shape=face(nose_scale_vert_incr=.4, head_oval=.6, nose_hump_incr=.45, both_eye_height2_incr=.3, both_eye_bag_incr=.25, mouth_angles_up=.4, mouth_laugh_lines_in=.35, eyebrows_angle_up=.3, neck_scale_horiz_incr=.2)),
    'designer': dict(
        light=True, sex='female', race=CA, old=.20, ideal=.35, muscle=.42, weight=.44, skin='young_caucasian_female', seed=31, wear='fleece', complexion=(.55, .345, .255),
        eyes='blue', eye_sat=.7, brow='003', brow_rgb=(.16, .11, .065), brow_a=.8, lash=.8,
        hair=dict(comb=pulled((0, .022, -.176), lift=.10), rgb=(.29, .195, .095), light=(.55, .42, .25), tone=two_tone(.32), fall=.04, cling=.7, puff=.004, tail=dict(at=(0, .022, -.176), long=.21, count=90), drape=.5, layers=layers(
            (330, .0150, 5, .0006, .70, .05, 1.), (240, .0120, 5, .0020, 1., .08, 1.)), edging=dict(count=280, long=.030, mess=.4)), gloss=1.3,
        hairline=-.002, hair_rgb=(.22, .15, .080), scalp=.8, tired=.5, lines=.15, flush=1.1,
        shape=face(head_square=.35, both_cheek_bones_incr=.4, both_eye_height2_incr=.35, both_eye_scale_incr=.15, nose_point_up=.2, mouth_angles_up=.3, eyebrows_trans_up=.2, eyebrows_angle_up=.25)),
    'standin': dict(
        light=True, sex='male', race=CA, old=.08, ideal=0., muscle=.34, weight=.40, skin='young_caucasian_male', seed=37, wear='team', complexion=(.54, .33, .245),
        eyes='ice', eye_tone=.85, brow='001', brow_rgb=(.13, .085, .050), brow_a=.85,
        hair=dict(comb=cropped(top=.048, side=.022, back=.026, forward=.45, across=.9, lift=.6), rgb=(.185, .125, .066), light=(.42, .30, .17), tone=two_tone(.22), fall=.18, layers=layers(
            (540, .0110, 3, .0008, .60, .12, 1.), (520, .0090, 4, .0026, 1., .20, 1.)), edging=dict(count=280)),
        hairline=-.002, hair_rgb=(.15, .10, .058), beard=.06, beard_rgb=(.20, .14, .09), scalp=.85, tired=.3, lines=.08, flush=1.6,
        shape=face(head_rectangular=.45, nose_scale_horiz_decr=.3, chin_width_incr=.15, both_ear_wing_incr=.35, both_eye_height2_incr=.4, both_eye_scale_incr=.2, mouth_angles_up=.3, eyebrows_trans_up=.3, eyebrows_angle_up=.5, neck_scale_horiz_decr=.2)),
    'backer': dict(
        light=True, sex='female', race=AF, old=.76, ideal=.1, muscle=.40, weight=.64, skin='old_african_female', seed=41, wear='patron', complexion=(.165, .072, .042),
        eyes='brownlight', eye_tone=.34, eye_sat=.8, brow='002', brow_rgb=(.17, .165, .16), brow_a=.8, lash=.7,
        hair=dict(comb=bob(.004), cut=level(-.118, .026, rise=.010), rgb=(.30, .295, .29), light=(.64, .63, .62), tone=two_tone(.45), fall=.62, cling=.55, turn=.40, puff=.010, drape=.7, root=1.4, layers=layers(
            (330, .0150, 5, .0010, .60, .04, 1.), (280, .0125, 5, .0030, 1., .05, 1.)), edging=dict(count=240, long=.020)), gloss=1.6,
        hairline=-.004, hair_rgb=(.30, .29, .285), scalp=.7, tired=.25, lines=.9, flush=.6, glasses=dict(wide=.0225, tall=.0215, square=2., thick=.0013, rgb=(.020, .016, .014)),
        shape=face(head_round=.5, both_eye_height2_incr=.3, both_cheek_bones_incr=.3, mouth_angles_up=.45, mouth_laugh_lines_in=.3, eyebrows_angle_up=.3, neck_double_incr=.2)),
})


class Blob:
    def __init__(self):
        self.b, self.at = [], 0

    def put(self, a):
        a = np.ascontiguousarray(a); d = a.tobytes(); r = [self.at, a.size]; d += b'\0' * (-len(d) % 4); self.b.append(d); self.at += len(d); return r


def node(cmd, job, blob, tmp):
    data, js = os.path.join(tmp, 'data'), os.path.join(tmp, 'job.json'); open(data, 'wb').write(b''.join(blob.b)); json.dump({**job, 'data': data}, open(js, 'w'))
    subprocess.run(['node', os.path.join(HERE, 'pack.mjs'), cmd, js], check=True)


def thin(part, target, tmp, lock=None, grain=.004, uv_grain=.03, error=1., follow=()):
    """Fewer triangles, on some of the vertices it already has. `follow` are face shapes whose movement has to survive too."""
    b = Blob(); att = np.c_[(part.n, part.uv, *(part.shapes[k] for k in follow))].astype('<f4')
    job = dict(name=part.name, position=b.put(part.p.astype('<f4')), attributes=b.put(att), index=b.put(part.tri.astype('<u4')), lock=b.put((np.zeros(len(part.p)) if lock is None else lock).astype('u1')),
               stride=5 + 3 * len(follow), weights=[grain] * 3 + [uv_grain] * 2 + [1.] * 3 * len(follow), target=int(target), error=error, out=os.path.join(tmp, 'idx'))
    node('thin', job, b, tmp); tri = np.fromfile(job['out'], '<u4').reshape(-1, 3).astype(int); used, inv = np.unique(tri, return_inverse=True)
    q = Part(part.name, part.p[used], part.n[used], part.uv[used], inv.reshape(-1, 3), part.w[used], {k: d[used] for k, d in part.shapes.items()}, None if part.extra is None else part.extra[used], None if part.src is None else part.src[used])
    for k in ('rest', 'ouv'):
        if hasattr(part, k):
            setattr(q, k, getattr(part, k)[used])
    q.kept = used; return q


def lines(q, half, mid):
    """Hair as what it is: lines with a width. The game makes the ribbons again (`figure.ts`)."""
    line, side, each, at, big = [], [], [], 0, 0; sheets = []
    for m, n in q.sheets:
        P, N, U, X = (a[at:at + m * 2 * n].reshape(m, 2, n, -1).transpose(2, 0, 1, 3) for a in (q.p, q.n, q.uv, q.extra)); low = q.w[at:at + m * 2 * n, BONE['neck']].reshape(m, 2, n)[:, 0].T; at += m * 2 * n
        g = ((P[:, 0, 0] - P[:, 0, 0].min(0)) / (np.ptp(P[:, 0, 0], 0) + 1e-9) * 31).astype(int); o = np.argsort(sum(((g[:, k] >> b) & 1) << (3 * b + k) for k in range(3) for b in range(5))); P, N, U, X, low = P[o], N[o], U[o], X[o], low[o]
        sheets.append([m, n]); line.append(((P[:, :, 0] + P[:, :, 1]) / 2, X[:, :, 0, -1], U[:, :, 0, 1])); side.append(((P[:, :, 1] - P[:, :, 0]) / 2, low, unit_rows((N[:, :, 0] + N[:, :, 1]).reshape(-1, 3)).reshape(n, m, 3))); each.append((U[:, 0, :, 0], X[:, 0, 0, :2]))
    big = max(np.abs(a).max() for a, _, _ in side); r = lambda a, k, g=1: (np.round(a * k / g) * g).clip(-k, k)
    a = np.concatenate([np.c_[r((c - mid) / half, 32767, 8).reshape(-1, 3).astype('<i2').view('u1').reshape(-1, 6), r(d, 255, 4).reshape(-1, 1).astype('u1'), r(v, 255).reshape(-1, 1).astype('u1')] for c, d, v in line])
    b = np.concatenate([np.c_[r(h / big, 127, 2).reshape(-1, 3).astype('i1').view('u1'), r(l, 255, 8).reshape(-1, 1).astype('u1'), r(n_, 127, 4).reshape(-1, 3).astype('i1').view('u1'), np.zeros((h.shape[0] * h.shape[1], 1), 'u1')] for h, l, n_ in side])
    c = np.concatenate([np.c_[r(u, 65535, 16).astype('<u2').view('u1').reshape(-1, 4), r(t, 255, 4).astype('u1'), np.zeros((len(u), 2), 'u1')] for u, t in each])
    return dict(name=q.name, sheets=sheets, wide=float(big), verts=len(q.p), tris=len(q.tri)), a, b, c


def write(who, spec, parts, J, out, tmp):
    b, js = Blob(), []
    for q in parts:
        if hasattr(q, 'sheets'):
            e, *rows = lines(q, 1.1, np.array([0, .95, 0])); js.append({**e, 'ribbons': [[b.put(a.astype('u1').copy())[0], len(a)] for a in rows]}); continue
        top = np.argsort(-q.w, 1)[:, :4]; k = np.take_along_axis(q.w, top, 1); k = k / k.sum(1, keepdims=True).clip(1e-9)
        e = dict(name=q.name, position=b.put(q.p.astype('<f4')), normal=b.put(q.n.astype('<f4')), uv=b.put(q.uv.astype('<f4')), weights=b.put(k.astype('<f4')), joints=b.put(top.astype('<u4')), index=b.put(q.tri.astype('<u4')))
        if q.extra is not None:
            x = q.extra if q.extra.shape[1] == 4 else np.c_[q.extra, np.ones(len(q.p))]; e['extra'] = b.put(x.astype('<f4'))
        if q.shapes:
            e['shapes'] = {n: b.put(d.astype('<f4')) for n, d in q.shapes.items() if np.abs(d).max() > 1e-5}
        js.append(e)
    bones = [[n, -1 if par is None else BONE[par], *np.round(J[i], 5).tolist()] for i, (n, par, _, _) in enumerate(RIG)]
    node('pack', dict(half=1.1, mid=[0, .95, 0], parts=js, head=dict(bones=bones, jaw=JAW_DEG * .62, **spec.get('meta', {})), out=f'{out}/{who}.bin'), b, tmp)


def fur(brows, lash, spec, tree):
    """Brows and lashes, laid on the shared picture."""
    for s in (1, -1):                                           # heavier than the data has them
        m = brows.p[:, 0] * s > 0; line = np.polyval(np.polyfit(brows.p[m, 0], brows.p[m, 1], 2), brows.p[m, 0]); brows.p[m, 1] += (brows.p[m, 1] - line) * spec.get('brow_heavy', 0.)
    if spec.get('brow_heavy'):
        brows.p = over(tree, brows.p, .0004)
    i = BROWS.index(spec['brow']); brows.uv = (brows.uv + [i % 4, i // 4]) / [4, 3]; lash.uv = (lash.uv + [3, 1]) / [4, 3]
    brows.extra = np.tile([*spec.get('brow_rgb', spec['hair_rgb']), spec.get('brow_a', .9)], (len(brows.p), 1)); lash.extra = np.tile([*spec.get('lash_rgb', (.012, .009, .008)), 1.], (len(lash.p), 1))
    lash.extra[:, 3] = np.where(lash.n[:, 1] * 0 + lash.p[:, 1] > lash.p[:, 1].mean() - .001, spec.get('lash', .7), spec.get('lash', .7) * .38 * smooth(.036, .032, np.abs(lash.p[:, 0])))
    q = brows.join(lash); q.name = 'fur'; q.p = q.p + q.n * .0004; return q


def build(who, out, quick):
    t0 = time.time(); spec = CAST[who]; tmp = tempfile.mkdtemp(prefix='people-')
    v, w = body(spec), weights(); M = settle(v); whole = np.array(fan(faces_of(BASE)[0])); whole = whole[(whole < CHEST).all(1)]
    J = joints(v); at = np.array([(M[NAMES.index(j.split('____')[0])] @ np.r_[J[j], 1])[:3] * .1 for _, _, j, _ in RIG])
    for s in 'LR':
        at[BONE['eye' + s]] = (M[NAMES.index('head')] @ np.r_[eye_at(v, J, s), 1])[:3] * .1
    p = skin(v, w, M) * .1; low = p[:CHEST, 1].min()
    if spec.get('helmet'):
        return finish(who, out, spec, v, w, M, at, low, [helmet(v, w, M)], None, tmp, t0)
    skinp = head(spec, v, w, M); face_tree = tree_of((skinp.p, skinp.tri), (p, [t for t in whole if p[t].mean(0)[1] < skinp.p[:, 1].min() - .02]))
    full = skinp; skinp = thin(full, 4200 if spec.get('light') else 5600, tmp, follow=('blinkL', 'blinkR', 'open', 'smileL', 'smileR', 'round'))
    colour, bumps = paint_head(spec, full, skinp, face_tree)
    small = spec.get('light'); keep(colour, f'{out}/{who}-head.webp', 80 if small else 88); keep(bumps, f'{out}/{who}-head-n.webp', 78 if small else 74, small and (512, 512))
    eye = linear(eye_picture(spec['eyes'])); g = eye.mean(-1, keepdims=True); keep(stored((g + (eye - g) * spec.get('eye_sat', 1.)) * spec.get('eye_tone', 1.)), f'{out}/{who}-eye.webp', 88)
    move_ = {k: d for k, d in shape_deltas(v, 'caucasian').items()}
    brows, lash = proxy('eyebrows_eyebrow' + spec['brow'], v, w, M, move_), proxy('eyelashes_eyelashes01', v, w, M, move_)
    jaws, tongue = teeth(v, w, M); mouth = jaws.join(thin(tongue, 220, tmp), cheeks(v, M, face_tree))
    parts = [skinp, eyes(v, w, M, spec), mouth, fur(brows, lash, spec, face_tree)]
    if 'hair' in spec:
        hair = spec['hair']; parts[3] = parts[3].join(edging(spec, full, hair, lambda i, u, t: np.stack([(i + u) / 4, (2 + t) / 3], 1), spec.get('seed', 1))); parts.append(ribbons(spec, full, hair, spec.get('seed', 1)))
    if 'whiskers' in spec:
        parts[3] = parts[3].join(whiskers(spec, full, lambda i, u, t: np.stack([(i + u) / 4, (2 + t) / 3], 1)))
    return finish(who, out, spec, v, w, M, at, low, parts, full, tmp, t0, quick and whole)


def finish(who, out, spec, v, w, M, at, low, parts, full, tmp, t0, bare=None):
    J = joints(v)
    if bare is not None and bare is not False:
        p = skin(v, w, M) * .1; parts.append(Part('wear', p[:CHEST], vertex_normals(p, bare)[:CHEST], np.zeros((CHEST, 2)), np.array([t for t in bare if p[t].mean(0)[1] < full.p[:, 1].min() + .02]), to_rig(w)[:CHEST]))
    else:
        pieces = OUTFIT[spec['wear']](v, w, M, spec); small = spec.get('light')
        for q in pieces:
            q.tris = int(q.tris * (.62 if small else 1.))
        tree = tree_of(*([(full.p, full.tri)] if full else []), *((q.part.p, q.part.tri) for q in pieces)); worn, colour, bumps_, team, prints = dress(pieces, tree, tmp, thin); parts.append(worn)
        keep(colour, f'{out}/{who}-wear.webp', 78 if small else 86); keep(bumps_, f'{out}/{who}-wear-n.webp', 86, small and (512, 512)); tinted = {}
        if team is not None:
            keep(team, f'{out}/{who}-wear-m.webp', 90, small and (512, 1024)); tinted = dict(team=dict(top=TOP, prints=prints))
    spec['meta'] = dict(**(tinted if bare in (None, False) else {}), eyes=dict(r=EYE * .1, lids=[[round((h - eye_at(v, J, s)[1]) * .1, 5) for h in lids(v, J, s)] for s in 'LR']), **({'hair': dict(tone=[round(float(z), 4) for z in spec['hair']['rgb']], light=[round(float(z), 4) for z in spec['hair']['light']], gloss=spec.get('gloss', 1.))} if 'hair' in spec else {}))
    for q in parts:
        q.p = q.p - [0, low, 0]
    at[:, 1] -= low
    write(who, spec, parts, at, out, tmp); print(who, f'{time.time() - t0:.0f} s')


if __name__ == '__main__':
    WHO, OUT = sys.argv[1], sys.argv[2].rstrip('/'); os.makedirs(OUT, exist_ok=True)
    for name in (CAST if WHO == 'all' else WHO.split(',')):
        build(name, OUT, 'head' in sys.argv[3:])
