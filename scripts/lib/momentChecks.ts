import { loopDelta } from '../../src/core/MathUtils';
import type { CarEntry } from '../../src/race/CarEntry';
import { NO_AIDS } from '../../src/physics/DriverAids';
import { PHYSICS_DT } from '../../src/core/SimClock';
import { CHAPTERS, SEASON_TWO } from '../../src/story/index';
import type { StorySave } from '../../src/story/contracts';
import { READY_S } from '../../src/story/MomentDirector';
import { gapAfter, NEED_PLACES, needPlace, pointsFor, racePlaceFrom, RIVAL_POINTS, settleNeed } from '../../src/story/season';
import { allowed } from '../../src/story/only';
import { newStory, raced, rewind, turnPage, unlocked } from '../../src/story/saveStory';
import type { Goal, Moment, RadioCue } from '../../src/story/types';
import { buildMoment, emptySave, type MomentRun } from './momentRun';

/** What `probe:storymoments` looks at before it lets anybody drive. */

export type Report = (ok: boolean, what: string) => void;

/** A car, for the question whether two of them are in the same place. */
const CAR_M = 5.6, CAR_W = 2.0;
const GAP_S = 0.15;

const lapOf = (c: CarEntry, length: number): number => Math.floor(c.totalDistance / length) + 1;

function seasonSave(gap = 11): StorySave {
  const save = emptySave({ gap });
  settleNeed(save);
  return save;
}

const build = (m: Moment, save = seasonSave()): MomentRun => buildMoment(m, save, 'medium', 77);

// ---------------------------------------------------------------------------
// The start
// ---------------------------------------------------------------------------

/** Everything the script says about the first second, and the hand-over. */
export function checkStart(m: Moment, report: Report): void {
  const { engine, director: d } = build(m);
  const { track, cars } = engine;
  const me = d.car;
  const say = (ok: boolean, what: string): void => report(ok, m.id + ': ' + what);

  const chapter = CHAPTERS.findIndex((c) => c.moment === m) + 1, second = chapter > SEASON_TWO;
  const size = chapter <= 4 || second ? 20 : 19;
  say(cars.length === size, cars.length + ' cars, and there should be ' + size);
  say(me.driver.raceNumber === 19 && me.team.id === cars.find((c) => c.driver.code === (second ? 'WHI' : 'PET'))?.team.id || size === 19,
    'the player is not in the second Kestrel');
  say(new Set(cars.map((c) => c.driver.id)).size === cars.length, 'somebody is in the race twice');
  say(cars.every((c) => c.penaltySeconds === 0), 'a penalty is waiting');

  if (m.start === 'lap') {
    const times = cars.filter((c) => c !== me).map((c) => c.bestLapTime).sort((a, b) => a - b);
    say(times.every((t) => t > 60) && new Set(times).size === times.length, 'the times to beat are not all there');
    say(me.onOutLap && loopDelta(me.s, 0, track.length) > 200, 'the flying lap does not start before the line');
  } else {
    say(engine.config.laps === m.of, 'the race is ' + engine.config.laps + ' laps, not ' + m.of);
    say(d.placeOnRoad() === m.place, 'starts P' + d.placeOnRoad() + ', not P' + m.place);
    if (m.start === 'rolling') {
      const board = [...engine.standings];
      say(board.indexOf(me) === m.place - 1, 'the tower has the player in another place');
      say(board.every((c, i) => i === 0 || board[i - 1].totalDistance >= c.totalDistance), 'the tower is not in the order of the road');
    }
  }

  for (const n of m.near ?? []) {
    const c = cars.find((x) => x.driver.code === n.car);
    if (!c) { say(false, n.car + ' is not in the race'); continue; }
    say(Math.abs(d.gapTo(c) - n.gapS) <= GAP_S, n.car + ' is at ' + d.gapTo(c).toFixed(2) + ' s, not ' + n.gapS);
    if (n.tyre) say(c.compound === n.tyre && c.physics.rearTires.lapsOnSet === n.ageLaps, n.car + ' has other tyres on');
  }
  if (m.tyre && m.start === 'rolling') {
    say(me.compound === m.tyre.compound && me.physics.rearTires.lapsOnSet === m.tyre.ageLaps, 'the player has other tyres on');
  }

  for (const [i, a] of cars.entries()) {
    if (a.releaseTimer > 0 && m.start === 'lap') continue;
    say(Math.abs(a.lateral) < track.halfWidthAt(a.s) - CAR_W / 2, a.driver.code + ' does not start on the road');
    for (const b of cars.slice(i + 1)) {
      if (b.releaseTimer > 0 && m.start === 'lap') continue;
      say(!(Math.abs(loopDelta(a.s, b.s, track.length)) < CAR_M && Math.abs(a.lateral - b.lateral) < CAR_W),
        a.driver.code + ' and ' + b.driver.code + ' start in the same place');
    }
  }

  // A win gives the team back, so there cannot be one before there is a page that says so and a chance to use it.
  if (second && chapter < 15) {
    const first = Math.min(...cars.filter((c) => c !== me).map((c) => d.gapTo(c)));
    say(first <= -38, 'the race could be won, ' + first.toFixed(0) + ' s behind');
    say(cars.filter((c) => c.driver.code === 'WHI').every((c) => d.gapTo(c) - first > 34), 'the other Kestrel could win');
  }

  if (m.start !== 'rolling') return;
  const leader = Math.max(...cars.map((c) => c.totalDistance)), last = Math.min(...cars.map((c) => c.totalDistance));
  say(leader - last < track.length, 'somebody is a lap down before it starts');
  say(cars.every((c) => c.usedCompounds.length >= 2 && c.pitStops === 1), 'somebody still has to change tyres');
  const left = m.of * track.length - me.totalDistance;
  say(cars.every((c) => c.physics.fuelL > 0.0245 * track.referenceLapTime * 1.1 * (left / track.length)), 'somebody has not got the fuel to finish');

  // The computer drives to the hand-over, with the field round it.
  const c = engine.playerControls;
  const aids = { ...NO_AIDS };
  engine.playerAids = aids;
  while (d.handover > 0) {
    d.drive(PHYSICS_DT, c);
    engine.step();
    d.update(PHYSICS_DT);
  }
  d.drive(PHYSICS_DT, c);
  const i = track.indexAt(me.s);
  say(engine.time < READY_S + 0.1, 'the hand-over is late');
  say(lapOf(me, track.length) === m.lap && me.lap === m.lap, 'the player gets the car on lap ' + me.lap + ', not ' + m.lap);
  say(me.physics.speedMs > 45, 'the player gets the car at ' + (me.physics.speedMs * 3.6).toFixed(0) + ' km/h');
  say(Math.abs(me.lateral - track.lineOffset[i]) < 3, 'the player gets the car ' + (me.lateral - track.lineOffset[i]).toFixed(1) + ' m off the line');
  say(Math.abs(track.lineCurvature[i]) < 0.006, 'the player gets the car in a corner');
  say(engine.playerAids === aids, 'the player\'s own aids did not come back');
  say(me.physics.slipSteerBlend === 0, 'the computer is still holding the wheel');
  d.dispose();
}

