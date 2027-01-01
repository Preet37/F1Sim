import { whoFill } from '../audio/people';
import { fill, type Fills } from '../audio/phrases';
import type { Career } from '../career/Career';
import { sortedStandings } from '../career/Season';
import { placeIn } from '../career/story/facts';
import type { CarEntry } from '../race/CarEntry';
import type { RaceEngine } from '../race/RaceEngine';

/**
 * What a show before the race has to say, worked out from this race and this championship.
 *
 * One beat is one subject: what is said about it, what is written at the foot of the
 * picture, and what the picture is of. The words are in `script/show.ts`, and the same
 * facts choose them and fill in the card, so with nobody talking the cards still say it.
 */
export type ShotKind = 'arrive' | 'sky' | 'circuit' | 'front' | 'grid' | 'car' | 'line';

export interface Beat {
  /** In order of preference. The first with a recording is said. */
  say: (readonly [key: string, fills?: Fills])[];
  /** A second voice, answering, when the first line has no answer of its own. */
  then?: string;
  shot: ShotKind;
  /** Who the picture is of. */
  car?: CarEntry;
  card?: { title: string; rows: string[] };
  /** The whole grid, two at a time, over the picture. See `StartingGrid`. */
  lineUp?: boolean;
}

/** What the championship says on the morning of the race. */
export interface SeasonFacts {
  /** Races run before this one, and races after it. */
  before: number;
  after: number;
  /** First and second in the table, by driver id, and the points between them. */
  leader: string | null;
  second: string | null;
  gap: number;
  /** Where the player finished the last race. 0 did not finish, null there was none. */
  last: number | null;
  /** The player has never raced in a championship before. */
  debut: boolean;
  home: boolean;
}

export function seasonFacts(career: Career, country: string): SeasonFacts {
  const s = career.state, ts = s.season.tiers[s.tier];
  const [a, b] = sortedStandings(ts), run = ts.results, last = run[run.length - 1];
  return {
    before: run.length, after: Math.max(0, career.calendar.length - career.round - 1),
    leader: a && a.points > 0 ? a.driverId : null, second: b && b.points > 0 ? b.driverId : null,
    gap: a && b ? a.points - b.points : 0,
    last: last ? placeIn(last, s.playerDriverId) : null,
    debut: s.history.length === 0 && run.length === 0,
    home: s.player.nationality === country,
  };
}

/** The most points that can be made up in one race. */
const ONE_RACE = 25;
/** Closer than this in the table is close. */
const CLOSE = 10;
const HOT_C = 44, COLD_C = 20, WET = 0.12;

const name = (c: CarEntry): string => `${c.driver.firstName} ${c.driver.lastName}`.trim();
const points = (n: number): string => `${n} point${n === 1 ? '' : 's'}`;

function weather(engine: RaceEngine): Beat {
  const w = engine.weather, reading = w.forecast.reading;
  const raining = w.rainRate > 0.03, coming = !!reading?.worsening && reading.confidence > 0.5;
  const [key, title] = raining ? ['wet', 'Rain'] : w.wetness > WET ? ['damp', 'Wet road'] : coming ? ['coming', 'Dry, with rain on the radar']
    : engine.track.def.ambience === 'night' ? ['night', 'Dry, under the lights'] : w.trackTempC >= HOT_C ? ['hot', 'Dry and hot']
      : w.trackTempC <= COLD_C ? ['cold', 'Dry and cold'] : ['dry', 'Dry'];
  return { say: [['show.weather.' + key]], shot: 'sky', card: { title, rows: [`Air ${Math.round(w.airTempC)}°, road ${Math.round(w.trackTempC)}°`] } };
}

