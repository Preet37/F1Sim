import { clamp, ease, glide, wrap } from './motion';

/**
 * Where the feet go. A walk is planned whole when it is asked for: how the
 * body moves along the floor, and for each foot when it leaves the floor and
 * where it comes down. A foot that is down does not move.
 */

export interface Place { x: number; z: number; yaw: number }
interface Swing { foot: 0 | 1; from: number; to: number; at: Place; size: number }

export interface Trip {
  seconds: number;
  swings: Swing[];
  /** Where the body is at a time. */
  body(t: number): Place;
  start: [Place, Place];
}

/** A line on the floor: where it is after so many metres, and which way it goes there. */
export interface Track { long: number; at(s: number): Place }

/** A line through many points. Somebody looks a little ahead on it, so they turn before the corner and not in it. */
export function through(points: readonly { x: number; z: number }[]): Track {
  const far = [0]; for (let i = 1; i < points.length; i++) far.push(far[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z));
  const long = far[far.length - 1], spot = (s: number): [number, number] => {
    s = clamp(s, 0, long); let a = 0, b = far.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (far[m] <= s) a = m; else b = m; }
    const u = far[b] > far[a] ? (s - far[a]) / (far[b] - far[a]) : 0; return [points[a].x + (points[b].x - points[a].x) * u, points[a].z + (points[b].z - points[a].z) * u];
  };
  return { long, at: (s) => { const [x, z] = spot(s), [x0, z0] = spot(Math.min(s, long) - 0.22), [x1, z1] = spot(Math.max(s, 0) + 0.32); return { x, z, yaw: Math.atan2(x1 - x0, z1 - z0) }; } };
}

/** How a foot is held: its place, how high the ankle has come, and how it is tipped. */
export interface FootPose extends Place { lift: number; tip: number; down: boolean }

const STANCE = 0.095, STRIDE = 0.072, TOE_OUT = 0.13;

/** How somebody stands, the left foot first: how far apart, how far each toe is out, and how far ahead each foot is. */
export interface Stance { wide: number; toe: [number, number]; ahead: [number, number] }
const EVEN: Stance = { wide: STANCE, toe: [TOE_OUT, TOE_OUT], ahead: [0, 0] };

/** How somebody walks, against everybody else: how fast in metres a second; how long the steps are; how far the arms go; how much of it is in the shoulders and hips; how far they lean into it, in radians; how much they go up and down; how far apart the feet come down, and how far out the toes are. */
export interface Gait { speed: number; step: number; swing: number; roll: number; stoop: number; bounce: number; wide: number; toe: number }

export function beside(p: Place, foot: 0 | 1, how: Stance = EVEN): Place {
  const s = foot === 0 ? 1 : -1, c = Math.cos(p.yaw), sn = Math.sin(p.yaw), wide = how.wide * s, on = how.ahead[foot];
  return { x: p.x + c * wide + sn * on, z: p.z - sn * wide + c * on, yaw: p.yaw + how.toe[foot] * s };
}
/** One foot is put somewhere else, and the body stays. */
export function shiftTrip(place: Place, foot: 0 | 1, feet: [Place, Place], how: Stance, wait: number): Trip {
  return { seconds: wait + 0.46, swings: [{ foot, from: wait, to: wait + 0.40, at: beside(place, foot, how), size: 0.22 }], start: feet, body: () => place };
}

export function turnTrip(from: Place, to: Place, feet: [Place, Place], pace = 1, how: Stance = EVEN): Trip {
  const by = wrap(to.yaw - from.yaw), far = Math.hypot(to.x - from.x, to.z - from.z);
  const pairs = Math.max(1, Math.ceil(Math.max(Math.abs(by) / 1.15, far / 0.4))), one = 0.34 / pace, gap = 0.05 / pace;
  const swings: Swing[] = [];
  const lead: 0 | 1 = by >= 0 ? 0 : 1;
  let t = 0.06;
  for (let k = 1; k <= pairs; k++) {
    const u = k / pairs, at = { x: from.x + (to.x - from.x) * u, z: from.z + (to.z - from.z) * u, yaw: from.yaw + by * u };
    for (const foot of [lead, (1 - lead) as 0 | 1]) { swings.push({ foot, from: t, to: t + one, at: beside(at, foot, how), size: 0.25 }); t += one + gap; }
  }
  const seconds = t + 0.1;
  return {
    seconds, swings, start: feet,
    body: (s) => { const u = glide(s / (seconds - 0.1)); return { x: from.x + (to.x - from.x) * u, z: from.z + (to.z - from.z) * u, yaw: from.yaw + by * u }; },
  };
}