// ---------------------------------------------------------------------------
// The goals
// ---------------------------------------------------------------------------

interface Ending {
  name: string;
  /** Where the player finishes, or right in front of or behind a car. */
  place?: number; before?: string; behind?: string;
  hit?: true; wall?: true; out?: true; lapped?: true; boxed?: 'first' | 'late';
  /** Still going round when the others have long been home. */
  late?: true;
  /** This car is in the wall, not at the flag. */
  gone?: string;
  /** This car wins, whatever else happens. */
  first?: string;
}

const HOME = 1000;

/** Writes the end of a race by hand, and lets the director judge it. */
function end(run: MomentRun, m: Moment, e: Ending): { place: number; order: CarEntry[] } {
  const { engine, director: d } = run;
  const me = d.car;
  const clock = engine as { time: number };
  clock.time = 200;
  d.drive(PHYSICS_DT, engine.playerControls);
  const tick = (): void => { for (let i = 0; i < 8; i++) d.update(PHYSICS_DT); };
  tick();
  const rest = engine.cars.filter((c) => c !== me).sort((a, b) => b.totalDistance - a.totalDistance);
  if (e.first) rest.unshift(...rest.splice(rest.findIndex((c) => c.driver.code === e.first), 1));
  const code = e.before ?? e.behind;
  let at = Math.min(rest.length, (e.place ?? 1) - 1);
  if (code) at = rest.findIndex((c) => c.driver.code === code) + (e.behind ? 1 : 0);
  const order = [...rest.slice(0, at), me, ...rest.slice(at)];

  if (e.hit) {
    // Into the back of somebody, who is therefore in front.
    const them = order[at === 0 ? 1 : at - 1];
    them.s = (me.s + 4) % engine.track.length;
    engine.onContact?.(me, them, 0.6);
  }
  if (e.wall) me.damage.hitsBy.solid++;
  const rivals = [m.goal, ...m.extra].flatMap((g) => (g.kind === 'boxBefore' ? [rest.find((c) => c.driver.code === g.car) as CarEntry] : []));
  if (e.boxed === 'late') for (const c of rivals) c.pitStops++;
  if (e.boxed) { me.inPitLane = true; tick(); me.inPitLane = false; }
  tick();

  if (m.start === 'lap') {
    const times = rest.map((c) => c.bestLapTime).sort((a, b) => a - b);
    me.onOutLap = false;
    if (e.wall) me.currentLapInvalidated = true;
    tick();
    d.talking = false;
    if (!e.out) me.bestLapTime = (times[at] ?? times[times.length - 1] + 2) - (times[at] ? 0.001 : 0);
    if (e.out) me.retire('Accident', engine.time, 0.8);
    tick();
    return { place: at + 1, order };
  }
  // Whoever was on the radio has finished.
  d.talking = false;
  order.forEach((c, i) => {
    if ((e.out || e.late) && c === me) return;
    if (c.driver.code === e.gone) { c.retire('Accident', engine.time, 0.8); return; }
    if (e.lapped && i > 0) {
      // The winner is home, everybody else is on the last lap, and the player has the flag a lap early.
      c.lap = m.of;
      c.totalDistance = c === me ? (m.of - 1) * engine.track.length + 3 : m.of * engine.track.length - 300 - i * 30;
      if (c === me) { c.finished = true; c.finishTime = HOME + 9; }
      return;
    }
    c.totalDistance = m.of * engine.track.length + 400 - i * 12;
    c.lap = m.of + 1;
    c.finished = true;
    c.finishTime = HOME + i;
  });
  if (e.out) me.retire('Accident', engine.time, 0.8);
  if (e.late) {
    me.lap = m.of; me.totalDistance = (m.of - 0.5) * engine.track.length;
    engine.raceControl.raceFinished = true;
    tick();
    clock.time += 151;
  }
  tick();
  return { place: at + 1, order };
}

