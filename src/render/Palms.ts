import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * A date palm, one metre tall, to be scaled by its height.
 *
 * The fronds are bent cards that arch out and hang, so the crown is a dome from
 * every side. The trunk takes a solid scrap of the frond picture and gets its
 * brown from the vertices.
 */
export function makePalmGeometry(quality: 'low' | 'high'): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const paint = (g: THREE.BufferGeometry, shade: (y: number, u: number) => [number, number, number]): void => {
    const p = g.getAttribute('position'), uv = g.getAttribute('uv');
    const c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) c.set(shade(p.getY(i), uv.getX(i)), i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  };

  const trunk = new THREE.CylinderGeometry(0.017, 0.028, 0.86, quality === 'low' ? 5 : 7, 3, true);
  trunk.translate(0, 0.43, 0);
  const tuv = trunk.getAttribute('uv');
  for (let i = 0; i < tuv.count; i++) tuv.setXY(i, 0.03, 0.5);
  paint(trunk, (y) => [1.05 + y * 0.2, 0.62 + y * 0.12, 0.55]);
  parts.push(trunk.toNonIndexed());
  trunk.dispose();

  const fronds = quality === 'low' ? 11 : 17;
  for (let i = 0; i < fronds; i++) {
    const card = new THREE.PlaneGeometry(1, 1, quality === 'low' ? 3 : 4, 2);
    const p = card.getAttribute('position');
    const lift = 0.95 - (i % 3) * 0.62, reach = 0.25 + (i % 2) * 0.03;
    for (let k = 0; k < p.count; k++) {
      const u = p.getX(k) + 0.5, v = p.getY(k);
      // Out along an arc, the two halves of the frond folded down off its rib.
      const angle = lift - u * 1.9;
      const out = Math.sin(Math.min(1.5, u * 1.25)) * reach * 1.05;
      const y = (Math.sin(lift) * u - u * u * (0.95 + (1 - Math.sin(angle)) * 0.12)) * reach * 0.95;
      p.setXYZ(k, out, 0.86 + y - Math.abs(v) * 0.075, v * 0.16);
    }
    card.rotateY(i * 2.39996);
    paint(card, (y, u) => { const s = 0.62 + (y - 0.7) * 1.5 + u * 0.1; return [s, s, s * 0.9]; });
    parts.push(card.toNonIndexed());
    card.dispose();
  }
  const merged = mergeGeometries(parts, false)!;
  for (const g of parts) g.dispose();
  merged.computeVertexNormals();
  // Lit as a crown rather than as cards.
  const pos = merged.getAttribute('position'), nor = merged.getAttribute('normal');
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) < 0.6 && Math.hypot(pos.getX(i), pos.getZ(i)) < 0.03) continue;
    n.set(pos.getX(i) * 3, 0.55 + (pos.getY(i) - 0.8) * 2, pos.getZ(i) * 3).normalize();
    nor.setXYZ(i, n.x, n.y, n.z);
  }
  return merged;
}

/** One frond, its rib along the middle of the picture from left to right. */
export function drawFrond(): HTMLCanvasElement {
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const g = canvas.getContext('2d')!;
  let seed = 9;
  const rnd = (): number => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  g.lineCap = 'round';
  for (let i = 0; i < 62; i++) {
    const u = i / 61, x = 10 + u * (S - 30);
    const len = Math.sin(Math.min(1, 0.16 + u * 0.95) * Math.PI) * S * 0.46 * (0.85 + rnd() * 0.25) + 6;
    g.strokeStyle = ['#4c7431', '#5f8d3d', '#79a54e'][Math.floor(rnd() * 3)];
    g.lineWidth = 4.2;
    for (const side of [-1, 1]) {
      g.beginPath(); g.moveTo(x, S / 2); g.lineTo(Math.min(S - 3, x + len * 0.42), S / 2 + side * len); g.stroke();
    }
  }
  g.strokeStyle = '#8b9a55'; g.lineWidth = 9;
  g.beginPath(); g.moveTo(0, S / 2); g.lineTo(S - 14, S / 2); g.stroke();
  // A solid corner of bark for the trunk.
  g.fillStyle = '#8a8a7c'; g.fillRect(0, S / 2 - 12, 14, 24);
  return canvas;
}
