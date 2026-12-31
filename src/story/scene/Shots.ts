import * as THREE from 'three';
import type { Place } from '../sets';
import type { SetId } from '../types';
import type { Room } from './Room';

/**
 * Where the camera goes.
 *
 * A shot is asked for by what it is of. This finds a place to stand that has a
 * clear view, on the same side of the two people talking for as long as there is
 * room there, because a cut across that line turns everybody round.
 */

export interface Framing {
  eye: THREE.Vector3; aim: THREE.Vector3;
  /** Vertical angle of view, in degrees, for a picture 1.78 wide. */
  fov: number;
  /** What is sharp. */
  focus: THREE.Vector3;
  stop: number;
  /** Metres the camera creeps forward in ten seconds. */
  creep: number;
  /** Which way is up in the picture, where that is not the ceiling. */
  up?: THREE.Vector3;
}

/** The room as a whole: eye and aim in the set's units (x right, y away, z up), and the lens in millimetres. */
const WIDE: Record<SetId, [eye: number[], aim: number[], lens: number]> = {
  garage: [[-4.0, -4.3, 1.75], [0.6, 1.6, 1.15], 26],
  office: [[2.3, -2.2, 1.6], [-0.9, 1.0, 1.0], 23],
  paddock: [[2.0, -4.2, 1.75], [-0.7, 3.4, 1.35], 27],
  medical: [[2.2, -2.2, 1.6], [-1.4, 1.0, 0.95], 23],
  shed: [[3.3, -3.0, 1.75], [-1.3, 1.2, 1.05], 24],
  conference: [[-2.9, -6.6, 2.85], [0.30, 0.2, 1.0], 24],
  podium: [[-3.4, -2.3, 1.7], [0.4, 0.6, 1.7], 24],
  van: [[5.4, -6.4, 1.55], [0.1, -0.2, 1.2], 38],
  stop: [[5.6, -2.5, 1.35], [-0.2, 0.15, 1.05], 34],
  carpark: [[4.4, -3.3, 1.55], [-1.3, 0.35, 0.95], 27],
};

/** Whether a cut from one to the other would show the same picture again. */
export const alike = (a: Framing, b: Framing): boolean => a.eye.distanceTo(b.eye) < 0.4 && a.aim.clone().sub(a.eye).angleTo(b.aim.clone().sub(b.eye)) < 0.3;

/** Whether somebody who stands here can be seen in it, from their shoes to their hair, or is this close to it. */
export function shows(f: Framing, x: number, z: number, wide = 1.78, edge = 0.3): boolean {
  const look = f.aim.clone().sub(f.eye), far = look.length(), side = look.clone().cross(up).normalize(), over = side.clone().cross(look).normalize(), high = Math.tan((f.fov * Math.PI) / 360);
  return [0.1, 0.9, 1.65].some((y) => {
    const d = new THREE.Vector3(x, y, z).sub(f.eye), ahead = d.dot(look) / far;
    return ahead > 0.1 && Math.abs(d.dot(side)) < ahead * high * wide + edge && Math.abs(d.dot(over)) < ahead * high;
  });
}

const up = new THREE.Vector3(0, 1, 0);
const fovOf = (lens: number): number => (2 * Math.atan(10.1 / lens) * 180) / Math.PI;

/** Three ways to look at a face: three quarters on; closer, and nearly straight; and from lower down, further round. */
const TAKES = [
  { turns: [22, 30, 14, 40, 6, -16, -28, 55], fars: [1.25, 1.05, 1.45], rise: -0.02, fov: 22 },
  { turns: [12, 7, 18, 26, -8, 34, -20], fars: [1.12, 1.28, 0.98], rise: 0.03, fov: 18.5 },
  { turns: [46, 38, 54, 30, 22, 62, -20], fars: [1.42, 1.25, 1.1], rise: -0.17, fov: 24 },
];

export class Shots {
  /** Which side of the line the camera keeps to. */
  private side = 1;

  constructor(private readonly place: Place, private readonly room: Room) {}

