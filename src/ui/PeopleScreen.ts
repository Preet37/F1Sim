import './peoplescreen.css';
import type { Career } from '../career/Career';
import type { CareerState } from '../career/CareerState';
import { playerHelmet } from '../career/CareerState';
import { characterOf, characters, type CharacterView } from '../career/Characters';
import {
  formOf, headToHead, seasonsOf, tierRacedBy, titlesOf, totalsOf,
} from '../career/DriverRecords';
import {
  averageRatings, buyoutUsd, drivingProfile, marketValueUsd, ratingsFor,
} from '../career/DriverRatings';
import { hex, helmetForDriver, nationOf, type HelmetDesign } from '../career/Identity';
import type { DriverFace } from '../story/people/driver';
import { sortedStandings } from '../career/Season';
import { TIER_CAR, findDriver, findTeam, raceSeats, type WorldDriver } from '../career/World';
import type { TierId } from '../data/roster';
import { money } from './CareerStory';
import { driverPortraitSvg, nationPlateSvg } from './DriverPortrait';
import { driverPicture, personPicture } from './people/Portrait';
import {
  button, card, chips, el, facts, formChart, framed, headToHeadBar, hero, meter, ordinal, plural,
  ratingBars, seasonTable, tierSwitch, tiles, timeline, type Tone,
} from './profileKit';

/**
 * Everybody in a career: a gallery, and a page for each of them.
 *
 * The made-up people come written from `Characters.ts`. A driver's page is only
 * ever what the simulation has done with them. Many of those names belong to real
 * people, so nothing here may guess at a history, an opinion or a character.
 */

const GREY = 0x3a4452;

/** What a picture or a page needs to know about a driver. */
interface DriverLook { helmet: HelmetDesign; face?: DriverFace | null; suit: number; accent: number; team: string; colour: string }

export function driverLook(career: Career, d: WorldDriver): DriverLook {
  const team = d.teamId ? findTeam(career.world, d.teamId) : undefined;
  return {
    helmet: d.id === career.state.playerDriverId ? playerHelmet(career.state) : helmetForDriver(d.id),
    face: d.id === career.state.playerDriverId ? career.state.player.face : null,
    suit: team?.colour ?? GREY,
    accent: team?.accent ?? 0xe8e0d0,
    team: team?.name ?? '',
    colour: teamLight(team),
  };
}

/** Light for the background. A team that races in black is known by its other colour. */
export function teamLight(team: { colour: number; accent: number } | undefined): string {
  if (!team) return hex(GREY);
  const light = (c: number): number => (0.3 * ((c >> 16) & 255) + 0.59 * ((c >> 8) & 255) + 0.11 * (c & 255)) / 255;
  if (light(team.colour) > 0.17) return hex(team.colour);
  return light(team.accent) < 0.8 ? hex(team.accent) : '#4c5b70';
}

export function driverArt(
  career: Career, d: WorldDriver, opts: { crop?: 'figure' | 'face'; pose?: 'arms' | 'raised' | 'desk' } = {},
): HTMLElement {
  const look = driverLook(career, d);
  return framed(driverPicture(look.helmet, { suit: look.suit, accent: look.accent, number: d.raceNumber, face: look.face, ...opts }));
}

/** Just the helmet, for lists: a painted picture for each of thirty rows is a second of waiting. */
export function driverIcon(career: Career, d: WorldDriver): SVGSVGElement {
  return driverPortraitSvg(driverLook(career, d).helmet, { bust: false, uid: 'ic-' + d.id + '-' + icons++ });
}
let icons = 0;

const fullName = (d: { firstName: string; lastName: string }): string => d.firstName + ' ' + d.lastName;

/** How things stand, as a word and a colour. */
export function standingWord(v: number): { word: string; tone: Tone } {
  if (v >= 80) return { word: 'Very close', tone: 'good' };
  if (v >= 62) return { word: 'Good', tone: 'good' };
  if (v >= 42) return { word: 'Fine', tone: 'mid' };
  if (v >= 25) return { word: 'Strained', tone: 'bad' };
  return { word: 'Bad', tone: 'bad' };
}

