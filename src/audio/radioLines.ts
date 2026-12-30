import type { TeamNote } from '../race/RaceControlManager';
import type { OfferAbout } from '../race/StrategyWatch';
import { Picker, type Chosen } from './Picker';
import { firstNameKey, surnameKey } from './names';
import { fill, type Fill, type Fills, type Said } from './phrases';
import { meFill } from './people';
import { cornerFill, failureFill, offenceFill, partFill } from './said';
import { LIVE_RADIO } from './script/live';
import { RADIO } from './script/radio';

/**
 * From something that happened to what is said about it on the radio.
 *
 * The words are in `script/radio.ts`. This decides which of them fit: the situation, and
 * what goes in the holes. It knows nothing about the screen, so `probe:hudtext` and
 * `probe:voice` read the same sentences the driver does.
 *
 * WHAT HAPPENED IS ALWAYS TRUE, WHO IS TOLD IS CHECKED. Whether a line can be said to a
 * car in a barrier is decided before any of this, by `noteAllowed` and `momentAllowed` in
 * the HUD.
 */

export type AlertTone = 'info' | 'warn' | 'urgent' | 'go';

/** One turn on the card. */
export interface RadioTurn {
  who: 'driver' | 'wall';
  line: string;
  /** Its recordings, when it has any. */
  said?: Said;
  /** Shown and not spoken: small print. */
  quiet?: true;
}

/** What the pit wall knows when it speaks. */
export interface TeamContext {
  /** True when it is about the other car in the garage. */
  mate: boolean;
  surname: string;
  /** The player's own first name. */
  firstName: string;
  position: number;
  /** Laps left in the race, or 0 when it does not apply. */
  lapsLeft: number;
  /** Code of the car the player is racing, or '' when there is nobody near. */
  rival: string;
  rivalGapS: number;
  /** The same car by surname, for the voice. */
  rivalName?: string;
}

/** The one memory of what has been said on the radio. */
export const radioPicker = new Picker([RADIO, LIVE_RADIO], Math.floor(Math.random() * 0x7fffffff), 'f1sim.radio.said');

/** The same words twice, for a check. */
export function setRadioVariantSeed(n: number): void { radioPicker.reseed(n >>> 0); }

/** How many ways there are of saying something. */
export function radioVariantCount(key: string): number { return radioPicker.ways(key); }

const turnsOf = (c: Chosen | null): RadioTurn[] => (c?.turns ?? []).map((said) => ({
  who: said.voice === 'driver' ? 'driver' : 'wall', line: said.text, said,
}));

/** The next way of saying `key`. Words without a recording are better than no words. */
export function radio(key: string, fills: Fills = {}): RadioTurn[] {
  return turnsOf(radioPicker.pick(key, fills, { silent: true }));
}

/** The same, only if it has not been said in this race. Small talk is only funny once. */
export function radioOnce(key: string, fills: Fills = {}): RadioTurn[] {
  return turnsOf(radioPicker.pick(key, fills, { silent: true, fresh: true }));
}

/**
 * Whether there is a way of saying this that would be heard: always, when nobody has a voice.
 * A line that is written and not recorded yet must not take the air from one that is.
 */
export const radioReady = (key: string, fills: Fills = {}): boolean => radioPicker.can(key, fills);

/** Somebody else on the track, by the name in a note. */
export const nameFill = (surname: string): Fill => ({ key: surnameKey(surname) ?? 'typed', show: surname });

const tyreFills = (name: string): Fills => (name ? { tyre: fill.tyre(name, true), tyres: fill.tyre(name) } : {});
const cornerFills = (name: string): Fills => { const f = cornerFill(name); return f ? { corner: f } : {}; };

/** What the pit wall says, joined up: the card's summary, and what the checks read. */
const wallOf = (turns: readonly RadioTurn[]): string =>
  turns.filter((t) => t.who === 'wall' && !t.quiet).map((t) => t.line).join(' ');

// --- What happened to one of the two cars -----------------------------------

type Told = { key: string; fills?: Fills; tone: AlertTone };