  /** Chooses the side with the most room, before the scene begins. */
  settle(driver: THREE.Vector3, other: THREE.Vector3): void {
    const score = (side: number): number => {
      let n = 0;
      for (const [at, to] of [[driver, other], [other, driver]] as const) {
        for (const turn of [18, 26, 34, 60, 90]) if (this.clear(this.swing(at, to, turn * side * (at === driver ? 1 : -1), 1.3), to)) n++;
      }
      return n;
    };
    this.side = score(1) >= score(-1) ? 1 : -1;
  }

  private clear(eye: THREE.Vector3, to: THREE.Vector3): boolean {
    return this.room.fits(eye) && this.room.sees(eye, to);
  }

  /** From `to`, look back at where `from` is, turn by some degrees, and go that far. */
  private swing(from: THREE.Vector3, to: THREE.Vector3, turn: number, far: number, rise = 0): THREE.Vector3 {
    const d = from.clone().sub(to).setY(0).normalize().applyAxisAngle(up, (turn * Math.PI) / 180);
    return to.clone().addScaledVector(d, far).add(new THREE.Vector3(0, rise, 0));
  }

  /** The first of these with a clear view, with nobody standing in the way. */
  private pick(from: THREE.Vector3, to: THREE.Vector3, turns: number[], fars: number[], rise: number, others: readonly THREE.Vector3[]): THREE.Vector3 {
    let best: THREE.Vector3 | null = null, least = Infinity;
    for (const far of fars) {
      for (const turn of turns) {
        const eye = this.swing(from, to, turn, far, rise);
        let cost = this.clear(eye, to) ? 0 : 10;
        for (const o of others) cost += this.blocks(o, eye, to) ? 4 : 0;
        cost += turns.indexOf(turn) * 0.4 + fars.indexOf(far) * 0.5;
        if (cost < least) { least = cost; best = eye; }
      }
    }
    return best!;
  }

  private blocks(o: THREE.Vector3, eye: THREE.Vector3, to: THREE.Vector3): boolean {
    const ax = to.x - eye.x, az = to.z - eye.z, len = ax * ax + az * az;
    const t = ((o.x - eye.x) * ax + (o.z - eye.z) * az) / len;
    if (t < -0.15 || t > 0.86) return false;
    return Math.hypot(eye.x + ax * t - o.x, eye.z + az * t - o.z) < 0.42;
  }

  wide(): Framing {
    const [e, a, lens] = this.place.wide ?? WIDE[this.place.id];
    const eye = new THREE.Vector3(e[0], e[2], -e[1]), aim = new THREE.Vector3(a[0], a[2], -a[1]);
    const m = this.place.marks.a;
    return { eye, aim, fov: fovOf(lens), focus: new THREE.Vector3(m.x, 1.5, m.z), stop: 11, creep: 0.35 };
  }

  /** The face of `who`, from near where `to` is. `take` counts how often they have been looked at: the camera does not go back to the same spot every time. */
  close(who: THREE.Vector3, to: THREE.Vector3, others: readonly THREE.Vector3[], fromDriver: boolean, take = 0): Framing {
    const s = this.side * (fromDriver ? 1 : -1), { turns, fars, rise, fov } = TAKES[take % TAKES.length];
    const eye = this.pick(to, who, turns.map((t) => t * s), fars, rise, others);
    // The face sits to one side, looking into the empty part of the picture.
    const right = who.clone().sub(eye).cross(up).normalize();
    const looks = Math.sign(right.dot(to.clone().sub(who))) || 1;
    const aim = who.clone().addScaledVector(right, looks * 0.085).add(new THREE.Vector3(0, -0.055, 0));
    return { eye, aim, fov, focus: who, stop: 2, creep: 0.09 };
  }

  /** A demonstration. Leave headroom and keep both hands clear of the subtitles,
   * even when one reaches towards us and to the side. */
  medium(who: THREE.Vector3, to: THREE.Vector3, others: readonly THREE.Vector3[], fromDriver: boolean): Framing {
    const s = this.side * (fromDriver ? 1 : -1);
    const eye = this.pick(to, who, [24, 34, 15, -24].map((t) => t * s), [1.65, 1.48, 1.8], -0.06, others);
    const aim = who.clone().lerp(to, 0.09); aim.y = who.y - 0.25;
    return { eye, aim, fov: 35, focus: aim, stop: 4, creep: 0.05 };
  }