/** Where a driver is in their championship, in a sentence. Nothing but the table. */
export function driverLine(state: CareerState, d: WorldDriver): string {
  const tier = tierRacedBy(state, d.id);
  const series = TIER_CAR[d.tier].shortName;
  if (d.retired) return 'No longer racing in this career.';
  if (!tier || d.reserve || !d.teamId) return `Without a race seat in ${series} this season.`;
  const ts = state.season.tiers[tier];
  const table = sortedStandings(ts);
  const at = table.findIndex((e) => e.driverId === d.id);
  const mine = table[at];
  const done = ts.results.length;
  const over = done >= state.world.tiers[tier].calendar.length;
  if (done === 0) {
    const last = seasonsOf(state, d.id).filter((l) => !l.current).pop();
    return last
      ? `Finished ${ordinal(last.position)} in ${TIER_CAR[last.tier].shortName} in ${last.year}. The new season has not started.`
      : `On the ${series} grid. The season has not started.`;
  }
  if (over) return at === 0 ? `${series} champion.` : `Finished the ${series} season ${ordinal(at + 1)}.`;
  const after = ` after ${plural(done, 'race')}`;
  if (at === 0) {
    const gap = mine.points - (table[1]?.points ?? 0);
    return gap === 0 ? `Level on points at the top of ${series}${after}.` : `Leads ${series} by ${plural(gap, 'point')}${after}.`;
  }
  const behind = table[0].points - mine.points;
  const leader = table[0].driverId === state.playerDriverId ? 'you' : findDriver(state.world, table[0].driverId)?.lastName ?? 'the leader';
  return `${ordinal(at + 1)} in ${series}${after}, ${plural(behind, 'point')} behind ${leader}.`;
}

/**
 * The people on file. Before the story has introduced anybody there are still a
 * teammate and a rival, because the simulation knows who they are.
 */
function everybody(career: Career): CharacterView[] {
  const s = career.state;
  const out = [...characters(career)];
  const add = (d: WorldDriver | null | undefined, kind: CharacterView['kind'], role: string): void => {
    if (!d || out.some((c) => c.id === d.id)) return;
    out.push({ id: d.id, kind, role, name: fullName(d), teamId: d.teamId, portrait: null, age: d.age,
      line: driverLine(s, d), bio: [], traits: [], relationship: null, mood: '', moments: [] });
  };
  add(career.teammate(), 'team', 'Your teammate');
  add(career.rival()?.driver, 'rival', 'Your rival');
  return out;
}

// ===========================================================================
// The gallery
// ===========================================================================

export interface PeopleOptions {
  career: Career;
  /** Which championship the list of drivers is showing. */
  tier: TierId;
  onTier: (tier: TierId) => void;
  onPerson: (id: string) => void;
}

const SECTIONS: [CharacterView['kind'], string][] = [
  ['circle', 'Your circle'], ['team', 'Your team'], ['rival', 'Your rivals'], ['paddock', 'Around the paddock'],
];