function told(note: TeamNote, ctx: TeamContext): Told[] {
  const who = { who: nameFill(ctx.surname) };
  const me = meFill(ctx.firstName);
  const { mate } = ctx;
  const either = (key: string, mateTone: AlertTone, tone: AlertTone, fills: Fills = {}): Told[] =>
    [mate ? { key: 'mate.' + key, fills: { ...who, ...fills }, tone: mateTone } : { key, fills: { ...me, ...fills }, tone }];

  switch (note.kind) {
    case 'off':
      return note.heavy ? either('off.big', 'warn', 'urgent', cornerFills(note.corner))
        : either('off.small', 'warn', 'warn', cornerFills(note.corner));
    case 'damage': {
      const part = { part: partFill(note.part) };
      return mate ? [{ key: note.health < 0.5 ? 'mate.damage' : 'mate.damage.some', fills: who, tone: 'info' }]
        : note.health < 0.5 ? [{ key: 'damage.bad', fills: part, tone: 'urgent' }]
          : [{ key: 'damage.some', fills: part, tone: 'warn' }];
    }
    case 'retired': return either('retired', 'warn', 'urgent');
    case 'failure': return either('failure', 'warn', 'urgent', { cause: failureFill(note.cause) });
    case 'puncture': return either(!mate && note.slow ? 'puncture.slow' : 'puncture', 'warn', 'urgent');
    case 'hot': return mate ? [] : [{ key: 'engine.hot', tone: 'warn' }];
    case 'dirty': return mate ? [] : [{ key: 'tyres.dirty', tone: 'info' }];
    case 'stranded': return either(note.onTrack ? 'stranded.road' : 'stranded', 'warn', 'urgent');
    case 'recovered': return either('recovered', 'info', 'info');
    case 'stop': return mate
      ? [{ key: 'mate.stop', fills: { ...who, ...tyreFills(note.compound) }, tone: 'info' }] : stopTold(note, ctx);
    case 'box-missed': return either('box-missed', 'info', 'warn');
    case 'stop-owed': return either(!mate && note.served ? 'stop-owed.served' : 'stop-owed', 'info', 'warn');
    case 'serve-now': return either('serve-now', 'info', 'urgent');
    case 'black-flag': return either('black-flag', 'warn', 'urgent');
    case 'penalty-served': return either('penalty-served', 'info', 'go');
    case 'pit-closed': return either('pit-closed', 'info', 'warn');
    case 'pit-missed': return either('pit-missed', 'info', 'warn');
    case 'pit-fast': return either('pit-fast', 'info', 'warn');
    case 'flat-spot': return either('flat-spot', 'info', 'warn', { axle: partFill(note.axle + 's') });
    case 'plan': return [note.lap > 0
      ? { key: 'plan.new', fills: { lap: fill.n(note.lap), ...tyreFills(note.compound) }, tone: 'info' }
      : { key: 'plan.none', tone: 'info' }];
    case 'rescue': return [note.state === 'stuck' || note.state === 'alone' ? { key: `rescue.${note.state}`, tone: 'warn' }
      : note.state === 'waiting' ? { key: 'rescue.wait', tone: 'warn' }
      : note.lapLost ? { key: 'rescue.lost', tone: 'info' } : { key: 'rescue.back', tone: 'go' }];
    case 'blue': return [{ key: 'blue.you', fills: { ...me, n: fill.n(5) }, tone: 'urgent' }];
    case 'final-lap': return [{ key: 'final-lap', tone: 'go' }];

    // The rate and not only the gap. The gap is in the mirror; how fast it is closing is
    // three laps of arithmetic.
    case 'gap': {
      const rate = Math.max(0.1, Math.abs(note.perLapS));
      const fills = {
        ...me, who: nameFill(note.who), gap: fill.dec(note.gapS), rate: fill.dec(rate),
        laps: fill.n(Math.max(1, Math.ceil(note.gapS / rate))),
      };
      return [note.behind ? { key: 'gap.behind.closing', fills, tone: 'warn' } : { key: 'gap.ahead.closing', fills, tone: 'go' }];
    }
    case 'penalty': {
      const why = { ...me, why: offenceFill(note.offence) };
      if (note.whenServed === 'now') return [{ key: 'penalty.drive', fills: { ...why, n: fill.n(3) }, tone: 'urgent' }];
      return [{
        key: note.whenServed === 'at the stop' ? 'penalty.time' : 'penalty.flag',
        fills: { ...why, n: fill.n(note.seconds) }, tone: 'urgent',
      }];
    }
    case 'cede': return [{ key: 'cede', fills: { who: nameFill(note.who), n: fill.n(note.withinS) }, tone: 'urgent' }];
    case 'weather': {
      const fills = { lap: fill.n(note.fromLap), to: fill.n(note.toLap), n: fill.n(Math.max(2, note.minutes)), ...tyreFills(note.plan) };
      return [note.wet ? { key: note.confidence < 0.7 ? 'rain.maybe' : 'rain.coming', fills, tone: 'warn' }
        : { key: 'rain.leaving', fills, tone: 'info' }];
    }
    case 'call': return [{ ...callTold(note.urgent, note.compound, note.about), tone: note.urgent ? 'urgent' : 'info' }];
    case 'reply': return [{ key: 'reply.' + note.outcome, fills: tyreFills(note.compound), tone: note.outcome === 'yes' ? 'go' : 'info' }];
    case 'tyres': {
      const fills = {
        axle: partFill(note.axle + 's'), drop: fill.dec(note.dropOffS), laps: fill.n(note.lapsLeft),
      };
      return [note.lapsLeft <= 2 ? { key: 'tyres.gone', fills, tone: 'urgent' } : { key: 'tyres.fading', fills, tone: 'warn' }];
    }
    case 'position': return [note.gained && note.position === 1 ? { key: 'lead.taken', fills: { ...me, pos: fill.pos(1) }, tone: 'go' } : {
      key: (note.teammate ? 'mate.' : 'pass.') + (note.gained ? 'made' : 'lost'),
      fills: { ...me, who: nameFill(note.who), pos: fill.pos(note.position) }, tone: note.gained ? 'go' : 'warn',
    }];
    case 'fuel': return [{ key: 'fuel.short', fills: { drop: fill.dec(Math.abs(note.marginLaps)) }, tone: 'warn' }];

    // --- The race as the pit wall sees it: `StrategyWatch` ---
    case 'rival-in': {
      const fills = { ...me, who: nameFill(note.who) };
      if (note.teammate) return [{ key: 'mate.in', fills, tone: 'info' }];
      if (note.plan) return [{ key: 'rival.early', fills: { ...fills, lap: fill.n(note.plan) }, tone: 'info' }];
      return [note.ahead ? { key: note.owed ? 'rival.stops' : 'rival.gift', fills, tone: 'go' }
        : { key: note.owed ? 'undercut.threat' : 'rival.stops.behind', fills, tone: 'info' }];
    }
    case 'rival-out': {
      const fills = { who: nameFill(note.who), gap: fill.dec(Math.abs(note.deltaS)), ...tyreFills(note.compound) };
      return [note.deltaS > 0
        ? note.owed ? { key: 'rival.out.lose', fills, tone: 'warn' } : { key: 'rival.out.ahead', fills, tone: 'info' }
        : note.owed ? { key: 'rival.out.win', fills, tone: 'go' } : { key: 'rival.out.behind', fills, tone: 'info' }];
    }
    case 'stop-in': return [{
      key: (note.laps > 1 ? 'stop.soon' : 'stop.next') + (!note.behind || note.gapS > 3 ? '.clear' : '.behind'),
      fills: { ...me, who: nameFill(note.behind), pos: fill.pos(note.position), ...tyreFills(note.compound) }, tone: 'info',
    }];
    case 'net': return [{
      key: note.toStop > 1 ? 'net.cars' : note.toStop === 1 ? 'net.car' : 'net',
      fills: { pos: fill.pos(note.position), net: fill.pos(note.net), n: fill.n(note.toStop) }, tone: note.net < note.position ? 'go' : 'info',
    }];
    case 'pace': {
      const quick = note.deltaS < 0;
      return [{
        key: (quick ? 'pace.up' : 'pace.down') + (note.ahead ? '.ahead' : '.behind'),
        fills: { who: nameFill(note.who), drop: fill.dec(Math.abs(note.deltaS)), gap: fill.dec(note.gapS) },
        tone: quick ? 'go' : note.ahead ? 'info' : 'warn',
      }];
    }
    case 'mate': return [
      {
        key: 'other' + (note.ahead ? '.ahead' : '.behind') + (note.gapS < 59.5 ? '' : '.far'),
        fills: { who: nameFill(note.who), pos: fill.pos(note.position), gap: fill.dec(note.gapS) }, tone: 'info',
      },
      { key: note.stops === 0 ? 'other.no-stop' : note.stops === 1 ? 'other.one-stop' : 'other.stops', fills: { stops: fill.n(note.stops) }, tone: 'info' },
    ];
    case 'team-points': return [{
      key: note.rank === 1 ? 'points.best' : note.points === 1 ? 'points.one' : 'points.team',
      fills: { n: fill.n(note.points), to: fill.n(note.rank), of: fill.n(note.of) }, tone: note.rank <= 3 ? 'go' : 'info',
    }];
    case 'replan': return [{ key: note.lap < note.was ? 'plan.sooner' : 'plan.later', fills: { lap: fill.n(note.lap) }, tone: 'info' }];
  }
}

