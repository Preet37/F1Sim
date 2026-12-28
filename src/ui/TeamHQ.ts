import './career.css';
import './myteam.css';
import { newsFeed, type BriefingRoutes } from './Briefing';
import { barColour, btn, card, el, face, hexOf, meter, nth, pips, races, readyFor, secs, usd } from './teamKit';
import { paintFactory } from './TeamFactory';
import { fewer, jobLength, paintUpgrades, raceIn, type UpgradesView } from './TeamUpgrades';
import { paintMoney } from './TeamMoney';
import { TEO, facePicture, sayOnce, type Talker } from './HeadCard';
import { BUILDING_NAME, type FactoryView } from './FactoryView';
import type { FactoryVoices } from '../audio/heads';
import { HEADS, TEO_SAYS, headToday, lineOf, teoIsHere, type HeadNews } from '../career/Heads';
import { carLadder, engineersPick, outlook } from '../career/Advice';
import type { Career } from '../career/Career';
import { TYPICAL_LAP, averageLapWorth, lapGainS, lapWorth } from '../career/CarPace';
import { DEPARTMENT_IDS, DEPARTMENT_NAME, FIRST_BUILDING_USD, engineBreakFeeUsd, openDepartments } from '../career/MyTeam';
import { nameOfJob } from '../career/DevTree';
import { ENGINE_RACES } from '../career/Engines';
import { performanceOf } from '../career/World';
import { playerHelmet } from '../career/CareerState';
import { helmetForDriver } from '../career/Identity';
import { getCircuit } from '../data/tracks/circuits';
import type { BuildingId } from '../render/factory/Buildings';
import { ask } from './Dialog';
import { moodOf, offerPanel } from './OfferPanel';
import { LEAVES_UNDER, moodWord } from '../career/Contracts';

/**
 * TEAM HQ: where an owner runs the team between races.
 *
 * The first page answers four questions without scrolling: how fast is the car,
 * how much money is there, what is being built, and what should I do now. The
 * other pages are where each of those is acted on.
 *
 * The page is built once and repainted in place. Rebuilding it on every press
 * would lose the reader's place and drop the picture of the factory.
 */

type ToUpgrades = (department?: UpgradesView['department']) => void;

export type HqTab = 'overview' | 'upgrades' | 'factory' | 'money' | 'contracts';

const TABS: readonly [HqTab, string][] = [
  ['overview', 'Overview'], ['upgrades', 'Upgrades'], ['factory', 'Factory'],
  ['money', 'Money'], ['contracts', 'Contracts'],
];

/** Kept while the game is open, so coming back from another screen returns to the same page. */
const place: { tab: HqTab; view: UpgradesView; building: BuildingId | null; talk: boolean; careerSeed: number } = {
  tab: 'overview', view: { department: 'aero' }, building: null, talk: false, careerSeed: -1,
};

export interface TeamHQOptions {
  career: Career;
  /** Called after anything that changes the save, so the caller can persist. */
  onChange: () => void;
  routes: BriefingRoutes & { standings?: () => void };
  /** The picture of the factory. The caller lets go of it when the screen closes. */
  factory: FactoryView;
  /** The people who run it. The caller stops them when the screen closes. */
  voices: FactoryVoices;
  onDriver?: (driverId: string) => void;
  tab?: HqTab;
}

