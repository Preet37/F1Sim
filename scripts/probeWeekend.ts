/**
 * The rules of a race weekend that the season probe does not reach: the jobs in
 * practice and what they pay, a race that was left part-way, sprints,
 * and what one engine too many costs.
 *
 * Run: npm run probe:weekend
 */

import { CIRCUITS } from '../src/data/tracks/circuits';
import {
  JOB_IDS, PACE_WINDOW, PracticeRun, jobLaps, readyFrom, type PracticeLap,
} from '../src/career/PracticeJobs';
import { gripGainS } from '../src/career/OnTrack';
import { Career } from '../src/career/Career';
import { decode, encode } from '../src/career/SaveCodec';
import { GRID_DROP, enginesAllowed, gridDrop, newEngines, nextEngineRound, runEngine } from '../src/career/Engines';
import { RACE_LUCK_S, racePaceS } from '../src/career/CarPace';
import { CAREER_WEEKEND, WEEKEND_PRESETS, weekendMinutes, weekendPlan } from '../src/career/Weekend';
import {
  championshipGrid, dropBack, hasSprint, mostStillToScore, recordRound, recordSprint, roundPoints, seasonComplete,
  simulateRound, simulateSprint, sprintGrid, sprintPoints, startSeason, type SprintResult,
} from '../src/career/Season';
import { TIER_CAR, createWorld, findTeam, performanceOf, raceSeats } from '../src/career/World';
import { TIER_ORDER } from '../src/data/roster';
import { Rng } from '../src/core/MathUtils';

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
    // Measured in the engine: out of the pits in 1.7 pole laps, and round again in 1.2.
    const all = laps.track + laps.tyres + laps.start;
    const longest = 2 + laps.tyres;
    const lastLapStarts = c.referencePoleTimeS * (1.7 + 1.2 * ((plan.length === 1 ? all : longest) - 2));
    for (const s of plan) {
      check(s.durationS > lastLapStarts, `${c.id} ${p.id}: ${s.name} is too short for its jobs`);
      check(s.durationS <= 660, `${c.id} ${p.id}: ${s.name} takes ${Math.round(s.durationS / 60)} minutes`);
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

// ---------------------------------------------------------------------------
// A race left part-way
// ---------------------------------------------------------------------------
{
  const world = createWorld(77);
  const season = startSeason(world);
  const all = raceSeats(world, 'F1').map((d) => d.id);
  const grid = championshipGrid(world, season, 'F1');
  const deal = new Rng(5);
  const order = all.map((id) => ({ id, at: deal.next() })).sort((a, b) => a.at - b.at).map((x) => x.id);
  const out = order.splice(6, 2);
  const run = (seed: number, left: number, from = order): string[] => {
    const r = simulateRound(world, season, 'F1', new Rng(seed), { wet: false, grid, from: { order: from, out, left } });
    check(r.order.length === all.length && new Set(r.order).size === all.length, 'a finished-off race lost somebody');
    check(out.every((id) => r.retired.includes(id)), 'a car that was out of the race came back into it');
    check(r.grid?.join() === grid.join(), 'a finished-off race forgot its grid');
    return r.order;
  };
  check(run(1, 0).join() === [...order, ...out].join(), 'with no laps left the order still changed');

  // The less there is left to run, the less moves.
  const moved = (left: number): number => {
    let sum = 0;
    for (let k = 0; k < 200; k++) {
      const got = run(100 + k, left).filter((id) => order.includes(id));
      sum += order.reduce((a, id, i) => a + Math.abs(got.indexOf(id) - i), 0) / order.length;
    }
    return sum / 200;
  };
  const [little, half, most] = [moved(0.1), moved(0.5), moved(0.9)];
  check(little < half && half < most, `places moved with 10, 50 and 90% left: ${little.toFixed(1)} ${half.toFixed(1)} ${most.toFixed(1)}`);
  check(little < 1.5, `with a tenth of the race left a car still moves ${little.toFixed(1)} places`);

  // Being further up when you leave is worth something, and is not a win kept safe.
  const slowest = raceSeats(world, 'F1').map((d) => ({ id: d.id, s: racePaceS(performanceOf(findTeam(world, d.teamId)!), d) }))
    .filter((d) => order.includes(d.id)).sort((a, b) => a.s - b.s)[0].id;
  const others = order.filter((id) => id !== slowest);
  const mean = (at: number, left: number): number => {
    const from = [...others.slice(0, at), slowest, ...others.slice(at)];
    let sum = 0;
    for (let k = 0; k < 200; k++) sum += run(500 + k, left, from).indexOf(slowest) + 1;
    return sum / 200;
  };
  check(mean(2, 0.5) < mean(12, 0.5) - 3, 'the place a race was left in hardly matters');
  check(mean(0, 0.9) > 6, `the slowest car, leading on the first lap, finishes ${mean(0, 0.9).toFixed(1)} if its driver leaves`);
}

// ---------------------------------------------------------------------------
// Sprints
// ---------------------------------------------------------------------------

// Which rounds, and who starts where.
{
  const f1 = Array.from({ length: 24 }, (_, r) => r).filter((r) => hasSprint('F1', r));
  check(f1.join() === '1,5,9,13,17,21', `Formula 1 sprints at rounds ${f1.map((r) => r + 1).join()}`);
  check(hasSprint('F2', 0) && hasSprint('F3', 0) && hasSprint('F2', 7), 'a junior round has no sprint');
  const quali = Array.from({ length: 22 }, (_, i) => 'd' + i);
  for (const [tier, n] of [['F1', 0], ['F2', 10], ['F3', 12]] as const) {
    const g = sprintGrid(tier, quali);
    check(g.every((id, i) => id === quali[i < n ? n - 1 - i : i]), `${tier}: the sprint grid is ${g.slice(0, 13).join()}`);
  }
}

// What it does to the length of a weekend.
for (const tier of TIER_ORDER) {
  for (const c of CIRCUITS) {
    for (const p of WEEKEND_PRESETS) {
      const opts = { ...CAREER_WEEKEND, ...p.set };
      const without = weekendPlan(tier, 22, opts, c);
      const plan = weekendPlan(tier, 22, opts, c, true);
      const where = `${tier} ${c.id} ${p.id}`;
      const races = plan.filter((s) => s.kind === 'race');
      check(races.length === 2 && races[0].sprint !== undefined && races[1].sprint === undefined
        && plan.at(-1) === races[1], `${where}: the sprint is not the race before the last`);
      check(races[0].laps < races[1].laps, `${where}: a ${races[0].laps}-lap sprint before a ${races[1].laps}-lap race`);
      check(plan.filter((s) => s.kind === 'qualifying').length === without.filter((s) => s.kind === 'qualifying').length,
        `${where}: the sprint changed qualifying`);
      if (p.id !== 'quick') {
        check(races[0].sprint === 'drive', `${where}: the sprint is not driven`);
        continue;
      }
      check(races[0].sprint === (tier === 'F1' ? 'drive' : 'paper'), `${where}: the sprint is ${races[0].sprint}`);
      const [a, b] = [weekendMinutes(plan, c.referencePoleTimeS), weekendMinutes(without, c.referencePoleTimeS)];
      check(a <= b, `${where}: the sprint makes a quick weekend ${a} minutes instead of ${b}`);
    }
  }
}

// The points, once each, however the sprint was run.
for (const tier of TIER_ORDER) {
  const world = createWorld(31);
  const season = startSeason(world);
  const ts = season.tiers[tier];
  const rng = new Rng(9);
  const expected = new Map(ts.standings.map((e) => [e.driverId, 0]));
  const teamOf = new Map(ts.standings.map((e) => [e.driverId, e.teamId]));
  const car = TIER_CAR[tier];
  const lapPoint = car.fastestLapPoint ? 1 : 0;
  let sprints = 0;
  let most = mostStillToScore(world, season, tier);
  while (!seasonComplete(world, season, tier)) {
    const n = ts.round;
    let ahead: SprintResult | undefined;
    // Every other sprint is run on its own first, the way a driven one is.
    if (hasSprint(tier, n) && n % 8 < 4) {
      ahead = simulateSprint(world, season, tier, rng, { grid: championshipGrid(world, season, tier) });
      recordSprint(season, tier, ahead);
      check(mostStillToScore(world, season, tier) === most - car.sprintPoints[0] - lapPoint,
        `${tier}: a sprint that is over still counts as points to win`);
    }
    const r = simulateRound(world, season, tier, rng);
    check((r.sprint !== undefined) === (hasSprint(tier, n) && !ahead), `${tier} round ${n + 1}: a sprint is missing, or run twice`);
    recordRound(season, tier, r);
    check((r.sprint !== undefined) === hasSprint(tier, n), `${tier} round ${n + 1}: the sprint is not in the result`);
    check(!ahead || r.sprint === ahead, `${tier} round ${n + 1}: the sprint that was run was replaced`);
    check(ts.sprint === undefined, `${tier} round ${n + 1}: the sprint was not cleared`);
    if (r.sprint) {
      sprints++;
      const s = r.sprint;
      check(new Set(s.order).size === ts.standings.length, `${tier} round ${n + 1}: the sprint lost somebody`);
      const quali = ahead ? null : r.grid!;
      if (quali) check(s.grid.join() === sprintGrid(tier, quali).join(), `${tier} round ${n + 1}: the wrong sprint grid`);
      s.order.forEach((id, i) => {
        const out = s.retired.includes(id);
        const want = out ? 0 : (car.sprintPoints[i] ?? 0) + (lapPoint && s.fastestLapDriverId === id && i < 10 ? 1 : 0);
        check(sprintPoints(tier, s, id) === want, `${tier} round ${n + 1}: P${i + 1} in the sprint scored ${sprintPoints(tier, s, id)}`);
      });
    }
    for (const id of expected.keys()) expected.set(id, expected.get(id)! + roundPoints(tier, r, id));
    const now = mostStillToScore(world, season, tier);
    check(most - now === car.points[0] + lapPoint + (r.sprint ? car.sprintPoints[0] + lapPoint : 0),
      `${tier} round ${n + 1}: ${most - now} fewer points left to win`);
    most = now;
  }
  check(most === 0, `${tier}: ${most} points left to win after the last race`);
  check(sprints === (tier === 'F1' ? Math.floor((ts.round + 2) / 4) : ts.round), `${tier}: ${sprints} sprints in ${ts.round} rounds`);
  for (const e of ts.standings) {
    check(e.points === expected.get(e.driverId), `${tier} ${e.driverId}: ${e.points} points in the table, ${expected.get(e.driverId)} won`);
    const wins = ts.results.filter((r) => r.order[0] === e.driverId).length;
    check(e.wins === wins, `${tier} ${e.driverId}: ${e.wins} wins from ${wins} main races`);
  }
  for (const [team, pts] of Object.entries(ts.constructorPoints)) {
    const sum = [...expected].reduce((a, [id, p]) => a + (teamOf.get(id) === team ? p : 0), 0);
    check(pts === sum, `${tier} ${team}: ${pts} points for the team, ${sum} for its drivers`);
  }
}

// Starting the sprint in reverse is worth something to whoever qualified tenth.
{
  const world = createWorld(12);
  const season = startSeason(world);
  const grid = championshipGrid(world, season, 'F2');
  let front = 0; let back = 0;
  for (let k = 0; k < 300; k++) {
    const s = simulateSprint(world, season, 'F2', new Rng(k), { grid });
    const f = simulateRound(world, season, 'F2', new Rng(k), { grid });
    front += s.order.indexOf(grid[9]); back += f.order.indexOf(grid[9]);
  }
  check(front < back - 150, 'starting a sprint first is no better than starting tenth');
}

// ---------------------------------------------------------------------------
// Engines and the grid
// ---------------------------------------------------------------------------
{
  const RACES = 11;
  const allowed = enginesAllowed(RACES);
  check(allowed === 3, `${allowed} engines are allowed for ${RACES} races`);

  // A season of engines that last, and one that breaks in every round in turn.
  const season = (breaks: number): { used: number; drops: number[] } => {
    const e = newEngines(2026);
    const drops: number[] = [];
    for (let r = 0; r < RACES; r++) {
      const d = gridDrop(e, r, RACES);
      if (d) drops.push(r);
      check(d === 0 || d === GRID_DROP, `an engine costs ${d} places`);
      const due = nextEngineRound(e, r, RACES);
      const fitted = runEngine(e, r === breaks, r + 1, RACES);
      if (r !== breaks) check(fitted === (due === r + 1), `round ${r + 1}: the engine was ${fitted ? '' : 'not '}changed, and was due in ${due}`);
    }
    return { used: e.used, drops };
  };
  const good = season(-1);
  check(good.used === allowed && good.drops.length === 0, `engines that last: ${good.used} used, ${good.drops.length} penalties`);
  for (let r = 0; r < RACES - 1; r++) {
    const s = season(r);
    check(s.used <= allowed + 1 && s.drops.length === Math.max(0, s.used - allowed),
      `an engine that breaks in round ${r + 1}: ${s.used} used, penalties in ${s.drops.join()}`);
  }
  check(season(1).drops.length === 1, 'losing an engine in the second race costs nothing all season');
  check(season(RACES - 1).drops.length === 0, 'an engine that breaks in the last race is punished');

  const grid = Array.from({ length: 22 }, (_, i) => 'd' + i);
  for (const [at, to] of [[0, 5], [7, 12], [18, 21], [21, 21]]) {
    const g = dropBack(grid, 'd' + at, GRID_DROP);
    check(g.indexOf('d' + at) === to && new Set(g).size === 22, `from P${at + 1} a penalty leads to P${g.indexOf('d' + at) + 1}`);
    check(g.filter((x) => x !== 'd' + at).join() === grid.filter((x) => x !== 'd' + at).join(), 'a penalty shuffled the others');
  }

  // In a career: the owner loses the places in the main race, once, and nobody else does.
  const own = (seed: number): Career => Career.createMyTeam({
    firstName: 'Probe', lastName: 'Owner', nationality: 'United Kingdom', raceNumber: 47, seed,
    team: { name: 'Probe Racing', shortName: 'Probe', code: 'PRB', baseCountry: 'United Kingdom',
      colour: 0x0f4d35, accent: 0xe0a72c, trim: 0xe8e0d0, liveryFamily: 'halo', liveryFinish: 'satin', liveryMark: 3 },
    teammate: Career.freeAgentsFor(seed)[2], powerUnitId: 'redbull-ford',
  });
  const c = own(8);
  const me = c.state.playerDriverId;
  check(!c.fitNewEngine().ok, 'a new engine can be swapped for another new one');
  // Three engines gone by the fifth race, whatever the season does.
  const race = (broke: boolean): void => {
    const r = c.simulatePlayerRound();
    r.engineBroke = broke;
    c.recordPlayerRound(r);
  };
  race(true); race(false);
  check(c.engines()!.used === 2 && c.engines()!.nextCosts === 0, 'the second engine is not free');
  check(c.fitNewEngine().ok && c.engines()!.used === 3 && c.gridDrop === 0, 'the third engine is not free');
  race(false);
  check(c.engines()!.nextCosts === GRID_DROP, 'the engine over the limit is not announced');
  c.state.weekendInProgress = { round: c.round } as never;
  check(!c.fitNewEngine().ok, 'an engine can be changed in the middle of a weekend');
  c.state.weekendInProgress = undefined;
  check(c.fitNewEngine().ok && c.gridDrop === GRID_DROP, 'the engine over the limit costs nothing');
  const running = { index: 2, lap: 3, laps: 9, order: [me], out: [], wet: false };
  c.state.weekendInProgress = { circuitId: c.currentCircuitId, round: c.round, index: 2, sessions: [],
    qualifyingGrid: ['PLAYER'], qualifyingSurvivors: [], qualifyingBarred: [], restarts: 1, running, jobs: ['track'] };
  const back = decode(encode(c.state));
  check(back.ok, 'a career in the middle of a race does not load');
  if (back.ok) {
    const w = back.state.weekendInProgress;
    check(new Career(back.state).gridDrop === GRID_DROP, 'the penalty is lost when the career is saved');
    check(JSON.stringify(w?.running) === JSON.stringify(running) && w?.restarts === 1 && w?.jobs?.[0] === 'track',
      'a race that was left, the restarts or the practice jobs are lost when the career is saved');
  }
  c.state.weekendInProgress = undefined;
  const quali = championshipGrid(c.world, c.season, 'F1');
  const front = [me, ...quali.filter((id) => id !== me)];
  const r = c.simulatePlayerRound({ grid: front });
  check(r.grid!.indexOf(me) === GRID_DROP && r.poleDriverId === me, `pole with a penalty starts P${r.grid!.indexOf(me) + 1}`);
  check(c.simulatePlayerSprint(front).grid[0] === me, 'the penalty was taken in the sprint');
  c.recordPlayerRound(r);
  check(c.gridDrop === 0, 'one engine was punished twice');
  while (!c.seasonComplete) race(false);
  c.endSeason();
  check(c.engines()!.used === 1 && c.gridDrop === 0, 'last season\'s engines are still being counted');

  // How often it happens to somebody who changes nothing.
  let seasons = 0; let punished = 0;
  for (let k = 0; k < 12; k++) {
    const x = own(400 + k * 17);
    for (let s = 0; s < 3; s++, seasons++) {
      let hit = false;
      while (!x.seasonComplete) { hit ||= x.gridDrop > 0; x.recordPlayerRound(x.simulatePlayerRound()); }
      if (hit) punished++;
      x.endSeason();
    }
  }
  console.log(`engines: a grid penalty in ${punished} of ${seasons} seasons`);
  check(punished > 0 && punished < seasons * 0.6, `${punished} of ${seasons} seasons have a grid penalty`);
  const junior = Career.create({ firstName: 'Probe', lastName: 'Junior', nationality: 'United Kingdom', seed: 3 });
  check(junior.engines() === null && junior.gridDrop === 0, 'a driver who owns no team counts engines');
}

if (failures.length > 0) {
  console.error(`\n${failures.length} failure(s):`);
  for (const f of failures) console.error('  - ' + f);
  process.exit(1);
}
console.log('probe:weekend OK');
