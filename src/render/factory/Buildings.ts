import * as THREE from 'three';
import { trussGeometry } from '../ChamferKit';
import { bare, crescent, grow, inkOf, rect, type Colours, type Pen } from './Kit';

/**
 * The buildings of the team's factory, each at every size it can have.
 *
 * A level is a different building, not a scaled one: more storeys, more halls,
 * more of whatever makes it what it is. The wind tunnel is a longer ring of
 * white pipe, the engine building has more test cells with a chimney each, the
 * simulator is a larger dome, the pit crew has more bays to practise in.
 */

export type BuildingId = 'hq' | 'aero' | 'chassis' | 'powertrain' | 'durability' | 'crew';

export interface Plot {
  id: BuildingId;
  /** Which edge of it stays where it is, and where that is, metres. */
  x: readonly ['left' | 'right' | 'middle', number];
  /** Its front edge. */
  front: number;
  raise: (p: Pen, level: number, c: Colours, name: string) => void;
}

const WHITE = 0xf1f2f0, PALE = 0xdadddd, DARK = 0x3c444b, STEEL = 0x9aa3ab, SILVER = 0xb7bdc2;
const pick = <T>(list: readonly T[], level: number): T => list[Math.max(0, Math.min(list.length - 1, Math.round(level) - 1))];

// ---------------------------------------------------------------------------
// The main building
// ---------------------------------------------------------------------------

function mainBuilding(p: Pen, level: number, c: Colours, name: string): void {
  const night = p.yard.evening;
  if (level <= 1) {
    // Where everybody starts: a rented unit with a few offices on the front.
    p.hall(0, -4, 28, 15, 7, { clad: 0xaab0b3, band: c.team });
    p.door(8.5, 3.6, 5, 4.6, c.accent); p.door(1.4, 3.6, 5, 4.6, c.accent);
    p.office(rect(-7.5, 5.5, 12, 6), { floors: 1, ground: 'entrance', body: 'ribbon', paint: WHITE, slab: WHITE, seed: 11 });
    p.sign(name, -7.5, 4.5, 8.9, 1.25, { ink: inkOf(c) });
    p.sign('', 11.5, 5.05, 3.72, 1.5, { mark: true });
    return;
  }
  const wide = pick([0, 34, 44, 56, 68], level), deep = pick([0, 13, 15, 17, 19], level), floors = pick([1, 2, 3, 3, 4], level);
  const front = pick([0, 0, 0, 5, 8], level), back = pick([0, 0, 0, 2, 5], level);
  const plan = level >= 4 ? crescent(0, 0, wide, deep, front, back) : rect(0, 0, wide, deep);
  // The ground floor stands back, so the rest hangs over the door.
  const low = p.office(grow(plan, -1.3), { floors: 1, ground: 'entrance', body: 'curtain', paint: PALE, slab: WHITE, seed: 21, high: 4.3, over: 1.7 });
  const roof = p.office(plan, { y: low - 0.2, floors: floors - 1, ground: 'curtain', body: 'curtain', back: 'ribbon', paint: WHITE, slab: WHITE, seed: 34, over: 0.7 });
  const face = (x: number): number => deep / 2 + (level >= 4 ? -front / 2 + front * (1 - (2 * x / wide) ** 2) : 0);
  // Slim columns under the overhang.
  const legs = Math.round(wide / 6.8);
  for (let i = 0; i <= legs; i++) { const x = (i / legs - 0.5) * (wide - 2); p.round('solid', 0.2, 4.2, WHITE, x, 0, face(x) - 0.5, 'y', 10); }
  // The stair tower in the team's colour, with the mark on it.
  const tx = -wide * 0.23, tz = face(tx) + 0.6, top = roof + pick([0, 2.4, 3.2, 3.8, 4.6], level);
  p.box('gloss', 5.6, top, 6.2, c.team, tx, 0, tz - 2.4, 0.12);
  p.box('gloss', 0.34, top - 0.6, 0.5, c.accent, tx + 2.95, 0.3, tz + 0.55, 0.05);
  p.sign('', tx, top - 4.2, tz + 0.74, 3.2, { mark: true });
  // The name stands on the edge of the roof.
  const letters = pick([1.4, 1.7, 2.1, 2.5, 2.9], level);
  p.sign(name, wide * 0.15, roof + 0.75, face(wide * 0.4) - 0.7, letters);
  // Entrance: a canopy, its light, and doors that glow.
  const door = wide * 0.06;
  p.box('solid', 9, 0.3, 4.6, WHITE, door, 3.7, face(door) + 1.6, 0.06);
  p.box('gloss', 9.04, 0.12, 4.64, c.accent, door, 3.62, face(door) + 1.6, 0.02);
  if (night) p.lamp(8, 0.05, 0.4, door, 3.58, face(door) + 1.6);
  p.pool(door, face(door) + 5, 17);
  // On the roof.
  p.plant(wide * 0.26, roof, -deep * 0.16, pick([1, 2, 3, 4, 5], level), 3);
  if (level >= 3) p.panels(-wide * 0.02, roof, -deep * 0.1, wide * 0.22, 3);
  if (level >= 4) {
    // A long roof light over the hall in the middle, and a terrace beside it.
    p.box(night ? 'glow' : 'glass', wide * 0.3, 0.5, 3, night ? 0xffd9a6 : 0x4d6570, -wide * 0.32, roof + 0.2, -deep * 0.05, 0.1);
    for (let i = 0; i < 7; i++) p.box('solid', 0.14, 0.62, 3.2, WHITE, -wide * 0.32 + (i / 6 - 0.5) * wide * 0.3, roof + 0.2, -deep * 0.05, 0);
  }
  if (level >= 5) {
    const pav = p.office(rect(wide * 0.08, -1.5, 22, 7.5), { y: roof - 0.1, floors: 1, ground: 'entrance', body: 'curtain', paint: WHITE, slab: WHITE, seed: 55, over: 1.1, high: 3.4 });
    p.plant(wide * 0.08, pav, -1.5, 2, 6);
  }
  // Workshops behind, joined on: this is where the car is put together.
  if (level >= 2) {
    const w = pick([0, 20, 26, 34, 42], level);
    p.hall(wide * 0.08, -deep / 2 - pick([0, 6, 7, 6, 5.5], level), w, pick([0, 11, 12, 12, 12], level), 7.2, { clad: SILVER, band: c.team, lights: true });
  }
}