export function mountTeamHQ(body: HTMLElement, opts: TeamHQOptions): { refresh(): void } {
  const { career } = opts;
  if (place.careerSeed !== career.state.seed) {
    place.careerSeed = career.state.seed;
    place.tab = 'overview';
    place.view = { department: 'aero' };
    place.building = null;
    place.talk = false;
  }
  if (opts.tab) place.tab = opts.tab;

  const root = el('div', 'tm', body);
  const bar = el('div', 'tm-tabs', root);
  bar.setAttribute('role', 'tablist');
  const pages = {} as Record<HqTab, HTMLElement>;
  const tabs = {} as Record<HqTab, HTMLButtonElement>;

  const show = (tab: HqTab): void => {
    place.tab = tab;
    for (const [id] of TABS) {
      const on = id === tab;
      tabs[id].classList.toggle('on', on);
      tabs[id].setAttribute('aria-selected', String(on));
      tabs[id].tabIndex = on ? 0 : -1;
      pages[id].hidden = !on;
    }
    paint();
    if (body.scrollTop > 0) body.scrollTop = 0;
  };
  TABS.forEach(([id, label], i) => {
    const b = btn(bar, label, 'tm-tab', () => {
      // Straight to a department that can take work, not one that is busy.
      const busy = (d: string): boolean => !!career.myTeam?.projects.some((p) => p.department === d);
      if (id === 'upgrades' && busy(place.view.department)) {
        const free = engineersPick(career)?.department ?? openDepartments(career.myTeam!).find((d) => !busy(d));
        if (free) place.view = { department: free };
      }
      show(id);
    });
    b.setAttribute('role', 'tab');
    b.addEventListener('keydown', (e) => {
      const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (step === 0) return;
      e.preventDefault();
      const [to] = TABS[(i + step + TABS.length) % TABS.length];
      show(to);
      tabs[to].focus();
    });
    tabs[id] = b;
    const page = el('div', 'tm-page tm-page-' + id, root);
    page.setAttribute('role', 'tabpanel');
    pages[id] = page;
  });

  const over = el('div', 'tm-over', pages.overview);
  const nextHost = el('div', 'tm-at-next', over);
  const bay = el('div', 'tm-bay tm-at-place', over);
  const jobsHost = el('div', 'tm-at-jobs', over);
  const ladderHost = el('div', 'tm-at-ladder', over);
  const moneyHost = el('div', 'tm-at-money', over);
  const engineHost = el('div', 'tm-at-engine', over);
  const driversHost = el('div', 'tm-at-drivers', over);
  const newsHost = el('div', 'tm-at-news', over);
  const view = el('div', 'tm-bay', bay);
  const plate = el('div', 'tm-plate', bay);
  // The factory page keeps its picture while the words beside it are painted again.
  const site = el('div', 'tm-site', pages.factory);
  const siteView = el('div', 'tm-bay', site), sitePanel = el('div', 'tm-site-panel', site);
  const choose = (id: BuildingId | null): void => {
    place.building = id;
    if (place.tab !== 'factory') { show('factory'); return; }
    opts.factory.select(id);
    const here = sitePanel.contains(document.activeElement);
    paint();
    // The list and one building are different pages, so the keyboard starts at the top of the new one.
    if (here) sitePanel.querySelector('button')?.focus({ preventScroll: true });
    if (body.scrollTop > sitePanel.offsetTop) sitePanel.scrollIntoView({ block: 'nearest' });
  };

  const refresh = (): void => {
    const top = body.scrollTop;
    opts.onChange();
    repaint();
    body.scrollTop = top;
  };
  /** Paints again without taking the button away from under the keyboard. */
  const repaint = (): void => {
    const all = (): HTMLButtonElement[] => [...root.querySelectorAll('button')];
    const focused = all().indexOf(document.activeElement as HTMLButtonElement);
    paint();
    if (focused < 0) return;
    const now = all(), near = now[focused];
    (near && !near.disabled ? near : now.slice(0, focused).reverse().find((b) => !b.disabled))?.focus({ preventScroll: true });
  };
  const toUpgrades: ToUpgrades = (department) => {
    if (department) place.view = { department };
    show('upgrades');
  };

  function paint(): void {
    const page = pages[place.tab];
    if (place.tab !== 'overview' && place.tab !== 'factory') page.innerHTML = '';
    opts.factory.refresh();
    switch (place.tab) {
      case 'overview':
        bay.hidden = !opts.factory.mount(view, choose, false);
        opts.factory.select(null);
        paintNext(nextHost, opts, toUpgrades, show, choose, refresh);
        paintPlate(plate, career);
        paintJobs(jobsHost, career, toUpgrades, choose);
        paintLadder(ladderHost, career);
        paintPurse(moneyHost, career, () => show('money'));
        paintEngine(engineHost, career, refresh);
        paintDrivers(driversHost, career, opts.onDriver);
        newsHost.innerHTML = '';
        if (career.stories().length > 0) {
          newsFeed(card(newsHost, 'News from the paddock'), career, 5, '');
        }
        break;
      case 'upgrades': paintUpgrades(page, career, opts.voices, place.view, () => { place.view.step = undefined; refresh(); }, repaint, choose); break;
      case 'factory':
        site.classList.toggle('blind', !opts.factory.mount(siteView, choose, true));
        opts.factory.select(place.building);
        sitePanel.innerHTML = '';
        paintFactory(sitePanel, career, opts.voices, place.building, choose, refresh);
        break;
      case 'money': paintMoney(page, career); break;
      case 'contracts': paintContracts(page, opts, refresh); break;
    }
  }

  show(place.tab);
  return { refresh };
}

