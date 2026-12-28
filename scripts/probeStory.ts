/**
 * Does the story hold together, whatever happens on the track?
 *
 * A conversation that thanks the player for a win they did not have, names
 * somebody who left two years ago, or promises an ending that never comes is
 * worse than silence. None of that shows up by reading the scenes one at a time,
 * so this does two things.
 *
 * ON PAPER: every scene's conditions, effects, speakers and {words} exist, every
 * arc can be walked from its first scene to an end down every answer, and no
 * line breaks a house rule. The biggest of those: the rival and the teammate may
 * be real people, so they never speak, and nobody says what they said.
 *
 * IN PLAY: dozens of careers are run, winning, average, losing and mixed, in
 * both modes, with random answers. Every scene that is drawn is checked against
 * the results by a second set of sums written here, which shares no code with
 * the story engine.
 *
 * Run: npm run probe:story              the full check
 *      npm run probe:story -- --say 3   prints one career's conversations, and its people at the end
 */

import { Rng } from '../src/core/MathUtils';
import { Career } from '../src/career/Career';
import {
  CONDITIONS, EFFECTS, STORY_CAST, type CareerEvent, type StoryMoment, type When,
} from '../src/career/Events';
import { characterOf, characters, type CharacterView } from '../src/career/Characters';
import { PRESS_QUESTIONS, pressQuestions } from '../src/career/PressRoom';
import { KIND_OF } from '../src/career/Said';
import { SCENES } from '../src/career/story';
import { DEPTH, MENTIONED } from '../src/career/story/depth';
import * as PEOPLE from '../src/career/story/profiles';
import { ARCS, PERSON_ARCS, PLACES, type ArcId } from '../src/career/story/types';
import { roundPoints, simulateRound, sortedStandings, sprintPoints, type RoundResult } from '../src/career/Season';
import { decode, encode } from '../src/career/SaveCodec';
import { findDriver, findTeam } from '../src/career/World';
import { REAL_ROSTER, TIER_ORDER } from '../src/data/roster';
import { getCircuit } from '../src/data/tracks/circuits';
import { personFor } from '../src/ui/people/Cast';

const failures: string[] = [];
const kinds = new Map<string, number>();
/** Three of each kind of failure is enough to find it. */
function check(ok: boolean, kind: string, msg: string): void {
  if (ok) return;
  const n = (kinds.get(kind) ?? 0) + 1;
  kinds.set(kind, n);
  if (n <= (process.argv.includes('--all') ? 99 : 3)) failures.push(kind + ': ' + msg);
}

const say = process.argv.indexOf('--say');
const sayCareer = say > 0 ? Number(process.argv[say + 1] ?? 0) : -1;

// ===========================================================================
// On paper
// ===========================================================================

const BY_ID = new Map(SCENES.map((ev) => [ev.id, ev]));
const SPEAKERS = new Set<string>([...Object.keys(STORY_CAST), 'principal', 'f1principal']);
/** Two more who can hear about it, and never say anything. */
const HEARERS = new Set<string>([...SPEAKERS, 'rival', 'teammate']);
/** Where a screen puts somebody when a scene does not say. */
const USUALLY: Record<string, string> = {
  principal: 'office', f1principal: 'office', backer: 'office', manager: 'paddock', journalist: 'press', mentor: 'kart', producer: 'paddock', tabloid: 'press',
};
const WORDS = new Set(['first', 'last', 'sprint', 'age', 'team', 'f1team', 'bigteam', 'boss', 'engineer', 'teammate',
  'oldmate', 'rival', 'exrival', 'exmate', 'pos', 'posth', 'table', 'tableth', 'points', 'left', 'leftraces', 'wins', 'podiums',
  'dnfs', 'best', 'bestat', 'matescore', 'matescoreback', 'rivalscore', 'rivalscoreback', 'meetings',
  'rivalgap', 'leader', 'gap', 'winner', 'nextbest', 'circuit', 'country', 'year', 'nextyear', 'season',
  'seasons', 'pastseasons', 'tier', 'lasttier', 'lastpos', 'lastposth', 'lastpoints', 'champ', 'lastteam', 'cons',
  'lastcons', 'starts', 'careerwins', 'titles', 'myteam',
  'expected', 'aim', 'aimnow', 'aimhigh', 'aimsteady', 'aimbeat', 'aimnext']);
/** "The next one" in these is not the next race of the season. */
const NOT_THE_NEXT_RACE = new Set(['f1-win', 'owner-first-win', 'mate-ahead', 'close-win']);

const linesOf = (ev: CareerEvent): string[] => [
  ev.title, ev.text, ev.asOwner?.text ?? '', ...(ev.recall ?? []).map((r) => r.text),
  ...ev.choices.flatMap((c) => [
    c.text, c.reply, c.memory ?? '', c.hint ?? '', c.news?.headline ?? '', c.news?.detail ?? '',
  ]),
];

/** Real people are in this game by name only, so no scene is written about one. */
const REAL_NAMES = TIER_ORDER.flatMap((t) => REAL_ROSTER.tiers[t].drivers)
  // A surname that is also an ordinary word at the start of a sentence.
  .map((d) => d.lastName).filter((n) => n.length > 3 && n !== 'Sharp');

// --- Nobody real is quoted --------------------------------------------------------------
const DRIVER = '\\{(?:rival|teammate|exrival|exmate|oldmate|leader|winner|nextbest|champ)\\}';
const SAYING = '(?:said|says?|saying|asked|asks?|told|tells?|answered|answers|replied|replies|wrote|writes|shouted|whispered'
  + '|suggested|admitted|promised|agreed|explained|joked|laughed that|thinks?|thought|believes?|feels?|felt|hopes?|wants?|likes?)';
/** Somebody else who could be the one talking. */
const OTHERS = '(?:I|me|we|us|you|he|she|mechanics?|somebody|nobody|everybody|people|engineers?)';
const QUOTING: [RegExp, string][] = [
  [new RegExp(DRIVER + "(?!'s)(?:(?!\\b" + OTHERS + "\\b)[^.?!])*\\b" + SAYING + '\\b'), 'the driver says something'],
  [new RegExp('\\bI (?:have )?(?:just )?(?:asked|interviewed|rang|spoke to|spoken to|talked to|had a word with) ' + DRIVER), 'somebody passes on what the driver said'],
  [new RegExp('\\b(?:according to|from|by) ' + DRIVER + '(?! \'s|\'s)(?= *(?:[:,"]|$))'), 'a message from the driver'],
  [new RegExp(DRIVER + "'s (?:words|message|answer|reply|quote|voice|letter)\\b"), 'the words of the driver'],
];

/** What is wrong with a line somebody else says about a driver, or null. `own` is what the player can say. */
function quotes(line: string, aboutDriver: boolean, own: readonly string[]): string | null {
  for (const [bad, why] of QUOTING) if (bad.test(line)) return why;
  if (!aboutDriver) return null;
  if (new RegExp('\\b[Tt]hey (?:both )?' + SAYING + '\\b').test(line)) return '"they" could be the driver';
  // Any quotation in a scene about a driver has to belong to somebody it names.
  for (const m of line.matchAll(/"([^"]*)"/g)) {
    const lead = line.slice(0, m.index).split(/[.?!] /).at(-1)!;
    if (!own.some((t) => t.includes(m[1])) && !/\bmechanics?\b/.test(lead)) return 'a quotation that is nobody\'s';
  }
  return null;
}

for (const ev of SCENES) {
  const own = ev.choices.map((c) => c.text);
  const said = [ev.title, ev.text, ev.asOwner?.text ?? '', ...(ev.recall ?? []).map((r) => r.text),
    ...ev.choices.flatMap((c) => [c.reply, c.hint ?? '', c.memory ?? '', c.news?.headline ?? '', c.news?.detail ?? ''])];
  const about = PERSON_ARCS.includes(ev.arc!) || new RegExp(DRIVER).test([...said, ...own].join(' '));
  for (const line of said) check(quotes(line, about, own) === null, 'a driver quoted', ev.id + ', ' + quotes(line, about, own) + ': ' + line);
  // What the player says is theirs, but it cannot put words in somebody else's mouth either.
  for (const line of own) check(quotes(line, false, own) === null, 'a driver quoted', ev.id + ', ' + quotes(line, false, own) + ': ' + line);
}
for (const q of PRESS_QUESTIONS) {
  const about = new RegExp(DRIVER).test(q.text);
  check(quotes(q.text, about, []) === null, 'a driver quoted', 'press ' + q.id + ': ' + q.text);
}

