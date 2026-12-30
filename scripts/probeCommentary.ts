import { writeFileSync } from 'node:fs';
import { PACKS } from '../src/audio/packs';
import { PLACES, type Phrase } from '../src/audio/phrases';
import type { Book } from '../src/audio/script/build';
import { LIVE_RADIO } from '../src/audio/script/live';
import type { LapEvent, Split } from '../src/commentary/LapWatch';
import { RaceWatch, type RaceEvent } from '../src/commentary/RaceWatch';
import { LAP, STORIES } from '../src/commentary/script/live';
import { getCompound } from '../src/data/tires';
import type { CarEntry } from '../src/race/CarEntry';
import type { RaceEngine } from '../src/race/RaceEngine';
import { diskBank, finishedBank, planned, recorded, transcript, voiceRace, type Line, type VoiceRaceOptions } from './lib/voiceRace';

/**
 * The stories: one lap in qualifying from the last corner to the line, and what goes on in
 * a race for some laps. `probe:voice` listens to everything else.
 *
 * It listens to the FINISHED script, with the lines that nobody has recorded yet at the
 * length they are likely to have. The last check is with the recordings there are.
 *
 *   TRUE      the numbers and the names are read back out of the sentence and held against
 *             the engine at that moment, worked out here and not by the code that spoke.
 *   IN ORDER  first sector, second sector, last corner, line, and never louder before than after.
 *   ONCE      nothing is said twice in a session, and no way of saying it twice in four minutes.
 *   QUIET     how much of the time somebody talks.
 *
 *   npm run probe:commentary
 *   npm run probe:commentary -- --read          prints what was said
 *   npm run probe:commentary -- --save <file>
 *   npm run probe:commentary -- --missing       what still has to be recorded, and nothing else
 */