/**
 * How the stop went, and then where it put them. In a race the place is said once the car
 * is out on the road, by `RadioTalk`: from the box it is a guess, and when half the field
 * stops in the same minute it is a bad one.
 */
function stopTold(note: Extract<TeamNote, { kind: 'stop' }>, ctx: TeamContext): Told[] {
  const out: Told[] = [];
  const t = note.seconds ?? 0;
  if (note.extra === 'wing') out.push({ key: 'stop.note.wing', tone: 'go' });
  else if (t > 0) {
    const slow = note.trouble !== undefined || t >= 3.6;
    out.push({ key: slow ? 'stop.slow' : t < 2.6 ? 'stop.great' : 'stop.good', fills: { drop: fill.dec(t) }, tone: 'go' });
  }
  if (ctx.lapsLeft <= 0 || note.rejoin !== undefined) return out.length ? out : [{ key: 'stop.plain', tone: 'go' }];
  const fills: Fills = { pos: fill.pos(note.rejoin ?? ctx.position), laps: fill.n(ctx.lapsLeft) };
  out.push(ctx.rival
    ? { key: 'stop.rejoin.behind', fills: { ...fills, who: nameFill(ctx.rivalName ?? ctx.rival), gap: fill.dec(ctx.rivalGapS) }, tone: 'go' }
    : { key: 'stop.rejoin', fills, tone: 'go' });
  return out;
}