// ===========================================================================
// The one thing to do next
// ===========================================================================

interface Step {
  title: string; why: string; button: string; go: () => void; tone?: 'bad';
  /** Somebody from the factory who says it, and their words. */
  from?: Talker; says?: string;
}

/** What a head came to tell. It goes away when the owner has heard it. */
function newsStep(career: Career, n: HeadNews, refresh: () => void): Step {
  const from = HEADS[n.from], says = lineOf(n.from, n.kind, n.season + n.round)?.text;
  return {
    from, says, button: n.kind === 'failed' ? 'Try again' : 'Well done',
    title: n.kind === 'moved' ? 'The ' + BUILDING_NAME[n.from].toLowerCase() + (n.what === 'Level 1' ? ' is open' : ' is larger now')
      : n.what + (n.kind === 'ready' ? ' is on the car' : ' did not pass the check'),
    why: n.kind === 'moved' ? n.what + ' of 5. Every upgrade from here is bigger and safer.'
      : n.kind === 'ready' ? (n.lapS ? secs(n.lapS) + ' faster a lap.' : 'The car stops in about ' + raceIn(career.stopsWith('durability')) + ' now.') : 'Nothing is on the car, and the money is spent.',
    go: () => { career.heardNews(); refresh(); },
  };
}

/** The most useful thing the owner can do right now. Always exactly one. */
function nextStep(
  opts: TeamHQOptions, toUpgrades: ToUpgrades, show: (t: HqTab) => void, choose: (id: BuildingId) => void, refresh: () => void,
): Step {
  const { career, routes } = opts;
  const t = career.myTeam!;
  const mate = career.teammate();
  const left = career.calendar.length - career.round;

  if (career.seasonComplete) {
    return { title: 'The season is over', why: 'Go back and end the season to collect your prize money.',
      button: 'Continue', go: () => routes.hub?.() };
  }
  if (t.cashUsd < 0) {
    return { title: 'The team is out of money', tone: 'bad',
      why: 'If it is still in debt after the last race, the board steps in. Twice, and they sell the team.',
      button: 'See the money', go: () => show('money') };
  }
  if (t.word?.length) return newsStep(career, t.word[0], refresh);
  const pick = engineersPick(career);
  if (pick) {
    const q = career.quoteProject(pick.department, pick.ambition, pick.efficiency, pick.step);
    const nobody = t.projects.length === 0, teo = nobody && career.round > 0 && teoIsHere(career);
    return {
      title: nobody ? 'Nobody is working on the car'
        : DEPARTMENT_NAME[pick.department] + ' has nothing to do',
      why: nameOfJob({ ...pick, step: pick.step?.id }) + ': ' + (q.lapS > 0 ? secs(q.lapS) + ' faster a lap' : fewer(career, q.stops) + ' fewer breakdowns') + ' for ' + usd(q.costUsd) + '.',
      from: teo ? TEO : HEADS[pick.department],
      says: teo ? TEO_SAYS.idle[1] : headToday(career, pick.department)?.text,
      button: 'Choose an upgrade', go: () => {
        toUpgrades(pick.department);
      },
    };
  }
  // The plot is there from the first day, and somebody has to say what it is for.
  if (t.departments.durability.level < 1 && !t.works?.some((w) => w.department === 'durability') && !career.canCommit(FIRST_BUILDING_USD * 2, { underCap: true }).overCap
    && Math.min(t.cashUsd, outlook(career).yearEndUsd - outlook(career).nextSeasonUsd) > FIRST_BUILDING_USD * 4) {
    return { title: 'Nobody tests the parts yet',
      why: 'A test house costs ' + usd(FIRST_BUILDING_USD) + '. Now the car stops in ' + raceIn(career.stopsWith('durability')) + '.',
      from: HEADS.durability, says: headToday(career, 'durability')?.text,
      button: 'See the test house', go: () => choose('durability') };
  }
  const deal = career.driverDeal();
  if (mate && deal && deal.mood < LEAVES_UNDER) {
    return { title: mate.firstName + ' ' + mate.lastName + ' wants to leave',
      why: 'When the contract ends they go. A better deal can change that.',
      button: 'See contracts', go: () => show('contracts') };
  }
  if (mate && (mate.contractYears <= 0 || (mate.contractYears === 1 && left <= 5))) {
    return { title: mate.firstName + ' ' + mate.lastName + ' needs a new contract',
      why: 'Their deal ends with the season. Keep them, or find somebody quicker.',
      button: 'See contracts', go: () => show('contracts') };
  }
  if (t.powerUnitYearsLeft <= 1 && left <= 5) {
    return { title: 'Your engine deal is running out',
      why: 'Renew it, or change supplier for next season.',
      button: 'See contracts', go: () => show('contracts') };
  }
  if (career.state.prepSlotsLeft > 0) {
    const n = career.state.prepSlotsLeft;
    return { title: 'You have ' + n + ' free ' + (n === 1 ? 'day' : 'days') + ' before the race',
      why: 'Train, practise in the simulator, or visit the factory.',
      button: 'Plan your days', go: () => routes.prep?.() };
  }
  if (t.developmentBanRounds > 0) {
    return { title: 'No upgrades for ' + races(t.developmentBanRounds),
      why: 'It is the penalty for last season’s spending. Everything else is ready.',
      button: 'Go racing', go: () => routes.hub?.() };
  }
  const waiting = t.projects.length === 0;
  return { title: waiting ? 'Nothing more you can afford today' : 'The factory is busy',
    why: waiting ? 'The sponsors pay after every race.'
      : 'Everything that can be started has been. The next thing to do is race.',
    button: 'Go racing', go: () => routes.hub?.() };
}