const ids = new Set<string>();
for (const ev of SCENES) {
  check(!ids.has(ev.id), 'two scenes with one id', ev.id);
  ids.add(ev.id);
  check(SPEAKERS.has(ev.speaker) && SPEAKERS.has(ev.asOwner?.speaker ?? ev.speaker), 'somebody who cannot speak', ev.id + ' ' + ev.speaker);
  if (ev.place) {
    const usual = USUALLY[ev.speaker] ?? (ev.phase === 'post' ? 'pitwall' : 'garage');
    check(PLACES.includes(ev.place), 'a place there is no picture of', ev.id + ' ' + ev.place);
    check(ev.place !== usual, 'a place that did not need saying', ev.id + ' ' + ev.place);
  }
  if (ev.parting) {
    // It has to be able to happen whatever else is going on, or the story is dropped after all.
    check(PERSON_ARCS.includes(ev.arc!) && ev.chapter === true && ev.ends === true && ev.phase === 'pre', 'a parting that could be missed', ev.id);
    check(Object.keys(ev.when).every((k) => k === 'minRound') && (ev.when.minRound ?? 0) <= 3, 'a parting that could be missed', ev.id);
    check(!ev.recall || Object.keys(ev.recall.at(-1)!.when).length === 0, 'a parting that could be missed', ev.id);
  }
  check(ev.choices.length >= 2 && ev.choices.length <= 4, 'answers', ev.id + ' has ' + ev.choices.length);
  for (const w of [ev.when, ...(ev.recall ?? []).map((r) => r.when)] as When[]) {
    for (const k of Object.keys(w)) check(k in CONDITIONS, 'unknown condition', ev.id + ' ' + k);
    for (const [id, picks] of [...Object.entries(w.after ?? {}), ...Object.entries(w.chose ?? {}), ...Object.entries(w.lastYear ?? {})]) {
      const from = BY_ID.get(id);
      check(from !== undefined, 'follows a scene that does not exist', ev.id + ' after ' + id);
      if (picks !== true) {
        for (const p of picks) {
          check(p < (from?.choices.length ?? 0), 'follows an answer that does not exist', ev.id + ' after ' + id + '[' + p + ']');
        }
      }
    }
    check((w.delay === undefined && !w.laterSeason) || w.after !== undefined, 'a delay with nothing to wait for', ev.id);
  }
  for (const c of ev.choices) {
    for (const k of Object.keys(c.effects)) check(k in EFFECTS, 'unknown effect', ev.id + ' ' + k);
    for (const k of Object.keys(c.others ?? {})) check(HEARERS.has(k), 'unknown person', ev.id + ' ' + k);
    check(c.memory !== undefined, 'an answer nobody remembers', ev.id + ': ' + c.text);
    check((c.hint ?? '').length > 0, 'an answer with no hint', ev.id + ': ' + c.text);
    check(c.text.length <= 100, 'an answer too long for its button', ev.id + ': ' + c.text);
  }
  for (const line of linesOf(ev)) {
    for (const m of line.matchAll(/\{(\w*)\}/g)) check(WORDS.has(m[1]), 'unknown word', ev.id + ' {' + m[1] + '}');
    check(!/[—–;]/.test(line), 'punctuation nobody says out loud', ev.id + ': ' + line);
    check(!/ {2}|^ | $/.test(line), 'stray space', ev.id + ': "' + line + '"');
    for (const n of REAL_NAMES) {
      check(!new RegExp('\\b' + n + '\\b').test(line), 'a real person in a written scene', ev.id + ': ' + n);
    }
  }
  check(ev.text.length <= 600, 'a speech', ev.id + ' is ' + ev.text.length + ' letters');
  const spoken = [ev.text, ...ev.choices.flatMap((c) => [c.text, c.reply])].join(' ');
  if (ev.phase === 'post' && /next (weekend|race|one\b|sunday)/i.test(spoken)) {
    check((ev.when.minLeft ?? 0) >= 1 || ev.when.maxRound !== undefined || NOT_THE_NEXT_RACE.has(ev.id),
      'a next race after the last', ev.id);
  }
}

// A door that nothing opens. Flags are plain strings, so a typing mistake is silent.
const SET = new Set(SCENES.flatMap((ev) => ev.choices.flatMap((c) => (c.flag ? [c.flag] : []))));
// The one a winter sets: the player went up a championship while Owen had an offer.
SET.add('ines-upstairs');
for (const ev of SCENES) {
  for (const w of [ev.when, ...(ev.recall ?? []).map((r) => r.when)] as When[]) {
    for (const flag of [w.flag, w.notFlag].flat()) check(!flag || SET.has(flag), 'a flag nothing sets', ev.id + ' ' + flag);
  }
}

// --- The pages about people ---------------------------------------------------------
const words = (x: unknown): string[] => (typeof x === 'string' ? [x]
  : typeof x === 'object' && x !== null && !(x instanceof RegExp) ? Object.values(x).flatMap(words) : []);
for (const line of [...words(PEOPLE), ...words(DEPTH).filter((w) => !BY_ID.has(w) && !(w in DEPTH) && w !== 'done' && w !== 'lost')]) {
  check(!/[—–;{}]/.test(line), 'punctuation nobody says out loud', line);
  check(!/ {2}|^ | $/.test(line), 'stray space', '"' + line + '"');
  for (const n of REAL_NAMES) check(!new RegExp('\\b' + n + '\\b').test(line), 'a real person in a written page', n + ': ' + line);
}
for (const p of [...Object.values(PEOPLE.PROFILES), ...PEOPLE.FAR_PEOPLE]) {
  check(p.bio[0].at === undefined && p.bio[0].when === undefined, 'a page that starts empty', words(p)[0]);
}

for (const [who, d] of Object.entries(DEPTH)) {
  check(d.wants[0].when === undefined && d.wants[0].at === undefined && (d.wants[0].state ?? 'open') === 'open', 'a page that starts empty', who + ' wants nothing');
  for (const t of d.ties) check(t.to in DEPTH && t.to !== who, 'a tie to nobody', who + ' to ' + t.to);
}
// Walt's club is shut on one side of his story and open on the other. No scene may stand on both.
for (const ev of SCENES.filter((x) => /\b(rang the club|gate at the club|opened? that gate|shed, and he came down)\b/.test(x.text) && !x.when.after && x.id !== 'walt-letter' && x.phase !== 'post')) {
  check([ev.when.notFlag].flat().includes('club-lost') && !!ev.when.notDuring?.includes('walt'), 'a club that is shut and open', ev.id);
}
for (const [id, picks] of MENTIONED) {
  const from = BY_ID.get(id);
  check(from !== undefined, 'a page that leans on a scene that does not exist', id);
  for (const p of picks) check(p < (from?.choices.length ?? 0), 'a page that leans on an answer that does not exist', id + '[' + p + ']');
}

// --- Every arc, down every answer --------------------------------------------------
interface ArcShape { scenes: number; starts: number; ends: number; shortest: number; longest: number }
const shapes = new Map<ArcId, ArcShape>();
for (const arc of Object.keys(ARCS) as ArcId[]) {
  const scenes = SCENES.filter((ev) => ev.arc === arc);
  const starts = scenes.filter((ev) => !ev.when.after && !ev.parting);
  const partings = scenes.filter((ev) => ev.parting);
  check(partings.length > 0 || !PERSON_ARCS.includes(arc), 'an arc with no parting', arc);
  const over = (ev: CareerEvent, pick: number): boolean => ev.ends === true || (ev.ends?.includes(pick) ?? false);
  const follows = (id: string, pick: number): CareerEvent[] => scenes.filter((ev) => {
    const picks = ev.when.after?.[id];
    return picks !== undefined && (picks === true || picks.includes(pick));
  });
  const reached = new Set<string>();
  let shortest = Infinity;
  let longest = 0;
  let ends = 0;
  const walk = (ev: CareerEvent, path: string[]): void => {
    reached.add(ev.id);
    if (path.includes(ev.id)) { check(false, 'an arc that goes in circles', path.join(' > ') + ' > ' + ev.id); return; }
    ev.choices.forEach((_, pick) => {
      const here = [...path, ev.id];
      if (over(ev, pick)) {
        ends++;
        shortest = Math.min(shortest, here.length);
        longest = Math.max(longest, here.length);
        return;
      }
      const next = follows(ev.id, pick);
      check(next.length > 0, 'an arc that stops in the middle', ev.id + '[' + pick + ']');
      for (const n of next) walk(n, here);
    });
  };
  for (const s of starts) walk(s, []);
  check(starts.length > 0, 'an arc with no beginning', arc);
  for (const ev of scenes) check(reached.has(ev.id) || ev.parting === true, 'an arc scene nothing leads to', ev.id);
  check(longest >= 3, 'an arc that is only a conversation', arc + ' is ' + longest);
  shapes.set(arc, { scenes: scenes.length, starts: starts.length, ends, shortest, longest });
}