// ---------------------------------------------------------------------------
// The wind tunnel
// ---------------------------------------------------------------------------

/** A ring of pipe seen from above, with round corners. It starts at the near left and runs to the right. */
function ringPath(w: number, d: number, y: number, r: number, step: number): THREE.Vector3[] {
  const out: THREE.Vector3[] = [], hw = w / 2 - r, hd = d / 2 - r, Q = Math.PI / 2;
  const line = (x0: number, z0: number, x1: number, z1: number): void => {
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / step));
    for (let i = 0; i < n; i++) out.push(new THREE.Vector3(x0 + ((x1 - x0) * i) / n, y, z0 + ((z1 - z0) * i) / n));
  };
  const bend = (cx: number, cz: number, from: number): void => {
    for (let i = 0; i < 7; i++) { const a = from - (Q * i) / 7; out.push(new THREE.Vector3(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r)); }
  };
  line(-hw, d / 2, hw, d / 2); bend(hw, hd, Q);
  line(w / 2, hd, w / 2, -hd); bend(hw, -hd, 0);
  line(hw, -d / 2, -hw, -d / 2); bend(-hw, -hd, -Q);
  line(-w / 2, -hd, -w / 2, hd); bend(-hw, hd, -2 * Q);
  return out;
}

function windTunnel(p: Pen, level: number, c: Colours): void {
  const [hw, hd, hh] = pick([[16, 11, 6.6], [20, 12, 7.6], [28, 13, 8.8], [36, 14, 10], [44, 15, 11.5]] as const, level);
  // The hall with the test section stands at the back, so the ring in front of it is seen.
  const hz = pick([-3, -9, -12, -14, -16], level);
  p.hall(0, hz, hw, hd, hh, { clad: level >= 3 ? 0xe3e6e7 : SILVER, band: c.team });
  p.sign('WIND TUNNEL', 0, hh - 3.6, hz + hd / 2 + 0.12, 1.3, { ink: inkOf(c) });
  p.plant(hw * 0.3, hh + 0.1, hz - 1, pick([1, 1, 2, 3, 3], level), 5);
  if (level <= 1) {
    // An open tunnel for small models: a mouth, a pipe, and the fan at the end of it.
    const path = Array.from({ length: 13 }, (_, i) => new THREE.Vector3(-12 + i * 2, 2.5, 7.5));
    p.tube('gloss', path, (t) => (t < 0.12 ? 2.1 - t * 6 : t > 0.72 ? 1.4 + (t - 0.72) * 2.4 : 1.38), WHITE);
    p.hoop('gloss', path[0], new THREE.Vector3(1, 0, 0), 2.1, 0.16, c.accent);
    p.hoop('gloss', path[12], new THREE.Vector3(1, 0, 0), 2.05, 0.2, c.team);
    for (const i of [2, 5, 8, 11]) p.box('solid', 0.5, 1.4, 2, 0x8d9195, path[i].x, 0, 7.5, 0.04);
    p.round('gloss', 0.4, 0.5, DARK, -12, 2.5, 7.5, 'x', 12);
    p.box('metal', 3, 2.6, 2.4, 0xb9bfc4, 14, 0, 7.5, 0.05);
    return;
  }
  const [rw, rd, r0, r1] = pick([[0, 0, 0, 0], [32, 13, 1.35, 1.9], [42, 17, 1.75, 2.6], [48, 21, 2.2, 3.3], [56, 25, 2.7, 4.1]] as const, level);
  const y = r1 + 1.1, rz = hz + rd / 2, path = ringPath(rw, rd, y, Math.max(r1 * 1.25, rd * 0.27), 1.5), n = path.length;
  // Wide where the fan is, on the near side, and narrowest in the hall.
  const wide = (t: number): number => {
    const x = path[Math.floor(t * n) % n];
    const near = x.z > rd / 2 - 0.4 ? THREE.MathUtils.smoothstep(x.x, -rw * 0.3, rw * 0.12) : x.x > 0 ? 1 : THREE.MathUtils.smoothstep(x.z, -rd / 2, rd * 0.4) * 0.35;
    return r0 + (r1 - r0) * (x.z < -rd / 2 + 0.4 ? THREE.MathUtils.smoothstep(x.x, -rw * 0.1, rw * 0.35) : near);
  };
  const q = p.moved(0, rz);
  q.tube('gloss', path, wide, WHITE, true, 24);
  for (let i = 0; i < n; i += 3) {
    const at = path[i];
    if (at.z < -rd / 2 + 1 && Math.abs(at.x) < hw / 2) continue;
    const toward = new THREE.Vector3().subVectors(path[(i + 1) % n], path[(i + n - 1) % n]), r = wide(i / n);
    q.hoop('gloss', at, toward, r + 0.05, 0.11, 0xcfd4d7);
    if (i % 6 === 0) {
      // A saddle under it.
      const turn = Math.atan2(toward.x, toward.z);
      q.box('solid', r * 1.7, y - r * 0.72, 0.55, 0x9b9e9f, at.x, 0, at.z, 0.05, new THREE.Euler(0, turn, 0));
    }
  }
  // The fan house: a drum in the team's colour with its motor behind it.
  const fx = rw * 0.17, fz = rd / 2;
  q.round('gloss', r1 + 0.45, pick([0, 3.4, 4.2, 5, 6], level), c.team, fx, y, fz, 'x', 30);
  for (const s of [-1, 1]) q.hoop('gloss', new THREE.Vector3(fx + s * pick([0, 1.75, 2.15, 2.55, 3.05], level), y, fz), new THREE.Vector3(1, 0, 0), r1 + 0.42, 0.2, c.accent);
  q.box('solid', 5, 1.1, r1 * 2 + 1.6, 0x8d9195, fx, 0, fz, 0.08);
  // A chiller keeps the air at one temperature.
  const chill = pick([0, 1, 2, 3, 4], level);
  for (let i = 0; i < chill; i++) {
    const cx = -rw * 0.28 + i * 4.3, cz = rd / 2 - Math.max(5.6, rd * 0.42);
    q.box('metal', 3.6, 2.3, 3.2, 0xc3c8cb, cx, 0, cz, 0.06);
    for (const s of [-0.85, 0.85]) q.round('solid', 0.68, 0.22, 0x2d3236, cx + s, 2.3, cz, 'y', 16);
  }
  if (level >= 4) {
    // Where the people who run it sit.
    const o = q.moved(rw / 2 + 5.5, rd / 2 - 5);
    const top = o.office(rect(0, 0, 9, 13), { floors: level - 2, ground: 'entrance', body: 'curtain', paint: WHITE, slab: WHITE, seed: 71 });
    o.plant(0, top, 2, 1, 8);
  }
  if (level >= 5) {
    // A second, smaller tunnel for models.
    const m = q.moved(-rw * 0.06, 0.5), small = ringPath(20, 8, 1.9, 2.3, 1.2);
    m.tube('gloss', small, (t) => 0.95 + 0.3 * Math.max(0, Math.sin(t * Math.PI * 2)), PALE, true, 16);
    for (let i = 0; i < small.length; i += 4) m.box('solid', 1.4, 1.2, 0.4, 0x9b9e9f, small[i].x, 0, small[i].z, 0.03);
    m.round('gloss', 1.5, 2.2, c.accent, 3, 1.9, 4, 'x', 20);
  }
}

