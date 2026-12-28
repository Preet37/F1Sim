import './driver.css';
import type { Career } from '../career/Career';
import { tierRacedBy } from '../career/DriverRecords';
import { drivingProfile, ratingsFor, type MarketEntry, type MarketSort } from '../career/DriverRatings';
import { SCOUT_USD, moodWord } from '../career/Contracts';
import { nationOf } from '../career/Identity';
import { TIER_CAR, findDriver, raceSeats, type WorldDriver } from '../career/World';
import { offerPanel } from './OfferPanel';
import { money } from './CareerStory';
import { nationPlateSvg } from './DriverPortrait';
import { driverArt, driverIcon, driverLook } from './PeopleScreen';
import { button, el, facts, ordinal, tabs } from './profileKit';
import { sortedStandings } from '../career/Season';

/**
 * The driver market: every driver in the championship and what they would cost.
 *
 * One market for both kinds of career. A driver opens it to see where they
 * stand; an owner opens the same one and can make somebody an offer. What it costs
 * is on the page before the button is pressed, because a yes is paid at once.
 */

export type MarketPool = 'racing' | 'free';

export interface MarketOptions {
  career: Career;
  sort: MarketSort;
  /** Driver id of the selected row. */
  selected: string | null;
  /** An owner can also look at people nobody has under contract to race. */
  pool: MarketPool;
  onPool: (pool: MarketPool) => void;
  onSort: (sort: MarketSort) => void;
  onSelect: (driverId: string) => void;
  /** Opens the comparison with this driver. */
  onCompare: (driverId: string) => void;
  /** Opens their page. */
  onPerson: (driverId: string) => void;
  /** Called after a signing, so the caller can persist and repaint. */
  onChange: () => void;
}

const COLUMNS: [MarketSort, string, string][] = [
  ['name', 'Driver', ''],
  ['team', 'Team', 'team'],
  ['rating', 'Rating', 'num'],
  ['value', 'Value', 'num'],
  ['acclaim', 'Fame', 'num fame'],
];

export function buildDriverMarket(parent: HTMLElement, opts: MarketOptions): void {
  const { career } = opts;
  const free = career.myTeam !== null && opts.pool === 'free';
  const rows = free
    ? career.freeDrivers(opts.sort, (d) => without(career, d))
    : career.market(opts.sort);
  const me = rows.find((r) => r.isPlayer) ?? null;
  const selected = rows.find((r) => r.driver.id === opts.selected) ?? rows.find((r) => !r.isPlayer) ?? me;

  const page = el('div', 'pf', parent);
  if (career.myTeam) {
    const bar = el('div', 'dm-bar', page);
    tabs(bar, [['racing', 'Racing now'], ['free', 'Free to sign']] as const, opts.pool, opts.onPool);
    secondSeat(bar, opts);
  }

  const stage = el('div', 'dm-stage', page);
  const list = el('div', 'dm-list', stage);
  const head = el('div', 'dm-head', list);
  for (const [key, label, cls] of COLUMNS) {
    const b = button('dm-col ' + cls + (opts.sort === key ? ' on' : ''), head, () => opts.onSort(key));
    b.textContent = label;
    b.setAttribute('aria-pressed', String(opts.sort === key));
    b.title = 'Sort by ' + label.toLowerCase();
  }
  // The player first: "where am I in this" is what the list is opened for.
  if (me) marketRow(list, me, me === selected, opts);
  for (const row of rows) if (!row.isPlayer) marketRow(list, row, row === selected, opts);

  if (selected) driverCard(el('div', 'dm-side', stage), selected, opts);
}

/** Whose offer is open. The rest of the time the card says who somebody is. */
let offering: string | null = null;

/** A number for somebody the paddock knows, and a range for somebody nobody has watched. */
const ratingText = (row: MarketEntry): string => row.guess ? row.guess[0] + '\u2013' + row.guess[1] : String(row.ratings.rtg);

/** What somebody without a race seat is doing instead. */
function without(career: Career, d: WorldDriver): string {
  return findDriver(career.world, d.id) ? 'Reserve, ' + TIER_CAR[d.tier].shortName : career.unscouted(d) ? 'New, never watched' : 'Free agent';
}

function marketRow(parent: HTMLElement, row: MarketEntry, on: boolean, opts: MarketOptions): void {
  const d = row.driver;
  const look = driverLook(opts.career, d);
  const where = d.reserve && !/^(Reserve|Free)/.test(row.teamName) ? 'Reserve' : row.teamName;
  const b = button('dm-row' + (on ? ' on' : '') + (row.isPlayer ? ' me' : ''), parent, () => opts.onSelect(d.id));
  b.style.setProperty('--team', look.colour);
  b.setAttribute('aria-pressed', String(on));
  const who = el('span', 'dm-who', b);
  el('span', 'dm-face', who).appendChild(driverIcon(opts.career, d));
  const name = el('span', 'dm-name', who);
  el('b', '', name, d.firstName + ' ' + d.lastName + (row.isPlayer ? ' (you)' : ''));
  el('span', 'dm-under', name, where);
  el('span', 'dm-team', b, where);
  el('span', 'dm-num', b, ratingText(row));
  el('span', 'dm-num', b, money(row.marketValueUsd));
  el('span', 'dm-num fame', b, String(row.acclaim));
}