/** "Shall we stop?", and which other car made it a good moment, if one did. */
const callTold = (urgent: boolean, compound: string, about?: OfferAbout): { key: string; fills: Fills } => (about
  ? { key: 'call.' + about.kind, fills: { who: nameFill(about.who), gap: fill.dec(about.gapS), ...tyreFills(compound) } }
  : { key: urgent ? 'call.urgent' : 'call', fills: tyreFills(compound) });

/** What is said about something that happened to one of the team's two cars. */
export function teamLine(note: TeamNote, ctx: TeamContext): { line: string; tone: AlertTone; turns: RadioTurn[] } {
  const parts = told(note, ctx);
  const turns = parts.flatMap((p) => radio(p.key, p.fills));
  return { line: wallOf(turns), tone: parts[0]?.tone ?? 'info', turns };
}

// --- Moments ------------------------------------------------------------------

/** Why a driver is called in. Read off the car, so the card never claims what is not so. */
export type PitReason = 'tyres' | 'damage' | 'weather' | 'penalty' | 'strategy';

export type RadioMoment =
  | { kind: 'pit'; compound: string; lapsLeft: number; reason: PitReason }
  | { kind: 'safety-car'; position: number; lostS: number }
  | { kind: 'vsc'; position: number; where: string }
  /** The driver's own number, once there is one: a sector after it began. */
  | { kind: 'delta'; marginS: number; breaches: number }
  /** See `RaceControlManager.endingPhase`. Every step changes what the driver has to do. */
  | { kind: 'neutral-ending'; phase: 'vsc-ending' | 'unlapping' | 'sc-in' | 'hold-line'; mustUnlap: boolean }
  | { kind: 'chequered'; position: number; session?: string }
  | { kind: 'damage'; part: string }
  /** The end of the driver's race, said by a person and not by a panel. */
  | { kind: 'retired'; reason: string; lap: number }
  /** The one that has buttons under it. What comes back is `replyExchange`. */
  | { kind: 'call'; message: string; reason: string; question: string; compound: string; callId: number; urgent?: boolean; about?: OfferAbout };

