"""Cloth that hangs: a garment on a posed body is let go for a moment, and falls into the folds it has on somebody.

The ready-made clothes are cut for arms held out. Brought down with the bones
they are smooth bags. Here they keep the measure they were cut with, are pulled
down by their own weight, and are stopped by the body: the folds at armpit,
elbow, waist and hem are what is left over. Blender's own cloth does the work.
"""
import hashlib
import os

import bpy
import numpy as np

KEPT = os.environ.get('PEOPLE_CACHE')       # a folder for what has been worked out before


def put(name, p, tri):
    me = bpy.data.meshes.new(name); me.from_pydata(np.asarray(p, float).tolist(), [], np.asarray(tri).tolist()); me.update(); ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); return ob


def let_go(p, tri, cut, hold, body, **k):
    """`fall`, but only once for the same cloth."""
    if not KEPT:
        return fall(p, tri, cut, hold, body, **k)
    name = hashlib.sha1(b''.join(np.ascontiguousarray(np.round(a, 6)).tobytes() for a in (p, tri, cut, hold, *(z for b in body for z in b))) + repr(sorted(k.items())).encode()).hexdigest(); file = os.path.join(KEPT, name + '.npy')
    if not os.path.exists(file):
        os.makedirs(KEPT, exist_ok=True); np.save(file, fall(p, tri, cut, hold, body, **k))
    return np.load(file)


def fall(p, tri, cut, hold, body, frames=30, stiff=12., bend=.35, gap=.0035, heavy=.35, speed=1., steps=6, own=False, puff=0.):
    """Where the corners of a garment come to rest. `cut` is the same garment flat enough to have its true measure, `hold` how firmly each corner is kept where it is (0 to 1), `body` a list of meshes in the way."""
    _, first, same = np.unique(np.round(p, 5), axis=0, return_index=True, return_inverse=True); same = same.ravel(); t = same[tri]; t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 2] != t[:, 0])]
    _, one = np.unique(np.sort(t, 1), axis=0, return_index=True); t = t[np.sort(one)]
    sc = bpy.context.scene; sc.gravity = (0, -9.81, 0); sc.use_gravity = True; sc.frame_start, sc.frame_end = 1, frames; sc.frame_set(1); walls = []
    for i, (q, f) in enumerate(body):
        w = put(f'body{i}', q, f); m = w.modifiers.new('c', 'COLLISION'); w.collision.thickness_outer = gap; w.collision.thickness_inner = .02; w.collision.cloth_friction = 12; w.collision.damping = .6; walls.append(w)
    ob = put('cloth', p[first], t); ob.shape_key_add(name='worn'); k = ob.shape_key_add(name='cut'); k.data.foreach_set('co', np.asarray(cut[first], 'f4').ravel()); k.value = 0
    g = ob.vertex_groups.new(name='hold'); h = np.asarray(hold)[first]
    for lv in np.unique(np.round(h, 2)):
        if lv > 0:
            g.add(np.flatnonzero(np.round(h, 2) == lv).tolist(), float(lv), 'REPLACE')
    m = ob.modifiers.new('cloth', 'CLOTH'); s = m.settings; s.rest_shape_key = k; s.quality = steps; s.mass = heavy; s.vertex_group_mass = 'hold'; s.pin_stiffness = 2.; s.time_scale = speed
    s.tension_stiffness = s.compression_stiffness = stiff; s.shear_stiffness = stiff * .5; s.bending_model = 'ANGULAR'; s.bending_stiffness = bend; s.tension_damping = s.compression_damping = s.shear_damping = 12; s.bending_damping = .8; s.air_damping = 3
    if puff:
        s.use_pressure = True; s.uniform_pressure_force = puff
    c = m.collision_settings; c.use_collision = True; c.collision_quality = 3; c.distance_min = gap; c.use_self_collision = own; c.self_distance_min = .003
    m.point_cache.frame_start, m.point_cache.frame_end = 1, frames
    for f in range(1, frames + 1):
        sc.frame_set(f)
    e = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()); out = np.zeros(len(e.data.vertices) * 3, 'f4'); e.data.vertices.foreach_get('co', out); out = out.reshape(-1, 3).astype(float)
    for o in (ob, *walls):
        me = o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(me)
    bad = ~np.isfinite(out).all(1) | (np.linalg.norm(out - p[first], axis=1) > .25); out[bad] = p[first][bad]; return out[same]