/** Where a car finishes among those that got home. */
function placeIn(order: CarEntry[], code: string, e: Ending): number {
  if (e.gone === code) return 99;
  const home = order.filter((c) => c.driver.code !== e.gone && !((e.out || e.late) && c.driver.raceNumber === 19 && c === order.find((x) => x.isPlayer)));
  return home.findIndex((c) => c.driver.code === code) + 1;
}

/** The same question the director answers, asked of the finished order by somebody else. */
function expected(g: Goal, m: Moment, e: Ending, place: number, order: CarEntry[], need: number): boolean {
  const at = (c: string): number => order.findIndex((x) => x.driver.code === c) + 1;
  if (g.kind === 'team') return (place === 1 && !e.out && !e.late) || placeIn(order, g.car, e) === 1;
  if (e.out || e.late) return g.kind === 'boxBefore' && e.boxed === 'first';
  switch (g.kind) {
    case 'finish': return true;
    case 'place': case 'gridPlace': return place <= g.place;
    case 'need': return place <= need;
    case 'ahead': return place < at(g.car);
    case 'behind': return place > at(g.car);
    case 'clean': return m.start === 'lap' ? !e.wall : !e.hit && !(g.walls && e.wall);
    case 'boxBefore': return e.boxed === 'first';
  }
}

