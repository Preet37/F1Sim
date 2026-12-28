/**
 * The safety car, drawn.
 *
 * Shaped after the car that does the job today: a low red and black two-seat
 * coupé with a long bonnet, the cabin set well back, a grille of upright bars and
 * a race wing. It carries no real maker's badge and no real sponsor's name; the
 * lettering is the game's own brands. `tools/car/safety.py` builds the shape and
 * the paint.
 *
 * There is no bar on its roof. The signal lamps are at the top of the windscreen,
 * in the wing and beside the rear plate, as they are on the real one:
 *
 *   AMBER, flashing, while it is leading the field (2026 Section B Art. B5.13.1,
 *   2025 Sporting Regs Art. 55.6). Their going out is itself a signal: it comes
 *   in at the end of this lap (B5.13.6, Art. 55.15).
 *   GREEN to wave particular cars past (B5.13.2c-i, B5.13.4a and c, Art. 55.8a,
 *   55.9 and 55.14).
 *
 * Eleven draw calls: paint, fittings, the lamps, and wheels that turn.
 */

import * as THREE from 'three';

export interface SafetyCarVisual {
  root: THREE.Group;
  /** Rotate each about its own X to turn the wheels. */
  wheelSpin: THREE.Object3D[];
  /** The two front wheels. Rotate about Y to steer them. */
  wheelSteer: THREE.Object3D[];
  /**
   * What the lamps are doing. Call once a frame with the time step.
   *
   * `orange` is the flashing pair, `green` the pass signal. Both off is a state
   * of its own and not a missing input: it is the instruction that the safety
   * car is in this lap.
   */
  setLights(dt: number, orange: boolean, green: boolean): void;
  dispose(): void;
}

type Run = [at: number, length: number];
interface Group {
  part: 'car' | 'wheel-front' | 'wheel-rear';
  /** The amber lamps are in two halves, `amber` and `orange`, that flash in turn. */
  kind: 'skin' | 'flat' | 'amber' | 'orange' | 'green' | 'head' | 'tail';
  lo: number[]; span: number[];
  position: Run; normal: Run; uv: Run; look: Run; index: Run;
}
interface Shape { axle: number; r: number; half: number; groups: Group[]; blob: ArrayBuffer }

const LAMP = { amber: 0xff6c08, green: 0x24e06a, head: 0xe8f0ff, tail: 0xff1a12 } as const;
/** Glass over a lamp that is not lit. */
const UNLIT = { amber: 0x4a3a22, green: 0x26382c } as const;
/** Past the point where the bloom finds it, so a lit lamp glows. */
const GLOW = { amber: 5, green: 4.5, head: 2.2, tail: 1.5 } as const;

async function read(): Promise<Shape> {
  const url = new URL('./car/safety.bin', import.meta.url);
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url);
      if (!res.ok || !res.body) throw new Error(`safety.bin: ${res.status}`);
      let raw = await res.arrayBuffer();
      // Some servers unpack a gzipped file on the way; most hand it over as it is.
      const b = new Uint8Array(raw, 0, 2);
      if (b[0] === 0x1f && b[1] === 0x8b) {
        raw = await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      }
      const n = new DataView(raw).getUint32(0, true);
      const head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n))) as Omit<Shape, 'blob'>;
      return { ...head, blob: raw.slice(4 + n) };
    } catch (err) {
      if (attempt === 3) throw err;
      await new Promise((r) => setTimeout(r, 400 * 2 ** attempt));
    }
  }
}

let shape: Shape | null = null;
/** Fetched with the game, so that it is here long before anybody can crash. */
const fetched = typeof document === 'undefined' ? null
  : read().then((s) => { shape = s; }, (err) => { console.warn('The safety car could not be loaded', err); });

function geometry(s: Shape, g: Group): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const n = g.position[1] / 4;
  const p = new Uint16Array(s.blob, ...g.position);
  const position = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) position[i * 3 + k] = g.lo[k] + (p[i * 4 + k] / 65535) * g.span[k];
  }
  geo.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geo.setIndex(new THREE.BufferAttribute(new Uint16Array(s.blob, ...g.index), 1));
  if (g.kind === 'skin' || g.kind === 'flat') {
    geo.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(s.blob, ...g.normal), 4, true));
  }
  if (g.kind === 'skin') geo.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(s.blob, ...g.uv), 2, true));
  if (g.kind === 'flat') geo.setAttribute('look', new THREE.BufferAttribute(new Uint8Array(s.blob, ...g.look), 4, true));
  return geo;
}

