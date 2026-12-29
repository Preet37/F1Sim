import * as THREE from 'three';

/** What flies about on a podium: paper, and champagne. */

const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
const r = (low: number, high: number): number => low + Math.random() * (high - low);
const NOWHERE = -40;

/** Paper: thrown up from both ends of the rail, and tumbling down in front of the balcony. */
export class Confetti {
  readonly object: THREE.InstancedMesh;
  private readonly at: Float32Array; private readonly go: Float32Array; private readonly spin: Float32Array;
  private next = 0; private queue = 0;

  constructor(colours: readonly number[], private readonly count: number) {
    this.object = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.028, 0.052), new THREE.MeshStandardMaterial({ roughness: 0.45, side: THREE.DoubleSide }), count);
    this.object.frustumCulled = false;
    this.at = new Float32Array(count * 3).fill(NOWHERE); this.go = new Float32Array(count * 3); this.spin = new Float32Array(count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) { this.object.setColorAt(i, c.setHex(colours[i % colours.length])); for (let k = 0; k < 3; k++) this.spin[i * 3 + k] = r(-9, 9); }
  }

  /** Already in the air when the picture comes up. */
  fall(): void { for (let i = 0; i < this.count * 0.5; i++) this.put(i, r(-9, 9), r(-3, 6), r(3.2, 9), r(-0.3, 0.3), -1, 0.2); this.next = 0; }
  fire(): void { this.queue = this.count; }

  private put(i: number, x: number, y: number, z: number, vx: number, vy: number, vz: number): void { this.at.set([x, y, z], i * 3); this.go.set([vx, vy, vz], i * 3); }

  update(dt: number): void {
    // The guns go for about a second and a half.
    for (let n = Math.min(this.queue, Math.ceil(this.count * dt * 0.8)); n > 0; n--, this.queue--) {
      const side = this.queue % 2 ? 1 : -1, speed = r(6, 14);
      this.put(this.next, side * 4.6 + r(-0.1, 0.1), 0.9, (this.queue % 3 ? 1.1 : 2.5) + r(-0.1, 0.1), -side * speed * r(0.25, 0.70), speed * r(0.50, 0.78), speed * r(-0.10, 0.16));
      this.next = (this.next + 1) % this.count;
    }
    const { at, go, spin } = this, drag = Math.exp(-dt * 1.7), t = performance.now() / 1000;
    for (let i = 0; i < this.count; i++) {
      const j = i * 3;
      if (at[j + 1] > NOWHERE + 1) {
        go[j] = go[j] * drag; go[j + 2] = go[j + 2] * drag + 0.12 * dt; go[j + 1] = Math.max(-1.15 - (i % 7) * 0.08, go[j + 1] * drag - 6.5 * dt);
        at[j] += (go[j] + Math.sin(t * 2.6 + i) * 0.35) * dt; at[j + 1] += go[j + 1] * dt; at[j + 2] += (go[j + 2] + Math.cos(t * 2.1 + i * 1.7) * 0.25) * dt;
        // It lies where it lands: on the balcony, or on the road below.
        if (at[j + 1] < 0.012 && at[j + 2] < 2.7 && at[j + 1] > -0.3) { at[j + 1] = 0.012; go[j] = go[j + 2] = 0; m.makeRotationY(i).multiply(FLAT).setPosition(at[j], 0.012, at[j + 2]); this.object.setMatrixAt(i, m); continue; }
        if (at[j + 1] < -7) at[j + 1] = NOWHERE;
      }
      m.compose(p.fromArray(at, j), q.setFromEuler(e.set(t * spin[j], t * spin[j + 1], t * spin[j + 2])), s.setScalar(1));
      this.object.setMatrixAt(i, m);
    }
    this.object.instanceMatrix.needsUpdate = true;
  }
  dispose(): void { this.object.geometry.dispose(); (this.object.material as THREE.Material).dispose(); this.object.dispose(); }
}
const FLAT = new THREE.Matrix4().makeRotationX(-Math.PI / 2);

/** Champagne: drops drawn out along the way they fly, and the mist round them. */
export class Champagne {
  readonly object = new THREE.Group();
  private readonly drops: THREE.InstancedMesh; private readonly mist: THREE.Points;
  private readonly at: Float32Array; private readonly go: Float32Array; private readonly age: Float32Array;
  private readonly fog = { at: new Float32Array(FOG * 3).fill(NOWHERE), go: new Float32Array(FOG * 3), age: new Float32Array(FOG) };
  private readonly necks: { on: boolean; at: THREE.Vector3; way: THREE.Vector3; force: number; owed: number }[] = [0, 1, 2].map(() => ({ on: false, at: new THREE.Vector3(), way: new THREE.Vector3(0, 1, 0), force: 0, owed: 0 }));
  private next = 0; private nextFog = 0;