// ---------------------------------------------------------------------------
// Engines
// ---------------------------------------------------------------------------

function engineHouse(p: Pen, level: number, c: Colours): void {
  const [w, d, h] = pick([[18, 12, 6.2], [26, 13, 6.8], [36, 14, 7.4], [44, 15, 8], [52, 16, 8.6]] as const, level);
  const clad = 0x5a646c;
  p.hall(0, -3, w, d, h, { clad, band: c.team, roof: level >= 2 ? 'saw' : 'flat' });
  p.sign('ENGINES', -w / 2 + 5.2, h - 3.7, -3 + d / 2 + 0.12, 1.3, { ink: 0xf4f5f4 });
  // The test cells: thick concrete, a door each, and a silencer standing on the roof.
  const cells = pick([1, 2, 4, 5, 7], level), step = 5.6, cz = -3 + d / 2 + 4.4;
  const x0 = w / 2 - 3.4 - (cells - 1) * step;
  for (let i = 0; i < cells; i++) {
    const x = x0 + i * step, tall = 5.4 + (i % 2) * 1.1 + level * 0.35;
    p.box('solid', step - 0.12, 5, 8.6, 0xc4c2bc, x, 0, cz, 0.07);
    p.box('solid', step - 0.1, 0.4, 8.9, 0xe4e4e0, x, 5, cz, 0.05);
    p.door(x, cz + 4.3, 3.1, 3.4, i % 2 ? c.team : c.accent);
    p.round('gloss', 0.92, tall, STEEL, x - 0.8, 5.35, cz - 1.6, 'y', 22);
    p.round('gloss', 1.02, 0.24, 0xd3d8db, x - 0.8, 5.35 + tall * 0.62, cz - 1.6, 'y', 22);
    p.round('gloss', 0.6, 0.9, DARK, x - 0.8, 5.35 + tall, cz - 1.6, 'y', 16);
    p.box('metal', 1.5, 1, 2.1, 0xaeb4b8, x + 1.4, 5.4, cz + 0.8, 0.05);
    p.lamp(0.5, 0.12, 0.2, x, 4.2, cz + 4.5);
    p.pool(x, cz + 6.4, 6);
  }
  if (level >= 2) {
    // Fuel, in its own walled yard.
    const tanks = pick([0, 1, 2, 3, 4], level), tx = -w / 2 + 3.2;
    p.ring('solid', rect(tx + (tanks - 1) * 1.6, cz + 0.4, tanks * 3.2 + 1.2, 7), 0.25, 0, 0.8, 0xb5b2aa);
    for (let i = 0; i < tanks; i++) {
      p.round('gloss', 1.15, 5.4, WHITE, tx + i * 3.2, 1.75, cz + 0.4, 'z', 20);
      p.round('gloss', 1.18, 0.5, c.accent, tx + i * 3.2, 1.75, cz + 0.4, 'z', 20);
      for (const s of [-1.6, 1.6]) p.box('solid', 1.9, 0.8, 0.4, 0x9b9e9f, tx + i * 3.2, 0, cz + 0.4 + s, 0.03);
    }
  }
  if (level >= 3) {
    // Cooling towers beside the hall.
    const towers = pick([0, 0, 2, 3, 4], level);
    for (let i = 0; i < towers; i++) {
      const x = -w / 2 - 4.4, z = -3 + d / 2 - 2 - i * 4.4;
      p.box('metal', 4, 4.2, 3.9, 0xcfd3d5, x, 0.6, z, 0.07);
      p.round('gloss', 1.6, 1.1, 0xe2e5e6, x, 4.8, z, 'y', 24);
      p.round('solid', 1.42, 0.06, 0x23282c, x, 5.9, z, 'y', 24);
      p.box('solid', 4.3, 0.6, 4.2, 0x8d9195, x, 0, z, 0.04);
    }
    // A pipe bridge along the front of the roof ties the cells together.
    for (const [r, dy, col] of [[0.24, 0, c.accent], [0.18, 0.55, 0xd3d8db]] as const) p.round('gloss', r, cells * step, col, x0 + ((cells - 1) * step) / 2, 6.2 + dy, cz - 3.6, 'x', 10);
  }
  if (level >= 4) {
    const o = p.moved(w / 2 + 5.4, -3 + (level >= 5 ? 0 : 1.5));
    const top = o.office(rect(0, 0, 9.5, 15), { floors: level - 2, ground: 'entrance', body: 'curtain', back: 'ribbon', paint: PALE, slab: WHITE, seed: 83 });
    o.plant(0, top, 0, 2, 4);
    o.box('gloss', 0.35, top + 1.6, 3.2, c.team, 5, 0, 5.4, 0.05);
  }
}