function paintNext(
  host: HTMLElement, opts: TeamHQOptions,
  toUpgrades: ToUpgrades, show: (t: HqTab) => void, choose: (id: BuildingId) => void, refresh: () => void,
): void {
  host.innerHTML = '';
  const s = nextStep(opts, toUpgrades, show, choose, refresh);
  const c = el('section', 'tm-next' + (s.tone ? ' ' + s.tone : ''), host);
  c.style.setProperty('--team', hexOf(opts.career.myTeam!.colour));
  if (s.from) facePicture(c, opts.career, s.from);
  const words = el('div', 'tm-next-words', c);
  el('div', 'tm-next-label', words, s.from ? s.from.name + ', ' + s.from.role.toLowerCase() : 'Do this next');
  el('h2', 'tm-next-title', words, s.title);
  if (s.from && s.says) {
    el('p', 'tm-next-says', words, s.says);
    sayOnce(opts.career, opts.voices, s.from, s.says);
  }
  el('p', 'tm-next-why', words, s.why);
  btn(c, s.button, 'btn primary', s.go);
}

// ===========================================================================
// The overview's cards
// ===========================================================================

function paintPlate(host: HTMLElement, career: Career): void {
  const t = career.myTeam!;
  host.innerHTML = '';
  host.style.setProperty('--team', hexOf(t.colour));
  host.style.setProperty('--team-2', hexOf(t.accent));
  el('div', 'tm-plate-name', host, t.name);
  const at = career.constructorPosition;
  const pts = career.season.tiers.F1.constructorPoints[t.teamId] ?? 0;
  el('div', 'tm-plate-sub', host, career.round === 0 ? 'Before the first race'
    : nth(at) + ' in the championship, ' + pts + (pts === 1 ? ' point' : ' points'));
}

