// A date palm in full: a trunk of old leaf bases and fronds of separate leaflets.
import * as THREE from 'three';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
function flat(r, g, b) { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; }
class Mesh {
  p = []; n = []; i = [];
  tri(a, b, c) { const k = this.p.length / 3, n = b.clone().sub(a).cross(c.clone().sub(a)).normalize(); for (const v of [a, b, c]) { this.p.push(v.x, v.y, v.z); this.n.push(n.x, n.y, n.z); } this.i.push(k, k + 1, k + 2); }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((this.p.length / 3) * 2), 2)); g.setIndex(this.i); return g; }
}
/** Where a frond's rib runs: `lift` above level at the root, bending over with length. */
export function rib(t, long, lift, bend) { const steps = 24; const v = V(); let a = lift; for (let k = 0; k < Math.ceil(t * steps); k++) { const f = Math.min(1, t * steps - k) / steps; v.x += Math.cos(a) * long * f; v.y += Math.sin(a) * long * f; a -= (bend * (0.35 + 1.3 * (k / steps))) / steps; } return v; }
export function fronds(n, rnd) {
  const out = [];
  for (let k = 0; k < n; k++) { const t = k / (n - 1); out.push({ yaw: k * 2.39996 + rnd() * 0.2, lift: 1.42 - t * 1.75 + (rnd() - 0.5) * 0.16, bend: 0.85 + t * 0.75 + rnd() * 0.25, long: 3.5 + rnd() * 0.5 - Math.abs(t - 0.45) * 0.7, y: 9.45 - t * 0.55, dry: t > 0.93 }); }
  return out;
}
export function palm() {
  let s = 77; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const green = [new Mesh(), new Mesh(), new Mesh()], dry = new Mesh(), bark = new Mesh(), pale = new Mesh();
  for (const f of fronds(58, rnd)) {
    const turn = new THREE.Matrix4().makeRotationY(f.yaw).setPosition(0, f.y, 0);
    const at = (t) => rib(t, f.long, f.lift, f.bend);
    const L = 62;
    for (let i = 0; i < L; i++) {
      const t = 0.14 + (0.86 * i) / L, a = at(t), b = at(Math.min(1, t + 0.02)), dir = b.clone().sub(a).normalize(); if (dir.lengthSq() < 0.5) dir.set(1, -0.5, 0).normalize();
      const len = 0.62 * Math.sin(Math.min(1, 0.22 + t * 0.82) * Math.PI) ** 0.6 * (0.85 + rnd() * 0.3) + 0.08;
      for (const side of [-1, 1]) {
        const out = V(dir.x * 0.75, dir.y * 0.75, side * 0.95).add(V(-dir.y, dir.x, 0).multiplyScalar(0.34 + (rnd() - 0.5) * 0.3)).normalize();
        const tip = a.clone().addScaledVector(out, len); tip.y -= len * len * 0.25;
        const mid = a.clone().lerp(tip, 0.45); mid.y += 0.015;
        const w = dir.clone().multiplyScalar(0.021);
        const m = f.dry ? dry : green[Math.floor(rnd() * 3)], T = (v) => v.applyMatrix4(turn);
        m.tri(T(a.clone()), T(mid.clone().sub(w)), T(mid.clone().add(w))); m.tri(T(mid.clone().sub(w)), T(tip.clone()), T(mid.clone().add(w)));
      }
    }
    for (let i = 0; i < 14; i++) { const a = at(i / 14), b = at((i + 1) / 14), r = 0.045 * (1 - i / 15) + 0.008; const q = [V(0, r, 0), V(0, 0, r), V(0, 0, -r)]; for (let e = 0; e < 3; e++) { const c = q[e], d = q[(e + 1) % 3]; const T = (v) => v.applyMatrix4(turn); const [p0, p1, p2, p3] = [a.clone().add(c), a.clone().add(d), b.clone().add(d), b.clone().add(c)].map(T); pale.tri(p0, p1, p2); pale.tri(p0, p2, p3); } }
  }
  // The trunk: rings of cut leaf bases, each a scale standing off the stem.
  const R = (y) => 0.27 - y * 0.008 + 0.09 * Math.exp(-y * 1.6) + 0.1 * Math.exp(-((9 - y) ** 2) * 2.2);
  for (let y = 0; y < 9.3; y += 0.13) { const row = Math.round(y / 0.13), N = 11; for (let k = 0; k < N; k++) { const a0 = ((k + (row % 2) * 0.5) / N) * 6.2832, w = 0.34; const r = R(y); const p = (a, h, o) => V(Math.cos(a) * (r + o), h, Math.sin(a) * (r + o)); const j = rnd() * 0.03; bark.tri(p(a0 - w, y - 0.03, 0), p(a0 + w, y - 0.03, 0), p(a0, y + 0.2 + j, 0.075)); bark.tri(p(a0 - w, y - 0.03, 0), p(a0, y + 0.2 + j, 0.075), p(a0 - w * 0.7, y + 0.16, 0)); bark.tri(p(a0 + w, y - 0.03, 0), p(a0 + w * 0.7, y + 0.16, 0), p(a0, y + 0.2 + j, 0.075)); } }
  const core = new THREE.CylinderGeometry(0.2, 0.3, 9.4, 10, 12).translate(0, 4.7, 0);
  return [
    ...green.map((m, k) => ({ geo: m.geo(), map: flat(...[[96, 122, 66], [84, 110, 62], [112, 134, 76]][k]), cut: 0, leaf: true, solid: false, name: 'leaves' })),
    { geo: dry.geo(), map: flat(150, 128, 84), cut: 0, leaf: true, solid: false, name: 'dry' },
    { geo: pale.geo(), map: flat(142, 146, 92), cut: 0, leaf: false, solid: false, name: 'rib' },
    { geo: bark.geo(), map: flat(132, 112, 88), cut: 0, leaf: false, solid: false, name: 'bark' },
    { geo: core, map: flat(96, 82, 66), cut: 0, leaf: false, solid: true, name: 'trunk' },
  ];
}