// ---------------------------------------------------------------------------
// Design office and simulator
// ---------------------------------------------------------------------------

function designOffice(p: Pen, level: number, c: Colours): void {
  const [w, d] = pick([[13, 8], [18, 11], [23, 13], [28, 14], [34, 15]] as const, level), floors = pick([1, 2, 3, 3, 4], level);
  const oz = pick([0, 3, 4, 5, 6], level), plan = rect(0, oz, w, d);
  const top = p.office(plan, { floors, ground: 'entrance', body: level >= 2 ? 'louvres' : 'ribbon', back: 'ribbon', paint: 0xe9ebea, slab: WHITE, seed: 41, over: 0.55 });
  p.box('gloss', 0.4, top + 1.4, 4, c.team, w / 2 + 0.5, 0, oz + d / 2 - 2.6, 0.06);
  p.box('gloss', 0.42, top + 1.4, 0.7, c.accent, w / 2 + 0.5, 0, oz + d / 2 + 0.1, 0.05);
  p.sign('DESIGN', -w * 0.2, top + 0.75, oz + d / 2 - 0.4, pick([0.9, 1.2, 1.4, 1.6, 1.8], level), {});
  p.box('solid', 5, 0.26, 3, WHITE, w * 0.2, 3.1, oz + d / 2 + 1, 0.05);
  p.lamp(4.2, 0.05, 0.3, w * 0.2, 3.04, oz + d / 2 + 1);
  p.pool(w * 0.2, oz + d / 2 + 4, 11);
  p.plant(w * 0.2, top, oz, pick([1, 1, 2, 3, 4], level), 9);
  if (level >= 4) p.panels(-w * 0.24, top, oz - 2.6, w * 0.34, 3);
  // The simulator stands under a dome.
  const r = pick([0, 4, 5.6, 7.2, 8.8], level);
  if (r > 0) {
    const dx = -w / 2 - r - 3.4, dz = oz + d / 2 - r;
    const skin = bare(new THREE.IcosahedronGeometry(r, 3));
    const cut = skin.getAttribute('position');
    for (let i = 0; i < cut.count; i++) if (cut.getY(i) < -0.4) cut.setY(i, -0.4);
    skin.computeVertexNormals();
    p.put('gloss', skin, 0xf0f1f0, new THREE.Matrix4().makeTranslation(dx, 1.6, dz));
    p.round('gloss', r + 0.25, 1.7, c.team, dx, 0, dz, 'y', 48);
    p.round('gloss', r + 0.32, 0.22, c.accent, dx, 1.66, dz, 'y', 48);
    // A glazed bridge to the office, and its own door.
    p.box('glass', r + 3.6, 2.6, 2.6, 0x31434c, dx + r * 0.5 + 1.8, 0.3, dz - r * 0.2, 0.05);
    p.box('solid', r + 3.8, 0.3, 3, WHITE, dx + r * 0.5 + 1.8, 2.9, dz - r * 0.2, 0.05);
    p.box('solid', 3.4, 3, 1.6, WHITE, dx, 0, dz + r, 0.06);
    p.lamp(2.2, 2.2, 0.1, dx, 0.4, dz + r + 0.82);
  } else {
    p.box('metal', 6, 2.8, 2.6, 0xcfd3d5, 5, 0, -7, 0.06);
    p.box('metal', 6, 2.8, 2.6, 0xdfe2e3, -2, 0, -7, 0.06);
  }
  if (level >= 3) {
    // Where the carbon is laid up and baked.
    const s = pick([0, 0, 12, 16, 19], level);
    p.hall(w * 0.1, oz - d / 2 - s * 0.35 - 1, s, s * 0.7, 6, { clad: SILVER, band: c.team });
    for (let i = 0; i < level - 2; i++) p.round('gloss', 1.2, 5.6, 0xd7dbdd, w * 0.1 - s / 2 - 3.2, 1.5, oz - d / 2 - 4 - i * 3.1, 'x', 20);
  }
}

