import { loopDelta } from '../core/MathUtils';
import { getCompound } from '../data/tires';
import type { CarEntry } from './CarEntry';
import { PIT_MARKS_M, type RaceEngine } from './RaceEngine';

/** The four things that happen, in order. */
export const PIT_STEPS = ['Pit entry', 'Your box', 'New tyres', 'Pit exit'] as const;

export interface PitGuide {
  /** Which of `PIT_STEPS` is happening now. */
  step: 0 | 1 | 2 | 3;
  /** How far through it, 0 to 1. */
  progress: number;
  /** The instruction, big. */
  title: string;
  /** What to do about it, or what is being done for you. */
  sub: string;
  tone: 'live' | 'warn' | 'go';
  /** Driving out at the start of a session: there is no stop to show the steps of. */
  leaving?: boolean;
}

/** Comfortable braking for a driver stopping by hand, m/s2. */
const BRAKE_NOW_MS2 = 11;
/** How long before the light the driver is told to watch for it, seconds. */
const GET_READY_S = 0.7;
/** From this far out the entry is close enough to talk about. */
const ENTRY_NEAR_M = 500;

function metres(m: number): string {
  const d = Math.max(0, m);
  return d >= 1000 ? (d / 1000).toFixed(1) + ' km' : (d > 120 ? Math.round(d / 10) * 10 : Math.round(d)) + ' m';
}

/**
 * The one thing to know about the stop right now, or null when there is no stop.
 *
 * Written for somebody who has never made one. Everything is read from the engine,
 * so it cannot promise a stop the engine is not going to make.
 */
