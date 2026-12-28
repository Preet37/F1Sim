/**
 * Does the media only ever repeat what really happened?
 *
 * What the player says to a reporter comes back: in the paper, in the next
 * room, from the people around them, and on Priya's screen. One invented word
 * and none of it is worth anything. So this gives answers to reporters through
 * many careers, writes down each one itself, and then reads everything the
 * media says next to that list and the raw results.
 *
 * Run: npm run probe:media              the full check
 *      npm run probe:media -- --say 2   prints one career's press, papers and film
 */
import { Rng } from '../src/core/MathUtils';
import { Career } from '../src/career/Career';
import { PRESS_BACK, PRESS_SILENT } from '../src/career/PressBack';
import { PRESS_QUESTIONS, pressQuestions } from '../src/career/PressRoom';
import { KIND_OF, isSaid, type Tone } from '../src/career/Said';
import { decode, encode } from '../src/career/SaveCodec';
import { simulateRound, sortedStandings, type RoundResult } from '../src/career/Season';
import type { TapeFrame } from '../src/career/Tape';
import type { StoryMoment } from '../src/career/Events';
import { TALKBACK } from '../src/career/story/talkback';
import { getCircuit } from '../src/data/tracks/circuits';
import type { StorySave } from '../src/story/contracts';
import { fits, frontPage, PAPERS } from '../src/story/frontPages';
import { CHAPTERS } from '../src/story/index';
import { gapAfter, needOf, pointsFor, racePlaceFrom } from '../src/story/season';
import type { Beat, Chapter } from '../src/story/types';

const failures: string[] = [];
const kinds = new Map<string, number>();
function check(ok: boolean, kind: string, msg: string): void {
  if (ok) return;
  const n = (kinds.get(kind) ?? 0) + 1;
  kinds.set(kind, n);
  if (n <= 3) failures.push(kind + ': ' + msg);
}
const sayAt = process.argv.indexOf('--say'), say = sayAt > 0 ? Number(process.argv[sayAt + 1] ?? 0) : -1;
const tell = (c: number, line: string): void => { if (c === say) console.log(line); };

// --- On paper --------------------------------------------------------------------------
const ANSWERS = new Set([...PRESS_QUESTIONS, ...PRESS_BACK, PRESS_SILENT].flatMap((q) => q.answers.map((_, i) => q.id + '-' + i)));
for (const id of KIND_OF.keys()) check(ANSWERS.has(id), 'a kind for an answer that does not exist', id);
check(new Set([...PRESS_QUESTIONS, ...PRESS_BACK, PRESS_SILENT].map((q) => q.id)).size === PRESS_QUESTIONS.length + PRESS_BACK.length + 1, 'two questions with one id', '');
check(PRESS_BACK.length >= 10, 'too few questions about something said before', String(PRESS_BACK.length));
check(TALKBACK.length >= 12, 'too few conversations about something said', String(TALKBACK.length));
for (const q of [...PRESS_BACK, PRESS_SILENT]) for (const line of [q.text, ...q.answers.map((a) => a[1])]) {
  check(!/[—–;]| {2}|^ | $/.test(line), 'punctuation nobody says out loud', q.id + ': ' + line);
}

// --- In play ------------------------------------------------------------------------------
type Habit = 'hot' | 'cool' | 'warm' | 'silent' | 'any';
const HABITS: Habit[] = ['any', 'hot', 'cool', 'warm', 'silent', 'any'];
interface Mine { year: number; round: number; circuit: string; id: string; text: string; question: string; tone: Tone }
const CAREERS = 36, SEASONS = 4;
const finishOf = (r: RoundResult, id: string): number => (r.retired.includes(id) || (r.disqualified ?? []).includes(id) ? 0 : r.order.indexOf(id) + 1);
const NTH = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
const nth = (n: number): string => NTH[n] ?? n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
/** A quotation inside a quotation is set with the other sort of mark. */
const same = (a: string, b: string): boolean => a.replace(/"/g, '\'') === b.replace(/"/g, '\'');
const quoted = (t: string): string[] => [...t.matchAll(/"([^"]*)"/g)].map((m) => m[1]);

