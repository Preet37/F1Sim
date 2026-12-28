import * as THREE from 'three';
import { bare, inkOf, measure, rect, shade, type Colours, type Pen, type Pt } from './Kit';
import { PLOTS, type BuildingId } from './Buildings';
import { PartsBin, chamferBox, chamferCylinder, rand, trussGeometry } from '../ChamferKit';
import type { Plant, TreeKind } from '../Trees';

/**
 * The ground the factory stands on, and everything on it that is not a building.
 *
 * The site is only as large as the team: its fence, its roads and its car park
 * are laid out round whatever stands there, so a small team has a small place
 * with fields round it and a large one fills the picture.
 */

export interface FactoryModel {
  name: string;
  colours: Colours;
  /** 1 to 5. A building left out is not there; at 0 its plot is marked out and empty. */
  levels: Partial<Record<BuildingId, number>>;
  /** Everybody who works there, for the cars outside. */
  staff: number;
  /** What is being built, and how far along it is, 0 to 1. */
  works: readonly { id: BuildingId; done: number }[];
}

export interface Place { id: BuildingId; level: number; x: number; z: number; box: THREE.Box3 }
export interface Bounds { x0: number; x1: number; z0: number; z1: number }

/** The same row of throws every time, so a place never changes behind the owner's back. */
function dicer(seed: number): () => number { let i = seed * 131; return () => rand(i++); }

const sizes = new Map<string, THREE.Box3>();
/** Where a building reaches to at a level, from its own middle. */
export function reach(id: BuildingId, level: number): THREE.Box3 {
  const key = id + level;
  let b = sizes.get(key);
  if (!b) {
    const plot = PLOTS.find((p) => p.id === id)!;
    b = measure((pen) => plot.raise(pen, Math.max(1, level), { team: 0, accent: 0, trim: 0 }, 'A'));
    sizes.set(key, b);
  }
  return b;
}

export function layOut(m: FactoryModel): Place[] {
  const out: Place[] = [];
  for (const plot of PLOTS) {
    const level = m.levels[plot.id];
    if (level === undefined) continue;
    const r = reach(plot.id, level), [edge, at] = plot.x;
    const x = edge === 'left' ? at - r.min.x : edge === 'right' ? at - r.max.x : at - (r.min.x + r.max.x) / 2, z = plot.front - r.max.z;
    const box = r.clone().translate(new THREE.Vector3(x, 0, z));
    if (level === 0) box.max.y = 1;
    out.push({ id: plot.id, level, x, z, box });
  }
  return out;
}

export const FRONT_ROAD = 32, BACK_ROAD = -17.5, GATE_X = 6, FRONT_Z = 60;

export function boundsOf(places: readonly Place[]): Bounds {
  const b = new THREE.Box3();
  for (const p of places) b.union(p.box);
  return { x0: b.min.x - 13, x1: b.max.x + 13, z0: b.min.z - 12, z1: FRONT_Z };
}

// ---------------------------------------------------------------------------
// The painted ground
// ---------------------------------------------------------------------------

const LAWN = '#566a35', MOWN = '#5e733a', ROAD = '#5b5d60', YARD = '#74757a', PAVING = '#b4b0a5', KERB = '#cfccc3', LINE = '#e8e8e4';

/** Where cars can be left: middle of each bay, and which way it faces. */
export interface Bay { x: number; z: number; turn: number }

export function bays(b: Bounds, staff: number): { spots: Bay[]; lots: Bounds[] } {
  const want = Math.round(staff * 0.19), spots: Bay[] = [], lots: Bounds[] = [];
  for (const [from, to] of [[GATE_X + 9, b.x1 - 9], [GATE_X - 9, b.x0 + 14]] as const) {
    if (spots.length >= want) break;
    const dir = Math.sign(to - from), n = Math.min(Math.floor(Math.abs(to - from) / 2.7), Math.ceil((want - spots.length) / 2) + 1);
    for (let i = 0; i < n; i++) for (const [z, turn] of [[40, 0], [51.4, Math.PI]] as const) spots.push({ x: from + dir * (i + 0.5) * 2.7, z, turn });
    lots.push({ x0: Math.min(from, from + dir * n * 2.7), x1: Math.max(from, from + dir * n * 2.7), z0: 37.4, z1: 54 });
  }
  return { spots, lots };
}

