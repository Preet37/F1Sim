/**
 * Do the sixteen moments of the story start as written, and can they be won?
 *
 *   npm run probe:storymoments                 the checks, and one race of each moment
 *   RUNS=7 MOMENTS=3,5 PAIRS=0,1 npm run probe:storymoments -- table    how often the goals are met
 *   npm run probe:storymoments -- laps         the times to beat, for src/story/lapTimes.ts
 *
 * ON PAPER: every start is built and compared with the script; every goal is
 * asked about races that were ended by hand, won, lost and crashed; every cue
 * is given its reason, twice. IN PLAY: the computer drives the player's car
 * through each moment in the real engine. Two processes at most, and two or
 * three minutes on a quiet machine.
 */
import { spawn } from 'node:child_process';
import { CHAPTERS } from '../src/story/index';
import type { AIDifficultyId } from '../src/ai/AIVehicleController';
import { LAPS } from '../src/story/lapTimes';
import { flyingLaps, lapTable } from './lib/flyingLaps';
import { checkCues, checkGoals, checkSaid, checkSeason, checkStart, type Report } from './lib/momentChecks';
import { boxDelayFor, emptySave, levelFor, runMoment, type Player } from './lib/momentRun';

/** Who plays, and against what. The first pair is the one the moments are tuned for. */
export const PAIRS: readonly { player: Player; rivals: AIDifficultyId }[] = [
  { player: { name: 'competent', level: 60, boxAfterRainS: 14 }, rivals: 'medium' },
  { player: { name: 'casual', level: 30, boxAfterRainS: 30 }, rivals: 'easy' },
  { player: { name: 'sharp', level: 85, boxAfterRainS: 6 }, rivals: 'hard' },
  { player: { name: 'casual', level: 30, boxAfterRainS: 30 }, rivals: 'medium' },
];

/** The notes of `StrategyWatch`. */
const STRATEGY = ['rival-in', 'rival-out', 'stop-in', 'net', 'pace', 'mate', 'team-points', 'replan'];

interface Job { moment: number; pair: number; run: number; gap?: number }
export interface Row extends Job {
  place: number | null; goal: boolean; extra: boolean[]; flags: string[]; points: number;
  seconds: number; cues: { at: string; atS: number; id?: string; n?: number }[]; penalty: number; out: string; wall: string[];
}

async function work(jobs: Job[]): Promise<void> {
  for (const job of jobs) {
    const m = CHAPTERS[job.moment - 1].moment;
    const { player, rivals } = PAIRS[job.pair];
    const run = await runMoment(m, emptySave({ gap: job.gap ?? 11 }), rivals, 101 + job.run * 17, { ...player, level: levelFor(player, job.run), boxAfterRainS: boxDelayFor(player, job.run) });
    const d = run.director;
    const row: Row = {
      ...job, place: d.result?.place ?? null, goal: !!d.result?.goal, extra: d.result?.extra ?? [], flags: d.result?.flags ?? [],
      points: d.result?.points ?? 0, seconds: Math.round(run.engine.time),
      cues: d.said.map((s) => ({ ...s.cue, atS: Math.round(s.atS) })),
      penalty: d.car.penaltySeconds, out: d.car.retirementReason, wall: [...run.wall],
    };
    process.stdout.write(JSON.stringify(row) + '\n');
  }
}

/** Starts this file again with other words, at most two at a time, and hands back what they printed. */
function spread(calls: string[][], onLine: (line: string) => void): Promise<void> {
  const waiting = calls.slice();
  const one = (): Promise<void> => new Promise((resolve, reject) => {
    const call = waiting.shift();
    if (!call) { resolve(); return; }
    const p = spawn(process.execPath, [...process.execArgv, process.argv[1], ...call], { stdio: ['ignore', 'pipe', 'inherit'] });
    let out = '';
    p.stdout.on('data', (d: Buffer) => { out += d.toString(); });
    p.on('close', (code) => {
      if (code !== 0) { reject(new Error(call.join(' ') + ' ended with ' + code)); return; }
      for (const line of out.split('\n')) if (line.startsWith('{')) onLine(line);
      one().then(resolve, reject);
    });
  });
  return Promise.all(process.env.PROCS === '1' ? [one()] : [one(), one()]).then(() => undefined);
}