/** Every car in the championship by speed, with the owner's marked. */
function paintLadder(host: HTMLElement, career: Career): void {
  host.innerHTML = '';
  const t = career.myTeam!;
  const rows = carLadder(career, averageLapWorth(career.circuitsLeft()));
  const at = rows.findIndex((r) => r.id === t.teamId);
  const c = card(host, 'How fast is your car?', 'tm-ladder', nth(at + 1) + ' of ' + rows.length);
  el('p', 'tm-text', c, 'Seconds a lap behind the fastest car.');
  const list = el('ol', 'tm-rungs', c);
  const widest = Math.max(1, rows[rows.length - 1].gapS);
  rows.forEach((r, i) => {
    const me = r.id === t.teamId;
    const row = el('li', 'tm-rung' + (me ? ' me' : ''), list);
    row.style.setProperty('--team', barColour(r.colour));
    el('span', 'tm-rung-pos', row, String(i + 1));
    el('span', 'tm-rung-name', row, me ? r.name + ' (you)' : r.name);
    const track = el('span', 'tm-rung-track', row);
    // Longest is fastest: the bar is the car's speed, not its deficit.
    el('i', '', track).style.width = 100 - r.gapS / widest * 82 + '%';
    el('span', 'tm-rung-gap', row, i === 0 ? 'Fastest' : '+' + r.gapS.toFixed(1) + ' s');
  });
  const parts = (t.rivalParts ?? []).map((p) => career.teamNameOf(p));
  if (!career.seasonComplete && parts.length > 0) {
    el('p', 'tm-text', c, 'Brought new parts to the last race: ' + parts.slice(0, 3).join(', ') + (parts.length > 3 ? ' and ' + (parts.length - 3) + ' more.' : '.'));
  } else if (!career.seasonComplete) {
    const id = career.currentCircuitId;
    const there = carLadder(career, lapWorth(id)).findIndex((r) => r.id === t.teamId) + 1;
    el('p', 'tm-text', c, there === at + 1
      ? getCircuit(id).name + ' is next. Your car should be about the same there.'
      : getCircuit(id).name + ' is next. It ' + (there < at + 1 ? 'suits' : 'does not suit')
        + ' your car: ' + nth(there) + ' fastest there.');
  }
}

function paintJobs(
  host: HTMLElement, career: Career, toUpgrades: ToUpgrades, choose: (id: BuildingId) => void,
): void {
  host.innerHTML = '';
  const t = career.myTeam!;
  const c = card(host, 'In the factory', '', t.projects.length + ' of ' + openDepartments(t).length + ' busy');
  for (const id of DEPARTMENT_IDS) {
    const p = t.projects.find((x) => x.department === id);
    const none = t.departments[id].level < 1, work = t.works?.find((w) => w.department === id);
    const row = btn(c, '', 'tm-job' + (p ? '' : ' idle'), () => none ? choose(id) : toUpgrades(id));
    const words = el('span', 'tm-job-words', row);
    el('span', 'tm-job-dept', words, DEPARTMENT_NAME[id]);
    el('span', 'tm-job-name', words, p ? nameOfJob(p)
      : none ? (work ? 'The test house is being built' : 'No test house yet')
      : t.developmentBanRounds > 0 ? 'Not allowed to build' : 'Nothing to do');
    if (p) {
      const when = el('span', 'tm-job-when', row);
      const ready = readyFor(career, p.roundsLeft);
      el('span', '', when, ready === 'next season' ? 'Ready next season'
        : 'Ready for ' + ready + ', in ' + races(p.roundsLeft));
      const total = jobLength(career, p.startedRound, p.roundsLeft);
      pips(when, total - p.roundsLeft, total);
    } else el('span', 'tm-job-go', row, none ? (work ? races(work.roundsLeft) : 'Build') : t.developmentBanRounds > 0 ? '' : 'Choose');
  }
}