export function pitGuide(engine: RaceEngine, car: CarEntry): PitGuide | null {
  if (car.retired || car.finished || car.disqualified || car.eliminated) return null;
  const pit = engine.track.def.pitLane;
  const len = engine.track.length;
  const aided = engine.playerAids.pit;
  const side = pit.lateralOffsetM < 0 ? 'right' : 'left';
  const drive = car.pendingServePenalty()?.kind === 'drive-through';

  if (!car.inPitLane) {
    if (!car.pitRequested) return null;
    const toEntry = (loopDelta(car.s, pit.entryS, len) + len) % len;
    if (engine.pitCallTooLate(car)) {
      return {
        step: 0, progress: 0, tone: 'warn',
        title: 'Too late for this lap', sub: 'Keep racing. You will stop next time round.',
      };
    }
    const near = toEntry < ENTRY_NEAR_M;
    return {
      step: 0, progress: near ? 1 - toEntry / ENTRY_NEAR_M : 0, tone: 'live',
      title: near ? 'Pit entry in ' + metres(toEntry) : drive ? 'Drive-through this lap' : 'Pit stop this lap',
      sub: near
        ? aided ? 'The car slows down and turns in for you' : 'Keep ' + side + ' and slow down'
        : 'Pit entry in ' + metres(toEntry) + (aided ? '. The car makes the stop for you.' : ', on the ' + side),
    };
  }

  const limit = pit.speedLimitKph + ' km/h limit';
  // Out of the garage at the start of a session. Not a stop, but somebody sitting
  // still in a pit lane for the first time does not know it is their move.
  if (!car.leftThePits && !car.inPitBox && !car.pitRequested) {
    const toExit = Math.max(0, loopDelta(car.s, pit.exitS, len));
    return car.pulledAwayFromBox && car.physics.speedMs > 4
      ? { step: 3, progress: 0, tone: 'live', leaving: true, title: 'Pit exit in ' + metres(toExit), sub: limit + ' until the line' }
      : { step: 3, progress: 0, tone: 'go', leaving: true, title: 'Go', sub: 'Hold the accelerator to drive out' };
  }

  if (car.inPitBox) {
    const v = engine.pitStopOf(car);
    const planned = v.result?.stationaryS ?? 0;
    const hold = v.result?.holdBeforeWorkS ?? 0;
    const progress = planned > 0 ? Math.min(1, v.elapsedS / planned) : 0;
    const fitting = getCompound(engine.compoundForStint(car)).name + ' tyres';
    if (v.elapsedS < v.queueS && v.queueS > v.penaltyS) {
      return {
        step: 2, progress, tone: 'warn', title: 'Crew busy: ' + (v.queueS - v.elapsedS).toFixed(1),
        sub: 'They are finishing your team-mate\'s car',
      };
    }
    if (v.elapsedS < hold && v.penaltyS < hold) {
      return {
        step: 2, progress, tone: 'warn', title: 'Off the marks: +' + v.shuffleS.toFixed(1) + ' s',
        sub: 'You stopped ' + v.offMarksM.toFixed(1) + ' m out, so the crew has to come to you',
      };
    }
    if (v.elapsedS < hold) {
      return {
        step: 2, progress, tone: 'warn', title: 'Penalty: ' + (hold - v.elapsedS).toFixed(1),
        sub: 'Nobody may touch the car until it is served',
      };
    }
    if (v.elapsedS >= planned) {
      return { step: 2, progress: 1, tone: 'warn', title: 'Wait', sub: 'Another car is coming past' };
    }
    if (planned - v.elapsedS < GET_READY_S) {
      return { step: 2, progress, tone: 'live', title: 'Get ready', sub: 'Accelerate when the light goes green' };
    }
    return {
      step: 2, progress, tone: 'live', title: fitting + ' going on',
      sub: v.elapsedS.toFixed(1) + ' seconds' + (car.pitNoseChanging ? '. New front wing as well.'
        : v.offMarksM <= PIT_MARKS_M ? '. Right on your marks.' : ''),
    };
  }

  const toExit = Math.max(0, loopDelta(car.s, pit.exitS, len));
  const exitRun = Math.max(1, loopDelta(car.pitBoxS, pit.exitS, len));
  const exitProgress = 1 - Math.min(1, toExit / exitRun);
  if (car.pitExitHold > 0) {
    return { step: 3, progress: 1, tone: 'warn', title: 'Red light', sub: 'Wait here. It turns green when the queue has gone past.' };
  }
  if (car.servicedThisVisit) {
    const v = engine.pitStopOf(car);
    return exitProgress < 0.16
      ? {
        step: 3, progress: exitProgress, tone: 'go', title: 'Go',
        sub: v.reactionS < 0 ? 'Accelerate' : 'Stopped for ' + v.lastStationaryS.toFixed(1) + ' s. Your start: ' + v.reactionS.toFixed(2) + ' s',
      }
      : { step: 3, progress: exitProgress, tone: 'live', title: 'Pit exit in ' + metres(toExit), sub: limit + ' until the line' };
  }
  if (car.pitTransitOnly) {
    return { step: 3, progress: exitProgress, tone: 'warn', title: drive ? 'Drive-through' : 'Stop cancelled', sub: 'Do not stop. Pit exit in ' + metres(toExit) + '.' };
  }

  // Signed: positive still to come, negative past the marks.
  const raw = loopDelta(car.s, car.pitBoxS, len);
  const toBox = raw > len / 2 ? raw - len : raw;
  if (engine.pitBoxMissed(car)) {
    return { step: 1, progress: 1, tone: 'warn', title: 'Missed the box', sub: 'Drive on. You will stop next time round.' };
  }
  if (toBox < -0.5) {
    return { step: 1, progress: 1, tone: 'warn', title: 'Stop', sub: metres(-toBox) + ' past the marks. The crew can still reach.' };
  }
  const v = car.physics.speedMs;
  const brakeNow = !aided && v * v / (2 * BRAKE_NOW_MS2) + v * 0.35 > toBox;
  const boxRun = Math.max(1, loopDelta(pit.entryS, car.pitBoxS, len));
  return {
    step: 1, progress: 1 - Math.min(1, toBox / boxRun), tone: brakeNow ? 'warn' : 'live',
    title: brakeNow ? 'Brake now' : 'Your box in ' + metres(toBox),
    sub: aided ? 'The car stops itself. You start it again: accelerate on the green light.' : 'Stop on the marks, on the ' + side + '. Then go on the green light.',
  };
}