/** Paints the site from above. One unit of the context is a metre. */
export function paintSite(ctx: CanvasRenderingContext2D, m: FactoryModel, places: readonly Place[], b: Bounds, lots: readonly Bounds[], spots: readonly Bay[]): void {
  const w = b.x1 - b.x0, h = b.z1 - b.z0;
  ctx.fillStyle = LAWN; ctx.fillRect(b.x0 - 20, b.z0 - 20, w + 40, h + 60);
  // Mown in stripes.
  ctx.fillStyle = MOWN;
  for (let x = b.x0 - 20; x < b.x1 + 20; x += 7) ctx.fillRect(x, b.z0 - 20, 3.5, h + 60);

  const line = (pts: readonly Pt[], wide: number, colour: string, dash: number[] = []): void => {
    ctx.strokeStyle = colour; ctx.lineWidth = wide; ctx.lineJoin = 'round'; ctx.lineCap = 'butt'; ctx.setLineDash(dash);
    ctx.beginPath(); pts.forEach(([x, z], i) => (i ? ctx.lineTo(x, z) : ctx.moveTo(x, z))); ctx.stroke(); ctx.setLineDash([]);
  };
  const pad = (x0: number, z0: number, x1: number, z1: number, r: number, colour: string): void => {
    ctx.fillStyle = colour; ctx.beginPath(); ctx.roundRect(x0, z0, x1 - x0, z1 - z0, Math.min(r, (x1 - x0) / 2, (z1 - z0) / 2)); ctx.fill();
  };
  // Every road twice: a pale kerb, then the tarmac over all of the kerbs.
  const L = b.x0 + 6, R = b.x1 - 6, B = b.z0 + 5;
  const rows = places.some((p) => p.id === 'aero');
  const roads: [Pt[], number][] = [
    [[[L, FRONT_ROAD], [R, FRONT_ROAD]], 7], [[[GATE_X, FRONT_ROAD], [GATE_X, b.z1 + 20]], 9],
    [[[L, FRONT_ROAD], [L, B], [R, B], [R, FRONT_ROAD]], 5.5], [[[31, FRONT_ROAD], [31, BACK_ROAD]], 6.5], [[[-52, FRONT_ROAD], [-52, BACK_ROAD]], 6],
  ];
  if (rows) roads.push([[[L, BACK_ROAD], [R, BACK_ROAD]], 6.5]);
  const yards: [number, number, number, number, string][] = lots.map((l) => [l.x0 - 0.6, l.z0, l.x1 + 0.6, l.z1, YARD]);
  for (const l of lots) yards.push([l.x0 < GATE_X && l.x1 < GATE_X ? l.x1 - 6 : GATE_X, 43, l.x0 > GATE_X ? l.x0 + 6 : GATE_X, 48.5, YARD]);
  for (const p of places) {
    if (p.level === 0) continue;
    const q = p.box;
    if (p.id === 'crew') yards.push([q.min.x - 2, q.min.z - 1, q.max.x + 2 + 4.3 * (Math.ceil(p.level / 2) + (p.level > 3 ? 1 : 0)), FRONT_ROAD, YARD]);
    else if (p.id === 'powertrain') yards.push([q.min.x - 1.5, q.min.z - 1.5, q.max.x + 1.5, BACK_ROAD, YARD]);
    else if (p.id === 'hq') yards.push([q.min.x - 2, q.min.z - 2, q.max.x + 2, q.max.z - 7, YARD], [q.min.x + 2, q.max.z - 9, q.max.x - 2, FRONT_ROAD, PAVING]);
    else if (p.id === 'chassis') yards.push([q.min.x - 1.5, q.min.z - 1.5, q.max.x + 1.5, FRONT_ROAD, PAVING]);
    else yards.push([q.min.x - 1.5, q.min.z - 1.5, q.max.x + 1.5, BACK_ROAD, YARD]);
  }
  for (const [pts, wide] of roads) line(pts, wide + 0.7, KERB);
  for (const [x0, z0, x1, z1] of yards) pad(x0 - 0.35, z0 - 0.35, x1 + 0.35, z1 + 0.35, 1.8, KERB);
  for (const [x0, z0, x1, z1, col] of yards) pad(x0, z0, x1, z1, 1.5, col);
  for (const [pts, wide] of roads) line(pts, wide, ROAD);
  // Paving in slabs.
  ctx.strokeStyle = 'rgba(70,66,58,0.28)'; ctx.lineWidth = 0.09;
  for (const [x0, z0, x1, z1, col] of yards) {
    if (col !== PAVING) continue;
    ctx.beginPath();
    for (let x = Math.ceil(x0 / 1.2) * 1.2; x < x1; x += 1.2) { ctx.moveTo(x, z0); ctx.lineTo(x, Math.min(z1, FRONT_ROAD - 3.6)); }
    for (let z = Math.ceil(z0 / 1.2) * 1.2; z < Math.min(z1, FRONT_ROAD - 3.6); z += 1.2) { ctx.moveTo(x0, z); ctx.lineTo(x1, z); }
    ctx.stroke();
  }
  // Lines on the roads, the bays and the crossing at the front door.
  line([[L + 6, FRONT_ROAD], [R - 6, FRONT_ROAD]], 0.16, LINE, [2.2, 3]);
  line([[GATE_X, FRONT_ROAD + 5], [GATE_X, b.z1 + 20]], 0.16, LINE, [2.2, 3]);
  if (rows) line([[L + 4, BACK_ROAD], [R - 4, BACK_ROAD]], 0.14, LINE, [2.2, 3]);
  ctx.fillStyle = LINE;
  for (let i = 0; i < 7; i++) ctx.fillRect(-16 + i * 1.1, FRONT_ROAD - 3.2, 0.6, 6.4);
  for (const s of spots) {
    for (const e of [-1.35, 1.35]) ctx.fillRect(s.x + e - 0.06, s.z - 2.5, 0.12, 5);
    if (s.z < 45) ctx.fillRect(s.x - 1.35, s.z - 2.55, 2.7, 0.12); else ctx.fillRect(s.x - 1.35, s.z + 2.45, 2.7, 0.12);
  }
  // The box the pit crew practises in, painted outside its doors.
  const crew = places.find((p) => p.id === 'crew');
  if (crew && crew.level > 0) {
    const n = 1 + Math.floor(crew.level / 2), mid = (crew.box.min.x + crew.box.max.x) / 2;
    for (let i = 0; i < n; i++) {
      const x = mid + (i - (n - 1) / 2) * 12.5, z = crew.box.max.z + 6;
      ctx.strokeStyle = LINE; ctx.lineWidth = 0.18; ctx.strokeRect(x - 5, z - 1.9, 10, 3.8);
      ctx.strokeStyle = '#' + new THREE.Color(m.colours.accent).getHexString(); ctx.lineWidth = 0.3;
      for (const e of [-1.9, 1.9]) { ctx.beginPath(); ctx.moveTo(x + e, z - 2.4); ctx.lineTo(x + e, z + 2.4); ctx.stroke(); }
    }
  }
  // An empty plot, pegged out.
  for (const p of places) {
    if (p.level !== 0) continue;
    const q = p.box;
    pad(q.min.x, q.min.z, q.max.x, q.max.z, 1, '#8d7a5a');
    ctx.strokeStyle = '#f0efe8'; ctx.lineWidth = 0.3; ctx.setLineDash([2, 1.4]); ctx.strokeRect(q.min.x + 1.2, q.min.z + 1.2, q.max.x - q.min.x - 2.4, q.max.z - q.min.z - 2.4); ctx.setLineDash([]);
  }
  // Tyres have been round the corners and over the lines for years.
  const dice = dicer(7);
  ctx.globalAlpha = 0.05; ctx.fillStyle = '#1c1c1e';
  for (let i = 0; i < 260; i++) {
    const along = dice() < 0.6, x = b.x0 + dice() * w, z = along ? FRONT_ROAD + (dice() - 0.5) * 6 : BACK_ROAD + (dice() - 0.5) * 5;
    ctx.beginPath(); ctx.ellipse(x, z, 2 + dice() * 9, 0.3 + dice() * 0.9, 0, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Nothing meets the ground without darkening it.
  ctx.save(); ctx.filter = 'blur(14px)'; ctx.fillStyle = 'rgba(20,22,20,0.5)';
  for (const p of places) if (p.level > 0) for (const q of [p.box]) ctx.fillRect(q.min.x + 1, q.min.z + 1, q.max.x - q.min.x - 2, q.max.z - q.min.z - 3);
  ctx.restore();
}

/** The country round it: fields, hedges and one road, painted over 900 metres. */
export function paintCountry(ctx: CanvasRenderingContext2D, seed: number): void {
  const dice = dicer(seed + 11), cols = ['#5c6b38', '#66743c', '#747a45', '#8d8453', '#546434', '#6b7443', '#968a58', '#5f6a38'];
  ctx.fillStyle = '#5e6b38'; ctx.fillRect(-450, -450, 900, 900);
  // Fields in crooked rows, no two the same length.
  let z = -470;
  while (z < 460) {
    const deep = 60 + dice() * 70, lean = (dice() - 0.5) * 30; let x = -480;
    while (x < 470) {
      const wide = 80 + dice() * 130, skew = (dice() - 0.5) * 26;
      ctx.fillStyle = cols[Math.floor(dice() * cols.length)];
      ctx.beginPath(); ctx.moveTo(x, z + lean * (x / 450)); ctx.lineTo(x + wide, z + lean * ((x + wide) / 450));
      ctx.lineTo(x + wide + skew, z + deep + lean); ctx.lineTo(x + skew, z + deep + lean); ctx.closePath(); ctx.fill();
      ctx.save(); ctx.clip(); ctx.globalAlpha = 0.1; ctx.strokeStyle = dice() < 0.5 ? '#3c431f' : '#d8cf94'; ctx.lineWidth = 1;
      const a = dice() * 3.1;
      for (let i = -40; i < 40; i++) {
        const cx = x + wide / 2, cz = z + deep / 2, o = i * 5;
        ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * -200 - Math.sin(a) * o, cz + Math.sin(a) * -200 + Math.cos(a) * o);
        ctx.lineTo(cx + Math.cos(a) * 200 - Math.sin(a) * o, cz + Math.sin(a) * 200 + Math.cos(a) * o); ctx.stroke();
      }
      ctx.restore();
      ctx.strokeStyle = 'rgba(62,78,38,0.45)'; ctx.lineWidth = 1.6; ctx.stroke();
      x += wide;
    }
    z += deep;
  }
  for (const [wide, col] of [[13, '#707a48'], [8.6, KERB], [7.8, ROAD]] as const) {
    ctx.strokeStyle = col; ctx.lineWidth = wide; ctx.beginPath(); ctx.moveTo(-460, LANE(-460)); for (let x = -450; x <= 460; x += 10) ctx.lineTo(x, LANE(x)); ctx.stroke();
  }
  ctx.strokeStyle = LINE; ctx.lineWidth = 0.4; ctx.setLineDash([4, 5]); ctx.beginPath(); ctx.moveTo(-460, LANE(-460)); for (let x = -450; x <= 460; x += 10) ctx.lineTo(x, LANE(x)); ctx.stroke(); ctx.setLineDash([]);
}

/** The road past the gate, metres to the front at a place along it. */
export const LANE = (x: number): number => FRONT_Z + 17 + 7 * Math.sin((x - GATE_X) / 105) ** 2 * Math.sign(x);

// ---------------------------------------------------------------------------
// What grows there
// ---------------------------------------------------------------------------

export const FACTORY_TREES: readonly TreeKind[] = ['ash', 'oak', 'bush'];

export function planting(places: readonly Place[], b: Bounds, lots: readonly Bounds[], seed: number): Plant[] {
  const dice = dicer(seed + 5), out: Plant[] = [];
  const put = (kind: TreeKind, x: number, z: number, tall: number, wide = 1): void => {
    out.push({ kind, x, y: 0, z, tall: tall * (0.86 + dice() * 0.3), wide: wide * (0.9 + dice() * 0.25), turn: dice() * 6.28, tint: new THREE.Color().setHSL(0.26 + dice() * 0.05, 0.25 + dice() * 0.2, 0.42 + dice() * 0.12) });
  };
  const free = (x: number, z: number, gap: number): boolean =>
    !places.some((p) => x > p.box.min.x - gap && x < p.box.max.x + gap + (p.id === 'crew' ? 14 : 0) && z > p.box.min.z - gap - (p.id === 'crew' ? 14 : 0) && z < (p.id === 'aero' || p.id === 'powertrain' ? BACK_ROAD : p.id === 'durability' ? BACK_ROAD : 40))
    && !lots.some((l) => x > l.x0 - 2 && x < l.x1 + 2 && z > l.z0 - 1.5 && z < l.z1 + 1.5);
  // Young trees in a row along the front, and at the edge of the car park.
  for (let x = b.x0 + 9; x < b.x1 - 6; x += 8.5) if (Math.abs(x - GATE_X) > 9) { put('ash', x, b.z1 - 3, 7.5); }
  for (const l of lots) for (let x = l.x0 + 3; x < l.x1; x += 10.8) put('ash', x, 36.6, 4.6);
  // A hedge just inside the fence.
  for (let x = b.x0 + 2; x < b.x1 - 1; x += 1.7) if (Math.abs(x - GATE_X) > 7) put('bush', x, b.z1 - 0.4, 1.5, 1.2);
  for (let z = b.z0 + 2; z < b.z1; z += 1.9) for (const x of [b.x0 + 1, b.x1 - 1]) put('bush', x, z, 1.5, 1.2);
  // Older ones where nobody has built yet.
  for (let i = 0; i < 90; i++) {
    const x = b.x0 + 10 + dice() * (b.x1 - b.x0 - 20), z = -7 + dice() * 33;
    if (free(x, z, 5) && Math.abs(x - 31) > 6 && Math.abs(x + 52) > 6 && Math.abs(z - BACK_ROAD) > 6 && z < 26 && !out.some((o) => Math.hypot(o.x - x, o.z - z) < 6)) put(dice() < 0.7 ? 'ash' : 'oak', x, z, 6 + dice() * 2.4);
  }
  // Woods and hedgerows outside.
  const wood = (cx: number, cz: number, rx: number, rz: number, n: number): void => {
    for (let i = 0; i < n; i++) {
      const a = dice() * 6.28, r = Math.sqrt(dice()), x = cx + Math.cos(a) * r * rx, z = cz + Math.sin(a) * r * rz;
      if (x > b.x0 - 5 && x < b.x1 + 5 && z > b.z0 - 5) continue;
      put(dice() < 0.55 ? 'oak' : 'ash', x, z, 10 + dice() * 6);
    }
  };
  const mid = (b.x0 + b.x1) / 2, half = (b.x1 - b.x0) / 2;
  wood(mid - half * 0.4, b.z0 - 24, half * 0.75, 15, 110); wood(mid + half * 0.75, b.z0 - 34, half * 0.6, 20, 90);
  wood(b.x0 - 34, -20, 20, 34, 60); wood(b.x1 + 38, 4, 22, 40, 70); wood(mid - 160, -170, 70, 26, 90); wood(mid + 120, -190, 90, 24, 100);
  for (const [x, z, dx, dz, n] of [[b.x0 - 20, 40, -9, 1, 16], [b.x1 + 16, 52, 9, 0.6, 18], [mid - 30, b.z0 - 70, -10, -2, 20], [mid + 40, b.z0 - 80, 11, -1.4, 22], [mid + 20, b.z0 - 60, 1, -10, 14]] as const) {
    for (let i = 0; i < n; i++) if (dice() < 0.8) put(dice() < 0.5 ? 'oak' : 'ash', x + dx * i + dice() * 3, z + dz * i + dice() * 3, 8 + dice() * 5);
  }
  for (let x = -230; x < 230; x += 13) if (Math.abs(x - GATE_X) > 16) put(dice() < 0.5 ? 'ash' : 'oak', x + dice() * 5, LANE(x) + 9 + dice() * 3, 8 + dice() * 4);
  return out;
}

// ---------------------------------------------------------------------------
// Things standing about
// ---------------------------------------------------------------------------

/** A car nobody would look at twice, 4.4 m long, nose toward +z. The paint is white and tinted for each. */
export function carShape(): { body: THREE.BufferGeometry; rest: THREE.BufferGeometry } {
  const loft = (profile: readonly Pt[], wide: number, round: number): THREE.BufferGeometry => {
    const s = new THREE.Shape(profile.map(([x, y]) => new THREE.Vector2(x, y)));
    const g = new THREE.ExtrudeGeometry(s, { depth: wide - 2 * round, bevelEnabled: true, bevelSize: round * 0.8, bevelThickness: round, bevelSegments: 2, steps: 1 });
    g.translate(0, 0, -wide / 2 + round); g.rotateY(-Math.PI / 2);
    return bare(g);
  };
  const body = new PartsBin(), rest = new PartsBin();
  body.addRaw(loft([[-2.1, 0.32], [2.08, 0.32], [2.1, 0.62], [1.1, 0.86], [-1.7, 0.9], [-2.12, 0.78]], 1.78, 0.14), 0xffffff);
  body.addRaw(loft([[-1.45, 1.34], [0.18, 1.36], [0.06, 1.43], [-1.3, 1.42]], 1.3, 0.05), 0xffffff);
  rest.addRaw(loft([[-1.86, 0.84], [1.02, 0.82], [0.22, 1.36], [-1.45, 1.36]], 1.52, 0.1), 0x11161a);
  for (const x of [-0.8, 0.8]) for (const z of [-1.32, 1.34]) rest.addAt(chamferCylinder(0.33, 0.24, 14, 0.04), 0x17181a, new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(x, 0.33, z));
  return { body: body.merge()!, rest: rest.merge()! };
}

export const CAR_PAINTS = [0xe9ebec, 0xe9ebec, 0x1b1d20, 0x1b1d20, 0x8d9297, 0x8d9297, 0x5f656b, 0x24406b, 0x7a1f22, 0x2f4a3c, 0xb9bcb8, 0x3a5f7d] as const;

/** A race transporter: a tractor and its trailer in the team's colours, nose toward +z. */
export function transporter(p: Pen, c: Colours, name: string): void {
  p.box('gloss', 2.55, 2.95, 13.2, c.team, 0, 1.05, -2, 0.12);
  p.box('gloss', 2.59, 0.34, 13.24, c.accent, 0, 1.45, -2, 0.04);
  p.box('solid', 2.3, 0.7, 12.6, 0x24272a, 0, 0.45, -2, 0.05);
  p.box('gloss', 2.5, 2.5, 2.3, c.team, 0, 0.75, 6.2, 0.2);
  p.box('glass', 2.3, 0.85, 0.12, 0x10161a, 0, 2.05, 7.32, 0.04);
  p.box('gloss', 2.3, 0.7, 1.9, shade(c.team, 0.8), 0, 3.2, 5.9, 0.18);
  p.box('solid', 2.1, 0.5, 5, 0x24272a, 0, 0.45, 5.4, 0.05);
  for (const z of [-6.6, -5.2, -3.8, 3.9, 6.5]) for (const x of [-1.05, 1.05]) p.round('solid', 0.52, 0.4, 0x17181a, x, 0.52, z, 'x', 16);
  p.sign(name, 1.31, 2.1, -2, 1.05, { turn: Math.PI / 2 });
  p.sign('', 0, 4.02, -2, 2.2, { mark: true, flat: true });
}

export function lampPost(p: Pen, arm: number): void {
  p.round('metal', 0.09, 6.4, 0x6d747a, 0, 0, 0, 'y', 8);
  p.box('metal', 0.12, 0.1, Math.abs(arm) + 0.3, 0x6d747a, 0, 6.35, arm / 2, 0.02);
  p.box('solid', 0.34, 0.1, 0.8, 0x7d858b, 0, 6.36, arm, 0.02);
  p.lamp(0.28, 0.05, 0.7, 0, 6.3, arm, 0xffdcae);
  p.pool(0, arm, 17);
}

function flag(p: Pen, x: number, z: number, colour: number, stripe: number, phase: number): void {
  p.round('gloss', 0.08, 10, 0xe6e8ea, x, 0, z, 'y', 10);
  for (const [y0, y1, col] of [[8, 9.8, colour], [7.4, 8, stripe]] as const) {
    const g = new THREE.PlaneGeometry(3.4, y1 - y0, 14, 1), at = g.getAttribute('position');
    for (let i = 0; i < at.count; i++) { const u = (at.getX(i) + 1.7) / 3.4; at.setZ(i, Math.sin(u * 6 + phase) * 0.28 * u); at.setY(i, at.getY(i) - u * u * 0.22); }
    g.computeVertexNormals();
    const back = g.clone(); back.index!.array.reverse(); back.computeVertexNormals();
    for (const side of [g, back]) p.put('solid', bare(side), col, new THREE.Matrix4().makeTranslation(x + 1.75, (y0 + y1) / 2, z));
  }
}

/** The gate: a hut, a barrier, the name on a wall, and flags. */
export function gate(p: Pen, m: FactoryModel, big: number): void {
  const c = m.colours;
  p.box('solid', 2.6, 2.7, 3.4, 0xeceeed, GATE_X, 0, FRONT_Z - 6, 0.06);
  p.box('glass', 2.66, 1, 3, 0x1c262c, GATE_X, 1.2, FRONT_Z - 6, 0.03);
  p.box('gloss', 5, 0.22, 4.8, c.team, GATE_X, 2.8, FRONT_Z - 6, 0.05);
  p.lamp(3.6, 0.05, 0.2, GATE_X, 2.74, FRONT_Z - 4);
  for (const s of [-1, 1]) {
    p.box('gloss', 0.3, 1.05, 0.3, 0xe0b32e, GATE_X + s * 1.75, 0, FRONT_Z - 3.4, 0.03);
    p.box('gloss', 3.4, 0.12, 0.1, 0xf2f2f0, GATE_X + s * 3.4, 0.95, FRONT_Z - 3.4, 0.02);
  }
  const long = m.name.length * 0.68, wide = long + 3.4, x = GATE_X - 8.5 - wide / 2, z = FRONT_Z + 3.5;
  p.box('solid', wide, 2.1, 0.7, 0xf0f1ef, x, 0, z, 0.06);
  p.box('gloss', wide + 0.04, 0.3, 0.74, c.team, x, 0, z, 0.03);
  p.sign(m.name, x + 1, 0.62, z + 0.37, 1.05, { ink: inkOf(c) });
  p.sign('', x - wide / 2 + 1.1, 0.5, z + 0.375, 1.3, { mark: true });
  p.pool(x, z + 2, 12);
  const flags = 1 + big;
  for (let i = 0; i < flags; i++) flag(p, GATE_X + 9 + i * 4.6, FRONT_Z + 2.6, i % 2 ? c.accent : c.team, i % 2 ? c.team : c.accent, i * 1.7);
}

/** A steel fence round the back and the sides. */
export function fence(p: Pen, b: Bounds): void {
  const run = (x0: number, z0: number, x1: number, z1: number): void => {
    const long = Math.hypot(x1 - x0, z1 - z0), n = Math.round(long / 3.2), turn = new THREE.Euler(0, Math.atan2(-(z1 - z0), x1 - x0), 0);
    for (let i = 0; i <= n; i++) p.box('metal', 0.07, 2, 0.07, 0x55615a, x0 + ((x1 - x0) * i) / n, 0, z0 + ((z1 - z0) * i) / n, 0);
    for (const y of [0.4, 1.15, 1.85]) p.box('metal', long, 0.05, 0.04, 0x55615a, (x0 + x1) / 2, y, (z0 + z1) / 2, 0, turn);
  };
  run(b.x0, b.z1, b.x0, b.z0); run(b.x0, b.z0, b.x1, b.z0); run(b.x1, b.z0, b.x1, b.z1);
}

/**
 * The next piece of a building going up beside it: a slab and a steel frame that
 * climbs with the work, scaffolding, the crane, the cabins and the mess.
 */
export function buildingSite(p: Pen, w: number, d: number, high: number, done: number, c: Colours): THREE.Matrix4 {
  const YELLOW = 0xe2ab22, STEEL = 0x9d4b34, floors = Math.max(1, Math.round(high / 3.6)), up = Math.max(0.15, done) * floors;
  p.slab('solid', rect(0, 0, w + 5, d + 5), -0.1, 0.05, 0x8a7657);
  p.slab('solid', rect(0, 0, w + 0.8, d + 0.8), 0, 0.35, 0xb9b6ae);
  const nx = Math.max(1, Math.round(w / 4.6)), nz = Math.max(1, Math.round(d / 4.6));
  for (let f = 0; f < Math.ceil(up); f++) {
    const y = 0.35 + f * 3.6, tall = Math.min(1, up - f) * 3.6;
    for (let i = 0; i <= nx; i++) for (let k = 0; k <= nz; k++) p.box('metal', 0.3, tall, 0.3, STEEL, (i / nx - 0.5) * w, y, (k / nz - 0.5) * d, 0);
    if (tall < 3.5) continue;
    for (let i = 0; i <= nx; i++) p.box('metal', 0.26, 0.34, d, STEEL, (i / nx - 0.5) * w, y + 3.26, 0, 0);
    for (let k = 0; k <= nz; k++) p.box('metal', w, 0.34, 0.26, STEEL, 0, y + 3.26, (k / nz - 0.5) * d, 0);
    if (f < up - 1.4) p.slab('solid', rect(0, 0, w + 0.2, d + 0.2), y + 3.6, y + 3.82, 0xc4c1b8);
  }
  // Scaffolding on the two sides that are seen, with boards and some netting.
  const lift = Math.min(high + 1, up * 3.6 + 2.4), decks = Math.max(1, Math.floor(lift / 2));
  for (const [along, x, z, turn] of [[w + 1.6, 0, d / 2 + 1.1, 0], [d + 1.6, -w / 2 - 1.1, 0, Math.PI / 2]] as const) {
    const q = p.moved(x, z, turn), n = Math.round(along / 2.2);
    for (let i = 0; i <= n; i++) for (const e of [-0.5, 0.5]) q.box('metal', 0.07, lift, 0.07, 0xb9bfc3, (i / n - 0.5) * along, 0, e, 0);
    for (let k = 1; k <= decks; k++) {
      q.box('solid', along, 0.07, 1.05, 0xa98a58, 0, k * 2 - 0.1, 0, 0);
      for (const e of [0.55, 1.05]) q.box('metal', along, 0.05, 0.05, 0xb9bfc3, 0, k * 2 + e, 0.5, 0);
    }
    for (let i = 0; i < n; i += 3) q.box('gloss', along / n - 0.1, 1.9, 0.03, i % 2 ? c.team : 0x3f7f6a, ((i + 0.5) / n - 0.5) * along, Math.min(decks - 1, i % decks) * 2, 0.58, 0);
  }
  // Cabins, a skip, and heaps.
  for (let i = 0; i < 2; i++) p.box('metal', 6, 2.5, 2.4, i ? 0xe9ecec : c.team, w / 2 + 4.6, i * 2.55 + 0.05, -d * 0.2, 0.05, new THREE.Euler(0, Math.PI / 2, 0));
  p.box('metal', 3.4, 1.2, 1.9, YELLOW, w / 2 + 4.4, 0.05, d * 0.42, 0.1);
  for (const [x, z, r, col] of [[-w * 0.1, d / 2 + 4.4, 1.7, 0x9a8052], [w * 0.26, d / 2 + 4.6, 1.3, 0x8c8a84]] as const) {
    const g = new THREE.ConeGeometry(r, r * 0.8, 14, 2), at = g.getAttribute('position'), dice = dicer(Math.round(r * 90));
    for (let i = 0; i < at.count; i++) { const k = 1 + (Math.sin(at.getX(i) * 5) + dice() * 0.3) * 0.06; at.setX(i, at.getX(i) * k); at.setZ(i, at.getZ(i) * k); }
    p.put('solid', bare(g), col, new THREE.Matrix4().makeTranslation(x, r * 0.4, z));
  }
  // The mast. What turns on top of it is an object of its own.
  const mx = w / 2 + 2.2, mz = -d / 2 - 0.6, mast = high + 13;
  p.box('solid', 3, 0.7, 3, 0xb0ada5, mx, 0, mz, 0.05);
  p.put('gloss', bare(trussGeometry(mast, 1.15, 1.5)), YELLOW, new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(mx, mast / 2 + 0.6, mz));
  const top = p.world(mx, mast + 0.8, mz);
  return new THREE.Matrix4().makeRotationY(p.yaw).setPosition(top);
}

/** The part of a tower crane that turns, its hook hanging at `out` metres. */
export function craneTop(out: number, drop: number): THREE.BufferGeometry {
  const bin = new PartsBin(), Y = 0xe2ab22;
  const beam = (g: THREE.BufferGeometry, col: number, x: number, y: number, z: number): void => { bin.addAt(g, col, new THREE.Matrix4().makeTranslation(x, y, z)); g.dispose(); };
  beam(bare(trussGeometry(24, 1, 1.3)), Y, 12.4, 0.9, 0);
  beam(bare(trussGeometry(8, 1, 1.3)), Y, -4.6, 0.9, 0);
  beam(chamferBox(1.6, 1, 1.6, 0.05), 0x8b9094, 0, 0, 0);
  beam(chamferBox(1.5, 1.8, 1.3, 0.12), 0xeceeed, 1.1, 0.1, 1.2);
  beam(chamferBox(2.6, 1.9, 1.5, 0.08), 0x9b9892, -7.4, -0.3, 0);
  beam(chamferBox(0.5, 4.6, 0.5, 0.05), Y, 0, 3.6, 0);
  for (const [x0, y0, x1, y1] of [[0, 5.7, 17, 1.5], [0, 5.7, -7.8, 1.5]] as const) {
    const long = Math.hypot(x1 - x0, y1 - y0), g = chamferBox(long, 0.09, 0.09, 0);
    bin.addAt(g, 0x4b5054, new THREE.Matrix4().makeRotationZ(Math.atan2(y1 - y0, x1 - x0)).setPosition((x0 + x1) / 2, (y0 + y1) / 2, 0)); g.dispose();
  }
  beam(chamferBox(1.1, 0.5, 1.3, 0.05), 0x6d747a, out, 0.1, 0);
  beam(chamferBox(0.06, drop, 0.06, 0), 0x34383b, out, -drop / 2, 0);
  beam(chamferBox(0.5, 0.7, 0.5, 0.08), 0xc83a2a, out, -drop, 0);
  beam(chamferBox(4.6, 0.3, 0.3, 0.02), 0x9d4b34, out, -drop - 1.1, 0);
  return bin.merge()!;
}