const count = { answers: 0, papers: 0, front: 0, asked: new Map<string, number>(), talks: new Map<string, number>(), films: 0, tapes: 0, edits: new Map<string, number>() };
const endings = new Map<string, Set<string>>();
const front: Record<string, string[]> = { hot: [], cool: [] };

for (let c = 0; c < CAREERS; c++) {
  if (say >= 0 && c !== say) continue;
  const seed = 900 + c * 7919, rng = new Rng(seed ^ 0x3ad1a), habit = HABITS[c % HABITS.length], owner = c % 4 === 3;
  let career = owner
    ? Career.createMyTeam({
      firstName: 'Robin', lastName: 'Tester', nationality: 'Italy', raceNumber: 47, seed,
      team: { name: 'Probe Racing', shortName: 'Probe', code: 'PRB', baseCountry: 'Italy', colour: 0x0f4d35, accent: 0xe0a72c, trim: 0xe8e0d0, liveryFamily: 'halo', liveryFinish: 'satin', liveryMark: 3 },
      teammate: Career.freeAgentsFor(seed)[2], powerUnitId: 'redbull-ford',
    })
    : Career.create({ firstName: 'Robin', lastName: 'Tester', nationality: 'Italy', raceNumber: 47, seed });
  const mine: Mine[] = [];
  let film = 0;

  /** Every pair of quotation marks holds something on the list, or is a question that was asked. */
  const honest = (line: string, where: string, extra: readonly string[] = []): void => {
    for (const q of quoted(line)) check(mine.some((m) => same(m.text, q) || same(m.question, q)) || extra.includes(q), 'a quote nobody gave', where + ': ' + line);
  };

  const tapeIsTrue = (m: StoryMoment, tape: readonly TapeFrame[], where: string): void => {
    count.tapes++;
    const s = career.state, races = s.season.tiers[s.tier].results, me = s.playerDriverId;
    const now = mine.filter((x) => x.year === s.season.year);
    for (const f of tape) {
      for (const line of [f.label, f.line, f.quote ?? '']) check(!/[{}]|undefined|NaN| {2}/.test(line), 'a broken picture', where + ': ' + line);
      if (f.quote) check(now.some((x) => x.text === f.quote || x.question === f.quote) || s.narrative.onRadio?.text === f.quote, 'a quote nobody gave', where + ': ' + f.quote);
      honest(f.line, where);
      const at = /Round (\d+)$/.exec(f.label), pos = /You finish (\w+)|You win|You do not finish/.exec(f.line);
      if (at && pos) {
        const r = races[Number(at[1]) - 1], p = finishOf(r, me);
        check(r.circuitId === f.circuit && f.label.startsWith(getCircuit(r.circuitId).name), 'the wrong race on the screen', where + ': ' + f.label);
        check(pos[0] === (p === 0 ? 'You do not finish' : p === 1 && /You win/.test(f.line) ? 'You win' : 'You finish ' + nth(p)), 'a wrong result on the screen', where + ': ' + f.line + ' but ' + p);
      }
      if (/^The (best|worst)/.test(f.line)) {
        const all = races.map((r) => finishOf(r, me) || 99), p = finishOf(races[Number(at![1]) - 1], me) || 99;
        check(p === (f.line.startsWith('The best') ? Math.min(...all) : Math.max(...all)), 'not the best, or not the worst', where + ': ' + f.line);
      }
      const table = /(?:It says|Number) (\d+)/.exec(f.line);
      if (table) check(Number(table[1]) === sortedStandings(s.season.tiers[s.tier]).findIndex((e) => e.driverId === me) + 1, 'a wrong place on the board', where + ': ' + f.line);
      const stops = /^(.+) stops, and/.exec(f.line);
      if (stops) check(career.teammate()?.lastName === stops[1] && races[Number(at![1]) - 1].retired.includes(career.teammate()!.id), 'a teammate who did not stop', where + ': ' + f.line);
      const said = /You said it .+, in round (\d+)/.exec(f.line);
      if (said) {
        const from = now.find((x) => x.round === Number(said[1]) && x.question === f.quote);
        check(from !== undefined && from.text === tape.find((x) => x.quote)?.quote, 'a quote from the wrong race', where + ': ' + f.line);
        check(!tape[0].label.endsWith('Round ' + said[1]), 'a trick with nothing in it', where);
      }
      tell(c, '    [' + f.label + '] ' + f.line + (f.quote ? ' "' + f.quote + '"' : ''));
    }
    if (m.event.id === 'film-edit') { const k = /stops/.test(tape[0].line) ? 'teammate' : tape.some((f) => f.quote) ? 'crew' : 'no words'; count.edits.set(k, (count.edits.get(k) ?? 0) + 1); }
  };

  const talk = (phase: 'opening' | 'pre' | 'post' | 'closing', r?: RoundResult): void => {
    const m = career.storyMoment(phase, r);
    if (!m) return;
    const s = career.state, where = `career ${c} ${s.season.year} ${s.tier} race ${career.round} ${m.event.id}`;
    const i = rng.int(0, m.choices.length);
    if (m.said || m.event.arc === 'film') tell(c, `\n  ${m.title} (${m.speaker.name})` + (m.said ? '\n    ' + m.said : ''));
    if (m.said) {
      honest(m.said, where);
      const q = quoted(m.said)[0], last = mine.filter((x) => x.year === s.season.year && x.round === career.round);
      check(last.some((x) => same(x.text, q)) , 'a remark from some other day', where + ': ' + q);
      const want = m.event.when.said;
      if (want) check(last.some((x) => same(x.text, q) && want.includes(KIND_OF.get(x.id) ?? 'plain')), 'a remark of the wrong sort', where + ': ' + m.said);
    }
    if (m.event.when.said || m.event.when.saidThis || m.event.when.quiet) count.talks.set(m.event.id, (count.talks.get(m.event.id) ?? 0) + 1);
    if (m.event.when.quiet) check(!mine.some((x) => x.year === s.season.year && x.round > career.round - 3), 'a silence that was not one', where);
    if (m.tape) tapeIsTrue(m, m.tape, where);
    if (m.event.id === 'film-question') film = i + 1;
    if (m.event.id.startsWith('film-last-')) {
      count.films++;
      const key = ['', 'everywhere', 'in public', 'not at all'][film];
      endings.set(key, (endings.get(key) ?? new Set()).add(m.event.id));
      const a = s.narrative.answers!;
      const asked = a['film-red']?.[0] === 0 || a['film-edit']?.[0] === 1;
      const want = film === 3 ? 'film-last-malcolm' : asked ? 'film-last-tape' : 'film-last-back';
      check(m.event.id === want, 'the wrong ending', where + ', should be ' + want);
    }
    if (m.event.arc === 'film' && s.narrative.arcs?.film === undefined) check(m.event.id === 'film-question', 'a film that starts in the middle', where);
    if (m.said || m.event.arc === 'film') tell(c, '    ' + m.text + '\n    > ' + m.choices[i].text);
    const out = career.answerStory(m, i);
    if (m.said || m.event.arc === 'film') tell(c, '    ' + out.reply);
  };

  for (let season = 0; season < SEASONS; season++) {
    talk('opening');
    const asked = new Set<string>();
    while (!career.seasonComplete) {
      talk('pre');
      const s = career.state, r = simulateRound(career.world, career.season, career.tier, rng), me = s.playerDriverId;
      career.recordPlayerRound(r);
      const where = `career ${c} ${s.season.year} ${s.tier} race ${career.round}`, pos = finishOf(r, me);
      tell(c, `\n${where}, ${getCircuit(r.circuitId).name}: ${pos === 0 ? 'out' : pos}`);
      const mute = habit === 'silent' ? rng.chance(0.8) : rng.chance(0.06);
      const today: Mine[] = [];
      for (const q of mute ? [] : pressQuestions(career, r)) {
        for (const line of [q.text, ...q.answers.map((a) => a.text)]) check(!/[{}]|undefined|NaN| {2}| \./.test(line), 'a broken question', where + ': ' + line);
        const back = [...PRESS_BACK, PRESS_SILENT].some((x) => x.id === q.id);
        if (back) {
          honest(q.text, where);
          check(!asked.has(q.id), 'the same old story twice in a season', where + ' ' + q.id);
          asked.add(q.id);
          count.asked.set(q.id, (count.asked.get(q.id) ?? 0) + 1);
          const place = /finished (\w+)[.,]/.exec(q.text)?.[1];
          if (place && q.id !== 'back-mate') check(place === nth(pos), 'a wrong result in a question', where + ': ' + q.text);
          if (/did not (reach the flag|get to the end)/.test(q.text)) check(pos === 0, 'a wrong result in a question', where + ': ' + q.text);
        }
        const a = q.answers.find((x) => x.tone === habit) ?? q.answers[rng.int(0, q.answers.length)];
        tell(c, '  ' + (back ? '** ' : '') + q.text + '\n    > ' + a.text);
        career.answerPress(r, q, a);
        today.push({ year: s.season.year, round: career.round, circuit: r.circuitId, id: a.id, text: a.text, question: q.text, tone: a.tone });
      }
      mine.push(...today);
      count.answers += today.length;
      career.leaveCircuit();
      career.leaveCircuit();

      // The paper, as the career page prints it.
      const rank = { lead: 0, story: 1, brief: 2 } as const;
      const paper = career.stories().slice().sort((a, b) => rank[a.weight] - rank[b.weight] || (a.mine === b.mine ? 0 : a.mine ? -1 : 1));
      const quote = paper.find((x) => x.kind === 'quote');
      if (quote) {
        count.papers++;
        for (const line of [quote.headline, quote.detail ?? '']) honest(line, where);
        const from = today.find((x) => quoted(quote.headline).some((q) => same(q, x.text)));
        check(from !== undefined, 'yesterday\'s quote in today\'s paper', where + ': ' + quote.headline);
        const loud = today.some((x) => x.tone === 'hot');
        if (paper[0] === quote) count.front++;
        check((from?.tone === 'hot') === (paper[0] === quote), 'on the wrong page', where + ': ' + quote.headline);
        if (loud && from?.tone !== 'hot') check(career.world.tiers[career.tier].drivers.some((d) => today.some((x) => x.tone === 'hot' && x.text.includes(d.lastName))), 'a hot answer nobody printed', where);
        const place = /finished (\w+)\.$/.exec(quote.detail ?? '')?.[1];
        check(place ? place === nth(pos) : pos === 0, 'a wrong result in the paper', where + ': ' + quote.detail);
        tell(c, '  PAPER: ' + paper[0].headline + (paper[0] === quote ? ' / ' + quote.detail : '   (small: ' + quote.headline + ')'));
      } else check(today.every((x) => career.world.tiers[career.tier].drivers.some((d) => x.text.includes(d.lastName))), 'nothing in the paper', where);
      if ((habit === 'hot' || habit === 'cool') && front[habit].length < 5 && today.some((x) => x.tone === habit)) front[habit].push(paper[0].headline);

      talk('post', r);

      if (career.round % 3 === 0) {
        const text = encode(career.state), back = decode(text);
        check(back.ok && encode(back.state) === text, 'a save that changes when it is opened', where);
        if (back.ok && c % 2 === 0) career = new Career(back.state);
      }
      check((career.state.narrative.said ?? []).length <= 12, 'more than twelve remembered', where);
    }
    check(career.state.narrative.arcs?.film === undefined || career.state.narrative.arcs.film.done === true, 'a film with no ending', `career ${c} ${career.state.season.year}`);
    talk('closing');
    career.endSeason({});
    if (career.state.endedReason) break;
  }
}