export function buildPeople(body: HTMLElement, opts: PeopleOptions): void {
  const { career } = opts;
  const s = career.state;
  const page = el('div', 'pf people-page', body);

  const me = findDriver(s.world, s.playerDriverId);
  if (me) {
    const look = driverLook(career, me);
    const you = button('pp-you', page, () => opts.onPerson(me.id));
    you.style.setProperty('--team', look.colour);
    el('span', 'pp-you-pic', you).appendChild(driverArt(career, me));
    const text = el('span', 'pp-you-text', you);
    el('span', 'pp-role', text, 'You');
    el('span', 'pp-you-name', text, fullName(s.player));
    el('span', 'pp-line', text, driverLine(s, me));
    el('span', 'pp-more', you, 'Your profile');
  }

  const people = everybody(career).filter((c) => c.id !== s.playerDriverId);
  // Small groups share a row, so two rivals do not leave the rest of a line empty.
  const groups = el('div', 'pp-groups', page);
  for (const [kind, title] of SECTIONS) {
    const here = people.filter((c) => c.kind === kind);
    if (here.length === 0) continue;
    const sec = el('section', 'pp-section', groups);
    sec.style.setProperty('--n', String(here.length));
    el('h2', 'pp-title', sec, title);
    const grid = el('div', 'pp-grid', sec);
    // One over a full row would sit on a row of its own.
    if (here.length === 7) grid.style.setProperty('--card-min', '180px');
    for (const c of here) personCard(grid, career, c, () => opts.onPerson(c.id));
  }

  // --- Every driver --------------------------------------------------------
  const sec = el('section', 'pp-section', page);
  const head = el('div', 'pp-head', sec);
  el('h2', 'pp-title', head, 'Every driver');
  tierSwitch(head, opts.tier, opts.onTier);
  const grid = el('div', 'pp-drivers', sec);
  const table = sortedStandings(s.season.tiers[opts.tier]).map((e) => e.driverId);
  const drivers = s.world.tiers[opts.tier].drivers.filter((d) => !d.retired);
  const rank = (d: WorldDriver): number => {
    const i = table.indexOf(d.id);
    return i < 0 || d.reserve ? 999 : i;
  };
  // Nobody has a place in the table before the first race, so they stand with their team-mates.
  const teams = s.world.tiers[opts.tier].teams.map((t) => t.id);
  const order = (d: WorldDriver): number => (career.round > 0 || rank(d) === 999 ? rank(d) : teams.indexOf(d.teamId));
  for (const d of drivers.slice().sort((a, b) => order(a) - order(b))) driverChip(grid, career, d, rank(d), opts);
}

function personCard(parent: HTMLElement, career: Career, c: CharacterView, go: () => void): void {
  const d = c.portrait === null ? findDriver(career.world, c.id) : undefined;
  const team = c.teamId ? findTeam(career.world, c.teamId) : undefined;
  const b = button('pp-card', parent, go);
  b.style.setProperty('--team', teamLight(team));
  const pic = el('span', 'pp-pic', b);
  pic.appendChild(d ? driverArt(career, d) : facePicture(c, team));
  const text = el('span', 'pp-text', b);
  el('span', 'pp-name', text, c.name);
  el('span', 'pp-role', text, c.role);
  if (c.relationship !== null) {
    const w = standingWord(c.relationship);
    const row = el('span', 'pp-bond ' + w.tone, text);
    const bar = el('span', 'pp-bond-bar', row);
    el('i', '', bar).style.width = Math.max(4, c.relationship) + '%';
    el('span', 'pp-bond-word', row, w.word);
  }
  el('span', 'pp-line', text, c.mood || c.line);
}

function driverChip(parent: HTMLElement, career: Career, d: WorldDriver, at: number, opts: PeopleOptions): void {
  const look = driverLook(career, d);
  const mine = d.id === career.state.playerDriverId;
  const b = button('pp-driver' + (mine ? ' me' : ''), parent, () => opts.onPerson(d.id));
  b.style.setProperty('--team', look.colour);
  el('span', 'pp-driver-pic', b).appendChild(driverIcon(career, d));
  const text = el('span', 'pp-driver-text', b);
  el('span', 'pp-driver-name', text, mine ? fullName(d) + ' (you)' : fullName(d));
  el('span', 'pp-driver-team', text, d.reserve || !look.team ? 'Reserve' : look.team);
  if (at < 900) el('span', 'pp-driver-at', b, ordinal(at + 1));
}

// ===========================================================================
// One person
// ===========================================================================

export interface PersonOptions {
  career: Career;
  id: string;
  onPerson: (id: string) => void;
  /** After something that changes the save. */
  onChange: () => void;
}

