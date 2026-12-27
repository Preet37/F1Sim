import './driver.css';
import type { Career } from '../career/Career';
import { tierRacedBy } from '../career/DriverRecords';
import { drivingProfile, marketRows, ratingsFor, sortMarket, type MarketEntry, type MarketSort } from '../career/DriverRatings';
import { nationOf } from '../career/Identity';
import { engineOffers } from '../career/MyTeam';
import { TIER_CAR, findDriver, raceSeats, type WorldDriver } from '../career/World';
import { ask } from './Dialog';
import { money } from './CareerStory';
import { nationPlateSvg } from './DriverPortrait';
import { driverArt, driverIcon, driverLook } from './PeopleScreen';
import { button, card, el, facts, ordinal, plural, tabs } from './profileKit';
import { sortedStandings } from '../career/Season';

/**
 * The driver market: every driver in the championship and what they would cost.
 *
 * One market for both kinds of career. A driver opens it to see where they
 * stand; an owner opens the same one and can sign somebody from it. The terms
 * are on the page before the button is pressed, because the button spends them.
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
    ? sortMarket(marketRows(career.driverMarket(), career.state.seed, (d) => without(career, d)), opts.sort)
    : career.market(opts.sort);
  const me = rows.find((r) => r.isPlayer) ?? null;
  const selected = rows.find((r) => r.driver.id === opts.selected) ?? rows.find((r) => !r.isPlayer) ?? me;

  const page = el('div', 'pf', parent);
  if (career.myTeam) {
    deals(page, opts);
    tabs(page, [['racing', 'Racing now'], ['free', 'Free to sign']] as const, opts.pool, opts.onPool);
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

/** What somebody without a race seat is doing instead. */
function without(career: Career, d: WorldDriver): string {
  return findDriver(career.world, d.id) ? 'Reserve, ' + TIER_CAR[d.tier].shortName : 'Free agent';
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
  el('span', 'dm-num', b, String(row.ratings.rtg));
  el('span', 'dm-num', b, money(row.marketValueUsd));
  el('span', 'dm-num fame', b, String(row.acclaim));
}

function driverCard(parent: HTMLElement, row: MarketEntry, opts: MarketOptions): void {
  const { career } = opts;
  const d = row.driver;
  const s = career.state;
  const look = driverLook(career, d);
  const c = el('section', 'dm-card', parent);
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
  const seats = raceSeats(career.world, d.tier);
  const p = drivingProfile(d, seats.length > 0 ? seats : [d]);
  el('p', 'dm-style', inside, p.style + '. ' + p.text);

  const tier = tierRacedBy(s, d.id);
  const at = tier && !d.reserve ? sortedStandings(s.season.tiers[tier]).findIndex((e) => e.driverId === d.id) + 1 : 0;
  const seated = !d.reserve && d.teamId !== '';
  facts(inside, [
    ['Rating', String(row.ratings.rtg)],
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
  const open = button('btn ghost', actions, () => opts.onPerson(d.id));
  open.textContent = 'Open profile';
  if (!row.isPlayer) {
    const cmp = button('btn ghost', actions, () => opts.onCompare(d.id));
    cmp.textContent = 'Compare with you';
  }
}

/** What signing somebody costs, and the button that does it. */
function terms(parent: HTMLElement, row: MarketEntry, opts: MarketOptions): void {
  const { career } = opts;
  const d = row.driver;
  const mate = career.teammate();
  const box = el('div', 'dm-terms', parent);
  if (mate?.id === d.id) {
    el('p', 'pf-text', box, 'Already in your second car.');
    return;
  }
  const t = career.signingTerms(d);
  el('h3', 'dm-terms-title', box, 'To sign them now');
  facts(box, [
    ['Price to buy them out', t.buyoutUsd > 0 ? money(t.buyoutUsd) : 'Nothing, they have no seat'],
    ['Pay for the rest of the season', money(t.salaryUsd)],
    ['You pay today', money(t.totalUsd)],
    ['In the bank', money(career.myTeam?.cashUsd ?? 0)],
  ]);
  const go = button('btn primary dm-sign', box, () => {
    const out = mate ? ` ${mate.firstName} ${mate.lastName} loses the seat and becomes a reserve.` : '';
    void ask(`Sign ${d.firstName} ${d.lastName}?`,
      `You pay ${money(t.totalUsd)} today, for a contract to the end of ${career.season.year + 1}.${out}`, 'Sign them')
      .then((yes) => {
        if (!yes) return;
        const r = career.signTeammate(d);
        if (r.ok) opts.onChange();
        else note.textContent = r.reason;
      });
  });
  go.textContent = `Sign for ${money(t.totalUsd)}`;
  go.disabled = !t.ok;
  const note = el('p', 'pf-small', box, t.ok ? 'Paid from your cash. Drivers do not count towards the cost cap.' : t.reason);
}

/** The two deals an owner has to keep alive: the second driver and the engine. */
function deals(page: HTMLElement, opts: MarketOptions): void {
  const { career } = opts;
  const t = career.myTeam!;
  const s = career.state;
  const row = el('div', 'dm-deals', page);

  const mate = career.teammate();
  if (mate) {
    const due = mate.contractYears <= 1;
    const box = card(row, 'Your second driver');
    const who = el('div', 'dm-deal-who', box);
    who.style.setProperty('--team', driverLook(career, mate).colour);
    el('span', 'dm-deal-pic', who).appendChild(driverArt(career, mate, { crop: 'face' }));
    const text = el('div', '', who);
    el('div', 'dm-deal-name', text, mate.firstName + ' ' + mate.lastName);
    el('div', 'pf-small', text, `Rated ${ratingsFor(mate).rtg}`);
    facts(box, [
      ['Contract to the end of', String(s.season.year + Math.max(1, mate.contractYears) - 1)],
      ['Pay for a year', money(mate.salaryUsd)],
      ...(due ? [['New deal', `To the end of ${s.season.year + 2}, for ${money(Math.round(mate.salaryUsd * 1.08))} a year`] as [string, string]] : []),
    ]);
    renew(box, due, `Renew ${mate.lastName}`, 'You can renew in the last season of the contract. Nothing to pay up front.',
      () => career.renewTeammate(), opts);
  }

  const engine = engineOffers(t.teamId, s.season.year, s.narrative.reputation).find((o) => o.unit.id === t.powerUnitId);
  if (engine) {
    const due = t.powerUnitYearsLeft <= 1;
    const box = card(row, 'Your engine');
    el('div', 'dm-deal-name', box, engine.unit.name);
    facts(box, [
      ['Seasons left', t.powerUnitYearsLeft <= 0 ? 'None' : t.powerUnitYearsLeft === 1 ? 'This is the last one' : String(t.powerUnitYearsLeft)],
      ['Price for a season', engine.costUsd > 0 ? money(engine.costUsd) : 'Nothing, you are their own team'],
      ...(due ? [['New deal', `${plural(3, 'season')}, this one included, at the same price`] as [string, string]] : []),
    ]);
    renew(box, due, 'Renew the engine', 'You can renew in the last season of the deal. Nothing to pay up front.',
      () => career.renewPowerUnit(), opts);
  }
}

function renew(
  box: HTMLElement, due: boolean, label: string, note: string, go: () => { ok: boolean; reason: string }, opts: MarketOptions,
): void {
  const b = button('btn ghost dm-renew', box, () => {
    const r = go();
    if (r.ok) opts.onChange();
    else line.textContent = r.reason;
  });
  b.textContent = label;
  b.disabled = !due;
  const line = el('p', 'pf-small', box, due ? 'Nothing to pay up front.' : note);
}
