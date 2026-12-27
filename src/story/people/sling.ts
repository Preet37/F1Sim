import * as THREE from 'three';
import type { Body } from './body';

/**
 * A sling for the left arm, sewn round it where it hangs: a trough of cloth
 * under the forearm, and a strap from both its ends round the neck. It hangs
 * from the chest, and the arm in it keeps still against the chest.
 */
type V = THREE.Vector3;
const v = (x: number, y: number, z: number): V => new THREE.Vector3(x, y, z);

/** A sheet through rows of points. */
function sheet(rows: V[][]): THREE.BufferGeometry {
  const n = rows[0].length, g = new THREE.BufferGeometry(), index: number[] = [];
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(rows.flat().flatMap((p) => [p.x, p.y, p.z])), 3));
  for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i + 1 < n; i++) { const a = j * n + i; index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
  g.setIndex(index); g.computeVertexNormals(); return g;
}

export function makeSling(body: Body): THREE.Object3D {
  const chest = body.place('upper', v(0, 0, 0)), back = body.turn('upper').clone().invert(), at = (name: string): V => body.place(name, v(0, 0, 0)).sub(chest).applyQuaternion(back);
  const elbow = at('foreL'), wrist = at('handL'), knuckles = at('middleL'), neck = at('neck'), up = v(0, 1, 0), cloth = new THREE.MeshStandardMaterial({ color: 0x24405a, roughness: 0.95, side: THREE.DoubleSide }), out = new THREE.Group(); out.name = 'sling';
  const from = elbow.clone().lerp(wrist, -0.16), to = wrist.clone().lerp(knuckles, 0.75), along = to.clone().sub(from).normalize(), ahead = along.clone().cross(up).normalize(); if (ahead.z < 0) ahead.negate(); const rise = ahead.clone().cross(along).normalize(); if (rise.y < 0) rise.negate();
  const rows: V[][] = [];
  for (let j = 0; j <= 14; j++) {
    const t = j / 14, p = from.clone().lerp(to, t).addScaledVector(ahead, 0.006), r = 0.081 - 0.014 * t, row: V[] = [], shut = Math.max(0, 1 - t * 7);
    for (let i = 0; i <= 12; i++) { const a = (-0.12 + 1.24 * (i / 12)) * Math.PI, high = Math.max(0, -Math.sin(a)) * 0.035, sag = 0.004 * Math.sin(t * 17 + i * 0.8) * Math.sin((i / 12) * Math.PI); row.push(p.clone().addScaledVector(ahead, Math.cos(a) * (r + sag) * (1 - 0.45 * shut)).addScaledVector(rise, -Math.sin(a) * (r * 1.12 + sag) + high + 0.012)); }
    rows.push(row);
  }
  out.add(new THREE.Mesh(sheet(rows), cloth));
  const near = rows[12][0], heel = rows[4][0], ny = neck.y + 0.028, nz = neck.z;
  const side = (s: number, end: V): V[] => [end.clone().addScaledVector(rise, -0.02), end.clone().lerp(v(s * 0.092, ny - 0.05, nz + 0.085), 0.5).add(v(0, 0, 0.030)), v(s * 0.092, ny - 0.045, nz + 0.080), v(s * 0.080, ny + 0.004, nz + 0.004)];
  const path = new THREE.CatmullRomCurve3([...side(-1, near), v(-0.050, ny + 0.012, nz - 0.052), v(0, ny + 0.014, nz - 0.068), v(0.050, ny + 0.012, nz - 0.052), ...side(1, heel).reverse()]);
  const pts = path.getPoints(60), strap: V[][] = pts.map((p, i) => { const d = pts[Math.min(60, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(), o = v(p.x, 0.035, p.z - nz + 0.012).normalize(), w = d.clone().cross(o).normalize().multiplyScalar(0.017); return [p.clone().sub(w), p.clone(), p.clone().add(w)]; });
  out.add(new THREE.Mesh(sheet(strap), cloth)); for (const m of out.children as THREE.Mesh[]) m.castShadow = m.receiveShadow = true;
  return out;
}