function paintPurse(host: HTMLElement, career: Career, open: () => void): void {
  host.innerHTML = '';
  const t = career.myTeam!;
  const o = outlook(career);
  const c = card(host, 'Money');
  const row = el('div', 'tm-purse', c);
  const big = el('div', 'tm-purse-main', row);
  el('div', 'tm-purse-value' + (t.cashUsd < 0 ? ' bad' : ''), big, usd(t.cashUsd));
  el('div', 'tm-line-note', big, 'in the bank');
  const spare = o.yearEndUsd - o.nextSeasonUsd;
  const next = el('div', 'tm-purse-main', row);
  el('div', 'tm-purse-value' + (spare < 0 ? ' bad' : ''), next, usd(spare));
  el('div', 'tm-line-note', next, 'once the season is paid out and next year’s bills are in');
  const used = career.capCommittedUsd(), cap = career.rules.capUsd;
  const lim = el('div', 'tm-purse-limit', c);
  const top = el('div', 'tm-line-top', lim);
  el('span', '', top, 'Spending limit');
  el('b', '', top, cap === null ? 'None' : usd(Math.max(0, cap - used)) + ' left');
  if (cap !== null) meter(lim, used / cap, used > cap ? 'bad' : '');
  btn(c, 'Open the books', 'btn ghost tm-more', open);
}

/** The engines used so far, and what the next one costs before it is needed. */
function paintEngine(host: HTMLElement, career: Career, refresh: () => void): void {
  host.innerHTML = '';
  const e = career.engines();
  if (!e) return;
  const c = card(host, 'The engine in your car', '', e.used <= e.allowed ? e.used + ' of ' + e.allowed + ' this season'
    : e.used + ' used, ' + e.allowed + ' allowed');
  if (career.seasonComplete) {
    el('p', 'tm-text', c, 'The season is over. You start the next one with a new engine.');
    return;
  }
  const life = el('div', 'tm-line-top', c);
  el('span', '', life, 'Races done');
  el('b', '', life, e.races + ' of ' + ENGINE_RACES);
  pips(c, e.races, ENGINE_RACES);
  const here = getCircuit(career.currentCircuitId).name;
  if (e.drop) {
    el('p', 'tm-warn', c, 'It is one more than allowed, so you start ' + e.drop + ' places lower at ' + here + '.');
  }
  const cost = 'costs ' + e.nextCosts + ' places on the grid';
  el('p', 'tm-text', c, !e.next
    ? 'It lasts to the end of the season.' + (e.nextCosts ? ' If it breaks, the next one ' + cost + '.' : '')
    : 'You need a new one for ' + getCircuit(e.next).name + ', or sooner if it breaks. '
      + (e.nextCosts ? 'It ' + cost + '.' : 'It is free.'));
  if (e.races === 0 || (!e.next && !e.nextCosts)) return;
  const said = el('div', 'tm-said', c);
  btn(c, 'Fit a new engine now', 'btn ghost tm-more', () => {
    const go = (): void => {
      const r = career.fitNewEngine();
      if (r.ok) refresh(); else said.textContent = r.reason;
    };
    if (!e.nextCosts) { go(); return; }
    void ask('Fit a new engine?', 'You start ' + e.nextCosts + ' places lower at ' + here
      + '. Choose a circuit where passing is easy.', 'Fit it').then((yes) => { if (yes) go(); });
  });
}

