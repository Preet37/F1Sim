import type { CarEntry } from './CarEntry';
import type { TeamNote } from './RaceControlManager';
import { getCompound, type CompoundId } from '../data/tires';

/**
 * The race on the pit wall's own screens: who has stopped, who still has to,
 * where a stop would put you, and whether the plan is still the right one.
 *
 * A driver sees two cars. The wall sees twenty and a clock, and this is the part
 * of it worth a word: it names somebody, or gives a place, or changes a lap.
 * Everything here is counted from what a wall can really see. What another team
 * is planning is not looked up: it is guessed from their tyres and the rules,
 * as it is in life.
 *
 * It reads the race and never touches it. The one thing that can follow from it
 * is a stop, and only when the driver has said yes to it.
 */

/** Points for the first ten, for what a team is taking home as things stand. */
const POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
/** Worn past this, a set is not going to the end. */
const FINISHED_WEAR = 0.24;
/** Two transmissions about strategy never come closer together than this. */
const SPACING_S = 16;
/** How long after the pit exit a car's place on the clock means something. */
const SETTLED_S = 9;
const ASK_EVERY_S = 95;

export interface StrategyContext {
  timeS: number;
  car: CarEntry;
  mate: CarEntry | null;
  /** The running order, everybody in it. */
  standings: readonly CarEntry[];
  trackLength: number;
  totalLaps: number;
  /** What a stop made now costs against staying out, seconds. */
  stopCostS: number;
  /** Two kinds of dry tyre are compulsory, and it has not rained. */
  twoKinds: boolean;
  /** The race is under a safety car of either kind. */
  neutral: boolean;
  racing: boolean;
  /** What would go on at the next stop. */
  nextTyre: CompoundId;
  /** The car has to come in whatever the plan says: rain, damage, a penalty, tyres that are gone. */
  mustStop?: boolean;
  /** Points are given for this one in the usual way. */
  fullPoints: boolean;
}

/** Something to ask the driver. The wall puts it on the radio if the radio is free. */
export interface StrategyOffer {
  message: string; question: string; reason: string;
  /** The same as facts, for whoever says it out loud. */
  about: OfferAbout;
}
export interface OfferAbout { kind: 'cover' | 'undercut'; who: string; gapS: number }

/** Laps left in the tyres on a car, or infinity while there is nothing to go by. */
export function tyreLapsLeft(car: CarEntry): number {
  if (car.physics.rearTires.lapsOnSet < 2) return Infinity;
  const worst = Math.min(car.physics.rearTires.wear, car.physics.frontTires.wear), perLap = (1 - worst) / Math.max(car.physics.rearTires.lapsOnSet, 1);
  return perLap > 1e-4 ? Math.max(0, Math.floor((worst - FINISHED_WEAR) / perLap)) : Infinity;
}

/** Stops a car still has to make, as far as anybody outside its garage can tell. */
export function stopsOwed(car: CarEntry, lapsRemaining: number, twoKinds: boolean): number {
  if (car.retired || car.finished || lapsRemaining <= 0) return 0;
  const dry = new Set(car.usedCompounds.filter((c) => !getCompound(c).isWetWeather));
  if (twoKinds && dry.size < 2) return 1;
  return tyreLapsLeft(car) < lapsRemaining - 1 ? 1 : 0;
}

/** Where a car will be once everybody has made the stops they still owe. */
export function netPosition(car: CarEntry, standings: readonly CarEntry[], owed: (c: CarEntry) => number, stopCostS: number): number {
  const clock = (c: CarEntry): number => c.gapToLeader + owed(c) * stopCostS, mine = clock(car);
  return 1 + standings.filter((c) => c !== car && !c.retired && !c.disqualified && clock(c) < mine).length;
}

export class StrategyWatch {
  private readonly inLane = new Set<number>();
  /** Cars we have an interest in that have been in, and when they came out. */
  private readonly out = new Map<number, number>();
  private readonly told = new Set<number>();
  private lastSaid = -Infinity;
  private lastAsked = -Infinity;
  private lap = 0;
  private stopSaid = 0;
  private turn = 0;
  private pictureLap = 0;
  private undercutStint = -1;
  private stuckLaps = 0;
  private stuckTo = -1;
  private neutralSince = -Infinity;
  private heard = '';