export function walkTrip(from: Place, to: Place, feet: [Place, Place], speed: number, tall: number, track: Track, gait: Gait, how: Stance = EVEN): Trip {
  const D = track.long, d0 = wrap(from.yaw - track.at(0).yaw), d1 = wrap(to.yaw - track.at(D).yaw);
  const n = Math.max(1, Math.round(D / ((0.285 + 0.225 * speed) * tall * gait.step))), L = D / n;
  // Speed up, hold, slow down. A table turns distance back into time.
  const up = 0.5, off = 0.62, v = Math.min(speed, D / ((up + off) / 2 + 0.05)), hold = Math.max(0, D / v - (up + off) / 2), T = up + hold + off;
  const ramp = (x: number): number => x * x * x - x * x * x * x / 2;                  // what smoothstep covers
  const along = (t: number): number => {
    if (t <= 0) return 0;
    if (t < up) return v * up * ramp(t / up);
    if (t < up + hold) return v * (up / 2 + t - up);
    return D - v * off * ramp(clamp((T - t) / off, 0, 1));
  };
  const when = (s: number): number => { let a = 0, b = T; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (along(m) < s) a = m; else b = m; } return (a + b) / 2; };
  const turn = Math.min(0.75, D / 2), at = (s: number): Place => { const p = track.at(s); p.yaw += d0 * (1 - ease(0, turn, s)) + d1 * ease(D - turn, D, s); return p; };
  const first: 0 | 1 = d0 > 0 ? 1 : 0, both = 0.20, going: Stance = { wide: STRIDE * gait.wide, toe: [gait.toe, gait.toe], ahead: [0, 0] }, swings: Swing[] = [];
  for (let k = 1; k <= n + 1; k++) {
    const foot = (k % 2 === 1 ? first : 1 - first) as 0 | 1, s = Math.min(k * L, D);
    const lift = k === 1 ? 0 : k === 2 ? 0.5 * L * (1 + both) : (k - 2) * L + 0.5 * L * (1 + both), drop = k === n + 1 ? D : s - 0.5 * L * (1 + both);
    const a = k === 1 ? 0.15 : when(Math.min(lift, D)), b = k === n + 1 ? T + 0.04 : when(drop);
    swings.push({ foot, from: a, to: Math.max(b, a + 0.24), at: beside(at(s), foot, k > n - 1 ? how : going), size: clamp((L / 0.7) * (0.55 + 0.45 * v / 1.25), 0.2, 1.15) * (k === n + 1 ? 0.35 : 1) });
  }
  return { seconds: T + 0.12, swings, start: feet, body: (t) => at(along(t)) };
}

export function chain(a: Trip, next: (feet: [Place, Place]) => Trip): Trip {
  const b = next(feetAfter(a)), gap = Math.max(0, a.seconds - 0.12);
  return {
    seconds: gap + b.seconds, start: a.start,
    swings: [...a.swings, ...b.swings.map((s) => ({ ...s, from: s.from + gap, to: s.to + gap }))],
    body: (t) => t < gap ? a.body(t) : b.body(t - gap),
  };
}

export function feetAfter(trip: Trip): [Place, Place] {
  const out: [Place, Place] = [trip.start[0], trip.start[1]];
  for (const s of trip.swings) out[s.foot] = s.at;
  return out;
}

/** The toes come up to meet the floor with the heel. Behind, the heel comes up first and slowly, while the other foot is on its way, and only then does the foot push off. */
const STRIKE = 0.36, RISE = -0.20, PUSH = -0.90;

/** A foot in the middle of a trip. `heel` and `ball` are how far behind and ahead of the ankle it touches the floor, `ankle` how high the ankle sits. */
export function footAt(trip: Trip, foot: 0 | 1, t: number, heel: number, ball: number, ankle: number, out: FootPose): FootPose {
  let last = trip.start[foot], landed = -9, size = 0, next: Swing | null = null;
  for (const s of trip.swings) {
    if (s.foot !== foot) continue;
    if (t >= s.to) { last = s.at; landed = s.to; size = s.size; } else { next = s; break; }
  }
  // Tipped about the heel or about the ball, the ankle moves; the floor point does not.
  const ankleOf = (p: Place, tip: number, o: FootPose): void => {
    const pivot = tip > 0 ? -heel : ball, y = ankle, z = -pivot, c = Math.cos(tip), s = Math.sin(tip);
    const fwd = pivot + z * c - y * s - 0, up = z * s + y * c;
    o.x = p.x + Math.sin(p.yaw) * fwd; o.z = p.z + Math.cos(p.yaw) * fwd; o.yaw = p.yaw; o.lift = up - ankle; o.tip = tip;
  };
  if (next && t > next.from) {
    const u = (t - next.from) / (next.to - next.from), a = { ...out }, b = { ...out };
    ankleOf(last, PUSH * next.size, a); ankleOf(next.at, STRIKE * next.size, b);
    const go = ease(0, 1, u) * 0.85 + u * 0.15;
    out.x = a.x + (b.x - a.x) * go; out.z = a.z + (b.z - a.z) * go; out.yaw = a.yaw + wrap(b.yaw - a.yaw) * glide(u);
    out.lift = a.lift + (b.lift - a.lift) * ease(0, 1, u) + Math.sin(Math.PI * Math.min(1, u * 1.08)) * (0.022 + 0.030 * next.size) * (u < 0.93 ? 1 : (1 - u) / 0.07);
    out.tip = PUSH * next.size * (1 - ease(0.05, 0.62, u)) + STRIKE * next.size * ease(0.45, 0.95, u); out.down = false;
    return out;
  }
  const strike = STRIKE * size * (1 - ease(0, 0.13, t - landed)), off = next ? t - next.from : -9, push = next ? next.size * (RISE * ease(-0.24, -0.06, off) + (PUSH - RISE) * ease(-0.13, 0.03, off) / ease(-0.13, 0.03, 0)) * ease(0, Math.min(0.3, next.from), t) : 0;
  ankleOf(last, strike > 0.001 ? strike : push, out); out.down = true;
  return out;
}
