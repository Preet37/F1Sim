"""What a coat does when its owner sits down: it lies on the lap and is sat on.

The bones alone leave a skirt standing round the thighs like a hoop. This works
out one more shape for it, `seat`, which the game brings in as they sit.
"""
import math
import numpy as np
from mathutils import Matrix, Quaternion, Vector
from mathutils.geometry import convex_hull_2d
from figure import BONE, Part, RIG, smooth, tree_of
from outfits import arm_share

# How the bones are turned in a chair, as `src/story/people/person.ts` turns them.
SAT = dict(hips=(-.060, 0, 0, .998), spine=(-.036, 0, 0, 1), chest=(-.009, 0, 0, 1), upper=(.020, 0, 0, 1), **{b + s: (x, y * k, z * k, w) for s, k in (('L', 1), ('R', -1)) for b, (x, y, z, w) in dict(thigh=(-.622, .172, .011, .764), shin=(.085, .133, -.122, .980), foot=(0, .065, 0, .998)).items()})
TURNS = 72


def in_a_chair(at):
    """Matrix per bone of the rig."""
    out = []
    for i, (n, up, _, _) in enumerate(RIG):
        a = Vector(at[i]); own = out[BONE[up]] if up else Matrix.Identity(4); here = own @ a; x, y, z, w = SAT.get(n, (0, 0, 0, 0)); turn = Quaternion((w, x, y, z)).normalized().to_matrix().to_4x4() if n in SAT else own.to_quaternion().to_matrix().to_4x4()
        out.append(Matrix.Translation(here) @ turn @ Matrix.Translation(-a))
    return np.array(out)


def ring(pts):
    """How far a band stretched round some points is from their middle, all the way round."""
    mid = np.array([0, (pts[:, 1].min() + pts[:, 1].max()) / 2]); q = pts[convex_hull_2d([Vector(p) for p in pts.tolist()])] - mid; e = np.roll(q, -1, 0) - q; n = np.stack([e[:, 1], -e[:, 0]], 1); n /= np.linalg.norm(n, axis=1).clip(1e-9)[:, None]; far = (n * q).sum(1); n[far < 0] *= -1; far = np.abs(far)
    a = np.arange(TURNS) / TURNS * 2 * math.pi; d = np.stack([np.cos(a), np.sin(a)], 1) @ n.T; return mid[1], np.where(d > 1e-3, far / d.clip(1e-3), 9.).min(1)


def clear(tree, pts, gap):
    """Out of what is under it. Trousers have an open top: whatever is past their edge is left alone."""
    for i, q in enumerate(pts):
        at, n, _, _ = tree.find_nearest(Vector(q)); away = Vector(q) - at; d = away.dot(n)
        if d < gap and away.length < .05 and abs(d) > .8 * away.length:
            pts[i] = q + np.array(n) * (gap - d)
    return pts


def seat(coat, under, at, gap=.011):
    """Gives a garment the shape `seat`. `under` is what it has to stay outside of."""
    S = in_a_chair(at); to = lambda q: np.einsum('vb,bij->vij', q.w, S); move = lambda q: np.einsum('vij,vj->vi', to(q), np.c_[q.p, np.ones(len(q.p))])[:, :3]
    A = to(coat)[:, :3, :3]; p = move(coat); start = p.copy(); low = [move(q) for q in under]; lap = np.concatenate([z[q.w[:, [BONE[b + s] for b in ('thigh', 'shin') for s in 'LR']].sum(1) > .5] for z, q in zip(low, under)]); hip = (S[BONE['hips']] @ np.r_[(at[BONE['thighL']] + at[BONE['thighR']]) / 2, 1])[2]; mine = arm_share(coat) < .3
    on = mine * smooth(hip + .02, hip + .10, p[:, 2]) * coat.w[:, [BONE['thighL'], BONE['thighR']]].sum(1).clip(0, 1)
    if (on > .5).sum() > 40:                                      # a skirt long enough to reach the lap
        steps = np.arange(hip, p[on > 0, 2].max() + .02, .02); rings = []
        for z in steps:
            near = lap[np.abs(lap[:, 2] - z) < .03][:, :2]; rings.append(ring(near) if len(near) > 20 else rings[-1])
        mids, far = np.array([r[0] for r in rings]), np.array([r[1] for r in rings]); k = np.nonzero(on > 0)[0]; f = ((p[k, 2] - hip) / .02).clip(0, len(steps) - 1.001); i = f.astype(int); f = f - i
        mid = mids[i] * (1 - f) + mids[i + 1] * f; d = np.stack([p[k, 0], p[k, 1] - mid], 1); r = np.linalg.norm(d, axis=1); a = np.arctan2(d[:, 1], d[:, 0]) % (2 * math.pi) / (2 * math.pi) * TURNS; j = a.astype(int) % TURNS; g = a % 1; j2 = (j + 1) % TURNS
        want = (far[i, j] * (1 - g) + far[i, j2] * g) * (1 - f) + (far[i + 1, j] * (1 - g) + far[i + 1, j2] * g) * f + gap; cell = np.stack([(j // 4), i // 2], 1); inner = {}
        for c, x in zip(map(tuple, cell), r):
            inner[c] = min(inner.get(c, 9.), x)
        want += np.minimum(r - [inner[tuple(c)] for c in cell], .006); p[k, :2] += (d * (want / r.clip(1e-4) - 1)[:, None]) * on[k][:, None]
    else:                                                         # a jacket: its back stays with the back, whatever the legs do
        thighs = [BONE['thighL'], BONE['thighR']]; z = coat.p[:, 2] - (at[thighs[0], 2] + at[thighs[1], 2]) / 2; back = mine * smooth(.05, -.01, z); q = Part(coat.name, coat.p, coat.n, coat.uv, coat.tri, coat.w.copy()); q.w[:, BONE['hips']] += (coat.w[:, thighs] * back[:, None]).sum(1); q.w[:, thighs] *= 1 - back[:, None]; p = move(q)
    # Folds have no corners: the movement is spread over the cloth, and then nothing may show through.
    _, same = np.unique(np.round(coat.p, 5), axis=0, return_inverse=True); same = same.ravel(); n = same.max() + 1; e = same[np.concatenate([coat.tri[:, [0, 1]], coat.tri[:, [1, 2]], coat.tri[:, [2, 0]]])]; e = np.concatenate([e, e[:, ::-1]]); many = np.bincount(e[:, 0], minlength=n).clip(1)
    first = np.zeros(n, int); first[same] = np.arange(len(same)); body = tree_of(*((z, q.tri) for z, q in zip(low, under))); near = mine & (coat.p[:, 1] < at[BONE['thighL'], 1] + .24)
    for again in range(3):
        d = (p - start)[first]
        for _ in range(4 if again < 2 else 0):
            d = .5 * d + .5 * np.stack([np.bincount(e[:, 0], d[e[:, 1], c], n) for c in range(3)], 1) / many[:, None]
        p = start + d[same]; p[near] = clear(body, p[near], gap * (.7 if again < 2 else 1))
    shape = np.einsum('vij,vj->vi', np.linalg.inv(A), p - start); shape[~mine] = 0; coat.shapes = {'seat': shape}