export function radioExchange(m: RadioMoment): RadioTurn[] {
  switch (m.kind) {
    case 'pit': return m.lapsLeft > 1
      ? radio('pit.' + m.reason, { laps: fill.n(m.lapsLeft), ...tyreFills(m.compound) })
      : radio('pit.last', tyreFills(m.compound));
    case 'safety-car': return radio('safety-car', { pos: fill.pos(m.position) });
    case 'vsc': return radio('vsc', { pos: fill.pos(m.position), ...cornerFills(m.where) });
    case 'delta': return radio(m.marginS >= 0 ? 'delta.good' : 'delta.bad', { gap: fill.dec(Math.abs(m.marginS)) });
    case 'neutral-ending': return radio(({
      'vsc-ending': 'end.vsc', unlapping: m.mustUnlap ? 'end.unlap.go' : 'end.unlap.hold', 'sc-in': 'end.sc', 'hold-line': 'end.line',
    } as const)[m.phase]);
    case 'chequered': {
      const p = m.position;
      const key = m.session !== undefined && m.session !== 'race' ? 'flag.quali'
        : p === 1 ? 'flag.win' : p <= 3 ? 'flag.podium' : p <= 10 ? 'flag.points' : 'flag.none';
      return radio(key, { ...meFill(playerName), pos: fill.pos(p) });
    }
    case 'damage': return radio('damage', { part: partFill(m.part) });
    case 'retired': return radio('retired');
    // The strategist's arithmetic is worth reading and not worth hearing.
    case 'call': {
      const c = callTold(m.urgent ?? false, m.compound, m.about);
      return [
        ...radio(c.key, c.fills),
        ...(m.reason ? [{ who: 'wall' as const, line: m.reason, quiet: true as const }] : []),
      ];
    }
  }
}

/** The player's first name, for the lines that use it and are not about a note. */
let playerName = '';
export function setPlayerName(first: string): void { playerName = first; }
export const playerFills = (): Fills => meFill(playerName);

/** What comes back once the driver has answered, or has not. */
export function replyExchange(outcome: 'yes' | 'no' | 'lapsed', compound: string): RadioTurn[] {
  return radio('reply.' + outcome, tyreFills(compound));
}

// --- What the car wants ---------------------------------------------------------

const ADVICE: Readonly<Record<string, readonly [key: string, tone: AlertTone]>> = {
  'SAFETY CAR — CHEAP STOP': ['advice.cheap', 'go'],
  'DRIVE-THROUGH TO SERVE': ['advice.drive', 'urgent'],
  'PENALTY TO SERVE': ['advice.penalty', 'urgent'],
  'DAMAGE — PIT FOR REPAIRS': ['advice.damage', 'urgent'],
  'RAIN — WET TYRES': ['advice.rain', 'urgent'],
  'TRACK DRY — SLICKS': ['advice.dry', 'warn'],
  PUNCTURE: ['advice.puncture', 'urgent'],
  'TYRES GONE': ['advice.gone', 'urgent'],
  'SECOND COMPOUND REQUIRED': ['advice.second', 'warn'],
  'TYRES WORN — PIT WINDOW OPEN': ['advice.window', 'info'],
};

/**
 * `RaceEngine.pitAdvice` as a sentence, with the button that acts on it. A wing is changed
 * in the box and a floor is not, and the line says which.
 */
export function pitCall(
  advice: string, damage?: { part: string; repairable: boolean }, action = 'PRESS L', savesS = 0,
): { line: string; chip: string; tone: AlertTone; turns: RadioTurn[] } | null {
  const a = ADVICE[advice];
  if (!a) return null;
  const broken = a[0] === 'advice.damage';
  const key = broken && damage && !damage.repairable ? 'advice.damage.no' : a[0];
  const turns = radio(key, {
    ...playerFills(),
    ...(broken ? { part: partFill(damage?.part ?? 'front wing') } : {}),
    ...(savesS > 1 ? { n: fill.n(savesS) } : {}),
  });
  return { line: wallOf(turns), chip: action, tone: a[1], turns };
}

/** Whether the engineer has a recording of this first name. For the settings page. */
export const knowsFirstName = (first: string): boolean => firstNameKey(first) !== null;