// ---------------------------------------------------------------------------
// The test house, where parts are broken on purpose
// ---------------------------------------------------------------------------

function testHouse(p: Pen, level: number, c: Colours): void {
  const [w, d, h] = pick([[14, 10, 6], [19, 11, 7], [24, 13, 8], [29, 14, 9], [34, 15, 10]] as const, level);
  p.hall(0, 0, w, d, h, { clad: 0xc6cbce, band: c.team, roof: level >= 4 ? 'saw' : 'flat' });
  p.sign('TEST HOUSE', w * 0.12, h - 3.6, d / 2 + 0.12, 1.2, { ink: inkOf(c) });
  p.door(-w / 2 + 3.4, d / 2, 4.4, 4.4, c.accent);
  // The drop tower.
  const th = pick([11, 14, 17, 20, 24], level), tx = w / 2 + 2.6;
  p.box('metal', 4.4, th, 4.4, 0xe3e6e7, tx, 0, 1.5, 0.08);
  p.box('gloss', 0.9, th - 1, 0.24, c.team, tx, 0.5, 3.78, 0.03);
  p.box('gloss', 4.6, 1, 4.6, c.accent, tx, th - 1.6, 1.5, 0.05);
  p.box('solid', 4.8, 0.4, 4.8, WHITE, tx, th, 1.5, 0.05);
  p.lamp(0.3, 0.3, 0.3, tx, th + 0.4, 1.5, 0xff5a3c);
  if (level >= 2) {
    // The crash track: a long rail with a block at the end of it.
    const long = pick([0, 16, 20, 25, 30], level), z = d / 2 + 4.6;
    p.box('solid', long, 0.16, 3.2, 0xb8b6b0, 0, 0, z, 0.03);
    for (const s of [-0.5, 0.5]) p.box('gloss', long, 0.14, 0.12, DARK, 0, 0.16, z + s, 0);
    p.box('solid', 2.4, 2.6, 4, 0x8f8d88, -long / 2 - 0.6, 0, z, 0.1);
    p.box('gloss', 0.14, 2, 3.4, c.accent, -long / 2 + 0.7, 0.3, z, 0.03);
    p.box('gloss', 2.8, 0.55, 1.5, c.team, long * 0.28, 0.3, z, 0.1);
  }
  if (level >= 3) {
    // A travelling crane over the yard.
    const span = pick([0, 0, 9, 10, 11], level), x = -w / 2 - 6;
    for (const s of [-1, 1]) for (const e of [-1, 1]) p.box('gloss', 0.35, 7, 0.35, 0xe0b32e, x + s * 3.4, 0, e * span / 2, 0.03);
    for (const s of [-1, 1]) p.box('gloss', 0.45, 0.6, span + 0.6, 0xe0b32e, x + s * 3.4, 7, 0, 0.03);
    p.put('gloss', bare(trussGeometry(7.4, 0.9, 1)), 0xe0b32e, new THREE.Matrix4().makeTranslation(x, 8, 1));
    p.box('solid', 3, 1.4, 2, 0x8d9195, x, 0, 1, 0.06);
  }
}

