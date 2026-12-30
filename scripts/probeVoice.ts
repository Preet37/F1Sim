import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { PACKS } from '../src/audio/packs';
import type { Phrase } from '../src/audio/phrases';
import { PLACES } from '../src/audio/phrases';
import type { Book } from '../src/audio/script/build';
import { LIVE_RADIO } from '../src/audio/script/live';
import { RADIO } from '../src/audio/script/radio';
import { LAP, STORIES } from '../src/commentary/script/live';
import { CIRCUIT_TALK, RACE } from '../src/commentary/script/race';
import { preRace, reasons, type SeasonFacts } from '../src/commentary/PreRace';
import { SHOW } from '../src/commentary/script/show';
import { CIRCUITS, getCircuit } from '../src/data/tracks/circuits';
import { RaceEngine } from '../src/race/RaceEngine';
import { TOLD } from '../src/commentary/script/told';
import type { CarEntry } from '../src/race/CarEntry';
import { RaceWatch, type RaceEvent } from '../src/commentary/RaceWatch';
import { diskBank, recorded, transcript, voiceRace, type Line, type VoiceRace, type VoiceRaceOptions } from './lib/voiceRace';

/**
 * The people talking during a race, listened to from start to finish.
 *
 *   FILES      every line in the script has a recording, no recording is for a line that
 *              is gone, and all of it together is small enough to send.
 *   SHOW       what is said before a race has words, has every name filled in, and is true.
 *   COVERAGE   every kind of thing that happens in a race is talked about by somebody.
 *   TRUTH      the place, the name and the lap in a line are what they were when it was
 *              said, and nobody talks about a car that is out as if it were racing. The
 *              words are read back out of the finished line and compared with the engine,
 *              so a mistake in how it was put together is caught too.
 *   REPEATS    no sentence of the commentary is said twice in a race. On the radio a whole
 *              sentence may come back after `AGAIN_S`, because "Copy that" does.
 *   MANNERS    one person at a time, and enough silence to hear the engine.
 *   HANDS OFF  the same race with everybody talking and with nobody talking has the same
 *              result, to the last bit.
 *
 *   npm run probe:voice
 *   npm run probe:voice -- --read              prints the first race, to be read
 *   npm run probe:voice -- --save <file>       writes every race to a file
 *   npm run probe:voice -- --files             only the files, in a few seconds
 */
const AGAIN_S = 180;
/** All of the files together, and one file of a career, which is fetched while somebody waits. */
const MOST_MB = 70;
const MOST_CAREER_MB = 2;