export function checkGoals(m: Moment, report: Report): void {
  const scene = CHAPTERS.find((c) => c.moment.id === m.id)!.after;
  const goals = [m.goal, ...m.extra];
  const endings: Ending[] = [{ name: 'wins', place: 1 }, { name: 'comes last', place: 19 }, { name: 'crashes', out: true }];
  if (m.start !== 'lap') endings.push({ name: 'is lapped', place: 99, lapped: true }, { name: 'is never home', place: 99, late: true });
  for (const a of m.after) if (a.car) endings.push({ name: 'wins without ' + a.car, place: 1, gone: a.car });
  for (const g of goals) {
    if (g.kind === 'place' || g.kind === 'gridPlace') endings.push({ name: 'P' + g.place, place: g.place }, { name: 'P' + (g.place + 1), place: g.place + 1 });
    if (g.kind === 'ahead' || g.kind === 'behind') endings.push({ name: 'just ahead of ' + g.car, before: g.car }, { name: 'just behind ' + g.car, behind: g.car });
    if (g.kind === 'team') endings.push({ name: 'is second to ' + g.car, place: 2, first: g.car }, { name: 'is second to another', place: 2, first: 'PET' }, { name: 'is out and ' + g.car + ' wins', out: true, first: g.car }, { name: 'is out and another wins', out: true, first: 'PET' });
    if (g.kind === 'clean') endings.push({ name: 'hits somebody', place: 3, hit: true }, { name: 'hits a wall', place: 3, wall: true });
    if (g.kind === 'boxBefore') endings.push({ name: 'pits first', place: 9, boxed: 'first' }, { name: 'pits late', place: 5, boxed: 'late' });
    if (g.kind === 'need') for (const p of [...NEED_PLACES, 7, 9]) endings.push({ name: 'P' + p, place: p });
  }
  const met = goals.map(() => ({ yes: 0, no: 0 }));
  const saves = m.goal.kind === 'need' ? [seasonSave(-20), seasonSave(4), seasonSave(7), seasonSave(30)] : [seasonSave()];
  for (const save of saves) for (const e of endings) {
    const run = build(m, save);
    const { place, order } = end(run, m, e);
    const d = run.director;
    const r = d.result;
    const who = m.id + ', ' + e.name + (saves.length > 1 ? ' needing P' + d.need : '');
    if (!r) { report(false, who + ': it never ends'); continue; }
    const home = !e.out && !e.late;
    report(r.place === (home ? place : null), who + ': the result says P' + r.place);
    for (const g of d.goals) report(g.state === 'done' || g.state === 'missed', who + ': "' + g.goal.label + '" is still open on the card');
    const got = [r.goal, ...r.extra];
    goals.forEach((g, i) => {
      const want = expected(g, m, e, place, order, d.need);
      report(got[i] === want, who + ': "' + g.label + '" is ' + (got[i] ? 'met' : 'missed'));
      met[i][got[i] ? 'yes' : 'no']++;
    });
    for (const a of m.after) {
      const at = order.findIndex((x) => x.driver.code === a.car) + 1;
      const want = a.when === 'goal' ? got[0] : a.when === 'missed' ? !got[0] : a.when === 'out' ? !!e.out : a.when === 'extra0' ? got[1] : a.when === 'extra1' ? got[2] : a.when === 'carOut' ? a.car === e.gone : a.when === 'carPlace' ? placeIn(order, a.car!, e) >= 1 && placeIn(order, a.car!, e) <= a.place!
        : home && a.car !== e.gone && (a.when === 'behindCar' ? place > at : place < at);
      report(r.flags.includes(a.flag) === want, who + ': the flag ' + a.flag + ' is ' + (want ? 'missing' : 'set'));
    }
    // Whatever happened, the scene after it begins with somebody saying something about it.
    const set = new Set(r.flags);
    const first = scene.beats.find((b) => !('act' in b) && allowed(b.only, set));
    report(!!first && !('ask' in first), who + ': the scene after it opens with a question');
    const said = d.said.filter((s) => s.cue.at === 'flag').length;
    report(said <= 1 && (home ? said === 1 : said === 0), who + ': ' + said + ' things said at the flag');
    d.dispose();
  }
  goals.forEach((g, i) => report(met[i].yes > 0 && met[i].no > 0, m.id + ': "' + g.label + '" cannot be both met and missed'));
}

// ---------------------------------------------------------------------------
// The radio
// ---------------------------------------------------------------------------

