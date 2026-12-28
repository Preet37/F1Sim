/**
 * STRATEGY CALLS PROBE: is what the pit wall says about the race right?
 *
 * The running order is set up by hand, so the right answer is known, and the wall
 * is asked what it has to say. The dangerous ones are the two questions, because
 * a driver who says yes gives a stop away on them: they may be asked when it is
 * the right moment and at no other.
 *
 * Run: npm run probe:strategycalls
 */
import { getCircuit } from '../src/data/tracks/circuits';
import { DRY_COMPOUNDS, type CompoundId } from '../src/data/tires';
import type { CarEntry } from '../src/race/CarEntry';
import type { TeamNote } from '../src/race/RaceControlManager';
import { RaceEngine } from '../src/race/RaceEngine';
import { ALL_COMPOUNDS, crossoverCandidates, crossoverCase, stintLife } from '../src/race/Strategy';
import { netPosition, stopsOwed, StrategyWatch, type StrategyContext, type StrategyOffer } from '../src/race/StrategyWatch';
import { teamLine } from '../src/audio/radioLines';

let failed = 0;
const check = (ok: boolean, what: string): void => { if (!ok) failed++; console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${what}`); };
const LAPS = 26, STOP_S = 24, ME = 6, def = getCircuit('silverstone');

/** Twenty cars 1.5 seconds apart on lap `lap`, nobody stopped yet, and the player in seventh with a stop on lap 12. */
class Race {
  readonly engine = new RaceEngine(def, { kind: 'race', name: 'P', durationS: 0, laps: LAPS, playerIndex: 0, standingStart: true, pitLaneStart: false, seed: 3, conditions: 'dry' });
  readonly order: CarEntry[];
  readonly me: CarEntry;
  readonly watch = new StrategyWatch();
  t = 1000;
  said: TeamNote[] = [];
  asked: StrategyOffer[] = [];
  constructor(lap: number, readonly nextTyre: CompoundId = 'medium') {
    const all = [...this.engine.cars], me = all.shift()!;
    all.splice(ME, 0, me);
    this.order = all; this.me = me;
    all.forEach((c, i) => {
      Object.assign(c, { gapToLeader: i * 1.5, interval: i ? 1.5 : 0, position: i + 1, targetPitLap: 12, inPitLane: false, pitRequested: false });
      this.tyres(c, 'soft', lap);
    });
    this.lap(lap);
  }
  lap(n: number): void { for (const c of this.order) { c.lap = n; c.lastLapTime = 95 + this.order.indexOf(c) * 0.07; c.s = this.engine.track.length * 0.05; } }
  tyres(c: CarEntry, kind: CompoundId, age: number): void {
    c.compound = kind;
    for (const t of [c.physics.frontTires, c.physics.rearTires]) { t.fit(kind, 90); t.lapsOnSet = age; t.wear = Math.max(0, 1 - 0.6 * age / stintLife(c.team, c.driver, def, LAPS)[kind as 'soft']); }
  }
  stopped(c: CarEntry, kind: CompoundId): void { this.tyres(c, kind, 1); c.usedCompounds.push(kind); c.pitStops = 1; c.lastPitLap = c.lap; c.gapToLeader += STOP_S; }
  /** Let the wall look, `s` seconds later. */
  look(s = 20, over: Partial<StrategyContext> = {}): void {
    this.t += s;
    const mate = this.order.find((c) => c !== this.me && c.team === this.me.team) ?? null;
    const { notes, offer } = this.watch.update({
      timeS: this.t, car: this.me, mate, standings: this.order, trackLength: this.engine.track.length, totalLaps: LAPS, stopCostS: STOP_S,
      twoKinds: true, neutral: false, racing: true, nextTyre: this.nextTyre, fullPoints: true, ...over,
    });
    this.said.push(...notes); if (offer) this.asked.push(offer);
  }
  has(kind: TeamNote['kind']): TeamNote[] { return this.said.filter((n) => n.kind === kind); }
  /** Somebody who is not our own team-mate, so many places away. */
  rival(places: number): CarEntry {
    const c = this.order[ME + places];
    if (c.team === this.me.team) throw new Error('that is the team-mate');
    return c;
  }
}
const line = (n: TeamNote): string => teamLine(n, { mate: false, surname: 'Me', firstName: 'Me', position: ME + 1, lapsLeft: 10, rival: '', rivalGapS: 0 }).line;
const all: string[] = [];
const heard = (r: Race): void => { for (const n of r.said) all.push(line(n)); for (const o of r.asked) all.push(`${o.message} ${o.question} ${o.reason}`); };

console.log('A car close behind comes in');
{
  const r = new Race(3); r.look(); r.rival(1).inPitLane = true; r.look();
  const n = r.has('rival-in')[0];
  check(r.asked.length === 0 && !!n && n.kind === 'rival-in' && n.plan === 12, `on lap 3, with our stop on lap 12: nobody asks us to follow. "${n ? line(n) : 'nothing said'}"`);
  heard(r);
}
{
  const r = new Race(10); r.look(); r.rival(1).inPitLane = true; r.look();
  check(r.asked.length === 1 && r.asked[0].question.includes('cover'), `on lap 10: "${r.asked[0]?.message} ${r.asked[0]?.question}"`);
  r.rival(2).inPitLane = true; r.look();
  check(r.asked.length === 1, 'the next one in does not ask the same again');
  heard(r);
}
{
  const r = new Race(20); r.stopped(r.me, 'medium'); r.me.gapToLeader = ME * 1.5; r.me.targetPitLap = -1; r.look(); r.rival(1).inPitLane = true; r.look();
  check(r.asked.length === 0, 'with our own stop done there is nothing to cover');
  heard(r);
}

console.log('Held up, with our stop five laps away');
const held = (setup: (r: Race) => void = () => {}): Race => {
  const r = new Race(4); setup(r); r.look();
  for (let lap = 5; lap <= 7; lap++) { r.lap(lap); r.look(100); }
  heard(r);
  return r;
};
{
  const r = held();
  check(r.asked.length === 1 && r.asked[0].question.includes('undercut'), `everybody still has to stop: "${r.asked[0]?.reason}"`);
}
{
  const r = held((q) => { q.stopped(q.rival(4), 'hard'); q.rival(4).gapToLeader = (ME + 4) * 1.5; });
  check(r.asked.length === 0, 'a car that goes past us has already stopped, so that place is gone: nobody asks');
}
{
  const r = held((q) => { q.order[19].gapToLeader = ME * 1.5 + STOP_S - 0.6; });
  check(r.asked.length === 0, 'we would come out in traffic: nobody asks');
}

console.log('The stop, and the picture');
{
  const r = new Race(8); for (let lap = 8; lap <= 12; lap++) { r.lap(lap); r.look(100); r.look(30); }
  check(r.has('stop-in').length === 1, `told about the stop once: "${r.has('stop-in').map(line)[0]}"`);
  heard(r);
}
{
  const r = new Race(14); for (const c of r.order.slice(ME + 1)) r.stopped(c, 'medium'); r.stopped(r.me, 'hard');
  // Behind them on the road by nine seconds, with the stop already paid for.
  r.order.forEach((c, i) => { c.gapToLeader = i * 1.5; });
  const owed = (c: CarEntry): number => stopsOwed(c, LAPS - c.lap, true);
  check(netPosition(r.me, r.order, owed, STOP_S) === 1, 'six cars in front that still have to stop: we are first once they have');
  r.me.position = 7; r.me.s = r.engine.track.length * 0.3; r.look();
  const n = r.has('net')[0];
  check(!!n, `and are told so: "${n ? line(n) : ''}"`);
  heard(r);
}

console.log('Rain is not a reason to change on a dry road');
{
  const wrong: string[] = [];
  for (const on of DRY_COMPOUNDS) for (const next of DRY_COMPOUNDS) for (const temp of [20, 30, 45]) {
    if (crossoverCase(on, 0, temp, 90, 22, 50, crossoverCandidates(on, 0, temp, next, DRY_COMPOUNDS)).worthIt) wrong.push(`${on} to ${next}`);
  }
  check(wrong.length === 0, `no car is called in off one dry tyre for another${wrong.length ? ': ' + [...new Set(wrong)].join(', ') : ''}`);
  check(crossoverCase('medium', 0.7, 30, 90, 22, 20, crossoverCandidates('medium', 0.7, 30, 'soft', ALL_COMPOUNDS)).worthIt, 'and on a soaked one it still is');
}

console.log('The plan moves with the tyres');
for (const [rate, want] of [[1.5, 'earlier'], [0.65, 'later'], [1.04, 'the same']] as const) {
  const r = new Race(6), t = r.me.physics;
  for (const x of [t.frontTires, t.rearTires]) x.wear = 1 - (1 - x.wear) * rate;
  r.me.plan = [{ compound: 'soft', pitOnLap: 12 }, { compound: 'medium', pitOnLap: -1 }];
  const e = r.engine as unknown as { revisePlan(c: CarEntry, laps: number): void }, before = r.engine.raceControl.messages.length;
  e.revisePlan(r.me, LAPS); e.revisePlan(r.me, LAPS);
  const lap = r.me.targetPitLap, notes = r.engine.raceControl.messages.slice(before).filter((m) => m.team?.kind === 'replan');
  for (const m of notes) all.push(line(m.team!));
  check(want === 'the same' ? lap === 12 && notes.length === 0 : (want === 'earlier' ? lap < 12 : lap > 12) && notes.length === 1,
    `tyres going at ${rate} times the plan: ${want}, lap ${lap}${notes[0]?.team ? `. "${line(notes[0].team)}"` : ''}`);
}

check(all.length > 8 && all.every((l) => !/undefined|NaN|Infinity|null| 1 laps/.test(l)), `${all.length} lines, all of them whole`);
console.log(failed ? `\n${failed} FAILED` : '\nAll ok');
process.exit(failed ? 1 : 0);