/** The name and the line under it, for the page heading. Null when there is nobody by that id. */
export function personTitle(career: Career, id: string): { title: string; sub: string } | null {
  const c = everybody(career).find((x) => x.id === id);
  const d = findDriver(career.world, id);
  if (d) {
    const look = driverLook(career, d);
    const where = d.retired ? (look.team ? 'Last raced for ' + look.team : 'Retired')
      : d.reserve || !look.team ? 'Reserve driver, ' + TIER_CAR[d.tier].shortName : look.team + ', ' + TIER_CAR[d.tier].shortName;
    return { title: fullName(d), sub: c ? c.role + ' · ' + where : where };
  }
  return c ? { title: c.name, sub: c.role } : null;
}

export function buildPerson(body: HTMLElement, opts: PersonOptions): void {
  const view = everybody(opts.career).find((x) => x.id === opts.id) ?? null;
  const d = findDriver(opts.career.world, opts.id);
  const page = el('div', 'pf', body);
  if (d) driverPage(page, opts, d, view);
  else if (view) characterPage(page, opts, view);
  else el('p', 'pf-empty', page, 'Nobody here by that name any more.');
}

function relationshipMeter(parent: HTMLElement, c: CharacterView, label: string): void {
  if (c.relationship === null) {
    if (c.mood) el('p', 'pf-text', parent, c.mood);
    return;
  }
  meter(parent, { label, value: c.relationship, text: c.mood, ...standingWord(c.relationship) });
}

function momentsCard(parent: HTMLElement, c: CharacterView, name: string): void {
  const box = card(parent, 'You and ' + name);
  if (c.moments.length === 0) {
    el('p', 'pf-empty', box, 'Nothing has happened between you yet. What you say to each other will be kept here.');
    return;
  }
  timeline(box, c.moments.map((m) => ({
    when: m.round > 0 ? `${m.year}, race ${m.round}` : String(m.year), text: m.text,
  })));
}

/** Their portrait. Somebody who races and has none is shown the way racers are, in a helmet. */
function facePicture(
  c: { id: string; portrait: string | null }, team: { colour: number; accent: number } | undefined, alt?: string, crop?: 'face',
): HTMLElement {
  if (c.portrait) return framed(personPicture(c.portrait, { suit: team?.colour, accent: team?.accent, alt, crop }));
  const helmet = helmetForDriver(c.id);
  return framed(driverPicture(helmet, { suit: team?.colour ?? helmet.base, accent: team?.accent ?? helmet.stripe, alt, crop }));
}

function characterPage(page: HTMLElement, opts: PersonOptions, c: CharacterView): void {
  const { career } = opts;
  const team = c.teamId ? findTeam(career.world, c.teamId) : undefined;
  const text = hero(page, {
    picture: facePicture(c, team, c.name),
    colour: teamLight(team), tall: true,
  });
  el('p', 'pf-hero-line', text, c.line);
  const id = el('div', 'pf-id', text);
  if (team) teamTag(id, team.name);
  if (c.age) el('span', 'pf-id-item', id, `${c.age} years old`);
  if (c.from) el('span', 'pf-id-item', id, 'From ' + c.from);
  if (c.traits.length > 0) chips(text, c.traits);
  relationshipMeter(text, c, 'How you get on');

  const cols = el('div', 'pf-cols wide-left', page);
  const first = c.name.split(' ')[0];
  const left = el('div', 'pf-stack', cols);
  // What moves comes first. Who they were before all this can wait.
  innerLife(left, c);
  if (c.bio.length > 0) {
    const about = card(left, 'About ' + first);
    for (const p of c.bio) el('p', 'pf-text', about, p);
    if (c.untold) {
      el('p', 'pp-untold', about, c.untold === 1 ? `There is one more thing about ${first}, for somebody who knows them better.`
        : `There are ${c.untold} more things about ${first}, for somebody who knows them better.`);
    }
  }
  tiesCard(left, opts, c, first);
  const right = el('div', 'pf-stack', cols);
  if (c.told) {
    const told = card(right, 'What you said this year');
    el('p', 'pf-text', told, c.told.text);
  }
  if (c.changed) {
    const box = card(right, 'Different because of you');
    const list = el('ul', 'pp-changed', box);
    for (const line of c.changed) el('li', '', list, line);
  }
  momentsCard(c.bio.length > 0 ? right : left, c, first);
  if (team) teamCard(right, opts, team.id);
}

