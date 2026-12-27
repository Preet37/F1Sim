import type { RaceEngine } from '../race/RaceEngine';
import { gripGainS } from '../career/OnTrack';
import {
  JOB_IDS, PracticeRun, TRACK_GRIP, TYRE_SAVING, type JobId, type JobLaps, type PracticeLap,
} from '../career/PracticeJobs';
import { TaskCard } from './TaskCard';
import { el, secs } from './teamKit';

/** The engineer's three jobs, on the road and on the briefing page. */

const NAME: Readonly<Record<JobId, string>> = {
  track: 'Learn the track',
  tyres: 'Look after the tyres',
  start: 'Qualifying run',
};

const WHAT: Readonly<Record<JobId, string>> = {
  track: 'A few clean laps',
  tyres: 'Hold one steady pace',
  start: 'Beat your best lap of the day',
};

/** What a finished job is worth, from the numbers the car is really given. */
export function jobWorth(job: JobId, circuitId: string): string {
  if (job === 'track') return 'About ' + secs(gripGainS(circuitId, TRACK_GRIP)) + ' a lap quicker';
  if (job === 'tyres') return 'Tyres wear ' + Math.round(TYRE_SAVING * 100) + '% slower';
  return 'A car length better at the start';
}

const WON: Readonly<Record<JobId, string>> = {
  track: 'You know your way round now, and so do we.',
  tyres: 'That is how to look after them.',
  start: 'That is all the grip there is, and now you can feel it.',
};

export interface PracticeCardOptions {
  parent: HTMLElement;
  /** The engineer's first name, when they have one. */
  name: string | null;
  circuitId: string;
  laps: JobLaps;
  /** What to press for "skip this". */
  key: () => string;
  /** Jobs already done earlier in the weekend. */
  done: readonly JobId[];
  onEarned: (job: JobId) => void;
  onEnd: () => void;
}

/** Watches the player's laps in a practice session and hands out the jobs. */
export class PracticeCard {
  private readonly card: TaskCard<{ lap: number }>;
  private before = { lap: 0, outLap: true, inPits: true, off: false, timed: 0 };
  private expected = 0;
  /** The lap just finished, waiting for the job that is up to look at it. */
  private lap: PracticeLap | null = null;

  constructor(opts: PracticeCardOptions) {
    const run = new PracticeRun(opts.laps);
    const left = JOB_IDS.filter((j) => !opts.done.includes(j));
    this.card = new TaskCard({
      parent: opts.parent,
      key: opts.key,
      label: opts.name ? opts.name + ', your engineer' : 'Your engineer',
      tasks: left.map((job) => ({
        title: NAME[job],
        begin: () => run.begin(job),
        say: () => run.say(),
        short: () => run.short(this.expected),
        done: () => {
          const l = this.lap;
          this.lap = null;
          if (!l || !run.lap(l)) return false;
          opts.onEarned(job);
          return true;
        },
        won: () => WON[job] + ' ' + jobWorth(job, opts.circuitId) + ', this weekend.',
      })),
      end: {
        title: 'That is all we needed',
        text: () => 'Stay out as long as you like, or bring practice to an end.',
        actions: [{ label: 'End practice', cls: 'primary', key: true, run: opts.onEnd }],
      },
    });
  }

  /** Once a frame while the session is on screen. */
  update(engine: RaceEngine, now: number): void {
    const p = engine.playerCar;
    if (!p) return;
    const b = this.before;
    if (p.lap > b.lap && !b.inPits && !p.inPitLane) {
      this.lap = {
        time: p.lastLapTime,
        outLap: b.outLap,
        clean: b.outLap ? !b.off : p.lapHistory.length > b.timed,
        wet: engine.weather.wetness > 0.15,
      };
    }
    b.lap = p.lap;
    b.outLap = p.onOutLap;
    b.inPits = p.inPitLane;
    b.off = p.currentLapInvalidated;
    b.timed = p.lapHistory.length;
    // Early in a lap the guess swings about too much to be worth reading.
    this.expected = p.onOutLap || p.bestLapTime <= 0 || p.currentSectorIndex === 0
      ? 0 : p.bestLapTime + p.deltaToBest(engine.time);
    this.card.update({ lap: p.lap }, now);
  }

  /** The pad's way past a job. */
  press(): void { this.card.press(); }

  dispose(): void { this.card.dispose(); }
}

/** Before practice, what there is to earn. After it, what was earned. */
export function practiceJobs(
  host: HTMLElement, opts: { circuitId: string; done: readonly JobId[]; practice: boolean },
): void {
  const list = opts.practice ? JOB_IDS : opts.done;
  if (list.length === 0) return;
  const box = el('div', 'wk-jobs', host);
  el('div', 'wk-jobs-title', box, opts.practice ? 'Three jobs for practice' : 'What practice gave you');
  for (const job of list) {
    const done = opts.done.includes(job);
    const row = el('div', 'wk-job' + (done ? ' done' : ''), box);
    el('b', '', row, NAME[job]);
    el('span', '', row, done ? 'Done' : WHAT[job]);
    el('span', 'wk-job-worth', row, jobWorth(job, opts.circuitId));
  }
  el('p', 'wk-jobs-note', box, opts.practice
    ? 'Each one counts for this weekend. Skip practice and you race the car you have, like everybody else.'
    : 'It lasts until the end of this weekend.');
}