function paintDrivers(host: HTMLElement, career: Career, onDriver?: (id: string) => void): void {
  host.innerHTML = '';
  const t = career.myTeam!;
  const c = card(host, 'Your drivers');
  const table = career.season.tiers.F1.standings.slice().sort((a, b) => b.points - a.points);
  const mate = career.teammate();
  const row = (id: string, name: string, role: string, helmet = helmetForDriver(id)): void => {
    const e = table.find((x) => x.driverId === id);
    const r = btn(c, '', 'tm-driver', () => onDriver?.(id), name);
    r.disabled = !onDriver;
    face(r, helmet, t.colour, t.accent);
    const words = el('span', 'tm-job-words', r);
    el('span', 'tm-job-name', words, name);
    el('span', 'tm-job-dept', words, role);
    const score = el('span', 'tm-driver-score', r);
    el('b', '', score, String(e?.points ?? 0));
    el('span', '', score, e?.points === 1 ? 'point' : 'points');
  };
  const me = career.state.player;
  row(career.state.playerDriverId, me.firstName + ' ' + me.lastName, 'You', playerHelmet(career.state));
  if (mate) row(mate.id, mate.firstName + ' ' + mate.lastName, 'Your teammate, ' + moodWord(career.driverDeal()!.mood).toLowerCase());
}

// ===========================================================================
// Contracts: the second driver and the engine
// ===========================================================================

function paintContracts(host: HTMLElement, opts: TeamHQOptions, refresh: () => void): void {
  const { career, routes } = opts;
  const t = career.myTeam!;
  const team = career.myTeamRecord()!;
  const cols = el('div', 'tm-three', host);

  const mate = career.teammate();
  const d = card(cols, 'Your teammate');
  if (mate) {
    const head = el('div', 'tm-person', d);
    face(head, helmetForDriver(mate.id), t.colour, t.accent);
    const words = el('div', 'tm-job-words', head);
    el('div', 'tm-person-name', words, mate.firstName + ' ' + mate.lastName);
    el('div', 'tm-job-dept', words, mate.nationality + ', ' + mate.age);
    const facts = el('div', 'tm-facts', d);
    fact(facts, 'Contract', seasons(mate.contractYears));
    fact(facts, 'Pay', usd(mate.salaryUsd) + ' a year');
    const e = career.season.tiers.F1.standings.find((x) => x.driverId === mate.id);
    fact(facts, 'This season', (e?.points ?? 0) + ' points');
    moodOf(d, career);
  }
  const row = el('div', 'tm-step', d);
  // Nothing has to be signed most of the year, so the offer stays folded until somebody asks for it.
  const talk = !!mate && (place.talk || mate.contractYears <= 1 || !!career.talkWith(mate) || career.driverDeal()!.mood < 42);
  if (mate && !talk) btn(row, 'Talk about a new deal', 'btn', () => {
    place.talk = true;
    refresh();
    host.querySelector<HTMLInputElement>('.of input')?.focus();
  });
  if (routes.market) btn(row, 'Look for another driver', 'btn ghost', routes.market);
  if (mate && talk) offerPanel(card(cols, ''), career, mate, () => { place.talk = false; refresh(); });

  const e = card(cols, 'Your engine');
  const mine = career.engineOffers().find((x) => x.unit.id === t.powerUnitId);
  if (mine) {
    el('div', 'tm-person-name', e, mine.unit.shortName);
    const facts = el('div', 'tm-facts', e);
    fact(facts, 'Contract', seasons(t.powerUnitYearsLeft));
    fact(facts, 'Price', mine.costUsd > 0 ? usd(mine.costUsd) + ' a year' : 'Free');
    fact(facts, 'Breakdowns', oneInRaces(performanceOf(team).failureRate));
    // The market screen makes the same offer in the same words.
    if (t.powerUnitYearsLeft <= 1) fact(facts, 'New deal', '3 seasons, this one included, at the same price');
  }
  const heard = el('div', 'tm-said', e);
  const buttons = el('div', 'tm-step', e);
  if (t.powerUnitYearsLeft <= 1) {
    btn(buttons, 'Renew the engine', 'btn', () => {
      const r = career.renewPowerUnit(3);
      if (r.ok) refresh(); else heard.textContent = r.reason;
    });
  }
  if (routes.engine) btn(buttons, 'Compare engines', 'btn ghost', routes.engine);
}

