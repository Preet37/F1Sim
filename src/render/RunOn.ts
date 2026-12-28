import { damp, Vec2, wrapAngle } from '../core/MathUtils';
import type { CarEntry } from '../race/CarEntry';
import type { TrackSpline } from '../track/TrackSpline';

/** The pace of a slow-down lap, metres a second. */
const SLOW_LAP = 42;

/**
 * Keeps the field rolling after the race engine has stopped counting.
 *
 * The result is decided the instant the last car is home, and the engine stops
 * there. The cars should not: this moves what is DRAWN along the road and
 * touches nothing the result is read from.
 */
export class RunOn {
  private readonly rolling = new Map<CarEntry, { s: number; lateral: number; turn: number; speed: number }>();
  private readonly at = new Vec2();
  private readonly ahead = new Vec2();

  /** Between nodes as well as at them, or a car seen close up turns in steps. */
  private heading(track: TrackSpline, s: number): number {
    track.toWorld(s - 2, 0, this.at);
    track.toWorld(s + 2, 0, this.ahead);
    return Math.atan2(this.ahead.x - this.at.x, this.ahead.y - this.at.y);
  }

  apply(cars: readonly CarEntry[], track: TrackSpline, dt: number): void {
    for (const car of cars) {
      if (car.retired || car.inPitLane) continue;
      let r = this.rolling.get(car);
      if (!r) {
        r = {
          s: car.renderS, lateral: car.renderLateral, speed: car.physics.speedMs,
          turn: wrapAngle(car.renderHeading - this.heading(track, car.renderS)),
        };
        this.rolling.set(car, r);
      }
      r.speed = damp(r.speed, Math.min(r.speed, SLOW_LAP), 0.7, dt);
      r.s = (r.s + r.speed * dt) % track.length;
      const room = Math.max(0, track.halfWidthAt(r.s) - 1.6);
      r.lateral = damp(r.lateral, Math.min(room, Math.max(-room, r.lateral)), 1.5, dt);
      r.turn = damp(r.turn, 0, 2, dt);
      track.toWorld(r.s, r.lateral, this.at);
      car.renderX = this.at.x;
      car.renderZ = this.at.y;
      car.renderS = r.s;
      car.renderLateral = r.lateral;
      car.renderHeading = this.heading(track, r.s) + r.turn;
    }
  }
}