let bad = 0;
const check = (ok: boolean, what: string, how = ''): void => {
  if (!ok) bad++;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${what}${how ? ' — ' + how : ''}`);
};
const some = (list: readonly string[], n = 4): string => list.slice(0, n).map((x) => '\n          ' + x).join('') + (list.length > n ? `\n          and ${list.length - n} more` : '');
const arg = (name: string): string | undefined => { const i = process.argv.indexOf(name); return i < 0 ? undefined : process.argv[i + 1] ?? ''; };

// --- Files ---------------------------------------------------------------------------------

function files(): void {
  console.log('\nFILES');
  if (!recorded) {
    // The game runs without them, and so does everything below, on estimated lengths.
    console.log('  none  there are no recordings here; tools/voice/README.md says how to make them');
    return;
  }
  const dir = new URL('../public/assets/voice/', import.meta.url);
  const { jobs } = JSON.parse(execFileSync('npx', ['tsx', 'tools/voice/lines.ts'], { maxBuffer: 1 << 28, encoding: 'utf8' })) as {
    jobs: { pack: string; parts: { text: string; clip?: string }[] }[];
  };
  const wanted = new Map<string, Map<string, string>>();
  for (const j of jobs) {
    const pack = wanted.get(j.pack) ?? wanted.set(j.pack, new Map()).get(j.pack)!;
    for (const p of j.parts) if (p.clip) pack.set(p.clip, p.text);
  }
  let bytes = 0, clips = 0, seconds = 0;
  const missing: string[] = [], extra: string[] = [], odd: string[] = [];
  const sizes: [string, number][] = [];
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.bin'))) {
    const data = readFileSync(new URL(f, dir));
    const name = f.slice(0, -4);
    bytes += data.length;
    sizes.push([name, data.length]);
    const n = data.readUInt32LE(4);
    const head = JSON.parse(data.subarray(8, 8 + n).toString('utf8')) as { clips: Record<string, [number, number, number, number]> };
    const pack = wanted.get(name);
    if (!pack || !PACKS[name]) { extra.push('the file ' + name); continue; }
    for (const [clip, [at, size, ms]] of Object.entries(head.clips)) {
      clips++;
      seconds += ms / 1000;
      const text = pack.get(clip);
      if (text === undefined) { extra.push(`${name}: ${clip}`); continue; }
      const letters = text.replace(/[^\p{L}\p{N}]/gu, '').length;
      if (size < 300 || 8 + n + at + size > data.length) odd.push(`${name}: "${text}" is ${size} bytes`);
      // Nobody says fewer than four letters or more than forty in a second. A name can be long and quick.
      else if (letters > 6 && (ms / 1000 < letters / 40 || ms / 1000 > letters / 4 + 0.6)) odd.push(`${name}: "${text}" lasts ${(ms / 1000).toFixed(2)} s`);
    }
    for (const [clip, text] of pack) if (!head.clips[clip]) missing.push(`${name}: "${text}"`);
  }
  for (const name of wanted.keys()) if (!PACKS[name]) missing.push('all of ' + name);
  check(missing.length === 0, 'every line has a recording', `${clips} recordings, ${(seconds / 60).toFixed(0)} minutes${some(missing)}`);
  check(extra.length === 0, 'and nothing is left over from lines that are gone', extra.length ? some(extra) : '');
  check(odd.length === 0, 'every one is as long as its words', odd.length ? some(odd) : '');
  check(bytes < MOST_MB * 1e6, 'all of it is small', `${(bytes / 1e6).toFixed(2)} MB of ${MOST_MB}`);
  const career = sizes.filter(([n]) => n.startsWith('talk-'));
  check(career.every(([, b]) => b < MOST_CAREER_MB * 1e6), 'a conversation does not wait for a big file',
    career.length ? `${career.length} files, the biggest ${(Math.max(...career.map(([, b]) => b)) / 1e6).toFixed(2)} MB` : 'none yet');
  sizes.sort((a, b) => b[1] - a[1]);
  console.log('        ' + sizes.slice(0, 12).map(([n, b]) => `${n} ${(b / 1e3).toFixed(0)} kB`).join(', '));
}

// --- The show before a race ----------------------------------------------------------------------

/** Every circuit and every kind of season: each beat has words, each hole is filled, and what is claimed is so. */
function show(): void {
  console.log('\nSHOW');
  const none: string[] = [], open: string[] = [], wrong: string[] = [], used = new Set<string>();
  let beats = 0;
  const books = [SHOW, CIRCUIT_TALK];
  const season = (engine: RaceEngine, o: Partial<SeasonFacts>): SeasonFacts => {
    const [a, b] = engine.standings;
    return { before: 5, after: 5, leader: a.driver.id, second: b.driver.id, gap: 40, last: 6, debut: false, home: false, ...o };
  };
  for (const { id } of CIRCUITS) for (const [laps, wet] of [[5, 0], [20, 0.8], [44, 0]]) {
    const engine = new RaceEngine(getCircuit(id), { kind: 'race', name: 'Grand Prix', durationS: 0, laps, playerIndex: (laps * 7 + id.length) % 20, standingStart: true, pitLaneStart: false, seed: 5 });
    if (wet) engine.weather.forceRain(wet, true);
    const me = engine.playerCar!, mine = me.driver.id;
    const seasons: [SeasonFacts | null, string | null][] = [
      [null, null],
      [season(engine, { before: 0, leader: null, second: null, gap: 0, last: null }), 'first'],
      [season(engine, { before: 0, leader: null, second: null, gap: 0, last: null, debut: true }), 'debut'],
      [season(engine, { after: 0, gap: 25 }), 'final'], [season(engine, { after: 0, gap: 26 }), 'last'],
      [season(engine, { leader: mine, gap: 40 }), 'leading'],
      [season(engine, { leader: engine.standings.find((c) => c !== me)!.driver.id, second: mine, gap: 4 }), 'close'],
      [season(engine, { last: 1 }), 'won'], [season(engine, { last: 0 }), 'stopped'], [season(engine, { home: true }), 'home'],
    ];
    for (const [facts, first] of seasons) {
      const why = reasons(engine, facts).map((b) => b.say[0][0].slice('show.why.'.length));
      if (first && !why.includes(first) || first === 'last' && why.includes('final')) wrong.push(`${id}: ${first} is not among ${why.join(', ')}`);
      for (const b of preRace(engine, facts)) {
        beats++;
        for (const [key, fills] of [...b.say, ...(b.then ? [[b.then] as const] : [])] as [string, Record<string, unknown>?][]) {
          const ways = books.map((x) => x.get(key)).find(Boolean);
          if (!ways) { none.push(key); continue; }
          used.add(key);
          for (const w of ways) for (const t of w.turns) for (const [, hole] of t.text.matchAll(/\{(\w+)\}/g)) if (!fills?.[hole]) open.push(`${t.id} {${hole}}`);
        }
      }
    }
  }
  check(none.length === 0, 'every subject has words', `${beats} subjects${some(none)}`);
  check(open.length === 0, 'every hole in them is filled', open.length ? some(open) : '');
  check(wrong.length === 0, 'the reason today matters is the true one', wrong.length ? some(wrong) : '');
  const never = [...SHOW.keys()].filter((k) => !used.has(k) && !k.startsWith('show.weather.') && !k.startsWith('show.front') && k !== 'show.why.any');
  check(never.length === 0, 'nothing is written that is never said', never.join(', '));
}

// --- Reading a line back ---------------------------------------------------------------------------

const PHRASES = new Map<string, Phrase>();
for (const book of [RADIO, LIVE_RADIO, RACE, LAP, STORIES, CIRCUIT_TALK, TOLD, SHOW] as Book[]) for (const ways of book.values()) for (const w of ways) for (const p of w.turns) PHRASES.set((book === RADIO || book === LIVE_RADIO ? 'radio ' : '') + p.id, p);
const phraseOf = (l: Line): Phrase | undefined => PHRASES.get((l.who === 'engineer' || l.who === 'driver' ? 'radio ' : '') + l.key);

/** What was in the holes, read from the words that were said. */
function holes(l: Line): Record<string, string> {
  const p = phraseOf(l);
  if (!p) return {};
  const names: string[] = [];
  const quoted = p.text.split(/(\{\w+\})/).map((bit) => {
    const m = /^\{(\w+)\}$/.exec(bit);
    if (!m) return bit.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    names.push(m[1].toLowerCase());
    return '(.+?)';
  }).join('');
  // A radio line can be several of them, one after the other.
  const got = new RegExp('^' + quoted + '(?: |$)').exec(l.text);
  return Object.fromEntries(names.map((n, i) => [n, got?.[i + 1] ?? '']));
}

/** Situations in which a car that is out may be named. */
const OF_THE_DEAD = /^(crash|out|mate\.|contact|spin|off|flag|win|podium|retired|rescue|stranded|failure)/;

function truth(name: string, r: VoiceRace, me: string): void {
  const wrong: string[] = [], ghosts: string[] = [], unread: string[] = [];
  let read = 0;
  const { engine } = r;
  const winner = engine.standings[0].driver.lastName;
  const mate = engine.cars.find((c) => c !== engine.playerCar && c.team === engine.playerCar!.team)!.driver.lastName;
  for (const l of r.lines) {
    const p = phraseOf(l);
    if (!p) { if (l.key) unread.push(l.key); continue; }
    const h = holes(l);
    if (Object.values(h).includes('')) { unread.push(`${l.key}: "${l.text}"`); continue; }
    const said = (what: string, is: unknown, should: unknown): void => {
      read++;
      if (is !== should) wrong.push(`${name} ${l.at.toFixed(0)} s "${l.text}": ${what} is ${String(should)}`);
    };
    const nth = (car: string | undefined): string | undefined => PLACES[(l.places.get(car ?? '') ?? 0) - 1];
    for (const k of ['who', 'whom', 'third']) {
      const car = h[k];
      if (!car) continue;
      if (!l.places.has(car)) wrong.push(`${name} "${l.text}": nobody is called ${car}`);
      else if (l.out.has(car) && !OF_THE_DEAD.test(p.key)) ghosts.push(`${name} ${l.at.toFixed(0)} s "${l.text}"`);
      else read++;
    }
    // The answer to a question is true of the moment it was asked, two seconds ago.
    const asked = l.who === 'engineer' ? r.lines.find((q) => q.who === 'driver' && q.at < l.at && q.at > l.at - 4) : undefined;
    // A place that is a forecast is held against the forecast, and somebody else's against theirs.
    const forecast = /^stop\.(soon|next)/.test(p.key) ? 'stop-in' : /^net/.test(p.key) ? 'net' : '';
    const note = forecast ? r.notes.filter((n) => n.note.kind === forecast && n.at <= l.at).pop()?.note : undefined;
    if (forecast && !note) wrong.push(`${name} ${l.at.toFixed(0)} s "${l.text}": the wall never said so`);
    if (note?.kind === 'stop-in') said('the place after the stop', h.pos, 'P' + note.position);
    else if (note?.kind === 'net') said('the place after the stops', h.net, 'P' + note.net);
    if (forecast === 'stop-in') { /* compared above */ }
    else if (/^other/.test(p.key)) { if (h.pos) said('the place of the other car', h.pos, 'P' + l.places.get(h.who ?? mate)); }
    else if (h.pos) said('the place', h.pos, 'P' + (asked && h.pos === 'P' + asked.places.get(me) ? asked : l).places.get(me));
    if (h.place && /^(player\.|start\.up|start\.down|pit\.out|q\.|pass)/.test(p.key)) said('the place', h.place.toLowerCase(), nth(h.who));
    if (h.place && h.whom && /^battle/.test(p.key)) said('the place', h.place.toLowerCase(), nth(h.whom));
    if (/^(leader|top\.three|start\.lead|sc\.talk|laps\.five|laps\.last)/.test(p.key) && h.who) said('the leader', l.places.get(h.who), 1);
    if (/^(win|win\.close|win\.player|win\.after|win\.still)$/.test(p.key) && h.who) said('the winner', h.who, winner);
    if (p.key === 'top.three') { said('second', l.places.get(h.whom), 2); said('third', l.places.get(h.third), 3); }
    if (/^pass/.test(p.key) && h.who && h.whom) said('who is ahead', l.places.get(h.who)! < l.places.get(h.whom)!, true);
  }
  check(wrong.length === 0, 'names, places and laps are right', `${read} of them compared${some(wrong)}`);
  check(ghosts.length === 0, 'nothing is said about a car that is out', some(ghosts));
  check(unread.length === 0, 'every line can be read back', some(unread));
}

// --- Races ------------------------------------------------------------------------------------------

/** What has to be heard for each kind of thing, in at least one of the races. */
const HEARD: Readonly<Record<string, RegExp>> = {
  'the grid': /^welcome/, 'the lights': /^lights/, 'the start': /^go/, 'who leads after it': /^start\.lead/, 'the order': /^start\.order/,
  'a pass': /^pass/, 'a fight': /^battle/, 'the leader': /^leader/, 'a pit stop': /^pit\.in/, 'coming out of the pits': /^pit\.(out|slow)/,
  'the fastest lap': /^fastest$/, 'a mistake': /^(off|spin)/, 'a crash or a retirement': /^(crash|out)/, 'a safety car': /^(sc|vsc)/,
  'racing again': /^restart/, 'a penalty': /^penalty/, 'rain': /^rain\.start/, 'the player': /^player\./, 'the circuit': /^at\./,
  'half way': /^half/, 'the last lap': /^laps\.last/, 'the winner': /^win/, 'the podium': /^podium/, 'goodbye': /^goodbye/,
  'qualifying': /^q\.(welcome|first|place)/, 'pole': /^q\.pole/,
  'radio: the grid': /^grid/, 'radio: the start': /^start\.(good|bad|same)/, 'radio: a place won': /^(pass|mate)\.made|^lead\.taken/,
  'radio: a place lost': /^(pass|mate)\.lost/, 'radio: gaps': /^gap/, 'radio: attack': /^(attack|drs)/, 'radio: defend': /^defend/,
  'radio: tyres': /^tyres/, 'radio: the call to box': /^(pit\.(tyres|damage|weather|penalty|strategy|last|approach)|call)/, 'radio: in the box': /^box\.in/,
  'radio: out again': /^stop\./, 'radio: rain': /^rain/, 'radio: safety car': /^(safety-car|vsc)/, 'radio: its end': /^end/,
  'radio: damage': /^damage/, 'radio: laps to go': /^(laps\.|half)/, 'radio: the flag': /^flag\./, 'radio: a quiet lap': /^quiet/,
  'radio: an answer': /^say\./, 'radio: a penalty': /^penalty/,
};

const RACES: (VoiceRaceOptions & { name: string })[] = [
  {
    name: 'Silverstone, eight laps, a car stops on the track, a rival is given a penalty', circuit: 'silverstone', laps: 8, seed: 11, player: 9, askEvery: 200,
    stage: once([
      [130, (e, me) => {
        // Not the leader, who has to win something.
        const c = e.standings.slice(1).find((x) => x !== me)!;
        c.penalties.push({ kind: 'time-5s', reason: 'Track limits x4 at Copse', lap: 2, timeS: 5, served: false });
        c.penaltySeconds += 5;
      }],
      [260, (e) => { const c = e.standings.find((x) => x.position > 13 && !x.isPlayer && !x.inPitLane); if (c) c.failing = 'Gearbox'; }],
    ]),
  },
  {
    name: 'Monza, six laps, the player on pole', circuit: 'monza', laps: 6, seed: 4, player: 0,
    stage: once([
      // As if somebody had driven into it, because it is the hit that the wall talks about.
      // After the first quiet lap: that comes at 179 s with the 2026 car, and came at 168 before.
      [190, (e, me) => { (e as unknown as { applyContactDamage(c: CarEntry, impact: number, zone: 'front'): void }).applyContactDamage(me, 0.8, 'front'); }],
      [240, (_, me) => { me.penalties.push({ kind: 'time-5s', reason: 'Speeding in the pit lane', lap: 3, timeS: 5, served: false }); me.penaltySeconds += 5; }],
    ]),
  },
  { name: 'Spa, five laps, and it rains', circuit: 'spa', laps: 5, seed: 23, player: 6, rainAt: 200 },
  // In the middle of the field, where somebody is caught slowly enough for the engineer to count the laps.
  { name: 'Monza, six laps, from ninth', circuit: 'monza', laps: 6, seed: 3, player: 8 },
  { name: 'Suzuka, qualifying', circuit: 'suzuka', laps: 0, seed: 7, kind: 'qualifying', durationS: 330, player: 12 },
];

function once(what: [at: number, does: NonNullable<VoiceRaceOptions['stage']>][]): VoiceRaceOptions['stage'] {
  return (e, me) => {
    // Without a memory of its own, so that the same list serves the silent race as well.
    for (const [at, does] of what) if (Math.round(e.time * 120) === at * 120) does(e, me);
  };
}

/** How long somebody was talking, and the longest that nobody was. */
function manners(r: VoiceRace): { booth: number; radio: number; quiet: number; clash: string[] } {
  const total = r.engine.time;
  const sum = (who: string[]): number => r.lines.filter((l) => who.includes(l.who) && l.at > 0).reduce((s, l) => s + (l.cut ?? l.seconds), 0) / total;
  const clash: string[] = [];
  let quiet = 0, end = -9, last = '';
  // Everything after the flag is on a clock that has stopped.
  for (const l of r.lines.filter((x) => x.at < total - 0.5)) {
    if (l.at < end - 0.25) clash.push(`${l.at.toFixed(1)} s "${l.text}" over "${last}"`);
    quiet = Math.max(quiet, l.at - Math.max(0, end));
    if (l.at + (l.cut ?? l.seconds) > end) { end = l.at + (l.cut ?? l.seconds); last = l.text; }
  }
  return { booth: sum(['lead', 'colour']), radio: sum(['engineer', 'driver']), quiet, clash };
}

async function main(): Promise<void> {
  files();
  show();
  if (process.argv.includes('--files')) return;

  const seen = new Set<string>();
  const saw = RaceWatch.prototype.update;
  RaceWatch.prototype.update = function (this: RaceWatch, ...a: Parameters<typeof saw>): ReturnType<typeof saw> {
    const events = saw.apply(this, a);
    for (const e of events as readonly RaceEvent[]) seen.add(e.kind);
    return events;
  } as typeof saw;

  const bank = diskBank();
  const keys = new Set<string>();
  const texts: string[] = [];
  for (const [i, { name, ...o }] of RACES.entries()) {
    console.log('\n' + name.toUpperCase());
    const began = Date.now();
    const r = await voiceRace({ ...o, bank });
    const me = r.engine.playerCar!.driver.lastName;
    for (const l of r.lines) keys.add((l.who === 'engineer' || l.who === 'driver' ? 'radio: ' : '') + (phraseOf(l)?.key ?? '?'));
    const text = `${name}\n${transcript(r)}\n`;
    texts.push(text);
    if (process.argv.includes('--read') && i === 0) console.log(text);

    truth(name, r, me);

    const booth = new Set<string>(), again: string[] = [];
    const radio = new Map<string, number>();
    for (const l of r.lines) {
      if (l.who === 'lead' || l.who === 'colour') { if (booth.has(l.text)) again.push(l.text); booth.add(l.text); continue; }
      const before = radio.get(l.text);
      if (before !== undefined && l.at - before < AGAIN_S && l.text.length > 24) again.push(`${l.text} (after ${(l.at - before).toFixed(0)} s)`);
      radio.set(l.text, l.at);
    }
    check(again.length === 0, 'nobody repeats themselves', `${r.lines.length} lines${some(again)}`);

    const m = manners(r);
    const share = (x: number): string => (x * 100).toFixed(0) + '%';
    const race = r.engine.config.kind === 'race';
    check(m.clash.length === 0, 'one person at a time', some(m.clash));
    check(race ? m.booth > 0.14 && m.booth < 0.5 : m.booth > 0.02 && m.booth < 0.3, 'the commentary leaves room', `${share(m.booth)} of the time, and the radio ${share(m.radio)}`);
    check(m.booth + m.radio < 0.66 && (!race || m.quiet < 45), 'and is not gone for long', `the longest silence is ${m.quiet.toFixed(0)} s`);

    if (i === 0 || i === 3) {
      const still = await voiceRace({ ...o, bank, talk: false });
      check(still.result === r.result, 'the race is the same when nobody talks', still.result === r.result ? `${r.engine.standings.length} cars, to the last bit` : 'IT IS NOT');
    }
    console.log(`        ${((Date.now() - began) / 1000).toFixed(0)} s to run`);
  }

  console.log('\nCOVERAGE');
  const silent = Object.entries(HEARD).filter(([what, key]) => ![...keys].some((k) => (what.startsWith('radio: ')
    ? k.startsWith('radio: ') && key.test(k.slice(7)) : key.test(k)))).map(([what]) => what);
  check(silent.length === 0, 'everything that happens is talked about', `${keys.size} situations heard${some(silent, 12)}`);
  const unseen = ['lights', 'go', 'settled', 'pass', 'pit-in', 'pit-out', 'fastest', 'flag', 'penalty', 'rain', 'lap', 'finish', 'best', 'over', 'out'].filter((k) => !seen.has(k));
  check(unseen.length === 0, 'and all of it really happened', `${seen.size} kinds of event${some(unseen)}`);

  const save = arg('--save');
  if (save) { writeFileSync(save, texts.join('\n\n')); console.log('\nwritten to ' + save); }
}

void main().then(() => {
  console.log(bad ? `\n${bad} FAILED` : '\nall good');
  process.exit(bad ? 1 : 0);
});