const WANT_MARK: Record<'open' | 'done' | 'lost', string> = { open: 'Not yet', done: 'It happened', lost: 'Not any more' };

/** What somebody wants, and what they are afraid of. Both of them move with the story. */
function innerLife(parent: HTMLElement, c: CharacterView): void {
  if (!c.want && c.fear === undefined) return;
  const box = el('div', 'pp-inner', parent);
  if (c.want) {
    const want = card(box, 'Wants', '', 'pp-want');
    el('span', 'pp-mark ' + c.want.state, want, WANT_MARK[c.want.state]);
    el('p', 'pf-text', want, c.want.text);
  }
  if (c.fear !== undefined) {
    const fear = card(box, 'Is afraid of', '', 'pp-fear');
    el('p', c.fear === null ? 'pf-empty' : 'pf-text', fear, c.fear ?? 'You have not been told. This is something people say late, to somebody they trust.');
  }
}

/** The other people in the story, as this one sees them. Each of them opens. */
function tiesCard(parent: HTMLElement, opts: PersonOptions, c: CharacterView, first: string): void {
  if (!c.ties) return;
  const box = card(parent, first + ' and the others');
  const list = el('div', 'pp-ties', box);
  for (const t of c.ties) {
    const b = button('pp-tie', list, () => opts.onPerson(t.id));
    const pic = el('span', 'pp-tie-pic', b);
    const teamId = characterOf(opts.career, t.id)?.teamId;
    pic.appendChild(facePicture(t, teamId ? findTeam(opts.career.world, teamId) : undefined, undefined, 'face'));
    const text = el('span', 'pp-tie-text', b);
    el('span', 'pp-tie-name', text, t.name);
    el('span', 'pp-tie-line', text, t.text);
  }
}

function teamTag(parent: HTMLElement, name: string): void {
  const t = el('span', 'pf-id-item', parent);
  el('i', 'pf-swatch', t);
  el('b', '', t, name);
}