// ===========================================================================
// In play
// ===========================================================================

const finishOf = (r: RoundResult, id: string): number =>
  r.retired.includes(id) || (r.disqualified ?? []).includes(id) ? 0 : r.order.indexOf(id) + 1;

/** The second set of sums. Only raw results and history go in. */
interface Truth {
  results: readonly RoundResult[];
  today: RoundResult | null;
  me: string;
  finishes: number[];
  at: number;
  mate: string | undefined;
  rival: string | undefined;
  mateWins: [number, number];
  rivalWins: [number, number];
  table: { id: string; points: number }[];
  myPlace: number;
  left: number;
  nextCircuit: string;
}

function truthOf(career: Career, today: RoundResult | null): Truth {
  const s = career.state;
  const ts = s.season.tiers[s.tier];
  const me = s.playerDriverId;
  const mate = s.world.tiers[s.tier].drivers
    .find((d) => d.teamId === s.teamId && d.id !== me && !d.reserve && !d.retired)?.id;
  const rival = career.rival()?.driver.id;
  const score = (them: string | undefined): [number, number] => {
    const out: [number, number] = [0, 0];
    for (const r of ts.results) {
      if (!them || !r.order.includes(me) || !r.order.includes(them)) continue;
      const a = finishOf(r, me);
      const b = finishOf(r, them);
      if (a > 0 && (b === 0 || a < b)) out[0]++;
      else if (b > 0 && (a === 0 || b < a)) out[1]++;
    }
    return out;
  };
  const table = ts.standings.map((e) => ({ id: e.driverId, points: e.points, wins: e.wins, pods: e.podiums, best: e.bestFinish }))
    .sort((a, b) => b.points - a.points);
  return {
    results: ts.results, today, me, finishes: ts.results.map((r) => finishOf(r, me)),
    at: today ? finishOf(today, me) : 0, mate, rival,
    mateWins: score(mate), rivalWins: score(rival), table,
    myPlace: career.championshipPosition, left: career.calendar.length - ts.results.length,
    nextCircuit: today?.circuitId ?? career.currentCircuitId,
  };
}

/** Place in the short race of the same weekend, 0 for not finishing it. */
const sprintOf = (t: Truth): number => {
  const s = t.today?.sprint;
  return !s || s.retired.includes(t.me) || s.disqualified?.includes(t.me) ? 0 : s.order.indexOf(t.me) + 1;
};
const tail = (f: number[], n: number, ok: (p: number) => boolean): boolean => f.length >= n && f.slice(-n).every(ok);
const inPoints = (p: number): boolean => p > 0 && p <= 10;
/** Whether each weekend gave a point. A sprint counts. */
const scored = (t: Truth, c: Career): boolean[] => t.results.map((r) => roundPoints(c.tier, r, t.me) > 0);

/** What a condition promises, said again in different sums. Missing ones are not about results. */
const PROMISE: { [K in keyof When]?: (v: never, t: Truth, c: Career) => boolean } = {
  mode: (v: string, _t, c) => c.state.mode === v,
  tiers: (v: string[], _t, c) => v.includes(c.tier),
  maxFinish: (v: number, t) => t.at > 0 && t.at <= v,
  minFinish: (v: number, t) => t.at >= v,
  finished: (v: boolean, t) => (t.at > 0) === v,
  sprint: (v: boolean, _t, c) => (c.tier !== 'F1' || c.round % 4 === 1) === v,
  maxSprint: (v: number, t) => { const p = sprintOf(t); return p > 0 && p <= v; },
  sprintOut: (v: boolean, t) => (t.today?.sprint?.retired.includes(t.me) ?? false) === v,
  retired: (v: boolean, t) => (t.today?.retired.includes(t.me) ?? false) === v,
  wet: (v: boolean, t) => (t.today?.wetRace ?? false) === v,
  teammateAhead: (v: boolean, t) => !v || (finishOf(t.today!, t.mate!) > 0 && finishOf(t.today!, t.mate!) < t.at),
  beatRival: (v: boolean, t) => {
    const them = finishOf(t.today!, t.rival!);
    return t.at > 0 && them > 0 && (v ? t.at < them : them < t.at);
  },
  first: (v: string, t, c) => {
    const good = (p: number): boolean => p > 0 && (v === 'win' ? p === 1 : v === 'podium' ? p <= 3 : p <= 10);
    if (v === 'points' && (scored(t, c).slice(0, -1).includes(true) || (t.today?.sprint && sprintPoints(c.tier, t.today.sprint, t.me) > 0))) return false;
    return good(t.at) && !t.finishes.slice(0, -1).some(good)
      && !firsts.get(c)!.has(c.tier + v);
  },
  retiredLast: (v: boolean, t) => (t.finishes[t.finishes.length - (t.today ? 2 : 1)] === 0) === v,
  winRun: (v: number, t) => tail(t.finishes, v, (p) => p === 1) && t.finishes.at(-1 - v) !== 1,
  pointsRun: (v: number, t) => tail(t.finishes, v, inPoints),
  dryRun: (v: number, t, c) => t.results.length >= v && !scored(t, c).slice(-v).includes(true),
  minWins: (v: number, t) => t.finishes.filter((p) => p === 1).length >= v,
  maxWins: (v: number, t) => t.finishes.filter((p) => p === 1).length <= v,
  minPodiums: (v: number, t) => t.finishes.filter((p) => p > 0 && p <= 3).length >= v,
  maxPodiums: (v: number, t) => t.finishes.filter((p) => p > 0 && p <= 3).length <= v,
  minDnfs: (v: number, t) => t.finishes.filter((p) => p === 0).length >= v,
  outRun: (v: number, t) => tail(t.finishes, v, (p) => p === 0) && t.finishes.at(-1 - v) !== 0
    && t.results.slice(-v).every((r) => r.retired.includes(t.me)),
  endedDry: (v: number, t, c) => inPoints(t.at) && t.results.length > v && !scored(t, c).slice(-1 - v, -1).includes(true),
  onTarget: (v: boolean, t, c) => (t.at === c.lastRace?.expected) === v,
  nearTarget: (v: boolean, t, c) => (Math.abs(t.at - (c.lastRace?.expected ?? 99)) === 1) === v,
  scoredSince: (v: Record<string, number>, t, c) => Object.entries(v).every(([id, n]) => pointsSince(c, t, id) >= n),
  notScoredSince: (v: Record<string, number>, t, c) => Object.entries(v).every(([id, n]) => pointsSince(c, t, id) < n),
  aimBy: (v: string, _t, c) => c.state.narrative.aim?.year === c.state.season.year && c.state.narrative.aim.by === v,
  aimMet: (v: boolean, t, c) => aimKept(c, t) === v,
  aimAsked: (v: boolean, _t, c) => (c.state.narrative.aim?.year === c.state.season.year) === v,
  halfway: (v: boolean, t) => (t.finishes.length * 2 >= t.finishes.length + t.left) === v,
  minMateLead: (v: number, t) => t.mateWins[0] - t.mateWins[1] >= v,
  maxMateLead: (v: number, t) => t.mateWins[0] - t.mateWins[1] <= v,
  minMeetings: (v: number, t) => t.rivalWins[0] + t.rivalWins[1] >= v,
  maxPosition: (v: number, t) => t.myPlace > 0 && t.myPlace <= v,
  minPosition: (v: number, t) => t.myPlace >= v,
  minLeft: (v: number, t) => t.left >= v,
  maxLeft: (v: number, t) => t.left <= v,
  circuit: (v: string, t) => t.nextCircuit === v,
  home: (v: boolean, t, c) => (getCircuit(t.nextCircuit).country === c.state.player.nationality) === v,
  minSeason: (v: number, _t, c) => c.state.history.length + 1 >= v,
  maxSeason: (v: number, _t, c) => c.state.history.length + 1 <= v,
  lastMax: (v: number, _t, c) => (c.state.history.at(-1)?.playerPosition ?? 99) <= v,
  lastMin: (v: number, _t, c) => (c.state.history.at(-1)?.playerPosition ?? 0) >= v,
  improved: (v: boolean, t, c) => c.state.history.at(-1)?.playerTier === c.tier && (t.myPlace < c.state.history.at(-1)!.playerPosition) === v,
  lastYear: (v: Record<string, number[]>, _t, c) => Object.entries(v).every(([id, picks]) => Object.entries(c.state.narrative.answers ?? {})
    .some(([k, a]) => k.startsWith(id + '@') && Math.floor(a[1] / 40) === c.state.history.length - 1 && picks.includes(a[0]))),
  newTeam: (v: boolean, _t, c) => (c.state.history.length > 0 && c.state.history.at(-1)!.playerTeamId !== c.state.teamId) === v,
  newTier: (v: boolean, _t, c) => (c.state.history.at(-1)?.playerTier !== c.tier) === v,
  contractUp: (v: boolean, _t, c) => (c.state.contractYears <= 1 && !c.state.narrative.preContract) === v,
  minMateBond: (v: number, t, c) => (c.state.narrative.bonds?.[t.mate ?? ''] ?? 50) >= v,
  maxMateBond: (v: number, t, c) => (c.state.narrative.bonds?.[t.mate ?? ''] ?? 50) <= v,
  broke: (v: boolean, _t, c) => ((c.state.team?.cashUsd ?? 0) < 0) === v,
  // What was said to the press, from the probe's own list of the answers it gave.
  said: (v: string[], t, c) => (spoken.get(c) ?? []).some((q) => q.race === t.results.length && q.year === c.state.season.year && v.includes(KIND_OF.get(q.id) ?? 'plain')),
  saidThis: (v: string[], t, c) => (spoken.get(c) ?? []).some((q) => q.race === t.results.length && q.year === c.state.season.year && v.includes(q.id)),
  quiet: (v: number, _t, c) => (silent.get(c) ?? 0) >= v,
  tape: (v: string, t) => v !== 'mate' || t.results.some((r) => r.retired.includes(t.mate!)),
  bad: (v: string, t, c) => {
    const out = t.today!.retired.includes(t.me);
    const low = t.at > 0 && t.at - (c.lastRace?.expected ?? 99) >= 6;
    const last = t.at > 1 && !t.today!.order.some((id) => finishOf(t.today!, id) > t.at);
    return ({ out, low, last, any: out || low || last } as Record<string, boolean>)[v];
  },
};