/** Makes the thing happen that a cue waits for. False when this cannot. */
function cause(run: MomentRun, m: Moment, r: RadioCue): boolean {
  const { engine, director: d } = run;
  const me = d.car;
  const clock = engine as { time: number };
  const { cue } = r;
  const { length } = engine.track;
  const pace = engine.referencePaceMs();
  const find = (code: string): CarEntry => engine.cars.find((c) => c.driver.code === code) as CarEntry;
  const wait = (s: number): void => { for (let t = 0; t < s; t += 0.1) { clock.time += 0.1; for (let k = 0; k < 7; k++) d.update(PHYSICS_DT); } };
  const goTo = (lap: number, share: number): void => {
    const by = (lap - 1 + share) * length - me.totalDistance;
    for (const c of engine.cars) c.totalDistance += by;
    me.lap = lap; me.s = share * length;
  };
  clock.time = 5.2;
  d.drive(PHYSICS_DT, engine.playerControls);
  if (m.start === 'grid') { if (cue.at === 'grid') { wait(0.3); return true; } engine.started = true; }
  wait(0.3);
  switch (cue.at) {
    case 'seconds': wait(Math.max(0, cue.n - clock.time) + 0.3); return true;
    case 'firstCorner': me.totalDistance = (engine.track.def.corners?.[0]?.s ?? 400) + 120; break;
    case 'firstPass': case 'passed': case 'passedBy': {
      const began = [...engine.cars].filter((c) => c !== me && (cue.at === 'passedBy' ? d.gapTo(c) > 0 : d.gapTo(c) < 0));
      const them = 'car' in cue ? find(cue.car) : began[0];
      if (m.start === 'grid') goTo(1, 0.4);
      me.totalDistance = them.totalDistance + (cue.at === 'passedBy' ? -8 : 8);
      wait(2);
      break;
    }
    case 'within': {
      const c = find(cue.car);
      const side = Math.sign(d.gapTo(c)) || 1;
      c.totalDistance = me.totalDistance - side * pace * ((cue.gapS ?? 1) * 0.8);
      break;
    }
    case 'halfway':
      if (m.start === 'lap') { me.onOutLap = false; me.s = length * 0.55; } else goTo(m.lap + Math.floor((m.of - m.lap) / 2) + 1, 0.3);
      break;
    case 'lights': me.onOutLap = false; break;
    case 'lastLap': goTo(m.of, 0.02); break;
    case 'lapsLeft': goTo(m.of - cue.n + 1, (cue.share ?? 0) + 0.05); break;
    case 'contact': engine.onContact?.(me, engine.cars.find((c) => c !== me) as CarEntry, 0.7); break;
    case 'wall': me.damage.hitsBy.solid++; break;
    case 'offTrack':
      if (m.start === 'lap') { me.onOutLap = false; me.currentLapInvalidated = true; } else { me.lateral = engine.track.halfWidthAt(me.s) + 3; wait(1); }
      break;
    case 'pointsLost': me.totalDistance -= length * 0.5; break;
    case 'box': me.pitRequested = true; break;
    case 'stopped': me.inPitBox = true; break;
    case 'released': me.inPitBox = true; wait(0.2); me.inPitBox = false; break;
    case 'rain': (engine.weather as { rainRate: number }).rainRate = 0.5; break;
    // The accident is only believable when it is driven; the runs check it.
    case 'script': return false;
    // The goals above end every race, and look at what is said there.
    case 'flag': return false;
    case 'lockup': return false;
    case 'grid': return false;
  }
  wait(0.4);
  return true;
}

/** Puts a car right in front of the player, or right behind. */
function swap(run: MomentRun, code: string, front: boolean): void {
  const c = run.engine.cars.find((x) => x.driver.code === code) as CarEntry;
  c.totalDistance = run.director.car.totalDistance + (front ? 60 : -60);
}

/** Every cue can be heard, and only once, however often its reason comes back. */
export function checkCues(m: Moment, report: Report): void {
  for (const r of m.radio) {
    const run = build(m);
    // Nobody talks for ever here: the words are over as soon as they are said.
    const { director: d } = run;
    const name = m.id + ': ' + Object.values(r.cue).join(' ');
    // Some words are only for when that car has changed sides already.
    for (const flag of [r.only?.has ?? []].flat()) {
      const [, side, code] = /^(passed|lost)-([A-Z]{3})$/.exec(flag) ?? [];
      if (code) swap(run, code, side === 'lost');
    }
    if (!cause(run, m, r)) { d.dispose(); continue; }
    const wanted = d.said.filter((s) => s.cue === r.cue).length + (d as unknown as { waiting: { cue: RadioCue }[] }).waiting.filter((w) => w.cue === r).length;
    report(wanted === 1, name + ' is said ' + wanted + ' times');
    d.dispose();
    // The same moment, with that car on the other side of the player.
    for (const flag of [r.only?.not ?? []].flat()) {
      const [, side, code] = /^(passed|lost)-([A-Z]{3})$/.exec(flag) ?? [];
      if (!code) continue;
      const other = build(m);
      swap(other, code, side === 'lost');
      if (cause(other, m, r)) {
        const { flags, waiting } = other.director as unknown as { flags: Set<string>; waiting: { cue: RadioCue }[] };
        report(flags.has(flag), name + ': no flag ' + flag);
        report(!other.director.said.some((s) => s.cue === r.cue) && !waiting.some((w) => w.cue === r), name + ' is said although ' + flag);
      }
      other.director.dispose();
    }
  }
}

