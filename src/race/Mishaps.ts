import type { Rng } from '../core/MathUtils';
import { clamp, clamp01 } from '../core/MathUtils';
import type { CarEntry } from './CarEntry';
import type { ImpactZone } from './DamageModel';
import type { DebrisPile } from './DebrisField';
import type { TeamNote } from './RaceControlManager';

/**
 * What goes wrong with a car because of what happened to it.
 *
 * None of it comes from nowhere: a tyre goes down after a hit, on somebody's broken
 * carbon, in the stones, or because it was run until nothing was left of it. Stones stick
 * to hot rubber. A floor that keeps hitting the road wears away. An engine gets hot when
 * the air does not reach its radiators. The failures with no cause that anybody could see
 * are `RaceEngine.checkReliability`, and a hot engine makes those likelier.
 */

/** Softer than this, a touch between cars does not cut a tyre. */
const CUT_FROM = 0.5;
/** Chance that the hardest touch there is cuts one. */
const CUT_BY_CAR = 0.07;
const CUT_BY_WALL = 0.2;
/** Chance of picking up a splinter each time a car drives over broken bodywork. */
const CUT_BY_CARBON = 0.04;
/** Chance per second, going fast through stones. */
const CUT_BY_STONES = 0.0012;
/** A tyre worn past this can let go on its own, going fast. */
const THREADBARE = 0.05;
const THREADBARE_PER_S = 0.012;

/** Metres of clean road that take most of the stones off again. */
const CLEAN_OVER_M = 700;

/** Coolant with nothing wrong, flat out in clear air, sits near 105. */
export const ENGINE_HOT_C = 122;
export const ENGINE_HARM_C = 130;
const HEAT_TAU_S = 28;

const FACE: Record<ImpactZone, readonly number[]> = {
  // Wheels are FL, FR, RL, RR by the driver's own left and right. A zone's sides are the car
  // model's, which are the other way round: see `COMPONENT_NAMES`.
  front: [0, 1], rear: [2, 3], left: [1, 3], right: [0, 2], floor: [],
};

export class Mishaps {
  constructor(private readonly rng: Rng, private readonly allowed: boolean) {}

  /** A hit, after its damage has been done. */
  struck(car: CarEntry, severity: number, zone: ImpactZone, solid: boolean): void {
    const hard = clamp01((severity - CUT_FROM) / (1 - CUT_FROM));
    if (!this.allowed || hard <= 0) return;
    if (!this.rng.chance((solid ? CUT_BY_WALL : CUT_BY_CAR) * hard)) return;
    const wheels = FACE[zone];
    if (wheels.length > 0) this.cut(car, this.rng.pick(wheels), hard > 0.5);
  }

  /** Everything that builds up while a car drives. Returns what its pit wall has to say. */
  step(car: CarEntry, dt: number, airC: number, piles: readonly DebrisPile[]): TeamNote | null {
    const p = car.physics;
    const v = p.speedMs;
    for (let w = 0; w < 4; w++) {
      const on = p.wheelSurface[w];
      if (on === 'gravel' || on === 'grass') {
        const most = on === 'gravel' ? 1 : 0.55;
        if (p.tyreDirt[w] < most) p.tyreDirt[w] = Math.min(most, p.tyreDirt[w] + v * dt / 25);
        if (on === 'gravel' && v > 20 && this.allowed && this.rng.chance(CUT_BY_STONES * dt)) this.cut(car, w, false);
      } else if (p.tyreDirt[w] > 0) {
        const left = p.tyreDirt[w] * Math.exp(-v * dt / CLEAN_OVER_M);
        p.tyreDirt[w] = left < 0.02 ? 0 : left;
      }
      if (car.tyreLeak[w] > 0 && p.tyreAir[w] > 0) p.tyreAir[w] = Math.max(0, p.tyreAir[w] - car.tyreLeak[w] * dt);
    }

    if (this.allowed && v > 40) {
      const worn = Math.min(p.frontTires.wear, p.rearTires.wear);
      if (worn < THREADBARE && this.rng.chance(THREADBARE_PER_S * dt)) {
        this.cut(car, (p.rearTires.wear <= p.frontTires.wear ? 2 : 0) + this.rng.int(0, 2), true);
      }
      for (const pile of piles) {
        if (pile.ownerIndex === car.index || !pile.onSurface || pile.done) continue;
        const past = car.s - pile.s;
        if (past < 0 || past >= v * dt || Math.abs(car.lateral - pile.lateralM) > 1.2) continue;
        if (this.rng.chance(CUT_BY_CARBON)) this.cut(car, this.rng.int(0, 4), false);
      }
    }

    this.heat(car, dt, airC);
    return this.news(car);
  }

  /** Lets the air out of one tyre: at once, or over most of a lap. */
  cut(car: CarEntry, wheel: number, atOnce: boolean): void {
    const rate = atOnce ? 0.5 : 1 / 45;
    if (car.tyreLeak[wheel] >= rate) return;
    car.tyreLeak[wheel] = rate;
    car.mishapSaid.delete('puncture');
  }

  private heat(car: CarEntry, dt: number, airC: number): void {
    const p = car.physics, h = car.damage.health;
    const work = car.appliedControls.throttle * (0.4 + 0.6 * p.rpmFraction);
    // Another car's wake is slow air. So is no air at all.
    const wake = 1 - 0.9 * (1 - p.slipstreamDragMult);
    const inlets = 0.12 + 0.88 * Math.min(h.sidepodL, h.sidepodR);
    const air = Math.max(0.3, clamp(p.speedMs / 55, 0, 1.15) * wake * inlets);
    const settles = airC + 60 + 24 * (0.15 + work) / air;
    car.engineC += (Math.min(settles, 175) - car.engineC) * (1 - Math.exp(-dt / HEAT_TAU_S));
    if (car.engineC > ENGINE_HARM_C) car.damage.cook((car.engineC - ENGINE_HARM_C) * 0.00012 * dt);
  }

  private news(car: CarEntry): TeamNote | null {
    const p = car.physics, said = car.mishapSaid;
    let flat = -1;
    for (let w = 0; w < 4; w++) if (car.tyreLeak[w] > 0 && (flat < 0 || car.tyreLeak[w] > car.tyreLeak[flat])) flat = w;
    if (flat < 0) said.delete('puncture');
    else if (!said.has('puncture') && !car.inPitLane) {
      said.add('puncture');
      return { kind: 'puncture', slow: car.tyreLeak[flat] < 0.1 };
    }
    if (car.engineC < ENGINE_HOT_C - 8) said.delete('hot');
    else if (car.engineC > ENGINE_HOT_C && !said.has('hot')) { said.add('hot'); return { kind: 'hot' }; }
    const dirt = Math.max(...p.tyreDirt), off = p.wheelSurface.includes('gravel') || p.wheelSurface.includes('grass');
    if (dirt < 0.1) said.delete('dirty');
    else if (dirt > 0.45 && !off && p.speedMs > 15 && !said.has('dirty')) { said.add('dirty'); return { kind: 'dirty' }; }
    return null;
  }
}