// --- A save from yesterday, and one that somebody has edited ------------------------------------
{
  const career = Career.create({ firstName: 'Robin', lastName: 'Tester', nationality: 'Italy', raceNumber: 47, seed: 3 });
  const old = JSON.parse(JSON.stringify(career.state));
  for (const k of ['said', 'quiet', 'onRadio', 'aired']) delete old.narrative[k];
  const a = decode(encode(old));
  check(a.ok, 'an old save that does not open', '');
  if (a.ok) check(new Career(a.state).stories().length === career.stories().length, 'an old save with other news', '');
  old.narrative.said = [{ year: 'x' }, null, 5]; old.narrative.quiet = 'loud'; old.narrative.aired = { ids: 3 };
  const b = decode(encode(old));
  check(b.ok && b.state.narrative.said!.every(isSaid) && b.state.narrative.said!.length === 0 && b.state.narrative.quiet === undefined, 'a broken save that stays broken', '');
}

// --- The front page after every chapter of Nineteen Letters ------------------------------------
//
// Every way a chapter can end, with every answer that can be given in it: the
// flags a race sets are worked out here from the place and the goal, not taken
// from the page that is being checked.
const pagesSeen = new Map<string, number>();
let printed = 0;
{
  const PLACE_WORDS = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth', 'thirteenth', 'fourteenth', 'fifteenth', 'sixteenth', 'seventeenth', 'eighteenth', 'nineteenth', 'twentieth'];
  const N = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
  const w = (n: number): string => N[n] ?? String(n);
  const answersOf = (beats: readonly Beat[], c: Chapter): string[][] => beats.flatMap((b) => ('ask' in b ? [b.ask.map((a) => (a.sets ?? []).join(','))] : []))
    .map((x) => (x.length > 0 ? x : [c.id]));
  const mix = (sets: string[][]): string[][] => sets.reduce<string[][]>((all, one) => all.flatMap((a) => one.map((o) => [...a, ...o.split(',').filter(Boolean)])), [[]]);
  /** What a race leaves behind, for the outcomes the page can tell apart. */
  const ends = (i: number, place: number | null): string[][] => {
    const p = place ?? 99, out = place === null;
    switch (i) {
      case 0: return [out ? ['one-out'] : p <= 16 ? ['one-good', 'one-ok'] : ['one-ok']];
      case 1: { const pts = p <= 10 ? ['two-points'] : []; return out ? [[]] : [['held-ivan', ...pts], ['passed-ivan', ...pts], pts]; }
      case 2: return out ? [['three-lost']] : [['three-held'], ['three-lost']];
      case 3: { const g = p <= 8 ? ['four-good'] : []; return [g, [...g, 'four-early']]; }
      case 4: { const g = [...(p <= 3 ? ['five-podium'] : []), ...(p <= 5 ? ['five-good'] : [])]; return out ? [[]] : [g, [...g, 'five-beat-rory']]; }
      case 5: return [p <= 10 ? ['six-good'] : ['six-out']];
      case 6: return [[...(p <= 6 ? ['seven-six'] : []), ...(p <= 10 ? ['seven-good'] : [])]];
      default: return p <= 8 ? [['saved'], []] : [[]];
    }
  };
  check(PAPERS.length === CHAPTERS.length, 'a chapter with no front page', String(PAPERS.length));
  CHAPTERS.forEach((chapter, i) => {
    // What was settled with Hanne in chapter five is still true in chapter six.
    const said = mix([...(i === 5 ? answersOf(CHAPTERS[4].after.beats, chapter) : []), ...answersOf(chapter.before.beats, chapter), ...answersOf(chapter.after.beats, chapter)]);
    const flagsKnown = new Set([...said.flat(), ...chapter.moment.after.map((a) => a.flag)]);
    for (const pg of PAPERS[i].pages) for (const o of [pg, ...pg.pieces.flatMap((x) => (typeof x === 'string' ? [] : x))]) {
      for (const f of [o.has ?? [], o.not ?? []].flat()) check(flagsKnown.has(f), 'a front page about something nobody can do', chapter.id + ': ' + f);
    }
    const heads = new Map<string, string>();
    for (const place of [null, ...Array.from({ length: 20 }, (_, k) => k + 1)]) for (const end of ends(i, place)) for (const all of said) for (const gap of [-9, -1, 0, 1, 11, 23]) {
      // Nobody is asked if they are staying at a team that is gone.
      const talk = end.includes('saved') ? all : all.filter((f) => f !== 'stayed' && f !== 'left');
      const places: (number | null)[] = []; places[i] = place;
      const save: StorySave = { version: 1, chapter: i, stage: 'after', flags: [...talk, ...end], points: 0, gap, places };
      const page = frontPage(i, save), at = `chapter ${i + 1}, ${place ?? 'out'}, ${save.flags.join(' ')}`;
      printed++;
      const at0 = PAPERS[i].pages.findIndex((x) => fits(x, save, place));
      check(at0 >= 0, 'an ending with no front page', at);
      pagesSeen.set(i + '.' + at0, (pagesSeen.get(i + '.' + at0) ?? 0) + 1);
      const key = String(at0);
      if (!/[{]/.test(PAPERS[i].pages[at0].headline)) { check((heads.get(page.headline) ?? key) === key, 'two endings with one headline', at); heads.set(page.headline, key); }
      const text = [page.headline, ...page.pieces, page.caption, page.foot].join(' ');
      check(!/[{}]|undefined|nowhere|NaN|[—–;]| {2}/.test(text), 'a front page with a hole in it', at + ': ' + text);
      check(page.pieces.length === 3 && page.pieces.join(' ').length <= 620, 'a front page nobody reads to the end', at + ': ' + page.pieces.join(' ').length);
      // Every place on it is the player's: at the flag, on the grid, or in the race after the grid.
      const race = i === 6 && place !== null ? racePlaceFrom(place) : place;
      for (const m of [...page.pieces.join(' ').matchAll(/(?:finished(?: the race| it)?|put the car|still finished|ended them) (\w+)/g)]) {
        const said = PLACE_WORDS.indexOf(m[1]);
        if (said > 0 && !/Kestrel finished the season/.test(m[0] + page.pieces.join(' ').slice(m.index, m.index! + 40).replace(/^finished \w+/, ''))) {
          check(said === (/put the car/.test(m[0]) ? place : i === 6 ? race : place), 'a front page with the wrong place', at + ': ' + m[0]);
        }
      }
      if (place === null) check(/did not|Crane|No time|nobody there/.test(text), 'a front page that did not notice', at);
      const pts = /worth (\w+) points?/.exec(page.pieces.join(' '));
      if (pts && !/Tenth (is|was) worth/.test(text)) check(pts[1] === w(pointsFor(race)), 'a front page with the wrong points', at + ': ' + pts[0]);
      if (i === 0 && place !== null && place <= 16) check(page.headline.includes(w(20 - place) + ' places'), 'a front page that cannot count', at + ': ' + page.headline);
      // Quotation marks: something the player said in this chapter, or something somebody said in it.
      const spoken = [...chapter.before.beats, ...chapter.after.beats].flatMap((b): readonly object[] => ('ask' in b ? b.ask.flatMap((a): object[] => [a, ...(a.then ?? [])]) : [b])) as { say?: string; text?: string; sets?: string[] }[];
      for (const q of quoted(page.pieces.join(' '))) {
        const bare = q.replace(/[.,]$/, '').toLowerCase();
        const mine = spoken.filter((x) => x.say && x.say.toLowerCase().includes(bare));
        check(mine.length > 0 ? mine.some((x) => x.sets!.every((f) => save.flags.includes(f))) : spoken.some((x) => x.text?.toLowerCase().includes(bare)), 'a front page that quotes nobody', at + ': ' + q);
      }
      // The line at the foot.
      if (i < 7) {
        check(new RegExp(`${i === 6 ? 'is one race' : 'are ' + w(7 - i) + ' races'} left`).test(page.foot), 'a front page with the wrong number of races', at + ': ' + page.foot);
        check(gap > 0 ? page.foot.includes('ninth, ' + w(gap) + ' point') : gap === 0 ? page.foot.includes('level') : page.foot.includes('eighth, by ' + w(-gap)), 'a front page with the wrong table', at + ': ' + page.foot);
        if (i === 6) check(page.foot.includes(PLACE_WORDS[needOf(save)] + ' or better'), 'a front page with the wrong sum', page.foot);
      } else check(page.foot.includes(end.includes('saved') ? 'eighth' : 'ninth'), 'a front page with the wrong ending', at);
    }
    PAPERS[i].pages.forEach((x, k) => check(pagesSeen.has(i + '.' + k), 'a front page nobody can reach', chapter.id + ': ' + x.headline));
  });
  check(gapAfter(1, 0) === 11, 'a season that starts somewhere else', '');
}

if (say < 0) {
  for (const q of [...PRESS_BACK, PRESS_SILENT]) if (!count.asked.has(q.id)) console.log('  not asked in this run: ' + q.id);
  for (const t of TALKBACK) if (!count.talks.has(t.id)) console.log('  not heard in this run: ' + t.id);
  check(count.asked.size >= 14, 'old remarks nobody brings up', count.asked.size + ' of ' + (PRESS_BACK.length + 1));
  check(count.talks.size >= 12, 'remarks nobody talks about', count.talks.size + ' of ' + TALKBACK.length);
  for (const first of ['everywhere', 'in public', 'not at all']) check((endings.get(first)?.size ?? 0) > 0, 'a first answer that leads nowhere', first);
  check(front.hot.filter((h) => h.includes('"')).length >= 4 && front.cool.every((h) => !h.includes('"')), 'two front pages nobody could tell apart', JSON.stringify(front));
  console.log(`Answers given          ${count.answers}, in ${CAREERS} careers`);
  console.log(`In the paper           ${count.papers} times, ${count.front} of them on the front`);
  console.log(`Brought up again       ${[...count.asked.values()].reduce((a, b) => a + b, 0)} times by the press, ${count.asked.size} different questions of ${PRESS_BACK.length + 1}`);
  console.log(`Talked about           ${[...count.talks.values()].reduce((a, b) => a + b, 0)} times by the others, ${count.talks.size} different conversations of ${TALKBACK.length}`);
  console.log(`Films finished         ${count.films}, ${count.tapes} pieces of film checked, the trick was ${[...count.edits].map(([k, n]) => k + ' ' + n).join(', ')}`);
  for (const [first, e] of endings) console.log(`  ${first.padEnd(12)} ends as ${[...e].join(', ')}`);
  console.log(`Front pages            ${pagesSeen.size} different ones, read in ${printed} ways a chapter can end`);
  console.log('Five hot answers       ' + front.hot.join('\n                       '));
  console.log('Five cool answers      ' + front.cool.join('\n                       '));
}
if (failures.length > 0) {
  console.error('\nFAILED');
  for (const f of failures) console.error('  ' + f);
  for (const [k, n] of kinds) if (n > 3) console.error('  (' + k + ': ' + n + ' in all)');
  process.exit(1);
}
if (say < 0) console.log('\nThe media only repeats what happened.');
