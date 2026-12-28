import './myteam.css';
import { barColour, btn, el, nth, usd } from './teamKit';
import type { Career } from '../career/Career';
import { prizeMoneyFor } from '../career/MyTeam';
import { sortedConstructors, sortedStandings, type TierSeason } from '../career/Season';
import { TIER_CAR } from '../career/World';
import { TIER_ORDER, type TierId } from '../data/roster';

/** Both championships, in all three series. */

export interface StandingsOptions {
  career: Career;
  /** Opens a driver. Every driver on the screen can be pressed when this is given. */
  onDriver?: (driverId: string) => void;
}

type Table = 'drivers' | 'teams';

/** Kept while the game is open, so coming back from a driver returns to the same table. */
const place: { table: Table; tier: TierId | null; seed: number } = { table: 'drivers', tier: null, seed: -1 };

/** How many finishes the form column shows. */
const FORM = 5;

export function buildStandings(root: HTMLElement, opts: StandingsOptions): void {
  const { career } = opts;
  if (place.seed !== career.state.seed) {
    place.seed = career.state.seed;
    place.table = 'drivers';
    place.tier = null;
  }
  const host = el('div', 'tm st', root);

  const paint = (): void => {
    const at = [...host.querySelectorAll('button')].indexOf(document.activeElement as HTMLButtonElement);
    host.innerHTML = '';
    const tier = place.tier ?? career.tier;
    const ts = career.season.tiers[tier];

    const bar = el('div', 'st-bar', host);
    const seg = (items: readonly [string, boolean, () => void][]): void => {
      const s = el('div', 'tm-seg', bar);
      for (const [label, on, go] of items) {
        const b = btn(s, label, on ? 'on' : '', () => { go(); paint(); });
        b.setAttribute('aria-pressed', String(on));
      }
    };
    seg([
      ['Drivers', place.table === 'drivers', () => { place.table = 'drivers'; }],
      ['Teams', place.table === 'teams', () => { place.table = 'teams'; }],
    ]);
    seg([...TIER_ORDER].reverse().map((id) =>
      [TIER_CAR[id].shortName, id === tier, () => { place.tier = id; }] as [string, boolean, () => void]));

    if (place.table === 'drivers') paintDrivers(host, career, ts, opts.onDriver);
    else paintTeams(host, career, ts, tier);
    if (at >= 0) host.querySelectorAll('button')[at]?.focus({ preventScroll: true });
  };
  paint();
}

function header(host: HTMLElement, cls: string, labels: readonly [string, string][]): HTMLElement {
  const t = el('div', 'st-table ' + cls, host);
  const h = el('div', 'st-row st-head', t);
  for (const [text, c] of labels) el('span', c, h, text);
  return t;
}

/** Every finish a driver has had this season, oldest first. Null for a retirement. */
function finishes(ts: TierSeason, driverId: string): (number | null)[] {
  const out: (number | null)[] = [];
  for (const r of ts.results) {
    const i = r.order.indexOf(driverId);
    if (i < 0) continue;
    out.push(r.retired.includes(driverId) || r.disqualified?.includes(driverId) ? null : i + 1);
  }
  return out;
}

function form(host: HTMLElement, list: readonly (number | null)[]): void {
  const f = el('span', 'st-form', host);
  for (const p of list.slice(-FORM)) {
    const c = el('i', p === null ? 'out' : p === 1 ? 'win' : p <= 3 ? 'pod' : p <= 10 ? 'pts' : '', f,
      p === null ? 'Out' : String(p));
    c.title = p === null ? 'Did not finish' : 'Finished ' + nth(p);
  }
}

