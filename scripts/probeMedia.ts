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
import { Picker } from '../src/audio/Picker';
import { VoiceBank } from '../src/audio/VoiceBank';
import { asks, atTheRail, HANNE_LEADS, LAST_WORDS, lastWord, PIKE_LEADS, WREN_LEADS } from '../src/career/AtTheRail';
import { toldBefore } from '../src/career/OnAir';
import { TOLD } from '../src/commentary/script/told';
import { flagKey, quietKeys, type Told } from '../src/commentary/Told';
import { Rng } from '../src/core/MathUtils';
import { DRIVERS } from '../src/data/teams';
import { Career } from '../src/career/Career';
import { PRESS_BACK, PRESS_SILENT } from '../src/career/PressBack';
import { PRESS_QUESTIONS, pressQuestions } from '../src/career/PressRoom';
import { ACCOUNTS, FACTS, answersTo, feedOf, keepWatched, myMoment, myPost, postMine } from '../src/career/Feed';
import { MOMENTS } from '../src/career/FeedMine';
import { FEED_POSTS } from '../src/career/FeedPosts';
import { KIND_OF, isSaid, type Tone } from '../src/career/Said';
import { decode, encode } from '../src/career/SaveCodec';
import { roundPoints, simulateRound, sortedStandings, type RoundResult } from '../src/career/Season';
import type { TapeFrame } from '../src/career/Tape';
import type { StoryMoment } from '../src/career/Events';
import { TALKBACK } from '../src/career/story/talkback';
import { getCircuit } from '../src/data/tracks/circuits';
import type { StorySave } from '../src/story/contracts';
import { fits, frontPage, PAPERS } from '../src/story/frontPages';
import { pressScene } from '../src/story/pressScene';
import { CHAPTERS } from '../src/story/index';
import { gapAfter, needOf, pointsFor, racePlaceFrom } from '../src/story/season';
import type { Beat, Chapter } from '../src/story/types';

/** Posts with a player and somebody else in them, where the he or the she is the somebody else. */
const GENDER_OK = new Set(['k-broom']);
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