let bad = 0, wholes = 0, roars = 0;
const check = (ok: boolean, what: string, how = ''): void => {
  if (!ok) bad++;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${what}${how ? ' — ' + how : ''}`);
};
const some = (list: readonly string[], n = 6): string => list.slice(0, n).map((x) => '\n          ' + x).join('') + (list.length > n ? `\n          and ${list.length - n} more` : '');
const arg = (name: string): string | undefined => { const i = process.argv.indexOf(name); return i < 0 ? undefined : process.argv[i + 1] ?? ''; };

// --- What has to be recorded -------------------------------------------------------------

async function missing(): Promise<void> {
  const bank = diskBank();
  const jobs = planned();
  if (recorded) for (const pack of new Set(jobs.map((j) => j.pack))) if (PACKS[pack]) await bank.load(pack);
  const seen = new Set<string>();
  const sums = new Map<string, { lines: number; letters: number }>();
  for (const j of jobs) for (const p of j.parts) {
    if (!p.clip || seen.has(p.clip) || recorded && bank.has(p.clip)) continue;
    seen.add(p.clip);
    console.log([j.pack, j.voice, j.style, p.text].join('\t'));
    const s = sums.get(j.pack) ?? { lines: 0, letters: 0 };
    sums.set(j.pack, { lines: s.lines + 1, letters: s.letters + p.text.length });
  }
  console.log('');
  for (const [pack, s] of sums) console.log(`${pack}: ${s.lines} recordings, ${s.letters} characters`);
}

// --- Reading a line back -------------------------------------------------------------------

const PHRASES = new Map<string, Phrase>();
for (const [mark, book] of [['', LAP], ['', STORIES], ['radio ', LIVE_RADIO]] as [string, Book][]) {
  for (const ways of book.values()) for (const w of ways) for (const p of w.turns) PHRASES.set(mark + p.id, p);
}
const onRadio = (l: Line): boolean => l.who === 'engineer' || l.who === 'driver';
const phraseOf = (l: Line): Phrase | undefined => PHRASES.get((onRadio(l) ? 'radio ' : '') + l.key);

function holes(p: Phrase, text: string): Record<string, string> | null {
  const names: string[] = [];
  const quoted = p.text.split(/(\{\w+\})/).map((bit) => {
    const m = /^\{(\w+)\}$/.exec(bit);
    if (!m) return bit.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    names.push(m[1].toLowerCase());
    return '(.+?)';
  }).join('');
  const got = new RegExp('^' + quoted + '(?: |$)').exec(text);
  return got && Object.fromEntries(names.map((n, i) => [n, got[i + 1]]));
}

// --- Listening -----------------------------------------------------------------------------------

type Lap = Extract<LapEvent, { kind: 'split' }> & { at: number };
interface Ending { at: number; car: CarEntry; gap: number; other: CarEntry | null; place: number }

/** `about` is the car whose lap it was, as somebody listening would have it. */
interface Heard { l: Line; p: Phrase; key: string; about?: CarEntry | null }

/** How loud a sentence is. */
const LOUD: Readonly<Record<string, number>> = { talk: 0, lively: 1, excited: 2, roar: 3 };

async function listen(name: string, o: VoiceRaceOptions, bank = finishedBank()): Promise<{ keys: Set<string>; text: string }> {
  console.log('\n' + name.toUpperCase());
  const wrong: string[] = [], unread: string[] = [];
  const heard: Heard[] = [];
  const splits: Lap[] = [];
  const ends: Ending[] = [];
  /** Gaps at the line, by the car behind, the way a listener with a pencil would have them. */
  const pencil = new Map<number, { to: number; lap: number; gap: number }[]>();
  let checked = 0;

  const { update } = RaceWatch.prototype;
  let engineNow: RaceEngine | null = null;
  const laps: number[] = [];
  RaceWatch.prototype.update = function (this: RaceWatch, ...a: Parameters<typeof update>): ReturnType<typeof update> {
    const events = update.apply(this, a);
    const engine = (this as unknown as { engine: RaceEngine }).engine;
    if (engine !== engineNow) { engineNow = engine; for (const c of engine.cars) laps[c.index] = c.lap; }
    for (const e of events as readonly RaceEvent[]) {
      if (e.kind === 'split') splits.push({ ...e, at: engine.time });
      if (e.kind === 'lap-end' && e.end.improved) {
        const [x, y] = engine.standings;
        const other = e.car === x ? y : x;
        ends.push({ at: engine.time, car: e.car, place: e.car.position, other: other.bestLapTime > 0 ? other : null, gap: Math.abs(e.car.bestLapTime - other.bestLapTime) });
      }
    }
    const you = engine.playerCar;
    if (you && (lately.at(-1)?.at ?? -1) + 0.05 < engine.time) lately.push({ at: engine.time, ahead: you.interval, behind: engine.standings[you.position]?.interval ?? 0 });
    if (engine.config.kind === 'race') for (const c of engine.cars) if (c.lap !== laps[c.index]) {
      laps[c.index] = c.lap;
      const front = engine.standings[c.position - 2];
      const list = pencil.get(c.index) ?? pencil.set(c.index, []).get(c.index)!;
      if (front) list.push({ to: front.index, lap: c.lap, gap: c.interval });
    }
    return events;
  } as typeof update;

  /** Five seconds and more are said without a decimal. */
  const near = (is: string, should: number, by = 0.051): boolean => Math.abs(Number(is) - should) <= (is.includes('.') ? by : Math.max(by, 0.51));
  const listener = (l: Line, engine: RaceEngine): void => {
    const n = heard.length;
    facts(l, engine);
    const x = heard[n];
    if (x) { const who = holes(x.p, l.text)?.who; x.about = engine.cars.find((c) => c.driver.lastName === who) ?? following; }
  };
  const facts = (l: Line, engine: RaceEngine): void => {
    const p = phraseOf(l);
    if (!p) return;
    const h = holes(p, l.text);
    if (!h) { unread.push(`${l.key}: "${l.text}"`); return; }
    heard.push({ l, p, key: p.key });
    if (engine.over && engine.config.kind === 'race') return;
    const car = (n: string | undefined): CarEntry | undefined => engine.cars.find((c) => c.driver.lastName === n);
    const me = engine.playerCar!;
    const said = (what: string, ok: boolean, is: unknown): void => { checked++; if (!ok) wrong.push(`${l.at.toFixed(0)} s "${l.text}" [${p.key}]: ${what} is ${String(is)}`); };
    for (const k of ['who', 'whom', 'third']) if (h[k]) said(k + ' is somebody, and', !!car(h[k]) && !car(h[k])!.retired, 'out or unknown');
    const who = car(h.who), whom = car(h.whom);
    // The second voice answers the first, and has no names or numbers to be wrong about.
    if (l.who === 'colour') return;
    // Nor has the driver's "Will it hold?", or the answer to that: the claim was the line before them.
    const asked = heard.at(-2);
    if (onRadio(l) && asked && onRadio(asked.l) && asked.key === p.key && l.at - asked.l.at < 8 && !Object.values(h).some(Boolean)) return;
    const { standings } = engine;
    const nth = (c: CarEntry): string => PLACES[c.position - 1];
    const same = (what: string, is: string, should: string): void => { said(what, is.toLowerCase() === should.toLowerCase(), should); };

    // The lap somebody is on.
    const last = (list: Lap[], sector: number, c?: CarEntry): Lap | undefined => [...list].reverse().find((s) => s.sector === sector && (!c || s.car === c) && l.at - s.at < 12);
    if (/^(lap\.s[12]|gap[12]|gap\.own|cut\.|lap\.one|lap\.two)/.test(p.key)) {
      const sector = /^(lap\.s2|gap2|lap\.two)/.test(p.key) ? 2 : /^(lap\.s1|gap1|lap\.one)/.test(p.key) ? 1 : 0;
      const mine = onRadio(l) ? me : who ?? following;
      const s = sector ? last(splits, sector, mine ?? undefined) : last(splits, 2, mine ?? undefined) ?? last(splits, 1, mine ?? undefined);
      if (!s) { said('the split', false, 'nowhere to be found'); return; }
      following = s.car;
      const i = s.sector - 1;
      const time = s.car.currentSectors[i];
      const quicker = engine.cars.filter((c) => c !== s.car && Math.min(c.bestSectors[i] || 1e9, c.currentSectorIndex > i && !c.currentLapInvalidated && !c.onOutLap && c.currentSectors[i] || 1e9) < time - 1e-3).length;
      if (h.place && sector) said('the place in the sector', PLACES[quicker] === h.place.toLowerCase() || quicker + 1 === s.split.rank + 1, PLACES[quicker]);
      if (/purple|both/.test(p.key)) said('how many were quicker there', quicker === 0, quicker);
      if (/second$/.test(p.key)) said('how many were quicker there', s.split.rank === 2 && quicker <= 2, quicker);
      const d = /^cut/.test(p.key) ? s.split.toCut : s.split.delta;
      if (/^(gap|cut|lap\.one|lap\.two)/.test(p.key)) gapIs(said, p.key, h, d, s.split);
      if (whom && /^gap/.test(p.key) || who && onRadio(l)) said('the one to beat', s.split.to === (onRadio(l) ? who : whom), s.split.to?.driver.lastName);
      return;
    }
    if (/^(lap\.(pole|top|own|first|second|place|same|no|best|near|none|up|through|fade|still)|q\.(you|pole|place))/.test(p.key)) {
      if (onRadio(l)) { if (h.pos) same('the place', h.pos, 'P' + me.position); if (who) said('the time to beat', who.position === (me.position === 1 ? 2 : 1), who.position); }
      else if (who && h.place) same('the place', h.place, nth(who));
      if (/^lap\.(pole|top|own|first|best)|q\.pole/.test(p.key)) said('the fastest', (onRadio(l) ? me : who)?.position === 1, standings[0].driver.lastName);
      if (/sure|q\.pole/.test(p.key)) said('that nobody can answer', engine.config.advancing === undefined && !engine.cars.some((c) => c.onFinalLap) && (engine.clockOut || engine.over), 'not so');
      if (/^q\.you(\.s)?$/.test(p.key) && who) said('the gap to the top', h.gap ? near(h.gap, who.bestLapTime - standings[0].bestLapTime) : near(h.n, 10 * (who.bestLapTime - standings[0].bestLapTime), 0.51), who.bestLapTime - standings[0].bestLapTime);
    }
    if (/^(by|miss)\./.test(p.key) || /^lap\.(best|near|up)$/.test(p.key) && h.gap) {
      if (onRadio(l)) {
        const o = standings[me.position === 1 ? 1 : 0];
        said('the gap', near(h.gap, Math.abs(me.bestLapTime - o.bestLapTime)), me.bestLapTime - o.bestLapTime);
        return;
      }
      // Two of them can come over the line in one breath: it is about the one who has just been named.
      const subject = who ?? heard.at(-2)?.about;
      const fits = [...ends].reverse().filter((x) => l.at - x.at < 20 && (/^by/.test(p.key) ? x.place === 1 : x.place > 1)), e = fits.find((x) => x.car === subject) ?? fits[0];
      if (!e) { said('the lap', false, 'nowhere to be found'); return; }
      if (h.gap) said('the gap', near(h.gap, e.gap), e.gap);
      else if (h.n) said('the gap', near(h.n, e.gap * (/\.h$/.test(p.key) ? 100 : 10), 0.51), e.gap);
      if (whom) said('the other one', whom === e.other, e.other?.driver.lastName);
    }
    if (p.key === 'q.board') said('the top three', who === standings[0] && whom === standings[1] && car(h.third) === standings[2], standings.slice(0, 3).map((c) => c.driver.lastName));
    if (p.key === 'q.lead') said('the lead', near(h.n, 10 * (standings[1].bestLapTime - standings[0].bestLapTime), 0.51), standings[1].bestLapTime - standings[0].bestLapTime);
    if (p.key === 'q.drop') said('the line', whom?.position === engine.config.advancing && who?.position === engine.config.advancing! + 1, engine.config.advancing);
    if (p.key === 'lap.bump' && whom) said('who is out', whom.position > engine.config.advancing!, whom.position);
    if (p.key === 'lap.in' && who) said('who is in', who.position <= engine.config.advancing!, who.position);
    if (p.key === 'q.still') said('the cars on a lap', Math.abs(Number(h.n) - engine.cars.filter((c) => c.onFinalLap).length) <= 1, engine.cars.filter((c) => c.onFinalLap).length);
    if (/^lap\.(on|join|back)/.test(p.key) && who) following = who;

    // Two cars in a race.
    if (engine.config.kind !== 'race') return;
    if (/^(chase|over\.ready|batt|tyre\.(age|mix)|stops|fight|on\.you$)/.test(p.key) && who && whom) {
      said('who is in front', whom.position === who.position - 1, `${whom.position}, ${who.position}`);
      if (h.gap) said('the gap', near(h.gap, who.interval, 0.12), who.interval);
    }
    if (/^(on\.you\.back|on\.lead|stretch$|laps\.few)/.test(p.key) && who && h.gap) {
      const back = standings[who.position];
      if (whom) said('who is behind', whom === back, back?.driver.lastName);
      said('the gap', near(h.gap, back.interval, 0.12), back.interval);
    }
    if (h.place && who && /^on\./.test(p.key)) same('the place', h.place, nth(who));
    if (/^(chase|stretch)/.test(p.key) && who && whom) {
      const [back, front] = /^chase/.test(p.key) ? [who, whom] : [whom, who];
      const all = pencil.get(back.index) ?? [];
      const w = all.filter((x) => x.to === front.index);
      const steps = w.slice(1).map((x, i) => x.gap - w[i].gap);
      const up = /^chase/.test(p.key) ? -1 : 1;
      said('two laps the same way', steps.slice(-2).every((s) => s * up > 0) && steps.length >= 2, steps.slice(-3).map((s) => s.toFixed(2)));
      if (h.drop) said('the gap before', w.some((x) => near(h.drop, x.gap, 0.12)), w.map((x) => x.gap.toFixed(2)));
      if (/chase\.step/.test(p.key)) said('the last lap', near(h.n, Math.abs(steps.at(-1) ?? 0) * 10, 0.6), steps.at(-1));
      if (/chase\.late/.test(p.key) && h.laps) said('the laps left', Number(h.laps) === (engine.config.laps ?? 0) - who.lap + 1, (engine.config.laps ?? 0) - who.lap + 1);
    }
    const age = (c: CarEntry): number => c.physics.rearTires.lapsOnSet;
    if (/^tyre\.age$/.test(p.key)) said('the younger tyres', Number(h.n) === age(whom!) - age(who!), age(whom!) - age(who!));
    if (/^tyre\.age\.old$/.test(p.key)) said('the older tyres', Number(h.n) === age(who!) - age(whom!), age(who!) - age(whom!));
    if (/^tyre\.mix$/.test(p.key)) {
      said('their tyres', h.tyres === plural(who!) && h.others === plural(whom!), `${plural(who!)}, ${plural(whom!)}`);
    }
    if (/^tyre\.save$/.test(p.key)) said('the laps on them', Number(h.n) === age(who!), age(who!));
    if (p.key === 'stops.more') said('one stop more', whom!.pitStops === who!.pitStops + 1, `${whom!.pitStops}, ${who!.pitStops}`);
    if (p.key === 'pace.lap') said('the lap times', near(h.n, 10 * (whom!.lastLapTime - who!.lastLapTime), 0.51), whom!.lastLapTime - who!.lastLapTime);
    if (/^laps\.few/.test(p.key)) said('the leader and the laps', who === standings[0] && Number(h.laps) === (engine.config.laps ?? 0) - standings[0].lap + 1, (engine.config.laps ?? 0) - standings[0].lap + 1);
    if (onRadio(l) && l.who === 'engineer') {
      const front = standings[me.position - 2], back = standings[me.position];
      const which = /^(tyres\.newer|lead\.|hold)/.test(p.key) ? back : /^(tyres\.theirs|push)/.test(p.key) ? front : null;
      if (which && who) said('the other car', who === which, which?.driver.lastName);
      if (which && h.gap) said('the gap in the last six seconds', lately.some((x) => l.at - x.at < 6 && near(h.gap, which === front ? x.ahead : x.behind)), which === front ? me.interval : back.interval);
      if (/^tyres\./.test(p.key) && which && h.n) said('the age between them', Number(h.n) === Math.abs(age(me) - age(which)), age(me) - age(which));
      if (/^places/.test(p.key)) said('places won', Number(h.n) >= 4, h.n);
      if (h.laps) said('the laps left', Number(h.laps) === (engine.config.laps ?? 0) - me.lap + 1, (engine.config.laps ?? 0) - me.lap + 1);
    }
  };
  /** The gaps of the player in the last few seconds: a call waits for whoever is talking. */
  const lately: { at: number; ahead: number; behind: number }[] = [];
  let following: CarEntry | null = null;
  const r = await voiceRace({ ...o, bank, heard: listener });
  RaceWatch.prototype.update = update;

  check(unread.length === 0, 'every line can be read back', some(unread));
  check(wrong.length === 0, 'and what it says is so', `${checked} facts in ${heard.length} new lines${some(wrong)}`);

  // --- In order, and louder ----------------------------------------------------------------------
  const STEPS = [/^lap\.on/, /^lap\.s1/, /^lap\.s2/, /^lap\.last$/, /^lap\.(pole|top|own|first|second|place|same|no|fade|still)/];
  const step = (k: string): number => STEPS.findIndex((x) => x.test(k));
  const odd: string[] = [];
  let whole = 0, best = 0;
  const told: Heard[][] = [];
  const lapOf = new Map<CarEntry | null, Heard[]>();
  for (const x of heard) {
    if (onRadio(x.l) || step(x.key) < 0) continue;
    // Somebody else's result between two sectors of this lap is not part of it, but of a lap of their own.
    // After a lap that was timed the next one has begun already, without anybody going on board.
    const s = step(x.key), about = x.about ?? null, before = lapOf.get(about)?.map((y) => step(y.key)) ?? [];
    if (!before.length || s === 0 && Math.max(...before) > 0 || s === 1 && Math.max(...before) >= 1 || s > 1 && s < 4 && Math.max(...before) >= 4) { const lap: Heard[] = []; lapOf.set(about, lap); told.push(lap); }
    lapOf.get(about)!.push(x);
  }
  for (const lap of told) {
    let at = -1, loud = -1;
    const name0 = holes(lap[0].p, lap[0].l.text)?.who;
    for (const x of lap) {
      const n = holes(x.p, x.l.text)?.who;
      const s = step(x.key);
      if (n && name0 && n !== name0) continue;
      if (s < at) odd.push(`${x.l.at.toFixed(0)} s "${x.l.text}" [${x.key}] comes after step ${at}`);
      at = Math.max(at, s);
      if (/^lap\.(s1\.purple|s2\.(both|purple)|last|pole)/.test(x.key)) {
        const l = LOUD[x.p.style] ?? 0;
        if (l < loud) odd.push(`${x.l.at.toFixed(0)} s "${x.l.text}" is quieter than what came before it`);
        loud = l;
      }
    }
    const steps = new Set(lap.map((x) => step(x.key)));
    if ([1, 2, 4].every((s) => steps.has(s))) whole++;
    if (steps.has(2) && lap.some((x) => /^lap\.pole/.test(x.key))) best++;
  }
  if (r.engine.config.kind === 'qualifying') {
    roars += best;
    check(odd.length === 0, 'a lap is told from the start to the line, and gets louder', `${told.length} laps, ${whole} of them from start to finish, ${best} with a roar at the end${some(odd)}`);
    check(whole >= 1, 'one of them in full', String(whole));
    wholes += whole;
  }

  // --- Once ------------------------------------------------------------------------------------------
  const texts = new Map<string, number>(), ways = new Map<string, number>(), again: string[] = [];
  for (const l of r.lines) {
    if (onRadio(l)) continue;
    if (texts.has(l.text)) again.push(`"${l.text}"`);
    texts.set(l.text, l.at);
    const before = ways.get(l.key);
    if (before !== undefined && l.at - before < 239) again.push(`"${l.text}" is the same line as ${(l.at - before).toFixed(0)} s before`);
    ways.set(l.key, l.at);
  }
  check(again.length === 0, 'nobody repeats themselves', `${r.lines.length} lines${some(again)}`);

  const total = r.engine.time;
  const share = (radio: boolean): number => r.lines.filter((l) => onRadio(l) === radio && l.at > 0).reduce((s, l) => s + (l.cut ?? l.seconds), 0) / total;
  const booth = share(false), radio = share(true);
  const [lo, hi] = r.engine.config.kind === 'race' ? [0.14, 0.5] : [0.15, 0.42];
  check(booth > lo && booth < hi && booth + radio < 0.66, 'and there is room to hear the car', `commentary ${(booth * 100).toFixed(0)}%, radio ${(radio * 100).toFixed(0)}%`);
  const cut = r.lines.filter((l) => l.cut !== undefined && l.cut < 0.6);
  check(cut.length <= 2, 'hardly anything is begun and dropped', `${cut.length}${some(cut.map((l) => `${l.at.toFixed(0)} s "${l.text}"`))}`);
  const text = `${name}\n${transcript(r)}\n`;
  if (process.argv.includes('--read')) console.log(text);
  return { keys: new Set(heard.map((x) => (onRadio(x.l) ? 'radio ' : '') + x.key)), text };
}

function gapIs(said: (what: string, ok: boolean, is: unknown) => void, key: string, h: Record<string, string>, d: number | null, s: Split): void {
  if (d === null) { said('a lap to compare with', false, s.place); return; }
  if (/\.up/.test(key)) said('ahead', d < 0.05, d);
  if (/\.down/.test(key)) said('behind', d > -0.05, d);
  if (/close|level/.test(key)) said('close', Math.abs(d) < 0.21, d);
  if (h.gap) said('the gap', Math.abs(Number(h.gap) - Math.abs(d)) <= (h.gap.includes('.') ? 0.051 : 0.51), d);
  else if (h.n) said('the tenths', Math.abs(Number(h.n) - Math.abs(d) * 10) <= 0.51, d);
}

const plural = (c: CarEntry): string => ({ Soft: 'softs', Medium: 'mediums', Hard: 'hards' } as Record<string, string>)[getCompound(c.compound).name] ?? getCompound(c.compound).name;

const RUNS: Readonly<Record<string, VoiceRaceOptions>> = {
  'Silverstone, the last part of qualifying, the player going out after the others': {
    circuit: 'silverstone', laps: 0, seed: 4, kind: 'qualifying', durationS: 480, player: 0, phase: 3,
    stage: (e) => { if (e.time < 100) { e.playerControls.throttle = 0; e.playerControls.brake = 1; } },
  },
  // Nobody can be sure who will be on pole, so here the others are a little slower than they are.
  'Bahrain, the last part, the player quicker than anybody': {
    circuit: 'bahrain', laps: 0, seed: 5, kind: 'qualifying', durationS: 480, player: 0, phase: 3,
    stage: (e, me) => { if (e.time < 0.1) for (const c of e.cars) if (c !== me) (c as { driver: CarEntry['driver'] }).driver = { ...c.driver, skill: c.driver.skill * 0.93 }; if (e.time < 60) { e.playerControls.throttle = 0; e.playerControls.brake = 1; } },
  },
  'Monza, the first part, the player near the cut': { circuit: 'monza', laps: 0, seed: 3, kind: 'qualifying', durationS: 480, player: 14, phase: 1, advancing: 15 },
  'Spa, a race of nine laps': { circuit: 'spa', laps: 9, seed: 5, player: 6 },
  'Suzuka, a race of twelve laps, the player in front': { circuit: 'suzuka', laps: 12, seed: 9, player: 0 },
};

async function main(): Promise<void> {
  if (process.argv.includes('--missing')) { await missing(); return; }
  const keys = new Set<string>(), texts: string[] = [];
  const only = arg('--only'), seed = arg('--seed');
  for (const [name, o] of Object.entries(RUNS)) {
    if (only && !name.toLowerCase().includes(only.toLowerCase())) continue;
    const r = await listen(name, seed ? { ...o, seed: Number(seed) } : o);
    for (const k of r.keys) keys.add(k);
    texts.push(r.text);
  }
  const save = arg('--save');
  if (save) writeFileSync(save, texts.join('\n\n'));
  if (only) { console.log('\nheard: ' + [...keys].sort().join(' ')); return; }

  console.log('\nCOVERAGE');
  const HEARD: Readonly<Record<string, RegExp>> = {
    'on board': /^lap\.on$/, 'sector one': /^lap\.s1/, 'a gap in tenths': /^gap/, 'sector two': /^lap\.s2/, 'the last corner': /^lap\.last/, 'pole': /^(lap\.pole|q\.pole)/,
    'the cut': /^(cut|q\.drop|lap\.on\.cut)/, 'the last minutes': /^q\.(rush|still)/, 'the track getting quicker': /^q\.faster/,
    'somebody being caught': /^chase/, 'why': /^why/, 'the tyres of two cars': /^tyre\.(age|mix)/, 'with the player': /^on\./, 'a fight': /^fight/, 'the last laps': /^laps\.few/,
    'the engineer on the out lap': /^radio lap\.out/, 'the engineer at a line': /^radio lap\.(one|two)/, 'the engineer after a lap': /^radio lap\.(best|up|near|pole|none|through)/,
    'the engineer about a race': /^radio (tyres|plan|places|lead|push|hold)/,
  };
  const silent = Object.entries(HEARD).filter(([, k]) => ![...keys].some((x) => k.test(x))).map(([w]) => w);
  check(silent.length === 0, 'each kind of story was told', `${keys.size} situations${some(silent, 20)}`);

  check(wholes >= 3 && roars >= 1, 'laps in full, and one that ends in a roar', `${wholes}, ${roars}`);

  // Nobody is given a line that cannot be heard while there is one that can.
  if (recorded) {
    console.log('\nWITH THE RECORDINGS THERE ARE');
    const bank = diskBank();
    for (const o of [RUNS['Monza, the first part, the player near the cut'], { ...RUNS['Spa, a race of nine laps'], laps: 5 }]) {
      const r = await voiceRace({ ...o, bank });
      const mute = r.lines.filter((l) => l.key && !l.clips.every((c) => bank.has(c)));
      const fresh = mute.filter((l) => phraseOf(l) || !onRadio(l));
      check(fresh.length === 0, 'no line without a recording is chosen', `${o.circuit}, ${r.lines.length} lines${some(fresh.map((l) => `${l.key} "${l.text}"`))}`);
    }
  }
}

void main().then(() => {
  if (process.argv.includes('--missing')) return;
  console.log(bad ? `\n${bad} FAILED` : '\nall good');
  process.exit(bad ? 1 : 0);
});