/** Every answer this probe has given to a reporter, and races in a row without one. */
const spoken = new Map<Career, { year: number; race: number; id: string; text: string }[]>();
const silent = new Map<Career, number>();

/** Races in the points since a scene was answered this season. */
function pointsSince(c: Career, t: Truth, id: string): number {
  const at = Math.max(...Object.entries(c.state.narrative.answers ?? {}).filter(([k]) => k.split('@')[0] === id).map(([, a]) => a[1]));
  const from = at - c.state.history.length * 40;
  check(from >= 0, 'judged on another season', id);
  return t.finishes.slice(from).filter(inPoints).length;
}

/** Whether what the player said they would do has been done, from the results alone. */
function aimKept(c: Career, t: Truth): boolean {
  const aim = c.state.narrative.aim!;
  const mine = t.table.find((e) => e.id === t.me)?.points ?? 0;
  const done = (ok: (p: number) => boolean): number => t.finishes.filter((p) => p > 0 && ok(p)).length;
  if (aim.kind === 'title') return t.myPlace === 1 && mine > 0;
  if (aim.kind === 'win') return done((p) => p === 1) >= aim.target;
  if (aim.kind === 'podium') return done((p) => p <= 3) >= aim.target;
  if (aim.kind === 'points') return mine > 0;
  if (aim.kind === 'count') return done((p) => p <= 10) >= aim.target;
  if (aim.kind === 'better') return t.myPlace < aim.target;
  const theirs = t.table.find((e) => e.id === aim.driverId)?.points ?? 0;
  if (mine !== theirs) return mine > theirs;
  // Nobody has beaten anybody with no points and races to go.
  if (mine === 0 && t.left > 0) return false;
  // Level on points: whoever is higher in the table the player can see.
  const order = sortedStandings(c.season.tiers[c.tier]).map((e) => e.driverId);
  return order.indexOf(t.me) < order.indexOf(aim.driverId!);
}

/** Firsts the player has already had, by championship. */
const firsts = new Map<Career, Set<string>>();

const NUMBER = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const many = (n: number, one: string): string => (NUMBER[n] ?? n) + ' ' + one + (n === 1 ? '' : 's');
const pts = (n: number): string => (n === 0 ? 'no' : n) + (n === 1 ? ' point' : ' points');

/** What the words on the screen have to say, for every word that is a fact. */
function facts(career: Career, t: Truth): Record<string, string | undefined> {
  const s = career.state;
  const surname = (id: string | undefined): string | undefined => (id ? findDriver(s.world, id)?.lastName : undefined);
  const team = (id: string | undefined): string | undefined => (id ? findTeam(s.world, id)?.shortName : undefined);
  const mine = t.table.find((e) => e.id === t.me)?.points ?? 0;
  const theirs = t.table.find((e) => e.id === t.rival)?.points ?? 0;
  const top = t.table.filter((e) => e.id !== t.me)[0]?.points ?? 0;
  const best = Math.min(...t.finishes.filter((p) => p > 0));
  const last = s.history.at(-1);
  return {
    first: s.player.firstName, last: s.player.lastName, age: String(s.player.age),
    team: team(s.teamId), teammate: surname(t.mate), rival: surname(t.rival),
    pos: String(t.at), sprint: String(sprintOf(t)), table: String(t.myPlace), points: pts(mine),
    left: String(t.left), leftraces: many(t.left, 'race'),
    wins: many(t.finishes.filter((p) => p === 1).length, 'win'),
    podiums: many(t.finishes.filter((p) => p > 0 && p <= 3).length, 'podium'),
    matescore: t.mateWins.join(' to '), matescoreback: t.mateWins.slice().reverse().join(' to '),
    rivalscore: t.rivalWins.join(' to '), rivalscoreback: t.rivalWins.slice().reverse().join(' to '),
    rivalgap: pts(Math.abs(mine - theirs)), gap: pts(Math.abs(mine - top)),
    best: 'P' + best,
    bestat: getCircuit(t.results.find((r) => finishOf(r, t.me) === best)?.circuitId ?? t.nextCircuit).name,
    circuit: getCircuit(t.nextCircuit).name, country: getCircuit(t.nextCircuit).country,
    year: String(s.season.year), nextyear: String(s.season.year + 1),
    lastpos: last ? String(last.playerPosition) : undefined,
    lastpoints: last ? pts(last.playerPoints) : undefined,
    lastteam: team(last?.playerTeamId),
    engineer: s.narrative.flags['ines-away'] ? 'Joss' : 'Owen',
    expected: t.today ? 'P' + career.lastRace?.expected : undefined,
    aim: s.narrative.aim?.year === s.season.year ? s.narrative.aim.text : undefined,
  };
}

/** Stories begun in an earlier season with somebody who is not the rival, or the teammate, any more. */
function droppedArcs(career: Career): string[] {
  const s = career.state;
  const now: Record<string, string | undefined> = { rival: career.rival()?.driver.id, mate: career.teammate()?.id };
  if (now.rival === now.mate) now.rival = undefined;
  const moved = s.history.length > 0 && s.history.at(-1)!.playerTeamId !== s.teamId;
  return Object.entries(s.narrative.arcs ?? {}).filter(([key, a]) => {
    const [arc, person] = key.split('@');
    if (a.done || Math.floor(a.at / 40) >= s.history.length) return false;
    return person ? person !== now[arc] : arc === 'crew' && moved;
  }).map(([key]) => key);
}