  update(ctx: StrategyContext): { notes: TeamNote[]; offer: StrategyOffer | null } {
    const notes: TeamNote[] = [], { car, timeS, standings } = ctx;
    if (ctx.neutral) this.neutralSince = timeS;
    const settled = timeS - this.neutralSince > 12;
    const me = standings.indexOf(car), left = Math.max(0, ctx.totalLaps - car.lap), owed = (c: CarEntry): number => stopsOwed(c, ctx.totalLaps - c.lap, ctx.twoKinds);
    // Nobody is told that their stops are done while there is one on the way.
    const stopping = car.targetPitLap > 0 || car.pitRequested || ctx.mustStop === true;
    let offer: StrategyOffer | null = null;
    const say = (n: TeamNote): void => { notes.push(n); this.lastSaid = timeS; };
    const quiet = timeS - this.lastSaid < SPACING_S;

    for (let i = 0; i < standings.length; i++) {
      const c = standings[i];
      if (c === car) continue;
      const was = this.inLane.has(c.index), now = c.inPitLane && !c.retired;
      if (now && !was) {
        this.inLane.add(c.index);
        // Coming in to stop, and somebody who matters to this race.
        const places = me - i, gapS = Math.abs(c.gapToLeader - car.gapToLeader), mate = c === ctx.mate;
        if (!ctx.racing || !settled || car.inPitLane || c.lap < 1 || c.pitTransitOnly || c.pitRequested && c.isPlayer || me < 0) continue;
        if (!(mate || (Math.abs(places) <= 2 && gapS < 9))) continue;
        this.told.add(c.index);
        const mine = stopping ? 1 : owed(car);
        // Somebody close behind is stopping first, and on new tyres that is how a place is lost.
        // Answering it is only right when our own stop is nearly due: a car that comes in on lap
        // two has a problem or another plan, and following it throws ours away.
        const early = car.targetPitLap - car.lap > Math.max(2, Math.round(ctx.totalLaps * 0.12));
        if (places < 0 && gapS < 3.5 && mine > 0 && !early && left > 2 && !car.pitRequested && timeS - this.lastAsked > ASK_EVERY_S) {
          this.lastAsked = timeS;
          offer = {
            message: `${c.driver.lastName} has stopped from ${gapS.toFixed(1)} behind you, and will be quick on new tyres.`,
            question: 'Box this lap to cover?',
            reason: `Your stop is still to come. ${car.targetPitLap > car.lap ? `The plan says lap ${car.targetPitLap}. ` : ''}Stopping now keeps you in front.`,
            about: { kind: 'cover', who: c.driver.lastName, gapS },
          };
          this.lastSaid = timeS;
        } else say({ kind: 'rival-in', who: c.driver.lastName, ahead: places > 0, teammate: mate, owed: mine > 0, gapS, ...(early && places < 0 && !mate ? { plan: car.targetPitLap } : {}) });
      } else if (!now && was) {
        this.inLane.delete(c.index);
        if (this.told.delete(c.index) && !c.retired) this.out.set(c.index, timeS);
      }
      // Once the car is up to speed again the gap on the clock is the truth.
      const since = this.out.get(c.index);
      if (since !== undefined && timeS - since > SETTLED_S && !quiet && notes.length === 0) {
        this.out.delete(c.index);
        if (!ctx.racing || car.inPitLane || c.retired || timeS - since > 60) continue;
        const mine = stopping || owed(car) > 0, delta = car.gapToLeader + (mine ? ctx.stopCostS : 0) - c.gapToLeader;
        if (Math.abs(delta) < 30) say({ kind: 'rival-out', who: c.driver.lastName, compound: getCompound(c.compound).name, deltaS: delta, owed: mine, teammate: c === ctx.mate });
      }
    }

    if (!ctx.racing || car.inPitLane || me < 0) { this.lap = car.lap; return { notes, offer }; }

    if (car.lap !== this.lap) {
      this.lap = car.lap;
      const front = standings[me - 1];
      if (front && !front.retired && car.interval > 0 && car.interval < 2 && front.index === this.stuckTo) this.stuckLaps++;
      else { this.stuckLaps = 0; this.stuckTo = front && car.interval > 0 && car.interval < 2 ? front.index : -1; }
    }
    if (quiet || notes.length || offer || car.pitRequested || car.finished) return { notes, offer };

    // Two laps before the stop, while there is still time to think about it.
    const target = car.targetPitLap, away = target - car.lap;
    if (target > 0 && target !== this.stopSaid && (away === 2 || away === 1) && settled) {
      this.stopSaid = target;
      const r = this.rejoin(ctx);
      say({ kind: 'stop-in', laps: away, compound: getCompound(ctx.nextTyre).name, position: r.position, behind: r.behind, gapS: r.gapS });
      return { notes, offer };
    }

    // Held up by the same car for laps, with a stop to come and clear road to come out into: go first.
    const front = standings[me - 1];
    if (settled && !ctx.neutral && this.stuckLaps >= 2 && front && front.index === this.stuckTo && target > 0 && away > 2 && away <= 8
      && left > 4 && owed(front) > 0 && this.undercutStint !== car.pitStops && timeS - this.lastAsked > ASK_EVERY_S) {
      const r = this.rejoin(ctx), after = car.gapToLeader + ctx.stopCostS;
      // Whoever stops first comes out a long way back, and that is only worth it when the
      // cars that go past still have a stop of their own to make.
      const past = standings.slice(me + 1).filter((c) => !c.retired && !c.disqualified && c.gapToLeader <= after), done = past.filter((c) => owed(c) === 0).length;
      if (r.gapS > 1.8 && done === 0) {
        this.undercutStint = car.pitStops; this.lastAsked = timeS; this.lastSaid = timeS;
        offer = {
          message: `You are stuck behind ${front.driver.lastName}. If we stop first, new tyres could get you past.`,
          question: 'Box this lap for the undercut?',
          reason: `You come out ${r.behind ? r.gapS.toFixed(1) + ' seconds behind ' + r.behind : 'in the lead'}, with clear road.`
            + (past.length === 0 ? '' : past.length === 1 ? ' The one car that goes past you still has to stop.' : ` All ${past.length} cars that go past you still have to stop.`),
          about: { kind: 'undercut', who: front.driver.lastName, gapS: car.interval },
        };
        return { notes, offer };
      }
    }

    // The picture, now and then, on the part of a lap that follows the timing line.
    const every = Math.max(2, Math.round(ctx.totalLaps / 7)), frac = car.s / ctx.trackLength;
    if (settled && !ctx.neutral && car.lap >= 3 && left >= 2 && car.lap - this.pictureLap >= every && frac > 0.12 && frac < 0.5) {
      for (let k = 0; k < 4; k++) {
        const n = this.picture((this.turn + k) % 4, ctx, owed, me);
        if (!n) continue;
        // The same words twice in a race is a recording.
        const key = JSON.stringify(n);
        if (key === this.heard) continue;
        this.heard = key; this.turn = (this.turn + k + 1) % 4; this.pictureLap = car.lap;
        say(n);
        break;
      }
      this.pictureLap = Math.max(this.pictureLap, car.lap - every + 1);
    }
    return { notes, offer };
  }

