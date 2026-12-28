/**
 * What practice is for: three short jobs, and what each is worth.
 *
 * Every reward is small and lasts one weekend, so somebody who goes straight to
 * qualifying is a couple of tenths a lap down and not out of the race. Nothing
 * here knows about the engine: it is told about laps and says what they mean.
 */

export type JobId = 'track' | 'tyres' | 'start';

export const JOB_IDS: readonly JobId[] = ['track', 'tyres', 'start'];

/** What a car has been given by its preparation. */
export interface Ready {
  /** Extra grip all weekend. */
  grip: number;
  /** Tyre wear, 1 being the usual rate. */
  wear: number;
  /** Extra grip getting away from the grid. */
  launch: number;
}

/** Grip for learning the circuit. */
export const TRACK_GRIP = 0.006;
/** How much slower tyres wear after a tyre run. */
export const TYRE_SAVING = 0.08;
/** Grip off the line after a qualifying run: about one car length after five seconds. */
export const LAUNCH_GRIP = 0.04;

export const readyFrom = (done: readonly JobId[], simulatorGrip = 0): Ready => ({
  grip: simulatorGrip + (done.includes('track') ? TRACK_GRIP : 0),
  wear: done.includes('tyres') ? 1 - TYRE_SAVING : 1,
  launch: done.includes('start') ? LAUNCH_GRIP : 0,
});

/** How far either side of the lap being matched still counts. */
export const PACE_WINDOW = 0.015;

export interface JobLaps { track: number; tyres: number; start: number }

/** With one practice the jobs are shorter, so all three fit in it. */
export const jobLaps = (practices: number): JobLaps =>
  practices > 1 ? { track: 3, tyres: 3, start: 1 } : { track: 2, tyres: 2, start: 1 };

/** The lap out of the pits, and an ordinary lap, as shares of a pole lap. */
const OUT_LAP = 1.75;
const TIMED_LAP = 1.24;

/**
 * How long a practice has to be. The only one of a weekend fits all three jobs,
 * each done first time; otherwise it fits the longest, which is the tyre run and
 * the lap that sets its pace.
 */
export function jobsTimeS(poleS: number, practices: number): number {
  const l = jobLaps(practices);
  const laps = practices > 1 ? 2 + l.tyres : l.track + l.tyres + l.start;
  // A lap started before the clock runs out is finished, so the last one is free.
  return Math.ceil(poleS * (OUT_LAP + TIMED_LAP * (laps - 2)));
}

export interface PracticeLap {
  /** Seconds. Not used for the lap out of the pits. */
  time: number;
  outLap: boolean;
  /** Stayed on the road, start to finish. */
  clean: boolean;
  wet: boolean;
}

/** A lap time in the length people say it: 1:23.4. */
export function lapWords(s: number): string {
  const tenths = Math.round(s * 10);
  const sec = tenths % 600;
  return Math.floor(tenths / 600) + ':' + String(Math.floor(sec / 10)).padStart(2, '0') + '.' + (sec % 10);
}

const NUMBER = ['no', 'one', 'two', 'three', 'four'];
const count = (n: number): string => (NUMBER[n] ?? String(n)) + (n === 1 ? ' lap' : ' laps');

/** One practice session's worth of laps, judged job by job. */
export class PracticeRun {
  /** Laps that have counted towards the job being done. */
  private counted = 0;
  /** The lap the tyre run has to match. */
  private pace = 0;
  private best = 0;
  private wet = false;
  /** What the last lap did, for the engineer to say. */
  private last = '';
  private job: JobId = 'track';

  constructor(private readonly laps: JobLaps) {}

  /** The next job. Laps already driven still set the pace for it. */
  begin(job: JobId): void {
    this.job = job;
    this.counted = 0;
    this.last = '';
    this.pace = this.best;
  }

  /** True when that lap finished the job. */
  lap(l: PracticeLap): boolean {
    if (!l.clean) {
      this.last = 'You went off the road, so that lap does not count.';
      return false;
    }
    if (this.job === 'track') this.counted += 1;
    if (l.outLap) {
      if (this.job === 'track') this.last = 'Good, that one counts.';
      return this.job === 'track' && this.counted >= this.laps.track;
    }
    // Rain, or the end of it, makes the earlier times mean nothing.
    if (l.wet !== this.wet) {
      this.wet = l.wet;
      this.best = 0;
      this.pace = 0;
    }
    const target = this.best;
    if (target === 0 || l.time < target) this.best = l.time;

    if (this.job === 'track') {
      this.last = 'Good, that one counts.';
      return this.counted >= this.laps.track;
    }
    if (this.job === 'start') {
      this.last = target === 0 ? 'That is the time to beat.' : lapWords(l.time) + ' that time. Push harder.';
      return target > 0 && l.time < target;
    }
    const off = l.time - this.pace;
    if (this.pace > 0 && Math.abs(off) <= this.pace * PACE_WINDOW) {
      this.counted += 1;
      this.last = lapWords(l.time) + ' is right on it.';
      return this.counted >= this.laps.tyres;
    }
    // A pace nobody is driving at is no use to them, so the window follows the lap.
    this.last = this.pace === 0 ? 'That is your pace. Now hold it.'
      : lapWords(l.time) + ' was too ' + (off < 0 ? 'quick' : 'slow') + ', so we start again from that.';
    this.pace = l.time;
    this.counted = 0;
    return false;
  }

  private window(): readonly [string, string] {
    const w = this.pace * PACE_WINDOW;
    return [lapWords(this.pace - w), lapWords(this.pace + w)] as const;
  }

  /** What the engineer says, in full. */
  say(): string {
    const lead = this.last ? this.last + ' ' : '';
    if (this.job === 'track') {
      const left = this.laps.track - this.counted;
      const more = count(left);
      return this.last ? lead + more[0].toUpperCase() + more.slice(1) + ' to go.'
        : 'Do ' + more + ' without going off the road. Any speed will do, and the lap out of the pits counts.';
    }
    if (this.job === 'tyres') {
      if (this.pace === 0) return lead + 'Do one steady lap, and then ' + count(this.laps.tyres) + ' at the same pace.';
      const [from, to] = this.window();
      return lead + 'Do ' + count(this.laps.tyres - this.counted) + ' between ' + from + ' and ' + to
        + '. Smooth beats fast.';
    }
    return lead + (this.best === 0 ? 'Set a lap time, and then beat it.'
      : 'Beat ' + lapWords(this.best) + ', your best lap today. New soft tyres help.');
  }

  /** One line for while they are driving. `expected` is the lap they are on, or 0. */
  short(expected: number): string {
    if (this.job === 'track') return this.counted + ' of ' + this.laps.track + ' clean laps';
    if (this.job === 'tyres') {
      if (this.pace === 0) return 'One steady lap first';
      const w = this.pace * PACE_WINDOW;
      const now = expected === 0 ? '' : expected < this.pace - w ? ' · too quick'
        : expected > this.pace + w ? ' · too slow' : ' · on pace';
      return this.counted + ' of ' + this.laps.tyres + ' · ' + this.window().join(' to ') + now;
    }
    if (this.best === 0) return 'Set a lap time first';
    return 'Beat ' + lapWords(this.best)
      + (expected === 0 ? '' : expected < this.best ? ' · you are ahead of it' : ' · you are behind it');
  }
}