/** What was said in a race that was driven. */
export function checkSaid(m: Moment, said: { at: string; atS: number; id?: string; n?: number }[], report: Report, out = ''): void {
  const say = (ok: boolean, what: string): void => report(ok, m.id + ': ' + what);
  // Two lines for two moments of the same kind are two lines.
  const names = said.map((s) => [s.at, s.id, s.n].filter((x) => x !== undefined).join(' '));
  say(new Set(names).size === names.length, 'something is said twice: ' + names.join(', '));
  say(said.every((s, i) => i === 0 || said[i - 1].atS <= s.atS), 'the radio is out of order');
  const at = (n: string): number => said.findIndex((s) => s.at === n);
  const before = (a: string, b: string): void => say(at(a) < 0 || at(b) < 0 || at(a) < at(b), b + ' is said before ' + a);
  before('grid', 'firstCorner'); before('halfway', 'lastLap'); before('box', 'released'); before('rain', 'box');
  if (m.radio.some((r) => r.cue.at === 'flag')) say(at('flag') === said.length - 1 || at('flag') < 0, 'something is said after the flag');
  // A race that ended for the player before the crash has no crash to talk about.
  if (m.crash && !(out && !said.some((s) => s.id === 'crash'))) {
    const a = said.find((s) => s.id === 'crash'), b = said.find((s) => s.id === 'crash-ok');
    say(!!a && !!b, 'nobody says anything about the crash');
    if (a && b) say(b.atS - a.atS > 11 && b.atS - a.atS < 24, 'the word that they are all right comes after ' + (b.atS - a.atS).toFixed(0) + ' s');
  }
}

// ---------------------------------------------------------------------------
// The season
// ---------------------------------------------------------------------------

export function checkSeason(report: Report): string[] {
  const out: string[] = [];
  /** Places in chapters two to six, the grid place in seven, and Ivan's while he drives. */
  const seasons: { name: string; places: (number | null)[]; ivan: number[]; need: number[] }[] = [
    { name: 'best', places: [9, 8, 5, 1, 7, 5], ivan: [10, 14], need: [8] },
    { name: 'good', places: [9, 8, 7, 3, 8, 8], ivan: [10, 14], need: [8] },
    { name: 'middling', places: [10, 8, 8, 5, 9, 10], ivan: [9, 15], need: [5, 6] },
    { name: 'poor', places: [10, 9, 9, 7, 10, 12], ivan: [9, 15], need: [4, 5] },
    { name: 'worst', places: [null, 14, null, 11, null, 18], ivan: [12, 15], need: [4] },
  ];
  for (const s of seasons) {
    const f = newStory();
    f.save.chapter = 0;
    raced(f, { place: 12, goal: true, extra: [], flags: [], points: 4 });
    report(f.save.gap === 11, 'the first race moves the points before the story counts them');
    turnPage(f);
    s.places.forEach((p, i) => {
      const lap = i === s.places.length - 1;
      const points = lap ? pointsFor(p === null ? null : racePlaceFrom(p)) : pointsFor(p) + pointsFor(s.ivan[i] ?? null);
      raced(f, { place: p, goal: false, extra: [], flags: [], points });
      turnPage(f);
    });
    settleNeed(f.save);
    settleNeed(f.save);
    const need = f.save.flags.filter((x) => x.startsWith('need-'));
    report(f.save.chapter === 7 && need.length === 1, s.name + ' season: the flags are ' + need.join(', '));
    const n = Number(need[0]?.slice(5));
    report(s.need.includes(n), s.name + ' season: has to finish P' + n + ', and P' + s.need.join(' or P') + ' was meant');
    // The sum has to come out: that place, and the other team's points, and Kestrel is in front.
    report(n === 4 || f.save.gap + RIVAL_POINTS[7] - pointsFor(n) < 0, s.name + ' season: P' + n + ' is not enough');
    out.push('  ' + s.name.padEnd(9) + 'points ' + String(f.save.points).padStart(3) + '   behind ' + String(f.save.gap).padStart(3) + '   needs P' + n);
    report(unlocked(f, 7), 'chapter eight is not open after chapter seven');
    rewind(f, 3);
    report(f.save.chapter === 3 && !unlocked(f, 4) && f.save.places.length === 3, 'going back to chapter four does not go back');
  }
  for (let gap = -40; gap < 60; gap++) report((NEED_PLACES as readonly number[]).includes(needPlace(gap)), 'no words for a gap of ' + gap);
  report(gapAfter(1, 0) === 11, 'chapter two does not start eleven points behind');
  return out;
}