  /** Where a stop at the end of this lap would put us, and behind whom. */
  private rejoin(ctx: StrategyContext): { position: number; behind: string; gapS: number } {
    const after = ctx.car.gapToLeader + ctx.stopCostS;
    let position = 1, behind = '', gapS = Infinity;
    for (const c of ctx.standings) {
      if (c === ctx.car || c.retired || c.disqualified || c.gapToLeader > after) continue;
      position++;
      if (after - c.gapToLeader < gapS) { gapS = after - c.gapToLeader; behind = c.driver.lastName; }
    }
    return { position, behind, gapS };
  }

  private picture(which: number, ctx: StrategyContext, owed: (c: CarEntry) => number, me: number): TeamNote | null {
    const { car, mate, standings } = ctx;
    if (which === 0) {
      // On the road, and once the stops are done.
      const ahead = standings.slice(0, me).filter((c) => !c.retired), toStop = ahead.filter((c) => owed(c) > owed(car)).length;
      const net = netPosition(car, standings, owed, ctx.stopCostS);
      return net !== car.position ? { kind: 'net', position: car.position, net, toStop } : null;
    }
    if (which === 1) {
      const other = me > 0 ? standings[me - 1] : standings[me + 1], ahead = me > 0;
      if (!other || other.retired || other.inPitLane || car.lastLapTime <= 0 || other.lastLapTime <= 0 || other.lap - other.lastPitLap < 2 || car.lap - car.lastPitLap < 2) return null;
      const deltaS = car.lastLapTime - other.lastLapTime, gapS = Math.abs(car.gapToLeader - other.gapToLeader);
      return Math.abs(deltaS) >= 0.1 && Math.abs(deltaS) < 4 && gapS < 25 ? { kind: 'pace', who: other.driver.lastName, ahead, deltaS, gapS } : null;
    }
    if (which === 2) {
      if (!mate || mate.retired || mate.inPitLane) return null;
      // In the middle of a fight the place is not a fact yet: it can change while it is being said.
      const chaser = standings[mate.position];
      if ((mate.position > 1 && mate.interval < 1) || (chaser && chaser !== car && !chaser.retired && chaser.interval < 1)) return null;
      return { kind: 'mate', who: mate.driver.lastName, position: mate.position, ahead: mate.position < car.position, gapS: Math.abs(mate.gapToLeader - car.gapToLeader), stops: mate.pitStops };
    }
    if (!ctx.fullPoints) return null;
    // What everybody is taking home if it ended now.
    const team = new Map<string, number>();
    standings.forEach((c, i) => { if (!c.retired && !c.disqualified) team.set(c.team.id, (team.get(c.team.id) ?? 0) + (POINTS[i] ?? 0)); });
    const points = team.get(car.team.id) ?? 0, rank = 1 + [...team.values()].filter((p) => p > points).length;
    return points > 0 ? { kind: 'team-points', points, rank, of: team.size } : null;
  }
}
