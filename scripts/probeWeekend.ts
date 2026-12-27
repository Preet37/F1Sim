/**
 * The rules of a race weekend that the season probe does not reach: the jobs in
 * practice and what they pay.
 *
 * Run: npm run probe:weekend
 */

import { CIRCUITS } from '../src/data/tracks/circuits';
import {
  JOB_IDS, PACE_WINDOW, PracticeRun, jobLaps, jobsTimeS, readyFrom, type PracticeLap,
} from '../src/career/PracticeJobs';
import { gripGainS } from '../src/career/OnTrack';
import { RACE_LUCK_S } from '../src/career/CarPace';
import { CAREER_WEEKEND, WEEKEND_PRESETS, weekendPlan } from '../src/career/Weekend';

const failures: string[] = [];
function check(ok: boolean, msg: string): void { if (!ok) failures.push(msg); }

const lap = (time: number, over: Partial<PracticeLap> = {}): PracticeLap =>
  ({ time, outLap: false, clean: true, wet: false, ...over });
const out = lap(0, { outLap: true });

// ---------------------------------------------------------------------------
// Practice jobs
// ---------------------------------------------------------------------------
{
  const run = new PracticeRun({ track: 3, tyres: 3, start: 1 });
  run.begin('track');
  check(!run.lap(out) && !run.lap(lap(95)), 'learning the track finished early');
  check(!run.lap(lap(90, { clean: false })), 'a lap off the road counted as a clean one');
  check(run.lap(lap(94)), 'three clean laps did not finish learning the track');

  run.begin('tyres');
  // The laps already driven set the pace: 94 seconds, give or take the window.
  check(!run.lap(lap(94 * (1 + PACE_WINDOW * 0.9))), 'one lap finished a run of three');
  check(!run.lap(lap(94 * (1 - PACE_WINDOW * 0.9))), 'two laps finished a run of three');
  check(!run.lap(lap(94, { clean: false })), 'a lap off the road finished the tyre run');
  check(run.lap(lap(94)), 'three laps in the window did not finish the tyre run');

  run.begin('tyres');
  run.lap(lap(94));
  const before = run.short(0);
  check(!run.lap(lap(90)), 'a lap four seconds quicker counted as steady');
  check(run.short(0) !== before && run.short(0).startsWith('0 of 3'), 'a lap out of the window did not start the run again');
  check(!run.lap(lap(90)) && !run.lap(lap(90)) && run.lap(lap(90)), 'the window did not follow the quicker lap');

  run.begin('start');
  check(!run.lap(lap(90)), 'equalling the target beat it');
  check(!run.lap(lap(89, { clean: false })), 'a lap off the road beat the target');
  check(!run.lap(lap(100, { wet: true })), 'the first wet lap was compared with a dry one');
  check(run.lap(lap(99, { wet: true })), 'a quicker wet lap did not beat the wet target');

  const fresh = new PracticeRun({ track: 2, tyres: 2, start: 1 });
  fresh.begin('start');
  check(!fresh.lap(out) && !fresh.lap(lap(90)) && fresh.lap(lap(89.9)), 'a qualifying run with no earlier lap goes wrong');
}

// Everything the engineer asks for can be done in the only practice of a weekend.
for (const c of CIRCUITS) {
  for (const p of WEEKEND_PRESETS) {
    const plan = weekendPlan('F1', 22, { ...CAREER_WEEKEND, ...p.set }, c).filter((s) => s.kind === 'practice');
    const laps = jobLaps(plan.length);
    if (plan.length === 1) {
      check(plan[0].durationS >= jobsTimeS(c.referencePoleTimeS), `${c.id} ${p.id}: practice is too short for its jobs`);
    } else {
      // One job a session: out of the pits, a lap to set a pace, and the run.
      const need = c.referencePoleTimeS * (1.5 + 1.24 * (Math.max(laps.track - 1, laps.tyres) - 1));
      for (const s of plan) check(s.durationS >= need, `${c.id} ${p.id}: ${s.name} is too short for one job`);
    }
  }
}

// Each job pays something, nothing else does, and skipping them all is a fair choice.
{
  const none = readyFrom([]);
  check(none.grip === 0 && none.wear === 1 && none.launch === 0, 'a car is given something for no practice at all');
  for (const j of JOB_IDS) {
    const r = readyFrom([j]);
    const paid = [r.grip > 0, r.wear < 1, r.launch > 0].filter(Boolean).length;
    check(paid === 1, `${j} pays ${paid} rewards`);
  }
  for (const c of CIRCUITS) {
    const s = gripGainS(c.id, readyFrom(JOB_IDS).grip);
    check(s >= 0.1 && s <= RACE_LUCK_S / 5, `${c.id}: learning the track is worth ${s.toFixed(2)} s a lap`);
  }
}

if (failures.length > 0) {
  console.error(`\n${failures.length} failure(s):`);
  for (const f of failures) console.error('  - ' + f);
  process.exit(1);
}
console.log('probe:weekend OK');
