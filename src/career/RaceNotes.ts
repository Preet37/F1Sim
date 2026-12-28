import { loopDelta } from '../core/MathUtils';
import type { CarEntry } from '../race/CarEntry';
import type { RaceEngine } from '../race/RaceEngine';

/**
 * What only somebody who watched the race would know.
 *
 * A result says who finished where. It does not say how long the car stood in
 * its box or that the player drove into somebody, and those are the two things
 * people talk about. Only a race that was driven has notes: nobody writes about
 * a pit stop that no one saw.
 */
export interface Watched {
  /** Seconds in the box for each stop that was only a stop: no penalty, no new nose, no queue. */
  stops: number[];
  /** Every time the car was serviced, whatever for. */
  serviced: number;
  /** Times the player ran into somebody. Being run into is not counted. */
  hits: number;
}

/** Hard enough to be seen from a grandstand. */
const HIT = 0.25;
/** This far ahead of the other car, metres, and it was the other car's doing. */
const RUN_INTO_M = -2.5;

export class RaceNotes {
  private readonly out: Watched = { stops: [], serviced: 0, hits: 0 };
  private was = 0;
  private spoiled = false;

  constructor(private readonly engine: RaceEngine) {
    engine.onContact = (a, b, severity) => this.touched(a, b, severity);
  }

  /** Once a frame. */
  look(): void {
    const car = this.engine.playerCar;
    if (!car) return;
    const v = this.engine.pitStopOf(car);
    if (v.active) this.spoiled ||= v.penaltyS > 0 || v.queueS > 0 || v.heldForTrafficS > 0 || car.pitNoseChanging;
    if (v.lastStationaryS <= 0 || v.lastStationaryS === this.was) return;
    this.was = v.lastStationaryS;
    if (!this.spoiled) this.out.stops.push(v.lastStationaryS);
    this.spoiled = false;
  }

  done(): Watched {
    this.look();
    this.out.serviced = this.engine.playerCar?.pitStops ?? 0;
    this.engine.onContact = null;
    return this.out;
  }

  private touched(a: CarEntry, b: CarEntry, severity: number): void {
    const me = this.engine.playerCar;
    if (severity < HIT || !me || (a !== me && b !== me) || me.finished) return;
    const them = a === me ? b : a;
    if (loopDelta(me.s, them.s, this.engine.track.length) >= RUN_INTO_M) this.out.hits++;
  }
}
