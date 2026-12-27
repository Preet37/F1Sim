/**
 * Do the eight moments of the story start as written, and can they be won?
 *
 *   npm run probe:storymoments                 the checks, and a short table
 *   RUNS=12 MOMENTS=3,5 npm run probe:storymoments -- table    only a table
 *
 * Every moment is played by the computer in the real engine, so this takes two
 * or three minutes. Two processes at most.
 */
import { spawn } from 'node:child_process';
import { CHAPTERS } from '../src/story/index';
import type { AIDifficultyId } from '../src/ai/AIVehicleController';
import { emptySave, runMoment, type Player } from './lib/momentRun';

/** Who plays, and against what. The first pair is the one the moments are tuned for. */
export const PAIRS: readonly { player: Player; rivals: AIDifficultyId }[] = [
  { player: { name: 'competent', level: 60, boxAfterRainS: 14 }, rivals: 'medium' },
  { player: { name: 'casual', level: 30, boxAfterRainS: 30 }, rivals: 'easy' },
  { player: { name: 'sharp', level: 85, boxAfterRainS: 6 }, rivals: 'hard' },
  { player: { name: 'casual', level: 30, boxAfterRainS: 30 }, rivals: 'medium' },
];

interface Job { moment: number; pair: number; seed: number; gap?: number }
export interface Row extends Job {
  place: number | null; goal: boolean; extra: boolean[]; flags: string[]; points: number;
  seconds: number; cues: string[]; penalty: number; out: string;
}

async function work(jobs: Job[]): Promise<void> {
  for (const job of jobs) {
    const m = CHAPTERS[job.moment - 1].moment;
    const { player, rivals } = PAIRS[job.pair];
    const run = await runMoment(m, emptySave({ gap: job.gap ?? 11 }), rivals, job.seed, player);
    const d = run.director;
    const row: Row = {
      ...job, place: d.result?.place ?? null, goal: !!d.result?.goal, extra: d.result?.extra ?? [], flags: d.result?.flags ?? [],
      points: d.result?.points ?? 0, seconds: Math.round(run.engine.time),
      cues: d.said.map((s) => Math.round(s.atS) + ' ' + Object.values(s.cue).join(' ')),
      penalty: d.car.penaltySeconds, out: d.car.retirementReason,
    };
    process.stdout.write(JSON.stringify(row) + '\n');
  }
}

/** Runs the jobs in at most two processes, and hands back what they printed. */
function spread(jobs: Job[], onRow: (r: Row) => void): Promise<void> {
  const waiting = jobs.slice();
  const one = (): Promise<void> => new Promise((resolve, reject) => {
    const job = waiting.shift();
    if (!job) { resolve(); return; }
    const p = spawn(process.execPath, [...process.execArgv, process.argv[1], 'work', JSON.stringify([job])], { stdio: ['ignore', 'pipe', 'inherit'] });
    let out = '';
    p.stdout.on('data', (d: Buffer) => { out += d.toString(); });
    p.on('close', (code) => {
      if (code !== 0) { reject(new Error('worker ended with ' + code)); return; }
      for (const line of out.split('\n')) if (line.startsWith('{')) onRow(JSON.parse(line) as Row);
      one().then(resolve, reject);
    });
  });
  return Promise.all([one(), one()]).then(() => undefined);
}

const share = (n: number, of: number): string => (of === 0 ? '-' : Math.round((100 * n) / of) + '%').padStart(5);

function table(rows: Row[]): void {
  console.log('\n moment            player on rivals       runs  goal  ext1  ext2   place (median)   points  seconds');
  for (let m = 1; m <= CHAPTERS.length; m++) {
    for (let p = 0; p < PAIRS.length; p++) {
      const r = rows.filter((x) => x.moment === m && x.pair === p);
      if (r.length === 0) continue;
      const places = r.map((x) => x.place ?? 99).sort((a, b) => a - b);
      const mean = (f: (x: Row) => number): number => r.reduce((n, x) => n + f(x), 0) / r.length;
      console.log(' ' + (m + ' ' + CHAPTERS[m - 1].id).padEnd(10) + CHAPTERS[m - 1].moment.circuit.padEnd(13)
        + (PAIRS[p].player.name + ' on ' + PAIRS[p].rivals).padEnd(20) + String(r.length).padStart(4)
        + share(r.filter((x) => x.goal).length, r.length) + ' ' + share(r.filter((x) => x.extra[0]).length, r.length)
        + ' ' + share(r.filter((x) => x.extra[1]).length, r.length)
        + ('P' + places.join(',')).padStart(28).slice(0, 44) + mean((x) => x.points).toFixed(1).padStart(8) + mean((x) => x.seconds).toFixed(0).padStart(7)
        + (r.some((x) => x.out) ? '  out: ' + r.filter((x) => x.out).map((x) => x.out).join(', ') : ''));
    }
  }
}

async function main(): Promise<void> {
  const [mode, arg] = process.argv.slice(2);
  if (mode === 'work') { await work(JSON.parse(arg) as Job[]); return; }
  const runs = Number(process.env.RUNS ?? 6);
  const which = (process.env.MOMENTS ?? '1,2,3,4,5,6,7,8').split(',').map(Number);
  const pairs = (process.env.PAIRS ?? '0').split(',').map(Number);
  const gap = process.env.GAP ? Number(process.env.GAP) : undefined;
  const jobs: Job[] = [];
  for (const moment of which) for (const pair of pairs) for (let s = 0; s < runs; s++) jobs.push({ moment, pair, seed: 101 + s * 17, gap });
  const rows: Row[] = [];
  await spread(jobs, (r) => { rows.push(r); if (process.env.VERBOSE) console.log(JSON.stringify(r)); });
  table(rows);
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