function driverCard(parent: HTMLElement, row: MarketEntry, opts: MarketOptions): void {
  const { career } = opts;
  const d = row.driver;
  const look = driverLook(career, d);
  const talks = !!career.myTeam && !row.isPlayer, open = talks && (offering === d.id || !!career.talkWith(d));
  const c = el('section', 'dm-card' + (talks ? ' short' : ''), parent);
  c.style.setProperty('--team', look.colour);
  const top = el('div', 'dm-top', c);
  el('div', 'dm-art', top).appendChild(driverArt(career, d, { pose: 'arms' }));
  const who = el('div', 'dm-who-text', top);
  el('h2', 'dm-title', who, d.firstName + ' ' + d.lastName);
  const id = el('div', 'pf-id', who);
  const nat = el('span', 'pf-id-item', id);
  nat.appendChild(nationPlateSvg(d.nationality));
  nat.append(nationOf(d.nationality).name);
  el('span', 'pf-id-item', id, `${d.age} years old`);

  const inside = el('div', 'dm-inside', c);
  if (open) {
    const offer = el('div', '', inside);
    offerPanel(offer, career, d, () => { offering = null; opts.onChange(); });
    const back = button('btn ghost', el('div', 'pf-row dm-actions', inside), () => {
      offering = null;
      inside.replaceChildren();
      aboutDriver(inside, row, opts);
      inside.querySelector('button')?.focus({ preventScroll: true });
    });
    back.textContent = 'About this driver';
    return;
  }
  aboutDriver(inside, row, opts);
}

function aboutDriver(inside: HTMLElement, row: MarketEntry, opts: MarketOptions): void {
  const { career } = opts, d = row.driver, s = career.state;
  const seats = raceSeats(career.world, d.tier);
  const p = row.guess ? null : drivingProfile(d, seats.length > 0 ? seats : [d]);
  el('p', 'dm-style', inside, p ? p.style + '. ' + p.text : 'New to racing at this level. Nobody here knows how good they are.');

  const tier = tierRacedBy(s, d.id);
  const at = tier && !d.reserve ? sortedStandings(s.season.tiers[tier]).findIndex((e) => e.driverId === d.id) + 1 : 0;
  const seated = !d.reserve && d.teamId !== '';
  facts(inside, [
    ['Rating', row.guess ? 'Between ' + row.guess[0] + ' and ' + row.guess[1] : String(row.ratings.rtg)],
    ...(at > 0 && career.round > 0 ? [['Championship', ordinal(at) + ' in ' + TIER_CAR[d.tier].shortName] as [string, string]] : []),
    ...(seated && !row.isPlayer ? [['Contract to the end of', String(s.season.year + Math.max(1, d.contractYears) - 1)] as [string, string]] : []),
    // Below Formula 1 the figure is what it would cost to hire them away, and
    // nobody in Formula 3 is paid it.
    ...(d.tier === 'F1' ? [['Pay for a year', money(d.salaryUsd)] as [string, string]] : []),
    ['Worth', money(row.marketValueUsd)],
  ]);

  if (career.myTeam && !row.isPlayer) terms(inside, row, opts);
  const actions = el('div', 'pf-row dm-actions', inside);
  // A free agent is nobody in this world until they are signed.
  if (!findDriver(career.world, d.id)) return;
  const profile = button('btn ghost', actions, () => opts.onPerson(d.id));
  profile.textContent = 'Open profile';
  if (!row.isPlayer) {
    const cmp = button('btn ghost', actions, () => opts.onCompare(d.id));
    cmp.textContent = 'Compare with you';
  }
}

/** The way to an offer for the second car. Somebody new can be watched first. */
function terms(parent: HTMLElement, row: MarketEntry, opts: MarketOptions): void {
  const { career } = opts, d = row.driver;
  if (row.guess) {
    const go = button('btn primary dm-sign', parent, () => {
      const r = career.scout(d);
      if (r.ok) opts.onChange(); else note.textContent = r.reason;
    });
    go.textContent = 'Send a scout for ' + money(SCOUT_USD);
    const note = el('p', 'pf-small', parent, 'The scout tells you the exact rating.');
  }
  const offer = button('btn dm-sign' + (row.guess ? '' : ' primary'), parent, () => { offering = d.id; opts.onSelect(d.id); });
  offer.textContent = career.teammate()?.id === d.id ? 'Talk about a new deal' : 'Make an offer';
}

/** Who drives the second car now, in one line: that is the seat this page is about. */
function secondSeat(bar: HTMLElement, opts: MarketOptions): void {
  const { career } = opts, mate = career.teammate();
  if (!mate) return;
  const box = button('dm-seat', bar, () => {
    // They are in the list of people who race.
    if (opts.pool === 'free') opts.onPool('racing');
    opts.onSelect(mate.id);
  });
  el('span', 'dm-face', box).appendChild(driverIcon(career, mate));
  const text = el('span', 'dm-name', box);
  el('b', '', text, mate.firstName + ' ' + mate.lastName);
  el('span', '', text, `Your second driver, rated ${ratingsFor(mate).rtg}. ${moodWord(career.driverDeal()!.mood)}, contract to the end of ${career.season.year + Math.max(1, mate.contractYears) - 1}.`);
}
