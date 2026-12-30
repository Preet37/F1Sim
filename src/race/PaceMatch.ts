import { clamp } from '../core/MathUtils';
import { aiLevelOf, type AIDifficultyId } from '../ai/AIVehicleController';
import type { CarEntry } from './CarEntry';

/** What a whole step of the difficulty slider is worth, as a share of a lap. Measured: `probe:pacematch`. */
const LAP_PER_LEVEL = 0.0017;
/** Where the player's lap should land against the middle of the field: a touch quicker, so there is somebody to pass. */
const AIM = 0.997;
/** Laps this close to the aim change nothing. A lap time is never the same twice. */
const NEAR_ENOUGH = 0.004;
/** Most the level may move after one lap: a big step to find the player, small ones from then on. */
const FIRST_STEP = 35;
const STEP = 12;
/** Fewer rivals than this with a lap to compare say nothing about the field. */
const ENOUGH_CARS = 4;

/**
 * Moves the field to the player's pace.
 *
 * One number on a slider cannot suit somebody playing with two arrow keys and
 * somebody with a wheel, and most people never find the slider: on the setting
 * everybody started with, a careful lap on the keyboard was three to nine seconds
 * slower than the middle of the field.
 *
 * It goes by lap times alone and never by position. A good start is kept, a
 * mistake costs what it costs, and nobody slows down to be caught.
 */
export class PaceMatch {
  level: number;
  /** Whether it has moved at all in this session. */
  moved = false;
  private readonly mine: number[] = [];
  private steps = 0;
  private spoiled = true;
  private lapsSinceMove = 9;

  constructor(start: AIDifficultyId) { this.level = aiLevelOf(start); }

  /** The lap in progress is no measure of anybody: a stop, a flag, a trip through the gravel. */
  spoil(): void { this.spoiled = true; }

  /** The player has crossed the line. Gives the level to set, or null to leave it. */
  onPlayerLap(me: CarEntry, cars: readonly CarEntry[]): number | null {
    const spoiled = this.spoiled, lap = me.lastLapTime;
    this.spoiled = false;
    this.lapsSinceMove++;
    if (spoiled || me.lap < 2 || !(lap > 0)) return null;
    this.mine.push(lap);
    // The better of the last two: one missed corner is not what somebody can do.
    const pace = Math.min(...this.mine.slice(-2));
    const theirs = cars.filter((c) => c !== me && !c.retired && c.lastLapTime > 0
      // A car that comes and goes in practice has only fast laps to its name.
      && (c.run !== null || (!c.inPitLane && !c.onOutLap)))
      .map((c) => c.lastLapTime).sort((a, b) => a - b);
    // Their last lap was partly driven at the level before.
    if (theirs.length < ENOUGH_CARS || this.lapsSinceMove < 2) return null;
    const off = pace / theirs[theirs.length >> 1] / AIM - 1;
    if (Math.abs(off) < NEAR_ENOUGH) return null;
    const most = this.steps === 0 ? FIRST_STEP : STEP;
    const next = clamp(this.level - clamp(off / LAP_PER_LEVEL * 0.8, -most, most), 0, 100);
    this.steps++;
    if (Math.abs(next - this.level) < 0.5) return null;
    this.level = next;
    this.moved = true;
    this.lapsSinceMove = 0;
    this.mine.length = 0;
    return next;
  }
}