/** The painted shell. The picture's alpha is how smooth the surface is. */
function skinMaterial(): THREE.MeshStandardMaterial {
  const map = new THREE.TextureLoader().load(new URL('./car/safety.webp', import.meta.url).href);
  map.colorSpace = THREE.SRGBColorSpace;
  map.flipY = false;
  map.anisotropy = 8;
  const m = new THREE.MeshStandardMaterial({ map, roughness: 1, metalness: 0.02 });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>',
      'float roughnessFactor = max(1.0 - sampledDiffuseColor.a, 0.045);');
  };
  m.customProgramCacheKey = () => 'safety-skin';
  return m;
}

/** Everything else: colour, roughness and metal carried by the vertices. */
function flatMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 look;\nvarying vec3 vTint;\nvarying vec2 vRm;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTint = look.rgb * look.rgb;\n'
        + 'float rm = floor(look.a * 255.0 + 0.5);\nvRm = vec2(floor(rm / 16.0), mod(rm, 16.0)) / 15.0;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTint;\nvarying vec2 vRm;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = vTint;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = max(vRm.x, 0.05);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRm.y;');
  };
  m.customProgramCacheKey = () => 'safety-flat';
  return m;
}

export function buildSafetyCar(): SafetyCarVisual {
  const root = new THREE.Group();
  const wheelSpin: THREE.Object3D[] = [];
  const wheelSteer: THREE.Object3D[] = [];
  const lamp = (c: number): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ toneMapped: false, color: c });
  const amber = lamp(UNLIT.amber);
  const orange = lamp(UNLIT.amber);
  const green = lamp(UNLIT.green);
  const lit = (k: keyof typeof LAMP): THREE.Color => new THREE.Color(LAMP[k]).multiplyScalar(GLOW[k]);
  const on = { amber: lit('amber'), green: lit('green') };
  const off = { amber: new THREE.Color(UNLIT.amber), green: new THREE.Color(UNLIT.green) };
  let gone = false;

  const wheels: { spin: THREE.Group; front: boolean; steer: THREE.Group; side: number }[] = [];
  for (const front of [true, false]) {
    for (const side of [1, -1]) {
      const steer = new THREE.Group();
      const spin = new THREE.Group();
      steer.add(spin);
      root.add(steer);
      if (front) wheelSteer.push(steer);
      wheelSpin.push(spin);
      wheels.push({ spin, front, steer, side });
    }
  }

  const assemble = (s: Shape): void => {
    if (gone) return;
    const flat = flatMaterial();
    const materials = { skin: skinMaterial(), flat, amber, orange, green, head: lamp(0), tail: lamp(0) };
    materials.head.color.copy(lit('head'));
    materials.tail.color.copy(lit('tail'));
    for (const w of wheels) w.steer.position.set(w.side * s.half, s.r, w.front ? s.axle : -s.axle);
    for (const g of s.groups) {
      const geo = geometry(s, g);
      if (g.part === 'car') {
        root.add(new THREE.Mesh(geo, materials[g.kind]));
        continue;
      }
      // Built with its face to -x, the car's right, and turned round for the left.
      for (const w of wheels) {
        if (w.front !== (g.part === 'wheel-front')) continue;
        const mesh = new THREE.Mesh(geo, flat);
        if (w.side > 0) mesh.rotation.y = Math.PI;
        w.spin.add(mesh);
      }
    }
    root.traverse((o) => {
      if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = !(o.material instanceof THREE.MeshBasicMaterial);
    });
  };
  if (shape) assemble(shape);
  else void fetched?.then(() => { if (shape) assemble(shape); });

  /** One side gives a double flash, then the other: a beacon, and never quite dark. */
  const FLASH_HZ = 1.4;
  const flash = (t: number): boolean => t < 0.2 || (t > 0.27 && t < 0.47);
  let phase = 0;

  return {
    root,
    wheelSpin,
    wheelSteer,
    setLights(dt, leading, pass): void {
      phase = (phase + dt * FLASH_HZ) % 1;
      amber.color.copy(leading && flash(phase) ? on.amber : off.amber);
      orange.color.copy(leading && flash((phase + 0.5) % 1) ? on.amber : off.amber);
      green.color.copy(pass ? on.green : off.green);
    },
    dispose(): void {
      gone = true;
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mat = m.material as THREE.MeshStandardMaterial | undefined;
        mat?.map?.dispose();
        mat?.dispose();
      });
    },
  };
}