async function play(jobs: Job[]): Promise<Row[]> {
  const rows: Row[] = [];
  await spread(jobs.map((j) => ['work', JSON.stringify([j])]), (line) => {
    rows.push(JSON.parse(line) as Row);
    if (process.env.VERBOSE) console.log(line);
  });
  return rows;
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

interface Look { checks: number; failures: string[] }

/** Everything about these moments that can be checked without a race. */
function look(which: number[]): Look {
  const failures: string[] = [];
  let checks = 0;
  const report: Report = (ok, what) => { checks++; if (!ok && !failures.includes(what)) failures.push(what); };
  for (const i of which) {
    const { moment } = CHAPTERS[i - 1];
    checkStart(moment, report);
    checkGoals(moment, report);
    checkCues(moment, report);
  }
  if (which.includes(7)) {
    // The table in lapTimes.ts was driven once. The cars and the drivers may have changed since.
    const now = flyingLaps(50);
    const off = Object.entries(LAPS).map(([code, t]) => (now[code] ?? 0) - t[2]);
    report(off.every((d) => Math.abs(d) < 0.4), 'the times to beat are not what the cars do now: run `npm run probe:storymoments -- laps`');
  }
  return { checks, failures };
}

async function main(): Promise<void> {
  const [mode, arg] = process.argv.slice(2);
  if (mode === 'work') { await work(JSON.parse(arg) as Job[]); return; }
  if (mode === 'look') { console.log(JSON.stringify(look(arg.split(',').map(Number)))); return; }
  if (mode === 'laps') {
    for (const [code, t] of Object.entries(lapTable())) console.log('  ' + code + ': [' + t.map((x) => x.toFixed(2)).join(', ') + '],');
    return;
  }
  const list = (s: string): number[] => s.split(',').map(Number);
  const which = list(process.env.MOMENTS ?? CHAPTERS.map((_, i) => i + 1).join(','));
  if (mode === 'table') {
    const gap = process.env.GAP ? Number(process.env.GAP) : undefined;
    const jobs: Job[] = [];
    for (const moment of which) for (const pair of list(process.env.PAIRS ?? '0')) for (let run = 0; run < Number(process.env.RUNS ?? 7); run++) jobs.push({ moment, pair, run, gap });
    table(await play(jobs));
    return;
  }

  const failures: string[] = [];
  let checks = 0;
  const report: Report = (ok, what) => { checks++; if (!ok) failures.push(what); };
  console.log('The last race, after five seasons:');
  for (const line of checkSeason(report)) console.log(line);
  await spread(which.map((m) => ['look', String(m)]), (line) => {
    const l = JSON.parse(line) as Look;
    checks += l.checks;
    failures.push(...l.failures);
  });
  const rows = await play(which.map((moment, i) => ({ moment, pair: 0, run: i % 7 })));
  for (const r of rows) {
    const { moment } = CHAPTERS[r.moment - 1];
    checkSaid(moment, r.cues, report, r.out);
    // The story has the radio: no talk about strategy over it, and no stop offered that its script does not know of.
    const over = r.wall.filter((k) => STRATEGY.includes(k) || (k === 'question' && moment.rainInS === undefined));
    report(over.length === 0, moment.id + ': the pit wall talks over the story: ' + over.join(', '));
    report(r.out !== 'Out of fuel', moment.id + ': the player runs out of fuel');
    report(r.goal === r.flags.includes(moment.after.find((a) => a.when === 'goal')?.flag ?? '') || !moment.after.some((a) => a.when === 'goal'), moment.id + ': the goal and its flag do not agree');
  }
  table(rows);
  console.log('\n' + checks + ' checks, ' + failures.length + ' failed');
  for (const f of failures) console.log('  FAIL ' + f);
  if (failures.length > 0) process.exitCode = 1;
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