/** Everything about one drawn scene that could be a lie. */
function inspect(career: Career, moment: StoryMoment, today: RoundResult | null, where: string): void {
  const ev = moment.event;
  const t = truthOf(career, today);
  const at = where + ' ' + ev.id;

  for (const [k, v] of Object.entries(ev.when) as [keyof When, never][]) {
    const promise = PROMISE[k];
    if (!promise) continue;
    let ok = false;
    try { ok = promise(v, t, career); } catch { ok = false; }
    check(ok, 'a scene that is not true', at + ': ' + k + ' ' + JSON.stringify(v));
  }

  const owner = career.state.mode === 'myteam';
  const raw = (owner && ev.asOwner?.text) || ev.text;
  const truth = facts(career, t);
  for (const m of raw.matchAll(/\{(\w+)\}/g)) {
    const want = truth[m[1]];
    if (want !== undefined) {
      check(moment.text.toLowerCase().includes(want.toLowerCase()), 'a wrong word', at + ': {' + m[1] + '} should be "' + want + '" in "' + moment.text + '"');
    }
  }
  for (const line of [moment.title, moment.text, moment.recap ?? '', ...moment.choices.map((c) => c.text)]) {
    check(!/[{}]|undefined|NaN|\[object/.test(line), 'an unfilled word', at + ': ' + line);
    check(!/(^|[a-z]{2}[.?!] )[a-z]/.test(line), 'a sentence with a small letter', at + ': ' + line);
    check(!/ {2}| \.| ,|\.\.(?!\.)/.test(line), 'a hole where a word should be', at + ': ' + line);
  }
  // The last word of the season holds what was said early on next to what happened.
  if (moment.phase === 'closing' && career.state.narrative.aim?.year === career.state.season.year) {
    const { aim } = career.state.narrative;
    check((moment.recap ?? '').includes(aim.was ?? aim.text), 'an aim nobody came back to', at + ': ' + moment.recap);
    aims.asked++;
    if (aimKept(career, t)) aims.kept++;
    if (aim.was) aims.changed++;
    aims.by.set(aim.by, (aims.by.get(aim.by) ?? 0) + 1);
    aims.kinds.set(aim.kind, (aims.kinds.get(aim.kind) ?? 0) + 1);
  }
  check(moment.speaker.name.trim().length > 3, 'nobody is speaking', at);
  check(!findDriver(career.world, moment.speaker.characterId) && !findDriver(career.world, moment.speaker.personId), 'a driver speaking', at);
  check(moment.place === ev.place, 'the wrong place', at);
  if (ev.parting) {
    // Nobody can say the name out loud, so it is on the note beside them, and that is where it has to be right.
    const names = droppedArcs(career).filter((k) => k.startsWith(ev.arc + '@')).map((k) => findDriver(career.world, k.split('@')[1])?.lastName);
    check(names.length > 0 && names.some((n) => n === undefined || moment.slips.some((s) => s.value.includes(n))), 'a goodbye to the wrong person', at + ': ' + moment.slips.map((s) => s.value).join(', '));
  }
  if (owner) check(moment.speaker.id !== 'principal', 'an owner with a boss', at);

  const flags = career.state.narrative.flags;
  if (flags['ines-away'] && !ev.fromAway) {
    check(moment.speaker.id !== 'engineer', 'somebody who has left', at);
    check(ev.arc === 'ines' || !moment.text.includes('Owen'), 'talks about Owen as if she were here', at);
  }
  if (flags['dom-away'] && !ev.fromAway) {
    check(moment.speaker.id !== 'manager', 'somebody who has left', at);
    check(ev.arc === 'dominic' || !moment.text.includes('Dominic'), 'talks about Dominic as if he were here', at);
  }
}

/** What the player said the seasons were for, and whether they were. */
const aims = { asked: 0, kept: 0, changed: 0, by: new Map<string, number>(), kinds: new Map<string, number>() };

// --- The people ------------------------------------------------------------------------

const REAL_IDS = new Set(TIER_ORDER.flatMap((t) => REAL_ROSTER.tiers[t].drivers.map((d) => d.id)));
const INVENTED = new Set([...PEOPLE.MADE_UP_DRIVERS, ...words(PEOPLE.PROFILES), ...words(PEOPLE.PRINCIPALS)]);
/** Every line that somebody's page can show as the story moves. */
const PAGE_LINES = words(DEPTH).filter((w) => w.length > 25);
const pages = { read: 0, most: 0, paragraphs: [] as number[][], changed: [] as number[][], wants: new Set<string>(), lines: new Set<string>() };

/** Every page a player could open right now. */
function readPeople(career: Career, where: string): void {
  const s = career.state;
  const all = characters(career);
  const has = (id: string): boolean => all.some((c) => c.id === id);
  check(new Set(all.map((c) => c.id)).size === all.length, 'the same person twice', where);
  for (const id of ['engineer', 'mentor', 'manager', 'journalist']) check(has(id), 'somebody missing', where + ' ' + id);
  if (!s.team) check(has('principal:' + s.teamId), 'somebody missing', where + ' the boss');
  const mate = career.teammate();
  if (mate) check(has(mate.id), 'somebody missing', where + ' the teammate');
  const rival = career.rival();
  if (rival) check(has(rival.driver.id), 'somebody missing', where + ' the rival');
  check(!has(s.playerDriverId), 'a page about the player', where);
  pages.most = Math.max(pages.most, all.length);

  for (const c of all) {
    pages.read++;
    const at = where + ' ' + c.id;
    const again = characterOf(career, c.id);
    check(JSON.stringify(again) === JSON.stringify(c), 'two versions of one person', at);
    check(c.bio.length > 0 && c.line.length > 0 && c.mood.length > 0 && c.role.length > 0, 'an empty page', at);
    for (const line of [c.name, c.role, c.line, c.mood, c.from ?? '-', ...c.bio, ...c.traits, ...c.moments.map((m) => m.text)]) {
      check(line.length > 0 && !/[{}—]|undefined|NaN| {2}|^ | $|\.\.(?!\.)/.test(line), 'a broken page', at + ': "' + line + '"');
    }
    // What moves: what they want, what they fear, the others, and what the player changed.
    const deep = [c.want?.text, c.fear ?? undefined, ...(c.ties ?? []).map((t) => t.text), ...(c.changed ?? []), c.told?.text].filter((x) => x !== undefined);
    for (const line of deep) {
      check(!/[{}—]|undefined|NaN| {2}|^ | $|\.\.(?!\.)/.test(line), 'a broken page', at + ': "' + line + '"');
      pages.lines.add(line);
    }
    // The headline, the sum, the hook and the list move on. A page says where they are now, and only once.
    for (const thing of [/ headline .*wallet|wallet.* headline /, /\bsum about you\b/, /\bhook\b/, /\btwelve\b/]) {
      const lines = (c.changed ?? []).filter((x) => thing.test(x));
      check(lines.length <= 1, 'one thing in two places', at + ': ' + lines.join(' / '));
    }
    if (c.want) pages.wants.add(c.id + ' ' + c.want.state);
    for (const t of c.ties ?? []) {
      check(has(t.id), 'a tie to somebody who is not here', at + ' to ' + t.id);
      check(all.find((x) => x.id === t.id)?.name === t.name, 'two names for one person', at + ' to ' + t.name);
    }
    check(!findDriver(career.world, c.id) || deep.length === 0, 'a story about a driver', at);
    if (c.told) check(aimKept(career, truthOf(career, null)) === c.told.met, 'a page that is not true', at + ': ' + c.told.text);
    const v = c.relationship;
    check(v === null || (Number.isInteger(v) && v >= 0 && v <= 100), 'a broken bond', at + ' ' + v);
    check(c.age === undefined || (c.age > 14 && c.age < 95), 'a broken age', at + ' ' + c.age);
    c.moments.forEach((m, i) => {
      const next = c.moments[i + 1];
      check(!next || m.year > next.year || (m.year === next.year && m.round >= next.round), 'memories out of order', at);
    });
    // A real driver is described by results. Not one written word.
    if (REAL_IDS.has(c.id)) for (const line of [c.line, c.mood, ...c.bio]) check(!INVENTED.has(line), 'a story about a real person', at + ': ' + line);
    if (findDriver(career.world, c.id)) {
      const text = c.bio.join(' ') + c.mood;
      const [you, them] = duel(s.season.tiers[s.tier].results, s.playerDriverId, c.id);
      if (/this season, (\d+) to (\d+)/.test(c.mood)) {
        check(c.mood.includes(Math.max(you, them) + ' to ' + Math.min(you, them)) && c.mood.startsWith('You are') === you > them, 'a wrong score', at + ': ' + c.mood);
      }
      const held = s.season.tiers[findDriver(career.world, c.id)!.tier].standings.find((e) => e.driverId === c.id);
      const said = /has (\d+) points? this season/.exec(text);
      if (said) check(Number(said[1]) === held?.points, 'a wrong score', at + ': ' + text);
    }
  }
}

/** Races both of them finished, by who was in front. */
function duel(results: readonly RoundResult[], me: string, them: string): [number, number] {
  const both = results.map((r) => [finishOf(r, me), finishOf(r, them)]).filter(([a, b]) => a > 0 && b > 0);
  return [both.filter(([a, b]) => a < b).length, both.filter(([a, b]) => b < a).length];
}

/** The person talking, and the page about them, are one person. */
function samePerson(career: Career, moment: StoryMoment, where: string): CharacterView | null {
  const c = characterOf(career, moment.speaker.characterId);
  check(c !== null, 'nobody behind the voice', where + ' ' + moment.event.id + ' ' + moment.speaker.characterId);
  if (c) {
    check(c.name === moment.speaker.name, 'two names for one person', where + ' ' + c.name + ' / ' + moment.speaker.name);
    check(c.portrait === moment.speaker.portrait, 'two faces for one person', where + ' ' + c.name);
    const { personId } = moment.speaker;
    if (personId.startsWith('story-')) check(personFor(personId, 'guest').portrait === c.portrait, 'two faces for one person', where + ' ' + c.name);
  }
  return c;
}

// --- Results of every sort -------------------------------------------------------------

type Luck = 'winning' | 'average' | 'losing' | 'mixed' | 'climbing' | 'found out' | 'real';
const MEAN: Record<Exclude<Luck, 'mixed' | 'climbing' | 'found out' | 'real'>, number> = { winning: 2.2, average: 8, losing: 17 };

/** A round with the player moved to where this career's luck puts them. */
function shaped(career: Career, luck: Luck, rng: Rng, season: number): RoundResult {
  const r = simulateRound(career.world, career.season, career.tier, rng);
  if (luck === 'real') return r;
  const me = career.state.playerDriverId;
  const mean = luck === 'mixed' ? [8, 2.5, 16, 5, 11][season % 5]
    // A champion in the small championships and nobody in the big one.
    : luck === 'found out' ? (career.tier === 'F1' ? 13 : 2.4)
    : luck === 'climbing' ? Math.max(1.5, 12 - season * 1.6) : MEAN[luck];
  const others = r.order.filter((id) => id !== me);
  const retired = r.retired.filter((id) => id !== me);
  const out = rng.chance(luck === 'losing' ? 0.16 : 0.09);
  if (out) return { ...r, order: [...others, me], retired: [...retired, me] };
  const running = others.filter((id) => !retired.includes(id) && !(r.disqualified ?? []).includes(id));
  const place = Math.max(0, Math.min(running.length, Math.round(mean - 1 + (rng.next() + rng.next() - 1) * (mean * 0.7 + 2))));
  const rest = others.filter((id) => !running.includes(id));
  return {
    ...r, retired, disqualified: (r.disqualified ?? []).filter((id) => id !== me),
    order: [...running.slice(0, place), me, ...running.slice(place), ...rest],
  };
}

// --- The careers -------------------------------------------------------------------------

interface SeasonCount { talks: number; arcs: number; weekends: number; longestQuiet: number; bookends: number }
const seasons: SeasonCount[] = [];
const played = new Map<string, number>();
const picked = new Set<string>();
const arcStart = new Map<string, number>();
const arcDone = new Map<string, number>();
const arcLeft = new Map<string, number>();
const arcParted = new Map<string, number>();
const firstSeasons: Set<string>[] = [];
/** The same for a driver, by where they come from. Somebody who was never asked grew up in a kart club. */
const beginnings = new Map<string, Set<string>[]>();
let headlines = 0;
const pressed = new Set<string>();
const mean2 = (v: number[]): number => v.reduce((a, b) => a + b, 0) / Math.max(1, v.length);
let promised = 0;
let bootstraps = 0;

const LUCKS: Luck[] = ['winning', 'average', 'losing', 'mixed', 'climbing', 'found out', 'real'];
const NATIONS = ['Italy', 'Belgium', 'United Kingdom', 'Monaco', 'Japan', 'Brazil', 'Netherlands', 'United States'];
const ORIGINS = ['karting', 'late', 'mechanic', 'simracer', undefined] as const;
const TEMPERS = ['calm', 'fiery', 'quiet', 'crowd', undefined] as const;

/** Always this many, and then more until every scene has been seen and every page has been read, or not. */
const CAREERS = 84;
const AT_MOST = 210;
const SEASONS = 9;
let careers = 0;

for (let c = 0; c < AT_MOST; c++) {
  if (c >= CAREERS && (sayCareer >= 0 || (played.size === SCENES.length && PAGE_LINES.every((w) => pages.lines.has(w))))) break;
  if (sayCareer >= 0 && c !== sayCareer) continue;
  careers++;
  const seed = 4100 + c * 7919;
  const luck = LUCKS[c % LUCKS.length];
  const myTeam = c % 3 === 2;
  // One owner in four cannot stop spending.
  const spender = myTeam && c % 4 === 1;
  const nationality = NATIONS[c % NATIONS.length];
  const background = { origin: ORIGINS[c % 5], temperament: TEMPERS[(c >> 1) % 5] };
  let career = myTeam
    ? Career.createMyTeam({
      firstName: 'Robin', lastName: 'Tester', nationality, raceNumber: 47, seed, background,
      team: {
        name: 'Probe Racing', shortName: 'Probe', code: 'PRB', baseCountry: 'Italy', colour: 0x0f4d35,
        accent: 0xe0a72c, trim: 0xe8e0d0, liveryFamily: 'halo', liveryFinish: 'satin', liveryMark: 3,
      },
      teammate: Career.freeAgentsFor(seed)[2], powerUnitId: 'redbull-ford',
    })
    : Career.create({ firstName: 'Robin', lastName: 'Tester', nationality, raceNumber: 47, seed, background });
  const rng = new Rng(seed ^ 0x51f0ae1);
  const had = new Set<string>();
  firsts.set(career, had);
  const heard = new Map<string, number>();
  const voices = new Set<string>();
  const waiting = new Map<string, number>();
  const name = 'career ' + c + ' (' + luck + (myTeam ? ', own team' : '') + ')';

  /** Asks for a conversation the way a screen does, and answers it. */
  const talk = (phase: 'opening' | 'pre' | 'post' | 'closing', where: string, today?: RoundResult): StoryMoment | null => {
    const moment = career.storyMoment(phase, today);
    // A screen that is redrawn, or a game that is reloaded, gets the same person.
    const again = career.storyMoment(phase, today);
    check(again?.event.id === moment?.event.id && again?.text === moment?.text, 'a different answer the second time', where + ' ' + moment?.event.id);
    if (!moment) return null;
    const ev = moment.event;
    inspect(career, moment, today ?? null, where);
    samePerson(career, moment, where);
    if (/We have not really spoken/.test(moment.text)) check(!voices.has(moment.speaker.id), 'an old friend who says hello for the first time', where);
    voices.add(moment.speaker.id);

    const often = ev.once ?? (ev.arc ? (PERSON_ARCS.includes(ev.arc) ? 'person' : 'career') : 'season');
    const key = ev.id + (often === 'career' ? '' : often === 'tier' ? career.tier
      : often === 'season' ? career.state.season.year : '');
    if (often !== 'person') {
      check(!heard.has(key), 'the same thing twice', where + ' ' + key);
      heard.set(key, 1);
    }

    const i = rng.int(0, moment.choices.length);
    const before = career.state.narrative.arcs;
    const done = new Set(Object.entries(before ?? {}).filter(([, a]) => a.done).map(([k]) => k));
    const about = /\{(rival|teammate)\}/.exec(ev.choices[i].memory ?? '')?.[1];
    const driver = about === 'rival' ? career.rival()?.driver : about ? career.teammate() : null;
    const said = career.answerStory(moment, i);
    if (driver) {
      check(characterOf(career, driver.id)?.moments[0]?.text === career.state.narrative.moments?.at(-1)?.text, 'a memory missing from a page', where + ' ' + ev.id);
    }
    const felt = Object.entries(ev.choices[i].others ?? {}).filter(([k]) => k === 'rival' || k === 'teammate');
    check(felt.length === 0 || said.notes.some((n) => /^(Closer to|Cooler with) /.test(n.label)), 'a feeling nobody shows', where + ' ' + ev.id);
    check(said.reply.length > 0 && !/[{}]|undefined|NaN/.test(said.reply), 'a broken reply', where + ' ' + ev.id + ': ' + said.reply);
    for (const n of said.notes) check(!/undefined|NaN/.test(n.label), 'a broken note', where + ' ' + ev.id + ': ' + n.label);
    const newest = characterOf(career, moment.speaker.characterId)?.moments[0];
    check(!ev.choices[i].memory || newest?.year === career.state.season.year, 'an answer nobody remembers', where + ' ' + ev.id);
    played.set(ev.id, (played.get(ev.id) ?? 0) + 1);
    picked.add(ev.id + '[' + i + ']');
    if (ev.choices[i].news) headlines++;
    // Nobody promises to do a thing that they have already done. A lead is different: it can be lost.
    const aim = ev.choices[i].aim ? career.state.narrative.aim : undefined;
    if (aim && ['win', 'podium', 'points', 'count'].includes(aim.kind)) {
      check(!aimKept(career, truthOf(career, null)), 'a promise that was true already', where + ' ' + ev.id + ': ' + aim.text);
    }
    if (ev.choices[i].effects.seat) promised++;
    for (const [k, a] of Object.entries(career.state.narrative.arcs ?? {})) {
      const arc = k.split('@')[0];
      if (a.scenes === 1 && a.last === ev.id) arcStart.set(arc, (arcStart.get(arc) ?? 0) + 1);
      if (a.done && !done.has(k)) {
        arcDone.set(arc, (arcDone.get(arc) ?? 0) + 1);
        if (ev.parting) arcParted.set(arc, (arcParted.get(arc) ?? 0) + 1);
      }
    }

    if (sayCareer >= 0) {
      const mark = moment.arc ? ' [' + moment.arc.name + ', ' + moment.arc.scene + ']' : ev.chapter ? ' [chapter]' : '';
      console.log('\n' + where + ' ' + phase + mark + '\n  ' + moment.title.toUpperCase());
      if (moment.recap) console.log('  (' + moment.recap + ')');
      console.log('  ' + moment.speaker.name + ': ' + moment.text + '\n  > ' + moment.choices[i].text
        + '\n  ' + said.reply + '\n    ' + said.notes.map((n) => (n.good ? '+ ' : '- ') + n.label).join(', '));
    }
    return moment;
  };

  let promise: string | undefined;
  for (let season = 0; season < SEASONS; season++) {
    const count: SeasonCount = { talks: 0, arcs: 0, weekends: career.calendar.length, longestQuiet: 0, bookends: 0 };
    let quiet = 0;
    const seen = new Set<string>();
    const note = (m: StoryMoment | null): void => {
      if (!m) return;
      count.talks++;
      seen.add(m.event.id);
      if (m.arc) count.arcs++;
    };
    const label = (): string => name + ' ' + career.state.season.year + ' ' + career.tier + ' R' + (career.round + 1);

    // Half the careers have a screen that asks for the opening, half do not.
    const first = talk(c % 2 === 0 ? 'opening' : 'pre', label());
    check(first?.phase === 'opening', 'a season with no beginning', label() + ' got ' + first?.event.id);
    check(career.storyMoment('opening') === null, 'a second beginning', label());

    let guard = 0;
    while (!career.seasonComplete && guard++ < 40) {
      const where = label();
      // Somebody has moved on. Their story gets an ending, and not half a season later.
      for (const k of droppedArcs(career)) {
        waiting.set(k, (waiting.get(k) ?? 0) + 1);
        check(waiting.get(k)! <= 6, 'a story that was dropped', where + ' ' + k);
      }
      const pre = talk('pre', where);
      note(pre);
      if (pre) check(career.storyMoment('pre') === null, 'two people at once', where + ' ' + pre.event.id);

      if (spender) career.state.team!.cashUsd -= 14_000_000;
      const r = shaped(career, luck, rng, season);
      career.recordPlayerRound(r);

      // The room asks about the story too, and each of those only once.
      const mute = c % 5 === 4 ? guard % 7 < 5 : rng.chance(0.1);
      const list = spoken.get(career) ?? [];
      spoken.set(career, list);
      for (const q of mute ? [] : pressQuestions(career, r)) {
        for (const line of [q.text, ...q.answers.map((x) => x.text)]) check(!/[{}—;]|undefined|NaN| {2}/.test(line), 'a broken question', where + ': ' + line);
        const a = q.answers[rng.int(0, q.answers.length)];
        career.answerPress(r, q, a);
        list.push({ year: career.state.season.year, race: r.round + 1, id: a.id, text: a.text });
        if (!PRESS_QUESTIONS.find((x) => x.id === q.id)?.once) continue;
        check(!heard.has('press ' + q.id), 'the same thing twice', where + ' ' + q.id);
        heard.set('press ' + q.id, 1);
        pressed.add(q.id);
      }
      silent.set(career, mute ? (silent.get(career) ?? 0) + 1 : 0);
      career.leaveCircuit();

      const post = talk('post', where, r);
      note(post);
      if (post) check(career.storyMoment('pre') === null || career.seasonComplete, 'two people between two races', where);
      quiet = pre || post ? 0 : quiet + 1;
      count.longestQuiet = Math.max(count.longestQuiet, quiet);

      const at = finishOf(r, career.state.playerDriverId);
      if (at === 1) had.add(career.tier + 'win');
      if (at > 0 && at <= 3) had.add(career.tier + 'podium');
      if (at > 0 && at <= 10) had.add(career.tier + 'points');

      const words = career.stories().map((s) => s.headline);
      check(new Set(words).size === words.length, 'the same headline twice', where + ': ' + words.join(' | '));
      const field = career.world.tiers[career.tier].drivers.filter((d) => d.id !== career.state.playerDriverId).map((d) => d.lastName);
      for (const s of career.stories()) {
        const line = s.headline + ' ' + (s.detail ?? '');
        check(!line.includes('"') || !field.some((n) => line.includes(n)), 'a driver quoted', where + ': ' + line);
      }

      if (guard % 3 === 1) readPeople(career, where);
      if (guard % 4 === 2) {
        const text = encode(career.state);
        const back = decode(text);
        check(back.ok, 'a save that does not open', where);
        if (back.ok) {
          check(encode(back.state) === text, 'a save that changes when it is opened', where);
          // Carry on from the save, as somebody who closed the tab would.
          if (c % 4 === 1) {
            const re: Career = new Career(back.state);
            firsts.set(re, had);
            spoken.set(re, spoken.get(career) ?? []);
            silent.set(re, silent.get(career) ?? 0);
            career = re;
            bootstraps++;
          }
        }
      }
    }

    readPeople(career, label() + ' over');
    (pages.changed[season] ??= []).push(...characters(career).filter((x) => x.kind === 'circle').map((x) => x.changed?.length ?? 0));
    (pages.paragraphs[season] ??= []).push(...characters(career).filter((x) => x.kind === 'circle').map((x) => x.bio.length));
    const last = talk('closing', label());
    check(last?.phase === 'closing', 'a season with no end', label() + ' got ' + last?.event.id);
    check(career.storyMoment('closing') === null, 'a second ending', label());
    count.bookends = 2;
    seasons.push(count);
    if (season === 0) firstSeasons.push(seen);
    if (season === 0 && !myTeam) { const from = background.origin ?? 'karting'; beginnings.set(from, [...(beginnings.get(from) ?? []), seen]); }

    // Somebody who asked for a seat takes it, unless the championship above calls.
    promise = career.state.narrative.seatPromise;
    const offers = career.seatOffers();
    const seat = offers.find((o) => o.teamId === promise);
    if (promise && !career.state.team) {
      check(seat !== undefined || promise === career.state.teamId, 'a promised seat that never came', label());
    }
    career.endSeason(seat && offers.every((o) => o.tier === career.tier) ? { accept: seat } : {});
    check(career.state.narrative.seatPromise === undefined, 'a promise kept twice', label());
    if (career.state.endedReason) break;
  }

  if (sayCareer >= 0) {
    for (const p of characters(career)) {
      console.log('\n' + p.name.toUpperCase() + ' [' + p.kind + '] ' + p.role + (p.age ? ', ' + p.age : '') + (p.from ? ', from ' + p.from : '')
        + ', ' + (p.relationship ?? 'no bond') + '\n  ' + p.line + '\n  (' + p.traits.join(', ') + ')\n  ' + p.bio.join('\n  ') + '\n  NOW: ' + p.mood);
      for (const m of p.moments.slice(0, 3)) console.log('    ' + m.year + ' race ' + m.round + ': ' + m.text);
    }
  }

  const now = career.state.history.length * 40 + career.round;
  for (const [key, a] of Object.entries(career.state.narrative.arcs ?? {})) {
    if (a.done) {
      const { ends } = BY_ID.get(a.last)!;
      check(ends === true || (ends?.includes(a.choice) ?? false), 'a story closed without an ending', name + ': ' + key + ' at ' + a.last);
      continue;
    }
    const arc = key.split('@')[0];
    arcLeft.set(arc, (arcLeft.get(arc) ?? 0) + 1);
    // Two winters without a word is a story that somebody forgot.
    if (!career.state.endedReason) check(now - a.at < 90, 'a story that got stuck', name + ': ' + key + ' at ' + a.last + '[' + a.choice + '] for ' + (now - a.at));
  }
}

// ===========================================================================
// What came out
// ===========================================================================

if (sayCareer < 0) {
  for (const ev of SCENES) check(played.has(ev.id), 'a scene nobody ever saw', ev.id);
  for (const q of PRESS_QUESTIONS) check(!q.once || pressed.has(q.id), 'a question nobody was ever asked', q.id);
  for (const arc of Object.keys(ARCS)) {
    check((arcDone.get(arc) ?? 0) > 0, 'an arc nobody ever finished', arc);
  }
  const n = seasons.length;
  const mean = (f: (s: SeasonCount) => number): number => seasons.reduce((a, s) => a + f(s), 0) / n;
  const share = mean((s) => s.talks / s.weekends);
  check(share > 0.4 && share < 0.75, 'pacing', 'somebody talks at ' + (share * 100).toFixed(0) + '% of weekends');
  check(mean((s) => s.arcs) >= 2.5, 'pacing', 'only ' + mean((s) => s.arcs).toFixed(1) + ' story scenes a season');
  check(seasons.every((s) => s.talks >= 2), 'pacing', 'a season with fewer than two conversations');
  check(seasons.every((s) => s.talks <= s.weekends), 'pacing', 'more conversations than weekends');
  const over = firstSeasons.flatMap((a, i) => firstSeasons.slice(i + 1).filter((_, j) => (j + 1) % 3 === 0).map((b) => {
    const both = [...a].filter((x) => b.has(x)).length;
    return both / Math.max(1, new Set([...a, ...b]).size);
  }));
  const alike = over.reduce((a, v) => a + v, 0) / Math.max(1, over.length);
  check(alike < 0.4, 'every career the same', 'two first seasons share ' + (alike * 100).toFixed(0) + '% of their scenes');

  // Of the conversations in one first season, how many somebody who began differently has had as well.
  const common = (a: string, b: string): number => {
    const pairs = beginnings.get(a)!.flatMap((x) => beginnings.get(b)!.map((y) => 2 * [...x].filter((id) => y.has(id)).length / (x.size + y.size)));
    return pairs.reduce((t, v) => t + v, 0) / pairs.length;
  };
  const from = [...beginnings.keys()], shares = from.flatMap((a, i) => from.slice(i + 1).map((b) => ({ a, b, v: common(a, b) })));
  check(from.length === 4, 'a beginning nobody tried', from.join(', '));
  for (const { a, b, v } of shares) check(v < 0.2, 'two beginnings that are the same', a + ' and ' + b + ' share ' + (v * 100).toFixed(0) + '% of their conversations');

  const answers = SCENES.reduce((a, ev) => a + ev.choices.length, 0);
  console.log('Scenes written        ' + SCENES.length + ', with ' + answers + ' answers');
  console.log('Scenes seen           ' + played.size + ', answers given ' + picked.size);
  console.log('Seasons played        ' + n + ' over ' + careers + ' careers, ' + bootstraps + ' times picked up from a save');
  console.log('Conversations         ' + mean((s) => s.talks).toFixed(1) + ' a season, at ' + (share * 100).toFixed(0)
    + '% of weekends, plus an opening and a closing one');
  console.log('Of a longer story     ' + mean((s) => s.arcs).toFixed(1) + ' a season');
  console.log('Longest quiet spell   ' + Math.max(...seasons.map((s) => s.longestQuiet)) + ' races, '
    + mean((s) => s.longestQuiet).toFixed(1) + ' on average');
  console.log('Two first seasons     share ' + (alike * 100).toFixed(0) + '% of their scenes');
  console.log('Two beginnings        share ' + (100 * shares.reduce((t, x) => t + x.v, 0) / shares.length).toFixed(0) + '% of their first season, '
    + (100 * Math.max(...shares.map((x) => x.v))).toFixed(0) + '% at most');
  console.log('Headlines made        ' + headlines + ', seats promised ' + promised);
  console.log('Something to aim for   in ' + (100 * aims.asked / n).toFixed(0) + '% of seasons, done in ' + (100 * aims.kept / aims.asked).toFixed(0)
    + '% of those, changed half way in ' + (100 * aims.changed / aims.asked).toFixed(0) + '%');
  console.log('                      ' + [...aims.by].map(([k, v]) => k + ' ' + v).join(', ') + '; ' + [...aims.kinds].map(([k, v]) => k + ' ' + v).join(', '));
  check(aims.asked / n > 0.9, 'a season about nothing', (100 * aims.asked / n).toFixed(0) + '% of seasons have an aim');
  check(aims.kept / aims.asked > 0.3 && aims.kept / aims.asked < 0.75, 'an aim with nothing at stake', (100 * aims.kept / aims.asked).toFixed(0) + '% are done');
  const open = (season: number): string => mean2(pages.paragraphs[season] ?? []).toFixed(1);
  console.log('People                ' + pages.read + ' pages read, up to ' + pages.most + ' people in one career');
  console.log('What the circle tells ' + open(0) + ' paragraphs each after one season, ' + open(2) + ' after three, ' + open(6) + ' after seven');
  const moved = (season: number): string => mean2(pages.changed[season] ?? []).toFixed(1);
  console.log('Changed by the player ' + moved(0) + ' things each after one season, ' + moved(2) + ' after three, ' + moved(6) + ' after seven');
  console.log('Lines on their pages  ' + pages.lines.size + ' different ones read, ' + PAGE_LINES.filter((w) => pages.lines.has(w)).length + ' of ' + PAGE_LINES.length + ' written ones');
  check(mean2(pages.changed[6]) > mean2(pages.changed[0]) + 0.5, 'people the player never changes', moved(0) + ' to ' + moved(6));
  for (const w of PAGE_LINES) check(pages.lines.has(w), 'a line nobody ever read', w);
  check(mean2(pages.paragraphs[0]) >= 2 && mean2(pages.paragraphs[6]) > mean2(pages.paragraphs[0]) + 1, 'people who never open up', open(0) + ' to ' + open(6));
  if (process.argv.includes('--counts')) {
    for (const ev of SCENES) console.log(String(played.get(ev.id) ?? 0).padStart(5) + '  ' + ev.phase.padEnd(8) + (ev.arc ?? (ev.chapter ? 'chapter' : '-')).padEnd(9) + ev.id);
  }
  console.log('\nArc                       scenes  length  endings  begun  finished  still going  moved on');
  for (const [arc, s] of shapes) {
    console.log(ARCS[arc].padEnd(26) + String(s.scenes).padStart(5) + (s.shortest + ' to ' + s.longest).padStart(9)
      + String(s.ends).padStart(8) + String(arcStart.get(arc) ?? 0).padStart(8)
      + String(arcDone.get(arc) ?? 0).padStart(9) + String(arcLeft.get(arc) ?? 0).padStart(12)
      + String(arcParted.get(arc) ?? 0).padStart(10));
  }
}

if (failures.length > 0) {
  console.error('\nFAILED');
  for (const f of failures) console.error('  ' + f);
  for (const [k, n] of kinds) if (n > 3) console.error('  (' + k + ': ' + n + ' in all)');
  process.exit(1);
}
if (sayCareer < 0) console.log('\nThe story holds together.');