/** Everything that makes today different and is true, the most important first. */
export function reasons(engine: RaceEngine, season: SeasonFacts | null): Beat[] {
  const out: Beat[] = [], me = engine.playerCar;
  const add = (key: string, fills: Fills, title: string, row: string, car?: CarEntry): void => {
    out.push({ say: [['show.why.' + key, fills]], shot: car ? 'car' : 'grid', car, card: { title, rows: [row] } });
  };
  const byId = (id: string | null): CarEntry | undefined => (id ? engine.cars.find((c) => c.driver.id === id) : undefined);
  if (season) {
    const a = byId(season.leader), b = byId(season.second);
    if (season.after === 0 && season.before > 0) {
      if (a && b && season.gap <= ONE_RACE) add('final', {}, 'The last race of the season', `${name(a)} leads ${name(b)} by ${points(season.gap)}`);
      else add('last', {}, 'The last race of the season', a ? `${name(a)} leads the championship` : engine.track.def.name);
    }
    if (me && season.debut) add('debut', { who: whoFill(me) }, 'First race', name(me), me);
    else if (season.before === 0) add('first', {}, 'The first race of the season', 'Everybody starts on nothing');
    if (me && a === me) add('leading', { who: whoFill(me) }, name(me), `Leads the championship by ${points(season.gap)}`, me);
    else if (a && b && season.before >= 2 && season.after > 0 && season.gap <= CLOSE) {
      add('close', { who: whoFill(a), whom: whoFill(b) }, 'The championship', `${name(a)} leads ${name(b)} by ${points(season.gap)}`, a);
    }
    if (me && season.last === 1) add('won', { who: whoFill(me) }, name(me), 'Won the last race', me);
    if (me && season.last === 0) add('stopped', { who: whoFill(me) }, name(me), 'Did not finish the last race', me);
    if (me && season.home) add('home', { who: whoFill(me) }, name(me), 'A home race', me);
  }
  const mate = me && engine.standings.find((c) => c !== me && c.driver.teamId === me.driver.teamId);
  if (me && mate && Math.ceil(me.position / 2) === Math.ceil(mate.position / 2) && me.position > 2) {
    const [x, y] = me.position < mate.position ? [me, mate] : [mate, me];
    add('beside', { who: whoFill(x), whom: whoFill(y) }, 'Side by side', `${name(x)} and ${name(y)}, the same team`, me);
  }
  const laps = engine.config.laps;
  if (laps > 0 && laps <= 10) add('short', {}, 'A short race', `${laps} lap${laps === 1 ? '' : 's'}, flat out`);
  else if (laps >= 30) add('long', {}, 'A long race', `${laps} laps, and tyres to look after`);
  out.push({ say: [['show.why.any']], shot: 'grid' });
  return out;
}

/** The whole show, in order. A short race gets a shorter one. `gridNote` says why the player starts where they do. */
export function preRace(engine: RaceEngine, season: SeasonFacts | null, gridNote = ''): Beat[] {
  const def = engine.track.def, me = engine.playerCar, grid = engine.standings, [a, b] = grid;
  const short = engine.config.laps > 0 && engine.config.laps <= 5;
  const out: Beat[] = [{
    say: [['show.hello.' + def.id]], then: 'show.dex', shot: 'arrive',
    card: { title: def.name, rows: [`${engine.config.name}, ${engine.config.laps} lap${engine.config.laps === 1 ? '' : 's'}`] },
  }, weather(engine)];
  if (!short) {
    out.push({
      say: [['at.' + def.id]], shot: 'circuit',
      card: { title: `${(engine.track.length / 1000).toFixed(2)} km`, rows: [def.corners?.length ? `${def.corners.length} corners, ${def.country}` : def.country] },
    });
  }
  if (a && b) {
    const f = { who: whoFill(a), whom: whoFill(b) };
    const same = a.driver.teamId === b.driver.teamId;
    out.push({
      say: [...(a === me ? [['show.front.you', f] as const] : []), ...(same ? [['show.front.mates', f] as const] : []), ['show.front', f]],
      shot: 'front', car: a, lineUp: true,
    });
  }
  const why = reasons(engine, season);
  out.push(...why.slice(0, short || why[0].say[0][0] === 'show.why.any' ? 1 : 2).filter((r, i) => i === 0 || r.say[0][0] !== 'show.why.any'));
  if (me && me !== a) {
    const at = me.position, f = { who: whoFill(me), place: fill.place(at) };
    out.push({
      say: [[at <= 4 ? 'show.you.near' : at <= 13 ? 'show.you.middle' : 'show.you.far', f]], shot: 'car', car: me,
      card: { title: name(me), rows: [`Starts P${at}`, ...(gridNote ? [gridNote] : [])] },
    });
  }
  out.push({ say: [['show.go']], shot: 'line' });
  return out;
}
