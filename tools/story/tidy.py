"""Puts the small things on the office desk where people would have left them.

    python3 tools/story/tidy.py [public/assets/story/sets/office.bin]

The pens and the tea set come from their makers laid out in rows, for a picture of
the parts: the pens in a ladder beside their pot, the cups next to their saucers.
The room is lit corner by corner, so nothing is added and nothing is taken away.
Run it once after `sets.py` has written the office; a second time does nothing.
"""
import gzip, json, struct, sys
import numpy as np

TOP = .7622


def turn_from(axis, to):
    """The turn that takes one direction to another."""
    a, b = np.array(axis, float), np.array(to, float); b /= np.linalg.norm(b); v = np.cross(a, b); c = a @ b; k = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + k + k @ k / (1 + c)


def parts(p, index):
    """Which corners hang together, by where they are."""
    _, at = np.unique(np.round(p, 4), axis=0, return_inverse=True); at = at.ravel(); root = np.arange(at.max() + 1)

    def find(x):
        while root[x] != x:
            root[x] = root[root[x]]; x = root[x]
        return x
    for a, b, c in at[index]:
        r = find(a); root[find(b)] = r; root[find(c)] = r
    return np.array([find(x) for x in at])


def main(path):
    raw = gzip.decompress(open(path, 'rb').read()); n = struct.unpack('<I', raw[:4])[0]; head = json.loads(raw[4:4 + n]); blob = bytearray(raw[4 + n:])
    if head.get('tidy'):
        return print('already tidy')
    g = next(g for g in head['groups'] if g['kind'] == 'prop')
    at, size = g['position']; q = np.frombuffer(blob, '<u2', size, at).reshape(-1, 4).copy(); span, lo = np.array(g['span']), np.array(g['lo']); p = q[:, :3] / 65535 * span + lo
    nat, nsize = g['normal']; nq = np.frombuffer(blob, 'i1', nsize, nat).reshape(-1, 4).copy(); nor = nq[:, :3] / 127
    index = np.frombuffer(blob, '<u4' if g['wide'] else '<u2', g['index'][1], g['index'][0]).reshape(-1, 3); of = parts(p, index); was = p.copy()
    mid = np.array([(was[of == k].min(0) + was[of == k].max(0)) / 2 if (of == k).any() else [9, 9, 9] for k in range(of.max() + 1)])[of]
    within = lambda x, y, z: np.logical_and.reduce([(mid[:, i] > r[0]) & (mid[:, i] < r[1]) for i, r in enumerate((x, y, z))])

    def move(m, centre, to, turn=np.eye(3), scale=1):
        assert m.any(); p[m] = (was[m] - centre) @ turn.T * scale + to; nor[m] = nor[m] @ turn.T

    # The pot, and seven pens leaning in it, each on its own side.
    pot = within((.60, .72), (TOP, .86), (-1.17, -1.05)); a, b = was[pot].min(0), was[pot].max(0); r = (b - a)[[0, 2]].min() / 2
    # It stood half over the edge.
    in_ = np.array([0, 0, .125]); move(pot, 0, in_); a, b = a + in_, b + in_; middle = (a + b) / 2
    print('pot', np.round(a, 3), np.round(b, 3)); pens = within((.645, .675), (.765, .93), (-1.045, -.848))
    for i, y in enumerate((.773, .795, .819, .844, .870, .9, .9225)):
        m = pens & (np.abs(mid[:, 1] - y) < (.009 if y == .9 else .006 if y == .870 else .004)); long = np.ptp(was[m][:, 2]); way = i * 2.4 + .5; foot, rim = r * .50, r * .70
        d = np.array([np.cos(way) * (foot + rim), b[1] - a[1], np.sin(way) * (foot + rim)]); d /= np.linalg.norm(d); foot_at = np.array([middle[0] - np.cos(way) * foot, a[1] + .008, middle[2] - np.sin(way) * foot])
        c = (was[m].min(0) + was[m].max(0)) / 2; move(m, c, foot_at + d * long / 2, turn_from([0, 0, 1], d)); print('pen', i, m.sum(), round(long, 3))
    rubber = within((.63, .69), (.88, .91), (-1.14, -1.08)); c = (was[rubber].min(0) + was[rubber].max(0)) / 2; move(rubber, c, np.array([.57, TOP + np.ptp(was[rubber][:, 1]) / 2, -.93]), turn_from([0, 0, 1], [.5, 0, .87]))
    # Tea for two: the pot and the sugar on the big plates, the cups on the small ones.
    plate = lambda x, z: within((x - .008, x + .008), (TOP, .769), (z - .008, z + .008)); on = lambda x, z, y, w=.03: within((x - w, x + w), (TOP - .004, y), (z - w, z + w))
    for (px, pz), (cx, cz), (x, z), high in (((-.570, -.600), (-.526, -.520), (-.575, -.665), .0045), ((-.492, -.645), (-.447, -.567), (-.468, -.520), .0045), ((-.4145, -.690), (-.369, -.612), (-.430, -.705), .0035), ((-.3365, -.735), (-.2915, -.657), (-.325, -.600), .0035)):
        m = plate(px, pz); move(m, [px, was[m][:, 1].min(), pz], [x, TOP, z], scale=1.9)
        m = on(cx, cz, .83, .034) & ~plate(px, pz); print('china', m.sum(), np.round(np.ptp(was[m], 0), 3)); low = was[m][:, 1].min(); move(m, [cx, low, cz], [x, TOP + high, z], scale=1.9)
        # The handle of a cup, which came through its side.
        off = mid[:, [0, 2]] - [cx, cz]; far = np.linalg.norm(off, axis=1); ear = m & (far > .012) & (high < .004)
        if ear.any():
            p[ear] += np.insert(off[ear] / far[ear][:, None] * .0065, 1, 0, axis=1)
    new = np.round((p - lo) / span * 65535); assert new.min() >= 0 and new.max() <= 65535; still = (np.abs(p - was).max(1) < 1e-9); q[~still, :3] = new[~still]; nq[:, :3] = np.round(np.clip(nor, -1, 1) * 127)
    blob[at:at + size * 2] = q.astype('<u2').tobytes(); blob[nat:nat + nsize] = nq.tobytes(); head['tidy'] = 1; print('moved', int((~still).sum()))
    new = json.dumps(head, separators=(',', ':')).encode(); new += b' ' * (-len(new) % 4); open(path, 'wb').write(gzip.compress(struct.pack('<I', len(new)) + new + bytes(blob), 9, mtime=0))


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'public/assets/story/sets/office.bin')