  constructor(private readonly count: number) {
    this.at = new Float32Array(count * 3).fill(NOWHERE); this.go = new Float32Array(count * 3); this.age = new Float32Array(count);
    this.drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.0024, 1), new THREE.MeshStandardMaterial({ color: 0xfff3d6, roughness: 0.05, transparent: true, opacity: 0.62, depthWrite: false }), count);
    this.drops.frustumCulled = false;
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d')!, f = g.createRadialGradient(32, 32, 0, 32, 32, 31); f.addColorStop(0, 'rgba(255,255,255,.55)'); f.addColorStop(0.5, 'rgba(255,255,255,.18)'); f.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = f; g.fillRect(0, 0, 64, 64);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(this.fog.at, 3));
    this.mist = new THREE.Points(geo, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(c), size: 0.46, transparent: true, opacity: 0.20, depthWrite: false, color: 0xfffaf0 }));
    this.mist.frustumCulled = false;
    this.object.add(this.drops, this.mist);
  }

  /** Where the middle of a bottle is, and which way its neck points. */
  from(i: number, at: THREE.Vector3, neck: THREE.Vector3): void { const n = this.necks[i]; n.way.copy(neck); n.at.copy(at).addScaledVector(neck, NECK); }
  open(i: number): void { this.necks[i].on = true; this.necks[i].force = 1; }
  shut(i: number): void { this.necks[i].on = false; }

  update(dt: number): void {
    for (const n of this.necks) {
      if (!n.on) continue;
      n.force = Math.max(0.45, n.force - dt * 0.16);
      n.owed += dt * this.count * 0.42;
      for (; n.owed > 1; n.owed--) {
        const j = this.next * 3, speed = r(3.6, 7.4) * n.force, wide = Math.random() < 0.7 ? 0.42 : 1.3;
        // Spread over the time since the last picture, so that it is a jet and not a row of puffs.
        const early = Math.random() * dt;
        this.go.set([n.way.x * speed + r(-wide, wide), n.way.y * speed + r(-wide, wide) * 0.8, n.way.z * speed + r(-wide, wide)], j);
        this.at.set([n.at.x + this.go[j] * early, n.at.y + this.go[j + 1] * early, n.at.z + this.go[j + 2] * early], j);
        this.age[this.next] = 0; this.next = (this.next + 1) % this.count;
        if (Math.random() < 0.3) {
          const k = this.nextFog * 3, slow = speed * 0.62;
          this.fog.at.set([n.at.x, n.at.y, n.at.z], k); this.fog.go.set([n.way.x * slow + r(-0.5, 0.5), n.way.y * slow + r(-0.4, 0.4), n.way.z * slow + r(-0.5, 0.5)], k); this.fog.age[this.nextFog] = 0; this.nextFog = (this.nextFog + 1) % FOG;
        }
      }
    }
    for (let i = 0; i < this.count; i++) {
      const j = i * 3;
      if (this.at[j + 1] > NOWHERE + 1) {
        this.go[j + 1] -= 9.8 * dt;
        for (let k = 0; k < 3; k++) { this.go[j + k] *= 1 - 0.7 * dt; this.at[j + k] += this.go[j + k] * dt; }
        this.age[i] += dt;
        if (this.at[j + 1] < 0 || this.age[i] > 2.5) this.at[j + 1] = NOWHERE;
      }
      p.fromArray(this.go, j); const speed = p.length(), size = 0.5 + ((i * 7) % 10) / 9;
      q.setFromUnitVectors(up, p.normalize());
      m.compose(p.fromArray(this.at, j), q, s.set(size, size * (1 + speed * 2.1), size));
      this.drops.setMatrixAt(i, m);
    }
    this.drops.instanceMatrix.needsUpdate = true;
    const f = this.fog;
    for (let i = 0; i < FOG; i++) {
      const j = i * 3; if (f.at[j + 1] < NOWHERE + 1) continue;
      f.go[j + 1] -= 3.2 * dt; for (let k = 0; k < 3; k++) { f.go[j + k] *= 1 - 1.9 * dt; f.at[j + k] += f.go[j + k] * dt; }
      f.age[i] += dt; if (f.age[i] > 0.85) f.at[j + 1] = NOWHERE;
    }
    this.mist.geometry.attributes.position.needsUpdate = true;
  }
  dispose(): void { this.drops.geometry.dispose(); (this.drops.material as THREE.Material).dispose(); this.drops.dispose(); this.mist.geometry.dispose(); const k = this.mist.material as THREE.PointsMaterial; k.map?.dispose(); k.dispose(); }
}
const FOG = 420;
/** Metres from the middle of a bottle to its mouth. */
const NECK = 0.246;
