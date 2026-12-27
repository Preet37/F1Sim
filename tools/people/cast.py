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
CA = {'caucasian': 1.}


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


def layers(*rows):
    """(how many, how wide, steps, off the head, depth, mess, share of the length) from the scalp outwards."""
    return [dict(count=n, wide=w, steps=k, off=o, depth=d, mess=m, long=l, thick=i < len(rows) - 1) for i, (n, w, k, o, d, m, l) in enumerate(rows)]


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
}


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


def write(who, spec, parts, J, out, tmp):
    b, js = Blob(), []
    for q in parts:
        top = np.argsort(-q.w, 1)[:, :4]; k = np.take_along_axis(q.w, top, 1); k = k / k.sum(1, keepdims=True).clip(1e-9)
        e = dict(name=q.name, position=b.put(q.p.astype('<f4')), normal=b.put(q.n.astype('<f4')), uv=b.put(q.uv.astype('<f4')), weights=b.put(k.astype('<f4')), joints=b.put(top.astype('<u4')), index=b.put(q.tri.astype('<u4')))
        if q.extra is not None:
            x = q.extra if q.extra.shape[1] == 4 else np.c_[q.extra, np.ones(len(q.p))]; e['extra'] = b.put(x.astype('<f4'))
        if q.shapes:
            e['shapes'] = {n: b.put(d.astype('<f4')) for n, d in q.shapes.items() if np.abs(d).max() > 1e-5}
        js.append(e)
    bones = [[n, -1 if par is None else BONE[par], *np.round(J[i], 5).tolist()] for i, (n, par, _, _) in enumerate(RIG)]
    node('pack', dict(half=1.1, mid=[0, .95, 0], parts=js, head=dict(bones=bones, jaw=JAW_DEG * .62, **spec.get('meta', {})), out=f'{out}/{who}.bin'), b, tmp)


def fur(brows, lash, spec):
    """Brows and lashes, laid on the shared picture."""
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
    full = skinp; skinp = thin(full, 5600, tmp, follow=('blinkL', 'blinkR', 'open', 'smileL', 'smileR', 'round'))
    colour, bumps = paint_head(spec, full, skinp, face_tree)
    keep(colour, f'{out}/{who}-head.webp', 88); keep(bumps, f'{out}/{who}-head-n.webp', 88)
    eye = linear(eye_picture(spec['eyes'])); g = eye.mean(-1, keepdims=True); keep(stored((g + (eye - g) * spec.get('eye_sat', 1.)) * spec.get('eye_tone', 1.)), f'{out}/{who}-eye.webp', 88)
    move_ = {k: d for k, d in shape_deltas(v, 'caucasian').items()}
    brows, lash = proxy('eyebrows_eyebrow' + spec['brow'], v, w, M, move_), proxy('eyelashes_eyelashes01', v, w, M, move_)
    jaws, tongue = teeth(v, w, M); mouth = jaws.join(thin(tongue, 220, tmp), cheeks(v, M, face_tree))
    parts = [skinp, eyes(v, w, M, spec), mouth, fur(brows, lash, spec)]
    if 'hair' in spec:
        hair = spec['hair']; parts[3] = parts[3].join(edging(spec, full, hair, lambda i, u, t: np.stack([(i + u) / 4, (2 + t) / 3], 1), spec.get('seed', 1))); parts.append(ribbons(spec, full, hair, spec.get('seed', 1)))
    return finish(who, out, spec, v, w, M, at, low, parts, full, tmp, t0, quick and whole)


def finish(who, out, spec, v, w, M, at, low, parts, full, tmp, t0, bare=None):
    J = joints(v)
    if bare is not None and bare is not False:
        p = skin(v, w, M) * .1; parts.append(Part('wear', p[:CHEST], vertex_normals(p, bare)[:CHEST], np.zeros((CHEST, 2)), np.array([t for t in bare if p[t].mean(0)[1] < full.p[:, 1].min() + .02]), to_rig(w)[:CHEST]))
    else:
        pieces = OUTFIT[spec['wear']](v, w, M, spec); tree = tree_of(*([(full.p, full.tri)] if full else []), *((q.part.p, q.part.tri) for q in pieces)); worn, colour, bumps_ = dress(pieces, tree, tmp, thin); parts.append(worn)
        keep(colour, f'{out}/{who}-wear.webp', 86); keep(bumps_, f'{out}/{who}-wear-n.webp', 86)
    spec['meta'] = dict(eyes=dict(r=EYE * .1, lids=[[round((h - eye_at(v, J, s)[1]) * .1, 5) for h in lids(v, J, s)] for s in 'LR']), **({'hair': dict(tone=[round(float(z), 4) for z in spec['hair']['rgb']], light=[round(float(z), 4) for z in spec['hair']['light']], gloss=spec.get('gloss', 1.))} if 'hair' in spec else {}))
    for q in parts:
        q.p = q.p - [0, low, 0]
    at[:, 1] -= low
    write(who, spec, parts, at, out, tmp); print(who, f'{time.time() - t0:.0f} s')


if __name__ == '__main__':
    WHO, OUT = sys.argv[1], sys.argv[2].rstrip('/'); os.makedirs(OUT, exist_ok=True)
    for name in (CAST if WHO == 'all' else WHO.split(',')):
        build(name, OUT, 'head' in sys.argv[3:])