  /** Past one person, at the other. */
  over(who: THREE.Vector3, past: THREE.Vector3, others: readonly THREE.Vector3[], fromDriver: boolean): Framing {
    const s = this.side * (fromDriver ? 1 : -1), far = who.distanceTo(past);
    const eye = this.pick(past, who, [13, 17, 21, -13, -17, 26].map((t) => t * s), [far + 0.75, far + 0.55, far + 0.35, far - 0.3], 0.10, others);
    const right = who.clone().sub(eye).cross(up).normalize(), looks = Math.sign(right.dot(past.clone().sub(who))) || 1;
    return { eye, aim: who.clone().addScaledVector(right, looks * 0.16).add(new THREE.Vector3(0, -0.12, 0)), fov: 21, focus: who, stop: 2.4, creep: 0.12 };
  }

  /** Two people, from the side. */
  two(a: THREE.Vector3, b: THREE.Vector3, others: readonly THREE.Vector3[]): Framing {
    const mid = a.clone().add(b).multiplyScalar(0.5), far = a.distanceTo(b);
    const eye = this.pick(b, mid, [78, 66, 92, 54, -78, -62, 40].map((t) => t * this.side), [far * 0.9 + 1.3, far * 0.8 + 0.9, far * 0.7 + 0.6], -0.05, others);
    const aim = mid.clone().add(new THREE.Vector3(0, -0.22, 0));
    // One who stands and one who sits need more room than two who stand, and so do two in a corner.
    return { eye, aim, fov: Math.min(44, Math.max(27, this.holds(eye, aim, [a, b]))), focus: a.clone().lerp(b, 0.4), stop: 2.8, creep: 0.2 };
  }

  /** The angle of view that has all of these heads in it, and some air round them. */
  private holds(eye: THREE.Vector3, aim: THREE.Vector3, heads: readonly THREE.Vector3[]): number {
    const look = aim.clone().sub(eye).normalize(), side = look.clone().cross(up).normalize(), over = side.clone().cross(look), v = new THREE.Vector3();
    const most = Math.max(...heads.map((h) => { v.copy(h).sub(eye); const far = v.dot(look); return Math.max((Math.abs(v.dot(over)) + 0.24) / far, (Math.abs(v.dot(side)) + 0.3) / far / 1.7); }));
    return (2 * Math.atan(most) * 180) / Math.PI;
  }

  /** What goes from one person's hands to the other's, from the side: from the front there is always a back in the way. */
  hands(a: THREE.Vector3, b: THREE.Vector3, others: readonly THREE.Vector3[]): Framing {
    // Their eyes are in it as well: half of a hand-over is where the two of them look.
    const mid = a.clone().add(b).multiplyScalar(0.5); mid.y = Math.min(a.y, b.y) - 0.27;
    const eye = this.pick(b, mid, [82, 70, -82, -70, 58, -58, 96].map((t) => t * this.side), [1.75, 1.55, 1.35], 0.16, others);
    return { eye, aim: mid, fov: 34, focus: mid, stop: 3.4, creep: 0.05 };
  }

  /** What somebody reads, from beside their cheek: the page is written on their side of it. */
  reading(thing: THREE.Vector3, yaw: number): Framing {
    const back = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)), at = (turn: number, rise: number, far: number): THREE.Vector3 => back.clone().applyAxisAngle(up, (turn * Math.PI) / 180).multiplyScalar(Math.cos(rise)).setY(Math.sin(rise)).multiplyScalar(far).add(thing);
    const all = [36, -36, 46, -46].map((t) => at(t * this.side, 0.88, 0.53)), eye = all.find((e) => this.room.fits(e) && this.room.sees(e, thing)) ?? all[0];
    // The words that are being read are above the ones on the screen.
    return { eye, aim: thing.clone().addScaledVector(back, 0.030), fov: 29, focus: thing, stop: 9, creep: 0.04, up: back.clone().negate() };
  }

  /** A thing in somebody's hands. Into an open box one looks from higher up. */
  insert(thing: THREE.Vector3, to: THREE.Vector3, open = false): Framing {
    const eye = this.pick(to, thing, [16, -16, 34, -34, 60].map((t) => t * this.side), [0.62, 0.52], open ? 0.46 : 0.26, []);
    return { eye, aim: thing.clone(), fov: 24, focus: thing, stop: 2.8, creep: 0.05 };
  }
}
