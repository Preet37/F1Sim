import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Body } from './body';
import { loadFigure, type Figure } from './figure';
import type { Hold } from './grasp';
import type { TeamLook } from './team';

// The simulator belongs to an outside firm. Nell keeps her own colours wherever you race.
export const NIGHT_SHIFT: TeamLook = { colour: 0x075052, accent: 0xffb743, name: 'N. DUFFY', mark: 'chevron' };
export const NELL_BASE = 'designer';

// Keep her thumb high on the bezel so she can show the whole name.
export const PHOTO_GRIP: Hold = {
  at: [-0.020, 0, 0.0041], fingers: [0.90, 0.35, 0], palm: [0, 0, -1],
  along: 1, thumbAt: [-0.032, 0.045, -0.006],
};

/** Start with a separate copy of the fleece and ponytail rig. Keep the eyelids
 * seated on the eyes, and move the teeth and lips together with the jaw. */
export async function nell(): Promise<Figure> {
  const f = await loadFigure(NELL_BASE);
  f.header.hair = { tone: [0.093, 0.019, 0.007], light: [0.33, 0.077, 0.022], gloss: 1.05 };
  const bell = (d: number, width: number) => Math.exp(-((d / width) ** 2));
  for (const part of ['head', 'mouth', 'fur']) {
    const p = f.parts.get(part)!.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), h = y - f.lips;
      if (z < 0.045 || h > 0.05) continue;
      const front = THREE.MathUtils.smoothstep(z, 0.045, 0.11);
      const jaw = front * bell(h + 0.014, 0.034);
      const chin = front * bell(h + 0.038, 0.019);
      const nose = bell(x, 0.014) * bell(h - 0.032, 0.013) * THREE.MathUtils.smoothstep(z, 0.13, 0.156);
      const cheek = front * bell(Math.abs(x) - 0.048, 0.019) * bell(h - 0.023, 0.017);
      p.setXYZ(i, x * (1 - 0.15 * jaw + 0.08 * cheek + 0.16 * nose), y - 0.006 * chin - 0.004 * nose,
        z + 0.003 * chin + 0.004 * cheek + 0.004 * nose);
    }
  }
  return f;
}

/** Deep green acetate, a brass bridge and hinges, and a pair of small hoops.
 * All dimensions below are millimetres in the standing figure's coordinates.
 * One rigid mesh follows the head, including on the walk in. */
function frames(): THREE.BufferGeometry {
  const pieces: THREE.BufferGeometry[] = [];
  const green = 0x053936, gold = 0xffb74b;
  function piece(g: THREE.BufferGeometry, colour: number): void {
    const c = new THREE.Color(colour), rgb = new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3);
    for (let i = 0; i < rgb.count; ++i) rgb.setXYZ(i, c.r, c.g, c.b);
    g.setAttribute('color', rgb);
    pieces.push(g);
  }
  function wire(path: number[][], radius: number, colour: number, segments: number): void {
    const curve = new THREE.CatmullRomCurve3(path.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    piece(new THREE.TubeGeometry(curve, segments, radius, 6), colour);
  }
  wire([[-11, 1504, 154], [0, 1510, 157], [11, 1504, 154]], 1.6, gold, 10);
  for (const s of [-1, 1]) {
    piece(new THREE.TorusGeometry(24.5, 2.1, 6, 36).scale(1, 0.88, 1).rotateY(s * 0.18).translate(33 * s, 1501, 151), green);
    piece(new THREE.BoxGeometry(9, 5, 5).translate(59 * s, 1508, 146), gold);
    wire([[61 * s, 1508, 147], [69 * s, 1507, 120], [74 * s, 1509, 62], [73 * s, 1497, 38]], 2, green, 12);
    piece(new THREE.TorusGeometry(6.7, 1.3, 5, 16).rotateY(s * 1.12).translate(70 * s, 1451, 55), gold);
  }
  return mergeGeometries(pieces)!.scale(0.001, 0.001, 0.001);
}

let glasses: THREE.BufferGeometry | undefined;
export function fitFrames(body: Body): () => void {
  const mesh = new THREE.Mesh(glasses ??= frames(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.25 }));
  mesh.name = 'frames';
  mesh.position.copy(body.standing('head')).negate();
  body.bones.find((b) => b.name === 'head')!.add(mesh);
  return () => { mesh.geometry.dispose(); mesh.material.dispose(); };
}
