import * as THREE from 'three';

/**
 * Builds one landmark out of simple solids, in two meshes at most: what is lit,
 * and what gives light.
 */
export class Model {
  private readonly solid = { pos: [] as number[], nor: [] as number[], col: [] as number[] };
  private readonly light = { pos: [] as number[], nor: [] as number[], col: [] as number[] };
  private into = this.solid;
  private frame = new THREE.Matrix4();

  constructor(readonly seg: number) {}

  /** Everything built inside `make` gives off light, this much brighter than its colour. */
  glowing(make: () => void): this {
    this.into = this.light;
    make();
    this.into = this.solid;
    return this;
  }

  /** Everything built inside `make` is placed here and turned this far. */
  at(x: number, y: number, z: number, yaw: number, make: () => void): this {
    const was = this.frame;
    this.frame = was.clone().multiply(new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z));
    make();
    this.frame = was;
    return this;
  }

  add(geo: THREE.BufferGeometry, colour: number, m?: THREE.Matrix4, strength = 1, keep = false): this {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const full = m ? this.frame.clone().multiply(m) : this.frame;
    const p = g.getAttribute('position'), n = g.getAttribute('normal');
    const turn = new THREE.Matrix3().getNormalMatrix(full);
    const v = new THREE.Vector3(), c = new THREE.Color(colour).multiplyScalar(strength);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(full); this.into.pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i).applyMatrix3(turn).normalize(); this.into.nor.push(v.x, v.y, v.z);
      this.into.col.push(c.r, c.g, c.b);
    }
    if (g !== geo) g.dispose();
    if (!keep) geo.dispose();
    return this;
  }

  /** A box standing on `y`. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, colour: number, yaw = 0, strength = 1): this {
    return this.add(new THREE.BoxGeometry(w, h, d), colour,
      new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y + h / 2, z), strength);
  }

  /** A drum, cone or flare standing on `y`. */
  drum(x: number, y: number, z: number, foot: number, top: number, h: number, colour: number, seg = this.seg, strength = 1): this {
    return this.add(new THREE.CylinderGeometry(top, foot, h, seg, 1), colour, new THREE.Matrix4().makeTranslation(x, y + h / 2, z), strength);
  }

  ball(x: number, y: number, z: number, r: number, colour: number, squash = 1, strength = 1): this {
    return this.add(new THREE.SphereGeometry(r, this.seg, Math.max(4, this.seg >> 1)), colour,
      new THREE.Matrix4().makeScale(1, squash, 1).setPosition(x, y, z), strength);
  }

  /** A straight bar from one point to another. */
  bar(a: readonly number[], b: readonly number[], thick: number, colour: number, seg = 4, strength = 1): this {
    const from = new THREE.Vector3(a[0], a[1], a[2]), to = new THREE.Vector3(b[0], b[1], b[2]);
    const along = to.clone().sub(from), len = along.length();
    if (len < 1e-4) return this;
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.divideScalar(len));
    return this.add(new THREE.CylinderGeometry(thick / 2, thick / 2, len, seg, 1, true), colour,
      new THREE.Matrix4().compose(from.add(to).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)), strength);
  }

  /** A four-cornered sheet seen from both sides. */
  sheet(a: readonly number[], b: readonly number[], c: readonly number[], d: readonly number[], colour: number, strength = 1): this {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([a, b, c, a, c, d, a, c, b, a, d, c].flatMap((p) => [...p]), 3));
    g.computeVertexNormals();
    return this.add(g, colour, undefined, strength);
  }

  /** A house or hall with a ridged roof. The ridge runs along z. */
  hall(x: number, y: number, z: number, w: number, h: number, d: number, roof: number, wall: number, tiles: number, yaw = 0, eaves = 0.5): this {
    return this.at(x, y, z, yaw, () => {
      this.box(0, 0, 0, w, h, d, wall);
      const e = w / 2 + eaves, l = d / 2 + eaves, drop = (roof * eaves) / (w / 2);
      this.sheet([-e, h - drop, -l], [-e, h - drop, l], [0, h + roof, l], [0, h + roof, -l], tiles);
      this.sheet([e, h - drop, l], [e, h - drop, -l], [0, h + roof, -l], [0, h + roof, l], tiles);
      for (const s of [-1, 1]) this.sheet([-w / 2, h, (s * d) / 2], [w / 2, h, (s * d) / 2], [0, h + roof, (s * d) / 2], [0, h + roof, (s * d) / 2], wall);
    });
  }

  private geometryOf(part: { pos: number[]; nor: number[]; col: number[] }): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(part.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(part.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(part.col, 3));
    g.computeBoundingSphere();
    return g;
  }

  /** What is lit, on its own, for something that is drawn many times over. */
  solidGeometry(): THREE.BufferGeometry {
    return this.geometryOf(this.solid);
  }

  /** The finished meshes. */
  build(name: string, lit: THREE.Material, glow: THREE.Material): THREE.Mesh[] {
    const out: THREE.Mesh[] = [];
    for (const [part, mat] of [[this.solid, lit], [this.light, glow]] as const) {
      if (part.pos.length === 0) continue;
      const mesh = new THREE.Mesh(this.geometryOf(part), mat);
      mesh.name = name;
      out.push(mesh);
    }
    return out;
  }
}