// ---------------------------------------------------------------------------
// The race bays
// ---------------------------------------------------------------------------

function raceBays(p: Pen, level: number, c: Colours, name: string): void {
  const bays = pick([2, 3, 4, 5, 6], level), bw = 6.6, w = bays * bw, d = 13, h = 5.2;
  p.box('solid', w + 1.4, 0.6, d + 1.4, 0xa9a7a1, 0, -0.48, 0, 0.05);
  p.box('metal', w + 0.8, h + 0.9, d - 0.6, 0xdfe2e3, 0, 0, -0.3, 0.06);
  for (let i = 0; i <= bays; i++) p.box('solid', 0.7, h, 1.2, WHITE, (i - bays / 2) * bw, 0, d / 2 - 0.4, 0.06);
  for (let i = 0; i < bays; i++) {
    const x = (i - (bays - 1) / 2) * bw;
    p.door(x, d / 2 - 0.72, bw - 1.5, 4.1, i % 2 ? c.accent : c.team, i < Math.ceil(bays / 2));
    p.pool(x, d / 2 + 3, 8);
  }
  // The header over the doors carries the name, as it does at a circuit.
  p.box('gloss', w + 1.1, 1.5, 2.6, c.team, 0, 4.4, d / 2 - 0.3, 0.1);
  p.box('gloss', w + 1.14, 0.2, 2.64, c.accent, 0, 4.3, d / 2 - 0.3, 0.03);
  p.sign(name, 0, 4.66, d / 2 + 1.02, 0.98);
  p.box('solid', w + 1.4, 0.35, d + 1.1, WHITE, 0, h + 0.75, 0, 0.07);
  let top = h + 1.1;
  if (level >= 4) {
    // A gallery to watch the crew from.
    top = p.office(rect(0, -1, w - 3, d - 5), { y: h + 1, floors: 1, ground: 'entrance', body: 'curtain', paint: WHITE, slab: WHITE, seed: 61, over: 0.9, high: 3.4 });
  }
  p.plant(-w * 0.2, top, -2, Math.max(1, level - 2), 2);
  p.sign('', w * 0.28, top + 0.02, level >= 4 ? -1 : 0, level >= 4 ? 5 : 7, { mark: true, flat: true });
}

/**
 * Where each stands. Two edges of its ground never move, and it grows away from
 * them: outward, so the whole place gets wider and not only fuller.
 */
export const PLOTS: readonly Plot[] = [
  { id: 'aero', x: ['right', -30], front: -22, raise: windTunnel },
  { id: 'durability', x: ['middle', 1], front: -24, raise: testHouse },
  { id: 'powertrain', x: ['left', 32], front: -22, raise: engineHouse },
  { id: 'chassis', x: ['right', -56], front: 27, raise: designOffice },
  { id: 'hq', x: ['middle', -14], front: 27, raise: mainBuilding },
  { id: 'crew', x: ['left', 40], front: 13, raise: raceBays },
];