// --- The rail and the booth, on paper --------------------------------------------------------
const plain = (t: string): string => t.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/ +/g, ' ').trim();
const LEADS = [...WREN_LEADS, ...PIKE_LEADS, ...HANNE_LEADS], ENDS = Object.values(LAST_WORDS).flat();
check(new Set([...LEADS, ...ENDS].map((l) => l.id)).size === LEADS.length + ENDS.length, 'two sentences at the rail with one id', '');
for (const l of [...LEADS, ...ENDS]) check(!/[—–;{}\d]| {2}|^ | $/.test(l.text), 'punctuation nobody says out loud', l.id + ': ' + l.text);
for (const who of ['hanne', 'pike', 'wren'] as const) check([...PRESS_QUESTIONS, ...PRESS_BACK].filter((q) => asks(q.id) === who).length >= 12, 'a reporter with nothing to ask', who);
const ANSWER = new Map([...PRESS_QUESTIONS, ...PRESS_BACK, PRESS_SILENT].flatMap((q) => q.answers.map((a, i) => [q.id + '-' + i, a[1]] as const)));
const BOOTH = [...TOLD.values()].flat();
check(BOOTH.length >= 28, 'too few lines for the commentators', String(BOOTH.length));
for (const way of BOOTH) {
  const about = way.key.slice(5), words = way.turns.map((t) => t.text).join(' ');
  check(new Set(way.turns.map((t) => t.voice)).size === 2, 'only one of the two is talking', way.id);
  check(!/[—–;"\d]| {2}/.test(words) && !/\b(he|she|his|her|him)\b/i.test(words), 'a line that cannot be recorded', way.id + ': ' + words);
  // Miles repeats an answer word for word, and only after that answer.
  if (/-\d$/.test(about)) check(ANSWER.has(about) && plain(words).includes(plain(ANSWER.get(about)!.replace('{rival}', '{whom}'))), 'a quote nobody gave', way.id + ': ' + words);
}
for (const [id, kind] of KIND_OF) if (['promise', 'boast', 'mock', 'blame'].includes(kind)) check(TOLD.has('told.' + id) || TOLD.has('told.' + kind), 'something loud that nobody can bring up', id);

// --- The phone, on paper -----------------------------------------------------------------
const POST = new Map(FEED_POSTS.map((p) => [p.id, p]));
check(POST.size === FEED_POSTS.length, 'two posts with one id', String(FEED_POSTS.length - POST.size));
check(FEED_POSTS.length >= 120, 'too few posts', String(FEED_POSTS.length));
check(Object.keys(ACCOUNTS).length === 8 && Object.keys(ACCOUNTS).every((k) => FEED_POSTS.filter((p) => p.who === k).length >= 15), 'an account with nothing to say', '');
check(new Set(MOMENTS.map((m) => m.id)).size === MOMENTS.length, 'two moments with one id', '');
{
  const fresh = Career.create({ firstName: 'Robin', lastName: 'Tester', nationality: 'Italy', raceNumber: 47, seed: 5 });
  const real = Object.values(fresh.world.tiers).flatMap((t) => [...t.drivers.map((d) => d.lastName), ...t.teams.map((x) => x.shortName)]).filter((n) => n !== 'Tester');
  const lines = [...FEED_POSTS.map((p) => [p.id, p.text]), ...MOMENTS.flatMap((m) => m.choices.flatMap((x) => [[m.id, x.text], ...x.answers.map((a) => [m.id, a[1]])]))];
  for (const [id, line] of lines) {
    check(!/[—–;]| {2}|^ | $/.test(line), 'punctuation nobody would type', id + ': ' + line);
    check(line.length <= 215, 'a post nobody reads to the end', id + ': ' + line.length);
    for (const n of real) check(!new RegExp('\\b' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(line), 'somebody real in a post', id + ': ' + n);
    check(!/\b(he|she|his|her|him)\b/i.test(line.replace(/[^.?!]*\{(last|first)\}[^.?!]*/g, (m) => (/\b(he|she|his|her|him)\b/i.test(m) ? 'he' : ''))) || !/\{(last|first)\}/.test(line) || GENDER_OK.has(id), 'a player who is he or she', id + ': ' + line);
  }
  for (const m of MOMENTS) for (const x of m.choices) check(!/\{/.test(x.text), 'a post with a hole in it', m.id);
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

const booth = new Picker([TOLD], 77), aired = new Map<string, number>(), rails = { people: new Map<string, number>(), leads: new Set<string>(), quiet: 0, flag: 0 };
const count = { posts: 0, seen: new Set<string>(), answers: 0, papers: 0, front: 0, asked: new Map<string, number>(), talks: new Map<string, number>(), films: 0, tapes: 0, edits: new Map<string, number>() };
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
  /** Everything said at the rail and in the booth this season. */
  let spoken = new Set<string>(), wrenHere = 0;
  const once = (id: string, where: string): void => { check(!spoken.has(id), 'the same sentence twice in a season', where + ' ' + id); spoken.add(id); };
  const say1 = (told: Told, keys: readonly string[], where: string): { id: string; text: string } | null => {
    const name = (n: string): { key: string; show: string } => ({ key: 'x', show: n }), about = career.world.tiers[career.tier].drivers.find((d) => d.id === told.about);
    for (const k of keys) {
      const got = booth.pick(k, { who: name('Tester'), ...(about ? { whom: name(about.lastName) } : {}) }, { ok: (o) => !told.used.includes(o.id) });
      if (!got) continue;
      told.used.push(got.id);
      once(got.id, where);
      aired.set(got.id, (aired.get(got.id) ?? 0) + 1);
      const text = got.turns.map((t) => t.text).join(' ');
      tell(c, '  BOOTH: ' + text);
      return { id: got.id, text };
    }
    return null;
  };

  // The phone. What happened is worked out here a second time, from the raw results and this probe's own notes.
  const seenPosts = new Map<string, number>();
  let own: { round: number; year: number; text: string; tone: string } | null = null;
  const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty', 'twenty-one', 'twenty-two', 'twenty-three', 'twenty-four'];
  const readPhone = (r: RoundResult, today: readonly Mine[], notes: { stops: number[]; serviced: number; hits: number } | null, where: string): void => {
    const s = career.state, me = s.playerDriverId, n = s.narrative, races = s.season.tiers[s.tier].results;
    const feed = feedOf(career)!;
    check(feedOf(career) === feed, 'a phone that changes its mind', where);
    check(feed.posts.length >= 8 && feed.posts.length <= 10, 'too few posts, or too many', where + ': ' + feed.posts.length);
    count.posts += feed.posts.length;
    const pos = finishOf(r, me), start = (r.grid?.indexOf(me) ?? -1) + 1, mate = career.teammate()?.id;
    const theirs = mate ? finishOf(r, mate) : 0, gain = pos && start ? start - pos : 0;
    const table = sortedStandings(s.season.tiers[s.tier]), place = table.findIndex((e) => e.driverId === me) + 1;
    const pts = races.map((x) => roundPoints(s.tier, x, me)), last3 = pts.slice(-3), left = career.calendar.length - career.round;
    const field = career.world.tiers[s.tier].drivers.filter((d) => d.id !== me).map((d) => d.lastName);
    const LOUD = { hot: 4, sharp: 3, warm: 2, cool: 1 }, safe = today.filter((x) => !field.some((f) => x.text.includes(f)));
    const top = Math.max(0, ...safe.map((x) => LOUD[x.tone])), kinds = today.map((x) => KIND_OF.get(x.id) ?? 'plain');
    const before = own && own.year === s.season.year && own.round === races.length - 1 ? own : null;
    const film = n.arcs?.film, country = getCircuit(r.circuitId).country;
    const is: Record<string, boolean> = {
      finished: pos > 0, won: pos === 1, podium: pos === 2 || pos === 3, points: pos > 3 && pos <= 10 && pts[pts.length - 1] > 0,
      blank: pos > 10 && pts[pts.length - 1] === 0, last: pos > 1 && r.order.slice(pos).every((id) => finishOf(r, id) === 0),
      out: r.retired.includes(me) && !r.engineBroke, engine: r.retired.includes(me) && r.engineBroke === true, dsq: (r.disqualified ?? []).includes(me),
      known: start > 0, gained: gain >= 4, lost: gain <= -4, same: pos > 0 && pos === start, pole: start === 1, fastest: r.fastestLapDriverId === me,
      wet: r.wetRace, dry: !r.wetRace, sprint: r.sprint !== undefined, f3: s.tier === 'F3',
      firstRace: s.history.length === 0 && races.length === 1,
      firstWin: pos === 1 && races.filter((x) => finishOf(x, me) === 1).length === 1 && !won.has(s.tier),
      firstPoints: pts[pts.length - 1] > 0 && pts.slice(0, -1).every((x) => x === 0) && s.history.every((h) => h.playerPoints === 0),
      opener: races.length === 1, finale: left === 0, half: races.length === Math.ceil(career.calendar.length / 2),
      leads: place === 1 && races.length > 1, bottom: place === table.length && races.length > 2,
      run3: last3.length === 3 && last3.every((x) => x > 0), dry3: last3.length === 3 && last3.every((x) => x === 0),
      outAgain: races.length > 1 && races.slice(-2).every((x) => x.retired.includes(me)), home: country === 'Italy',
      beatMate: pos > 0 && theirs > pos, lostMate: theirs > 0 && pos > theirs,
      stop: !!notes?.stops.length, quick: !!notes?.stops.some((x) => x < 2.6), slow: !!notes?.stops.some((x) => x >= 4),
      nostop: notes?.serviced === 0 && pos > 0, unseen: !notes, hit: !!notes && notes.hits > 0, clean: notes?.hits === 0 && pos > 0,
      hot: safe.some((x) => x.tone === 'hot'), quiet: today.length === 0, thanked: kinds.includes('crew'), blamed: kinds.includes('blame'),
      joked: kinds.includes('joke'), promised: kinds.includes('promise'),
      posted: before !== null, minekind: before?.tone === 'kind', minefunny: before?.tone === 'funny', minetrouble: before?.tone === 'trouble',
      owen: n.flags['ines-away'] !== true, club: n.flags['club-lost'] !== true, owner: s.team !== null,
      filmed: !!film && film.began === s.season.year && !film.last.startsWith('film-last') && n.answers!['film-question'][0] !== 2,
    };
    for (const k of Object.keys(FACTS)) check(k in is, 'a fact that nobody checks', k);
    const w: Record<string, string> = {
      first: 'Robin', last: 'Tester', num: '47', circuit: getCircuit(r.circuitId).name, posth: nth(pos), start: nth(start), tableth: nth(place),
      gain: NUM[gain] ?? '', loss: NUM[-gain] ?? '', field: NUM[r.order.length], behind: NUM[r.order.length - pos], round: NUM[races.length],
      times: races.length === 1 ? 'one time' : (races.length > 10 ? races.length : NUM[races.length]) + ' times', leftraces: left === 1 ? 'one race' : (left > 10 ? left : NUM[left]) + ' races',
      pts: (pts[pts.length - 1] > 10 ? pts[pts.length - 1] : NUM[pts[pts.length - 1]]) + (pts[pts.length - 1] === 1 ? ' point' : ' points'),
      next: left > 0 ? getCircuit(career.calendar[career.round]).name : '',
      stop: notes?.stops.length ? (is.slow ? Math.max(...notes.stops) : Math.min(...notes.stops)).toFixed(1) : '', mine: before?.text ?? '',
    };
    feed.posts.forEach((p, i) => {
      const from = POST.get(p.id)!, id = where + ' ' + p.id;
      count.seen.add(p.id);
      check(p.who === from.who && (i === 0 || feed.posts[i - 1].who !== p.who), 'one person talking all the time', id);
      check(seenPosts.get(p.id) !== s.season.year, 'one post twice in a season', id);
      seenPosts.set(p.id, s.season.year);
      for (const k of from.on.split(' ').filter(Boolean)) check(k.startsWith('!') ? !is[k.slice(1)] : is[k], 'a post about something that did not happen', id + ' says ' + k);
      const options = from.text.includes('{said}') ? safe.filter((x) => LOUD[x.tone] === top).map((x) => x.text.replace(/"/g, '\'')) : [''];
      const fits = options.some((said) => {
        const t = from.text.replace(/\{(\w+)\}/g, (_, k: string) => (k === 'said' ? said : k === 'mine' ? w.mine.replace(/"/g, '\'') : w[k] ?? '?' + k));
        return t.replace(/(?<=^|[.!?] )[a-z]/g, (x) => x.toUpperCase()) === p.text;
      });
      check(fits, 'a post with the wrong words', id + ': ' + p.text);
      check(!/[{}]|undefined|NaN| {2}/.test(p.text), 'a post with a hole in it', id + ': ' + p.text);
      if (p.who === 'karts') check(is.club, 'a club that is gone', id);
      tell(c, `  @${ACCOUNTS[p.who].name(s)}: ${p.text}`);
    });
  };
  const won = new Set<string>();
  const postOne = (where: string): void => {
    const s = career.state, m = myMoment(career);
    check(m !== null, 'nothing to post', where);
    if (!m) return;
    const races = s.season.tiers[s.tier].results, was = races[races.length - 1], me = s.playerDriverId, key = 'me-' + m.id;
    check(seenPosts.get(key) !== s.season.year, 'one post twice in a season', where + ' ' + key);
    const at = was ? finishOf(was, me) : -1, here = career.currentCircuitId;
    const so: Record<string, boolean> = {
      won: at === 1, podium: at === 2 || at === 3, out: !!was && was.retired.includes(me), last: !!was && at > 1 && was.order.slice(at).every((id) => finishOf(was, id) === 0),
      home: getCircuit(here).country === 'Italy', opener: !was, finale: career.round === career.calendar.length - 1, sprint: career.sprintToCome,
      leads: races.length > 1 && sortedStandings(s.season.tiers[s.tier])[0].driverId === me, rain: getCircuit(here).rainChance >= 0.35,
    };
    if (m.id in so) check(so[m.id], 'something to post that did not happen', where + ' ' + m.id);
    else if (m.id !== 'filmed' && m.worth > 1) check(m.id === here, 'a post from another circuit', where + ' ' + m.id);
    if (rng.chance(0.25)) return;
    const pick = rng.int(0, 3), fans = s.narrative.fanRating, choice = m.choices[pick];
    const out = postMine(career, pick);
    check(out !== null && myPost(career)?.text === choice.text && myMoment(career) === null && postMine(career, 0) === null, 'a post that did not go out', where);
    check(s.narrative.fanRating > fans || fans >= 99, 'a post nobody read', where);
    const answers = answersTo(s, out!);
    check(answers.length > 0 || choice.answers.every((a) => a[0] === 'karts'), 'a post nobody answered', where + ' ' + m.id);
    for (const a of answers) check(!/[{}]/.test(a.text), 'a post with a hole in it', where + ': ' + a.text);
    seenPosts.set(key, s.season.year);
    count.seen.add(key);
    own = { year: s.season.year, round: races.length, text: choice.text, tone: choice.tone };
    tell(c, `\n  YOU (${m.id}): ${choice.text}` + answers.map((a) => `\n    ${a.who}: ${a.text}`).join(''));
  };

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
    spoken = new Set();
    wrenHere = 0;
    while (!career.seasonComplete) {
      talk('pre');
      const s = career.state, r = simulateRound(career.world, career.season, career.tier, rng), me = s.playerDriverId;
      postOne(`career ${c} ${s.season.year} ${s.tier} before race ${career.round + 1}`);
      // What the commentators know: the last thing the player said, if it was loud, and nothing older.
      const told = toldBefore(s), before = `career ${c} ${s.season.year} ${s.tier} before race ${career.round + 1}`;
      const loud = mine.filter((x) => x.year === s.season.year && x.round === career.round && ['promise', 'boast', 'mock', 'blame'].includes(KIND_OF.get(x.id) ?? ''));
      check((told !== null) === (loud.length > 0), 'commentators who missed it, or made it up', before);
      if (told) {
        const from = loud.find((x) => x.id === told.id);
        check(from !== undefined && KIND_OF.get(told.id) === told.kind, 'commentators who made it up', before + ': ' + told.id);
        const heard = say1(told, quietKeys(told), before);
        if (heard) rails.quiet++;
        if (heard && /-\d#/.test(heard.id)) check(from !== undefined && plain(heard.text).includes(plain(from.text)), 'a quote nobody gave', before + ': ' + heard.text);
      }
      // Some of them were driven, and somebody watched the pit lane and the other cars.
      const notes = rng.chance(0.5) ? { stops: s.tier === 'F3' || rng.chance(0.2) ? [] : [rng.range(2, 6.5)], serviced: 0, hits: rng.chance(0.3) ? rng.int(1, 4) : 0 } : null;
      if (notes) notes.serviced = notes.stops.length;
      r.driven = notes !== null;
      if (notes && r.retired.includes(me)) r.engineBroke = rng.chance(0.5);
      else if (notes && rng.chance(0.03)) { r.order = [...r.order.filter((id) => id !== me), me]; r.disqualified = [...(r.disqualified ?? []), me]; }
      career.recordPlayerRound(r);
      if (notes) keepWatched(s, notes);
      const where = `career ${c} ${s.season.year} ${s.tier} race ${career.round}`, pos = finishOf(r, me);
      tell(c, `\n${where}, ${getCircuit(r.circuitId).name}: ${pos === 0 ? 'out' : pos}`);
      if (told) {
        check(told.expected === career.lastRace?.expected, 'commentators who expected something else', where);
        const other = told.about ? finishOf(r, told.about) : 0, key = flagKey(told, { place: pos, ...(told.about ? { other } : {}) }), e = career.lastRace!.expected;
        const good = pos > 0 && (pos <= 3 || pos <= e - 3), poor = pos === 0 || pos >= e + 5, two = other > 0 && pos > 0 && told.kind !== 'blame';
        const so: Record<string, boolean> = {
          ahead: two && pos < other, behind: two && pos > other, won: !two && pos === 1, good: !two && good && pos > 1, poor: !two && poor && pos > 0, out: pos === 0,
          thanks: told.kind === 'blame' && good, worse: told.kind === 'blame' && poor,
        };
        if (key) { check(so[key.slice(10)], 'commentators who saw another race', where + ': ' + key + ' for ' + pos + ' and ' + other); if (say1(told, [key], where)) rails.flag++; }
        else check(!two && !good && !poor, 'commentators who missed the end of it', where);
      }
      const mute = habit === 'silent' ? rng.chance(0.8) : rng.chance(0.06);
      const today: Mine[] = [];
      const plainly = mute ? [] : pressQuestions(career, r), rail = atTheRail(career, plainly);
      if (!mute) {
        const scene = pressScene({ questions: rail, where: 'The paddock.', light: 'dusk', askedByWren: 0, answer: () => ({ notes: [], last: null }) });
        check(scene.beats.length === plainly.length * 2 && scene.beats.every((b, i) => ('ask' in b) === (i % 2 === 1)), 'more to press than the page has', where);
      }
      rail.forEach((q, i) => {
        const was = plainly[i], id = where + ' ' + q.id;
        check(q.id === was.id && q.text === was.text && q.answers === was.answers, 'another question at the rail', id);
        check(i === 0 || rail[i - 1].by !== q.by || q.by === asks(q.id), 'one reporter asking everything', id);
        if (/^(back-(first|yes|next|head|tired))$/.test(q.id)) check(q.by === asks(q.id === 'back-next' ? 'out-again' : q.id === 'back-head' ? 'pts-none' : q.id === 'back-tired' ? 'heat' : 'goal-year'), 'somebody who says I asked you, and did not', id);
        rails.people.set(q.by, (rails.people.get(q.by) ?? 0) + 1);
        const lead = LEADS.find((l) => l.text === q.lead);
        check((q.lead === undefined) === (lead === undefined), 'a sentence from nowhere', id);
        if (lead) {
          once(lead.id, where);
          rails.leads.add(lead.id);
          check(lead.id.startsWith(q.by), 'a sentence in the wrong mouth', id + ' ' + lead.id);
          if (lead.after) check(rail[i - 1]?.by === lead.after, 'an answer to somebody who said nothing', id + ' ' + lead.id);
          if (lead.season) check((lead.season === 'first') === (s.history.length === 0), 'a first trip that is not the first', id + ' ' + lead.id);
        }
        if (q.by === 'wren' && lead && ++wrenHere === 1) check(lead.id === (s.history.length === 0 ? 'wren-1' : 'wren-back'), 'nobody has met Tomasz', id + ' ' + lead.id);
      });
      for (const q of rail) {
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
      const last = lastWord(career, today.map((x) => x.tone));
      check(last === null || today.length > 0, 'a last word about nothing', where);
      if (last) {
        const l = ENDS.find((x) => x.text === last.text)!;
        once(l.id, where);
        rails.leads.add(l.id);
        const top = (['hot', 'sharp', 'warm', 'cool'] as const).find((t) => today.some((x) => x.tone === t))!;
        check(l.id.startsWith('end-' + top) && last.by === l.by, 'a last word about something else', where + ' ' + l.id);
      }
      mine.push(...today);
      count.answers += today.length;
      career.leaveCircuit();
      career.leaveCircuit();
      readPhone(r, today, notes, where);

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
    if (career.state.season.tiers[career.tier].results.some((x) => finishOf(x, career.state.playerDriverId) === 1)) won.add(career.tier);
    career.endSeason({});
    if (career.state.endedReason) break;
  }
}

// --- A save from yesterday, and one that somebody has edited ------------------------------------
{
  const career = Career.create({ firstName: 'Robin', lastName: 'Tester', nationality: 'Italy', raceNumber: 47, seed: 3 });
  const old = JSON.parse(JSON.stringify(career.state));
  for (const k of ['said', 'quiet', 'onRadio', 'aired', 'feed', 'mine', 'watched']) delete old.narrative[k];
  const a = decode(encode(old));
  check(a.ok, 'an old save that does not open', '');
  if (a.ok) check(new Career(a.state).stories().length === career.stories().length, 'an old save with other news', '');
  old.narrative.said = [{ year: 'x' }, null, 5]; old.narrative.quiet = 'loud'; old.narrative.aired = { ids: 3 };
  old.narrative.feed = { at: 'x', circuit: 'monza', posts: [{ who: 'nobody', id: 'x', text: 'x' }] }; old.narrative.mine = { at: 'x', moment: 'won', pick: 9, tone: 'kind', text: 'x' }; old.narrative.watched = { stops: 'x' };
  const b = decode(encode(old));
  check(b.ok && b.state.narrative.said!.every(isSaid) && b.state.narrative.said!.length === 0 && b.state.narrative.quiet === undefined
    && b.state.narrative.feed === undefined && b.state.narrative.mine === undefined && b.state.narrative.watched === undefined, 'a broken save that stays broken', '');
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
      case 0: if (out) return [['one-out'], []]; return [p <= 16 ? ['one-good', 'one-ok'] : ['one-ok']];
      case 1: { const pts = p <= 10 ? ['two-points'] : []; return out ? [[]] : [['held-ivan', ...pts], ['passed-ivan', ...pts], pts]; }
      case 2: return out ? [['three-lost']] : [['three-held'], ['three-lost']];
      case 3: { const g = p <= 8 ? ['four-good'] : []; return [g, [...g, 'four-early']]; }
      case 4: { const g = [...(p <= 3 ? ['five-podium'] : []), ...(p <= 5 ? ['five-good'] : [])]; return out ? [[]] : [g, [...g, 'five-beat-rory']]; }
      case 5: return [p <= 10 ? ['six-good'] : ['six-out']];
      case 6: return [[...(p <= 6 ? ['seven-six'] : []), ...(p <= 10 ? ['seven-good'] : [])]];
      case 7: return p <= 8 ? [['saved'], []] : [[]];
      case 8: { const g = p <= 8 ? ['nine-good'] : []; return out ? [['nine-out']] : [g, [...g, 'nine-beat-rory']].flatMap((x) => [x, [...x, 'saved']]); }
      case 9: { const g = p <= 6 ? ['ten-good'] : []; return out ? [['ten-out']] : [[...g, 'ten-let'], [...g, 'ten-kept'], g]; }
      case 10: { const g = p <= 4 ? ['eleven-good'] : []; return out ? [['eleven-out'], ['eleven-out', 'ivan-podium']] : [g, [...g, 'ivan-podium'], [...g, 'eleven-beat-ivan']]; }
      case 11: return [out ? ['twelve-out'] : p <= 3 ? ['twelve-podium'] : []];
      case 12: return [out ? ['thirteen-out'] : p <= 6 ? ['thirteen-good'] : []];
      case 13: return [out ? ['fourteen-out'] : p <= 5 ? ['fourteen-good'] : []];
      case 14: return [out ? ['fifteen-out'] : p === 1 ? ['fifteen-won', 'fifteen-podium'] : p <= 3 ? ['fifteen-podium'] : []];
      default: { if (p === 1) return [['team-won', 'you-won']]; const o = out ? ['sixteen-out'] : []; return [[...o, 'team-won', 'rory-won'], [...o, 'ivan-won'], o]; }
    }
  };
  check(PAPERS.length === CHAPTERS.length, 'a chapter with no front page', String(PAPERS.length));
  CHAPTERS.forEach((chapter, i) => {
    // What was settled with Hanne in chapter five is still true in chapter six.
    const said = mix([...(i === 5 ? answersOf(CHAPTERS[4].after.beats, chapter) : []), ...answersOf(chapter.before.beats, chapter), ...answersOf(chapter.after.beats, chapter)]);
    const flagsKnown = new Set([...said.flat(), ...chapter.moment.after.map((a) => a.flag), ...(i > 7 ? ['saved'] : [])]);
    for (const pg of PAPERS[i].pages) for (const o of [pg, ...pg.pieces.flatMap((x) => (typeof x === 'string' ? [] : x))]) {
      for (const f of [o.has ?? [], o.not ?? []].flat()) check(flagsKnown.has(f), 'a front page about something nobody can do', chapter.id + ': ' + f);
    }
    const heads = new Map<string, string>();
    for (const place of [null, ...Array.from({ length: 20 }, (_, k) => k + 1)]) for (const end of ends(i, place)) for (const all of said) for (const gap of [-9, -1, 0, 1, 11, 23]) {
      // Nobody is asked if they are staying at a team that is gone.
      const talk = end.includes('saved') || i > 7 ? all : all.filter((f) => f !== 'stayed' && f !== 'left');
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
        check(gap > 0 ? page.foot.includes('ninth, ' + w(gap) + ' point') : gap === 0 ? page.foot.includes('level') : new RegExp(`are eighth, ${w(-gap)} points? ahead of Lumen`).test(page.foot), 'a front page with the wrong table', at + ': ' + page.foot);
        if (i === 6) check(page.foot.includes('. ' + PLACE_WORDS[needOf(save)].replace(/^./, (c) => c.toUpperCase()) + ' or better'), 'a front page with the wrong sum', page.foot);
      } else if (i > 7 && i < 15) check(new RegExp(`${i === 14 ? 'is one race' : 'are ' + w(15 - i) + ' races'} left`).test(page.foot) && page.foot.includes('not won'), 'a front page with the wrong number of races', at + ': ' + page.foot);
      else if (i === 15) check(page.foot.includes(end.includes('team-won') ? 'one pound' : 'did not win'), 'a front page with the wrong ending', at);
      else check(page.foot.includes(end.includes('saved') ? 'eighth' : 'ninth'), 'a front page with the wrong ending', at);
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
  const unread = [...POST.keys(), ...MOMENTS.map((m) => 'me-' + m.id)].filter((id) => !count.seen.has(id));
  console.log(`On the phone           ${count.posts} posts read, ${count.seen.size} different ones of ${POST.size + MOMENTS.length}` + (unread.length ? '\n  not seen in this run: ' + unread.join(' ') : ''));
  console.log(`Front pages            ${pagesSeen.size} different ones, read in ${printed} ways a chapter can end`);
  const unsaid = [...LEADS, ...ENDS].filter((l) => !rails.leads.has(l.id)), silent = BOOTH.filter((w) => !aired.has(w.id));
  check(unsaid.length === 0, 'a sentence at the rail that nobody hears', unsaid.map((l) => l.id).join(' '));
  check(silent.length <= 4, 'lines the commentators never get to', silent.map((w) => w.id).join(' '));
  console.log(`At the rail            ${[...rails.people].map(([k, n]) => k + ' ' + n).join(', ')} questions, ${rails.leads.size} different sentences around them`);
  console.log(`In the commentary      ${rails.quiet} times at a quiet moment and ${rails.flag} at the flag, ${aired.size} different lines of ${BOOTH.length}` + (silent.length ? '\n  not heard in this run: ' + silent.map((w) => w.id).join(' ') : ''));
  console.log('Five hot answers       ' + front.hot.join('\n                       '));
  console.log('Five cool answers      ' + front.cool.join('\n                       '));
}
// --- Two races with the real commentators -----------------------------------------------------------
if (say < 0) {
  const { voiceRace } = await import('./lib/voiceRace');
  // As if every line had been recorded already.
  const bank = Object.assign(new VoiceBank(), {
    has: () => true, load: async () => true, choose: async () => true,
    secondsOf: (parts: readonly { text: string; pause: number }[]) => parts.reduce((t, p) => t + p.pause + p.text.length / 15.5, 0),
  });
  const cases: { told: Told; player: number; want: RegExp }[] = [
    { told: { id: 'won-again-2', kind: 'boast', expected: 2, used: [] }, player: 0, want: /For me, yes/ },
    { told: { id: 'riv-ahead-2', kind: 'mock', about: DRIVERS[8].id, expected: 10, used: ['told.mock#0'] }, player: 9, want: /second corner, was the answer/ },
  ];
  for (const { told, player, want } of cases) {
    const r = await voiceRace({ circuit: 'redbullring', laps: 6, seed: 31 + player, player, told, bank });
    const mineOn = r.lines.filter((l) => l.key.startsWith('told.')), starts = mineOn.filter((l) => l.who === 'lead'), at = told.id + ' in a real race';
    const quiet = starts.filter((l) => !l.key.startsWith('told.flag')), flag = starts.filter((l) => l.key.startsWith('told.flag'));
    check(quiet.length === 1 && want.test(quiet[0].text), 'commentators who did not bring it up once', at + ': ' + quiet.map((l) => l.text).join(' | '));
    check(flag.length <= 1, 'commentators who go on about it', at);
    const me = r.engine.playerCar!, other = r.engine.cars.find((x) => x.driver.id === told.about), place = (x: typeof me): number => (x.retired ? 0 : r.engine.standings.indexOf(x) + 1);
    const key = flagKey(told, { place: place(me), ...(other ? { other: place(other) } : {}) });
    check(flag.length === (key ? 1 : 0) && (!key || flag[0].key.startsWith(key)), 'commentators who saw another race', at + ': ' + key + ' and ' + flag.map((l) => l.key).join(' '));
    for (const l of mineOn) for (const x of r.lines) check(x === l || !(x.who === 'engineer' || x.who === 'driver') || x.at >= l.at + (l.cut ?? l.seconds) - 0.25 || x.at + (x.cut ?? x.seconds) <= l.at + 0.25, 'commentators over the pit wall', at + ': ' + l.text + ' / ' + x.text);
    console.log(`Heard in a real race   ${mineOn.map((l) => (l.who === 'lead' ? 'Miles' : 'Dex') + ', lap ' + l.lap + ': ' + l.text).join('\n                       ')}`);
  }
}
if (failures.length > 0) {
  console.error('\nFAILED');
  for (const f of failures) console.error('  ' + f);
  for (const [k, n] of kinds) if (n > 3) console.error('  (' + k + ': ' + n + ' in all)');
  process.exit(1);
}
if (say < 0) console.log('\nThe media only repeats what happened.');