function paintDrivers(
  host: HTMLElement, career: Career, ts: TierSeason, onDriver?: (id: string) => void,
): void {
  const rows = sortedStandings(ts);
  const t = header(host, 'st-drivers', [
    ['', 'st-pos'], ['Driver', 'st-name'], ['Last races', 'st-form'], ['Wins', 'st-n wide'],
    ['Podiums', 'st-n wide'], ['Poles', 'st-n wide'], ['Best', 'st-n wide'], ['Gap', 'st-n gap'], ['Points', 'st-pts'],
  ]);
  const top = rows[0]?.points ?? 0;
  rows.forEach((e, i) => {
    const me = e.driverId === career.state.playerDriverId;
    const team = career.world.tiers[ts.tier].teams.find((x) => x.id === e.teamId);
    const name = career.displayName(e.driverId);
    const r = btn(t, '', 'st-row' + (me ? ' me' : ''), () => onDriver?.(e.driverId),
      nth(i + 1) + ', ' + name + ', ' + e.points + ' points');
    r.disabled = !onDriver;
    r.style.setProperty('--team', barColour(team?.colour ?? 0x7d8794));
    // Nobody is first before anybody has raced.
    el('span', 'st-pos', r, ts.round === 0 ? '' : String(i + 1));
    const n = el('span', 'st-name', r);
    el('b', '', n, name + (me ? ' (you)' : ''));
    el('span', '', n, team?.shortName ?? 'No seat');
    form(r, finishes(ts, e.driverId));
    for (const v of [e.wins, e.podiums, e.poles]) el('span', 'st-n wide', r, v > 0 ? String(v) : '');
    el('span', 'st-n wide', r, e.bestFinish < 99 ? nth(e.bestFinish) : '');
    el('span', 'st-n gap', r, i === 0 || ts.round === 0 ? '' : e.points === top ? 'Level' : '−' + (top - e.points));
    el('span', 'st-pts', r, String(e.points));
  });
}

function paintTeams(host: HTMLElement, career: Career, ts: TierSeason, tier: TierId): void {
  const rows = sortedConstructors(ts);
  // Prize money is why an owner reads this table. A hired driver never sees it.
  const paid = career.myTeam !== null && tier === 'F1';
  const t = header(host, 'st-teams' + (paid ? ' paid' : ''), [
    ['', 'st-pos'], ['Team', 'st-name'], ['Wins', 'st-n wide'], ['Podiums', 'st-n wide'], ['Best', 'st-n wide'],
    ...(paid ? [['Prize money', 'st-n'] as [string, string]] : []), ['Gap', 'st-n gap'], ['Points', 'st-pts'],
  ]);
  const top = rows[0]?.points ?? 0;
  rows.forEach((e, i) => {
    const team = career.world.tiers[tier].teams.find((x) => x.id === e.teamId);
    const me = e.teamId === career.state.teamId;
    const r = el('div', 'st-row' + (me ? ' me' : ''), t);
    r.style.setProperty('--team', barColour(team?.colour ?? 0x7d8794));
    // Nobody is first before anybody has raced.
    el('span', 'st-pos', r, ts.round === 0 ? '' : String(i + 1));
    const n = el('span', 'st-name', r);
    el('b', '', n, (team?.shortName ?? e.teamId) + (me ? ' (you)' : ''));
    el('span', '', n, ts.standings.filter((d) => d.teamId === e.teamId)
      .map((d) => career.displayName(d.driverId).split(' ').slice(1).join(' ')).join(' and '));
    for (const v of [e.wins, e.podiums]) el('span', 'st-n wide', r, v > 0 ? String(v) : '');
    el('span', 'st-n wide', r, e.bestFinish < 99 ? nth(e.bestFinish) : '');
    if (paid) el('span', 'st-n', r, usd(prizeMoneyFor(i + 1, career.rules)));
    el('span', 'st-n gap', r, i === 0 || ts.round === 0 ? '' : e.points === top ? 'Level' : '−' + (top - e.points));
    el('span', 'st-pts', r, String(e.points));
  });
  if (paid) {
    el('p', 'tm-text st-foot', host, 'Prize money is paid after the last race, for where the team finishes.');
  }
}
