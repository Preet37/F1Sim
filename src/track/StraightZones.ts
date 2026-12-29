import { ACHIEVABLE_GRIP_FRACTION } from '../physics/VehicleSpec';
import type { TrackSpline } from './TrackSpline';

/**
 * Where a 2026 car may drive with its wings open.
 *
 * The FIA draws these zones for every race: any stretch a car takes flat out
 * without needing the wings. The drawings were not to be had, but how many
 * there are was, so the game finds the stretches on its own racing line and
 * takes as many of them as the real circuit has.
 */
export interface StraightZone {
  /** Where the wings may open. */
  startS: number;
  /** Where wings that work by themselves shut, to be down when the braking starts. */
  shutS: number;
  /** Where they are shut for a driver who has not done it. */
  endS: number;
}

/**
 * Zones per circuit in 2026, from the FIA notes as reported by planetf1.com.
 * Jeddah's was not found. 3 is how many stretches of five seconds or more it has,
 * which is a rule that gives the right number at eight of the other ten.
 */
const ZONES_IN_2026: Record<string, number> = {
  bahrain: 4, jeddah: 3, monaco: 0, silverstone: 4, redbullring: 4, spa: 5,
  zandvoort: 2, monza: 4, suzuka: 2, cota: 2, interlagos: 2,
};
/** On how many straights of a circuit a 2026 car opens its wings. */
export const straightsWithWings = (circuitId: string): number => ZONES_IN_2026[circuitId] ?? 3;

/** Shortest stretch worth opening for, in seconds. */
const SHORT_S = 3;
/** Slowest speed at which opening them is not simply less grip, m/s. */
const FROM_MS = 50;
/** Share of the grip left with the wings open that the stretch may ask for. */
const GRIP_SHARE = 0.55;
const DOWNFORCE_LEFT = 0.65;
/** How long before the braking point they start to shut, seconds: their travel and a little. */
const SHUT_EARLY_S = 0.5;
/** How far past it a driver may still have them open, seconds: into the braking. */
const LATE_S = 1.0;

export function findStraightZones(track: TrackSpline): StraightZone[] {
  const want = straightsWithWings(track.def.id);
  if (want === 0) return [];
  const { count, length, targetSpeed, lineCurvatureWorst, solverParams: car } = track;
  const step = length / count;
  const open = new Uint8Array(count);
  for (let i = 0; i < count; i++) {
    const v = targetSpeed[i];
    const asked = car.massKg * v * v * Math.abs(lineCurvatureWorst[i]);
    const there = car.mu * ACHIEVABLE_GRIP_FRACTION * (car.massKg * 9.81 + car.cl * DOWNFORCE_LEFT * v * v);
    const braking = targetSpeed[(i + 2) % count] < v - 0.25;
    open[i] = v > FROM_MS && !braking && asked < GRIP_SHARE * there ? 1 : 0;
  }
  const first = open.indexOf(0);
  if (first < 0) return [];

  const found: { zone: StraightZone; time: number }[] = [];
  for (let a = 0; a < count;) {
    const from = (first + a) % count;
    if (!open[from]) { a++; continue; }
    let n = 0, time = 0;
    while (open[(from + n) % count]) { time += step / targetSpeed[(from + n) % count]; n++; }
    const v = targetSpeed[(from + n - 1) % count];
    const end = (from + n) * step;
    if (time >= SHORT_S) {
      found.push({
        time,
        zone: {
          startS: from * step,
          shutS: (end - v * SHUT_EARLY_S) % length,
          endS: (end + v * LATE_S) % length,
        },
      });
    }
    a += n;
  }
  found.sort((x, y) => y.time - x.time);
  return found.slice(0, want).map((f) => f.zone).sort((x, y) => x.startS - y.startS);
}