const seasons = (n: number): string => n <= 0 ? 'Ended' : n === 1 ? 'Ends this season' : n + ' seasons';
const oneInRaces = (rate: number): string => 'About 1 race in ' + Math.max(2, Math.round(1 / Math.max(0.005, rate)));

function fact(host: HTMLElement, label: string, value: string): void {
  const f = el('div', 'tm-fact', host);
  el('span', '', f, label);
  el('b', '', f, value);
}

// ===========================================================================
// The engine deal
// ===========================================================================

/** The suppliers side by side: what each does to a lap, what it costs, how often it breaks. */
export function engineDeal(host: HTMLElement, opts: { career: Career; onChange: () => void }): void {
  const { career } = opts;
  const t = career.myTeam;
  const team = career.myTeamRecord();
  if (!t || !team) return;
  const now = lapGainS(performanceOf(team), TYPICAL_LAP);
  const offers = career.engineOffers().map((o) => ({
    ...o,
    lapS: lapGainS(performanceOf({ ...team, powerUnitId: o.unit.id }), TYPICAL_LAP) - now,
    fails: performanceOf({ ...team, powerUnitId: o.unit.id }).failureRate,
  })).sort((a, b) => b.lapS - a.lapS);
  const current = offers.find((o) => o.unit.id === t.powerUnitId);
  const fee = current && t.powerUnitYearsLeft > 0 ? engineBreakFeeUsd(current.unit, t.powerUnitYearsLeft) : 0;

  const said = el('div', 'tm-said', host);
  said.setAttribute('role', 'status');
  const grid = el('div', 'tm-engines', host);
  for (const o of offers) {
    const mine = o === current;
    const c = el('section', 'tm-option' + (mine ? ' mine' : ''), grid);
    const top = el('div', 'tm-option-top', c);
    el('div', 'tm-option-name', top, o.unit.shortName);
    if (mine) el('span', 'tm-tag', top, 'Your engine');
    const gain = el('div', 'tm-option-gain' + (o.lapS < -0.005 ? ' slower' : ''), c);
    if (mine) el('b', '', gain, 'What you have now');
    else {
      el('b', '', gain, secs(o.lapS));
      el('span', '', gain, o.lapS >= 0 ? 'faster a lap' : 'slower a lap');
    }
    const facts = el('div', 'tm-facts', c);
    fact(facts, 'Price', o.costUsd > 0 ? usd(o.costUsd) + ' a year' : 'Free');
    fact(facts, 'Breakdowns', oneInRaces(o.fails));
    if (mine) fact(facts, 'Contract', seasons(t.powerUnitYearsLeft));
    if (!o.available) el('div', 'tm-warn', c, o.reason + '.');
    if (mine) continue;
    const go = btn(c, 'Sign', 'btn tm-start', () => {
      const sign = (): void => {
        const r = career.signPowerUnit(o.unit.id);
        if (r.ok) opts.onChange(); else said.textContent = r.reason;
      };
      void ask('Change to ' + o.unit.shortName + ' engines?',
        (fee > 0 ? 'Ending the deal you have costs ' + usd(fee) + '. ' : '')
        + 'The new deal is for 3 seasons, this one included, and the engine is in the car from the next session.',
        'Sign').then((yes) => { if (yes) sign(); });
    }, 'Sign ' + o.unit.shortName);
    go.disabled = !o.available || fee > t.cashUsd;
  }
}