/** The team somebody works for: where it stands and who drives for it. */
function teamCard(parent: HTMLElement, opts: PersonOptions, teamId: string): void {
  const { career } = opts;
  const team = findTeam(career.world, teamId);
  if (!team) return;
  const points = new Map<string, number>();
  for (const e of career.state.season.tiers[team.tier].standings) points.set(e.teamId, (points.get(e.teamId) ?? 0) + e.points);
  const order = [...points.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
  const at = order.indexOf(teamId);
  const raced = career.state.season.tiers[team.tier].results.length > 0;
  const box = card(parent, team.name, TIER_CAR[team.tier].shortName + (raced && at >= 0
    ? `, ${ordinal(at + 1)} of the teams with ${plural(points.get(teamId) ?? 0, 'point')}` : ''));
  const list = el('div', 'pp-mini', box);
  for (const d of career.world.tiers[team.tier].drivers.filter((x) => x.teamId === teamId && !x.reserve && !x.retired)) {
    miniDriver(list, career, d, () => opts.onPerson(d.id));
  }
}

function miniDriver(parent: HTMLElement, career: Career, d: WorldDriver, go: () => void): void {
  const look = driverLook(career, d);
  const b = button('pp-driver', parent, go);
  b.style.setProperty('--team', look.colour);
  el('span', 'pp-driver-pic', b).appendChild(driverIcon(career, d));
  const text = el('span', 'pp-driver-text', b);
  el('span', 'pp-driver-name', text, fullName(d) + (d.id === career.state.playerDriverId ? ' (you)' : ''));
  el('span', 'pp-driver-team', text, 'Number ' + d.raceNumber);
}

// ===========================================================================
// One driver
// ===========================================================================

function driverPage(page: HTMLElement, opts: PersonOptions, d: WorldDriver, view: CharacterView | null): void {
  const { career } = opts;
  const s = career.state;
  const look = driverLook(career, d);
  const tier = tierRacedBy(s, d.id);
  const ts = tier ? s.season.tiers[tier] : null;
  const now = ts?.standings.find((e) => e.driverId === d.id);

  const text = hero(page, { picture: driverArt(career, d, { pose: 'arms' }), colour: look.colour, number: d.raceNumber });
  el('p', 'pf-hero-line', text, driverLine(s, d));
  const id = el('div', 'pf-id', text);
  const nat = el('span', 'pf-id-item', id);
  nat.appendChild(nationPlateSvg(d.nationality));
  el('b', '', nat, nationOf(d.nationality).name);
  if (look.team && !d.reserve && !d.retired) teamTag(id, look.team);
  el('span', 'pf-id-item', id, d.retired ? `Stopped at ${d.age}` : `${d.age} years old`);
  el('span', 'pf-id-item', id, `Number ${d.raceNumber}`);
  if (now && !d.reserve) {
    tiles(text, [
      { value: String(now.points), label: 'Points' },
      { value: String(now.wins), label: now.wins === 1 ? 'Win' : 'Wins', best: now.wins > 0 },
      { value: String(now.podiums), label: 'Podiums' },
      { value: String(now.poles), label: 'Poles' },
      { value: now.bestFinish < 99 ? ordinal(now.bestFinish) : '–', label: 'Best finish' },
    ]);
  }

  // --- This season, and the two of you --------------------------------------
  const form = formOf(s, d.id);
  const versus = headToHead(s, d.id);
  // Somebody who has stopped, and never raced the player, has nothing to put here.
  if (!d.retired || form.length > 0 || versus.you + versus.them > 0) {
    const top = el('div', form.length > 0 || !d.retired ? 'pf-cols wide-left' : 'pf-stack', page);
    if (form.length > 0 || !d.retired) {
      const season = card(top, 'This season', form.length > 0 ? 'Where they finished, race by race. First place is at the top.' : '');
      formChart(season, form, tier ? s.world.tiers[tier].calendar.length : 0, fullName(d));
    }
    betweenYou(top, opts, d, view);
  }

  // --- How they drive --------------------------------------------------------
  const mid = el('div', 'pf-cols', page);
  const seats = raceSeats(s.world, d.tier);
  const field = seats.length > 0 ? seats : s.world.tiers[d.tier].drivers;
  const p = drivingProfile(d, field);
  const grid = `Against the rest of the ${TIER_CAR[d.tier].shortName} grid.`;
  const how = card(mid, p.style, p.strengths.length + p.weaknesses.length > 0 ? grid : p.text);
  const points = el('div', 'pf-points', how);
  for (const x of p.strengths) point(points, true, x.label, x.text);
  for (const x of p.weaknesses) point(points, false, x.label, x.text);

  const mine = ratingsFor(d);
  const numbers = card(mid, `Rated ${mine.rtg} out of 100`);
  ratingBars(numbers, mine, {
    against: averageRatings(field.map((x) => ratingsFor(x))),
    againstName: TIER_CAR[d.tier].shortName + ' average',
    order: ['pac', 'rac', 'foc', 'awa', 'exp'],
  });

  // --- Record and contract ----------------------------------------------------
  const low = el('div', d.retired ? 'pf-stack' : 'pf-cols wide-left', page);
  const lines = seasonsOf(s, d.id);
  const totals = totalsOf(s, d.id);
  const titles = titlesOf(s, d.id);
  const record = card(low, 'Record', titles.length > 0
    ? 'Champion: ' + titles.map((t) => `${TIER_CAR[t.tier].shortName} ${t.year}`).join(', ') + '.'
    : lines.length > 1 ? `${plural(totals.wins, 'win')} and ${plural(totals.podiums, 'podium')} since your career began.`
      : 'Kept from the first season of your career.');
  if (lines.length > 0) seasonTable(record, lines, (t) => career.teamNameOf(t));
  else el('p', 'pf-empty', record, 'No seasons on file.');

  if (d.retired) return;
  const deal = card(low, 'Contract');
  const seated = !d.reserve && d.teamId !== '';
  facts(deal, [
    ['Team', seated ? look.team : 'None'],
    ...(seated ? [['Contract runs to the end of', String(s.season.year + Math.max(1, d.contractYears) - 1)] as [string, string]] : []),
    // Below Formula 1 the figure is what it would cost to hire them away, and nobody is paid it.
    ...(d.tier === 'F1' ? [['Pay for a year', money(d.salaryUsd)] as [string, string]] : []),
    ['What they are worth', money(marketValueUsd(d, mine))],
    ...(seated ? [['Price to buy them out', money(buyoutUsd(d))] as [string, string]] : []),
  ]);
}

function point(parent: HTMLElement, good: boolean, name: string, text: string): void {
  const row = el('div', 'pf-point' + (good ? '' : ' weak'), parent);
  el('span', 'pf-point-mark', row, good ? '+' : '−').setAttribute('aria-label', good ? 'Strength' : 'Weakness');
  el('div', 'pf-point-name', row, name);
  el('div', 'pf-point-text', row, text);
}

const HEAT: [number, string][] = [[75, 'It is personal now'], [50, 'Rivals'], [25, 'Watching each other'], [0, 'Not much in it yet']];

function betweenYou(parent: HTMLElement, opts: PersonOptions, d: WorldDriver, view: CharacterView | null): void {
  const { career } = opts;
  const s = career.state;
  const box = card(parent, 'You and ' + d.lastName);
  headToHeadBar(box, headToHead(s, d.id), d.lastName);

  const rivalry = s.narrative.rivalries.find((r) => r.driverId === d.id);
  if (rivalry && rivalry.heat >= 10) {
    meter(box, {
      label: 'Rivalry', value: rivalry.heat, word: HEAT.find(([at]) => rivalry.heat >= at)?.[1] ?? '',
      text: 'It grows when you finish close together and cools when you do not.',
      tone: rivalry.heat >= 75 ? 'bad' : rivalry.heat >= 50 ? 'mid' : 'plain',
    });
  } else if (view && view.relationship !== null) relationshipMeter(box, view, 'How you get on');

  if (view && view.moments.length > 0) {
    timeline(box, view.moments.slice(0, 4).map((m) => ({ when: `${m.year}, race ${m.round}`, text: m.text })));
  }
  const racing = d.tier === s.tier && !d.reserve && !d.retired;
  if (!racing) return;
  if (rivalry?.declared) {
    el('p', 'pf-small', box, 'You have named them as your rival.');
  } else {
    const b = button('btn ghost pp-declare', box, () => { career.declareRivalry(d.id); opts.onChange(); });
    b.textContent = 'Name them as your rival';
    el('p', 'pf-small', box, 'The press will ask about it, and beating them becomes one of your race targets.');
  }
}

/** The drivers either side of this one, for paging through a grid. */
export function neighbours(career: Career, id: string): { previous: string; next: string } | null {
  const d = findDriver(career.world, id);
  const tier = d && tierRacedBy(career.state, id);
  if (!d || !tier) return null;
  const ids = sortedStandings(career.state.season.tiers[tier]).map((e) => e.driverId);
  const i = ids.indexOf(id);
  return { previous: ids[(i - 1 + ids.length) % ids.length], next: ids[(i + 1) % ids.length] };
}
