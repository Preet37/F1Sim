import * as THREE from 'three';
import { nationOf } from '../career/Identity';

/**
 * Three flags, going up behind the steps while the anthem plays.
 *
 * A flag that is nothing but stripes or a cross is drawn as it is. One with arms,
 * stars or a leaf on it is not attempted: that is a banner in the country's two
 * colours with its three letters, as on the timing screens.
 */

type Paint = readonly [way: 'across' | 'down' | 'cross' | 'disc', colours: readonly string[], shares?: readonly number[]];
const PLAIN: Record<string, Paint> = {
  AUT: ['across', ['#ed2939', '#ffffff', '#ed2939']], BEL: ['down', ['#000000', '#fdda24', '#ef3340']], COL: ['across', ['#fcd116', '#003893', '#ce1126'], [2, 1, 1]],
  BUL: ['across', ['#ffffff', '#00966e', '#d62612']], EST: ['across', ['#0072ce', '#000000', '#ffffff']], FRA: ['down', ['#0055a4', '#ffffff', '#ef4135']],
  GER: ['across', ['#000000', '#dd0000', '#ffce00']], INA: ['across', ['#ce1126', '#ffffff']], IRL: ['down', ['#169b62', '#ffffff', '#ff883e']], ITA: ['down', ['#008c45', '#f4f5f0', '#cd212a']],
  MON: ['across', ['#ce1126', '#ffffff']], NED: ['across', ['#ae1c28', '#ffffff', '#21468b']], NGA: ['down', ['#008751', '#ffffff', '#008751']], POL: ['across', ['#ffffff', '#dc143c']],
  THA: ['across', ['#a51931', '#f4f5f8', '#2d2a4a', '#f4f5f8', '#a51931'], [1, 1, 2, 1, 1]], JPN: ['disc', ['#ffffff', '#bc002d']],
  DEN: ['cross', ['#c8102e', '#ffffff']], FIN: ['cross', ['#ffffff', '#003580']], SWE: ['cross', ['#006aa7', '#fecc00']], NOR: ['cross', ['#ba0c2f', '#ffffff', '#00205b']],
};
/** Countries that are on a grid and not in the list a player picks from. */
const ALSO: Record<string, string> = { norway: 'NOR', nigeria: 'NGA', bulgaria: 'BUL' };

function draw(nationality: string): THREE.CanvasTexture {
  const c = document.createElement('canvas'), W = c.width = 480, H = c.height = 320, g = c.getContext('2d')!, nation = nationOf(nationality), code = ALSO[nationality.trim().toLowerCase()] ?? nation.code, flag = PLAIN[code];
  if (flag) {
    const [way, colours, shares = colours.map(() => 1)] = flag, sum = shares.reduce((a, b) => a + b, 0);
    if (way === 'across' || way === 'down') {
      let at = 0;
      colours.forEach((k, i) => { const part = shares[i] / sum; g.fillStyle = k; if (way === 'across') g.fillRect(0, at * H, W, part * H + 1); else g.fillRect(at * W, 0, part * W + 1, H); at += part; });
    } else {
      g.fillStyle = colours[0]; g.fillRect(0, 0, W, H); g.fillStyle = colours[1];
      if (way === 'disc') { g.beginPath(); g.arc(W / 2, H / 2, H * 0.3, 0, Math.PI * 2); g.fill(); }
      else for (const [k, wide] of [[colours[1], 0.24], [colours[2], 0.12]] as const) { if (!k) continue; g.fillStyle = k; g.fillRect(0, H * (0.5 - wide / 2), W, H * wide); g.fillRect(W * 0.36 - H * wide / 2, 0, H * wide, H); }
    }
  } else {
    const hex = (n: number): string => '#' + n.toString(16).padStart(6, '0'), [a, b] = nation.colours;
    g.fillStyle = hex(a); g.fillRect(0, 0, W, H); g.fillStyle = hex(b); g.fillRect(0, H * 0.74, W, H * 0.26);
    const light = (((a >> 16) & 255) * 0.3 + ((a >> 8) & 255) * 0.59 + (a & 255) * 0.11) > 150;
    g.fillStyle = light ? '#14181f' : '#ffffff'; g.font = "700 150px 'Titillium Web', sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(code, W / 2, H * 0.39);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

const WIDE = 1.02, TALL = 0.68, LOW = 1.95, TOP = 3.30;
/** The winner's hangs a little higher than the other two. */
const LESS = [0, 0.10, 0.17];

export class Flags {
  readonly object = new THREE.Group();
  private readonly cloths: { mesh: THREE.Mesh; flat: Float32Array }[] = [];
  private t = 0; private up = 0; private raising = false;

  constructor(nationalities: readonly string[], xs: readonly number[]) {
    const steel = new THREE.MeshStandardMaterial({ color: 0xb9c0c8, metalness: 0.9, roughness: 0.35 });
    nationalities.forEach((n, i) => {
      const map = draw(n), mesh = new THREE.Mesh(new THREE.PlaneGeometry(WIDE, TALL, 20, 6), new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.8 }));
      mesh.position.set(xs[i], LOW, -1.72); mesh.castShadow = true;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, WIDE + 0.12, 10).rotateZ(Math.PI / 2), steel); pole.position.y = TALL / 2; mesh.add(pole);
      for (const s of [-1, 1]) { const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 3, 6), steel); rope.position.set(xs[i] + s * WIDE * 0.5, 2.4, -1.74); this.object.add(rope); }
      this.cloths.push({ mesh, flat: (mesh.geometry.getAttribute('position').array as Float32Array).slice() }); this.object.add(mesh);
    });
    this.object.visible = false;
  }
  raise(): void { this.object.visible = true; this.raising = true; this.up = 0; }
  update(dt: number): void {
    if (!this.object.visible) return;
    this.t += dt; if (this.raising) this.up = Math.min(1, this.up + dt / 6.5);
    const k = this.up * this.up * (3 - 2 * this.up);
    this.cloths.forEach(({ mesh, flat }, i) => {
      mesh.position.y = LOW + (TOP - LESS[i] - LOW) * k;
      const p = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
      // It hangs from a pole along the top, so the bottom of it is what moves.
      for (let j = 0; j < p.count; j++) { const x = flat[j * 3], y = flat[j * 3 + 1], low = (TALL / 2 - y) / TALL; p.setZ(j, 0.045 * low * Math.sin(this.t * 1.9 + x * 5.2 + i * 1.7) + 0.02 * low * Math.sin(this.t * 3.3 - x * 9 + i)); }
      p.needsUpdate = true; mesh.geometry.computeVertexNormals();
    });
  }
  dispose(): void { this.object.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); const m = o.material as THREE.MeshStandardMaterial; m.map?.dispose(); m.dispose(); } }); }
}
