import { btn, commit, departmentName, el, meter, nth, pips, races, readyFor, secs, usd } from './teamKit';
import { headOf } from './HeadCard';
import type { FactoryVoices } from '../audio/heads';
import { carLadder, engineersPick } from '../career/Advice';
import type { Career } from '../career/Career';
import { TYPICAL_LAP, averageLapWorth, lapWorth, type LapWorth } from '../career/CarPace';
import {
  AMBITION, DEPARTMENT_IDS, smallStepFactor, upgradeKey, type DepartmentId, type UpgradeProject,
} from '../career/MyTeam';
import { missing, nameOfJob, opensNext, stepById, stepState, stepsOf, type StepState, type TreeStep } from '../career/DevTree';
import type { TeamUpgrades } from '../career/World';
import { getCircuit } from '../data/tracks/circuits';

/**
 * Where the car gets better: what a department can build, drawn as a tree, and beside it the one
 * step that is chosen, with what it gives, what it costs and the button that starts it.
 */

/** `step` is the chosen step, 'small' for the small update between them, or nothing to follow the advice. */
export interface UpgradesView { department: DepartmentId; step?: string }

/** What a unit of each department's work is worth at a circuit. */
function worthOf(key: keyof TeamUpgrades, w: LapWorth): number {
  return key === 'aero' ? w.load - 0.30 * w.drag
    : key === 'aeroEfficiency' ? w.drag : key === 'chassis' ? w.grip : w.power;
}

/** The circuits this work pays most at, against what is usual for it. */
function bestTracks(career: Career, key: keyof TeamUpgrades): string[] {
  return [...new Set(career.calendar)]
    .map((id) => ({ name: getCircuit(id).name, w: worthOf(key, lapWorth(id)) }))
    .sort((a, b) => b.w - a.w).slice(0, 3).map((x) => x.name);
}

/** The part of a lap each department answers for. Testing is not for speed. */
const WORTH_OF_DEPARTMENT: Record<Exclude<DepartmentId, 'durability'>, (w: LapWorth) => LapWorth> = {
  aero: (w) => ({ power: 0, load: w.load, grip: 0, drag: w.drag }),
  chassis: (w) => ({ power: 0, load: 0, grip: w.grip, drag: 0 }),
  powertrain: (w) => ({ power: w.power, load: 0, grip: 0, drag: 0 }),
};

/** Four of them have to stand side by side on a phone. */
const SHORT: Record<DepartmentId, string> = { aero: 'Aero', chassis: 'Chassis', powertrain: 'Engine', durability: 'Tests' };

const SMALL_NOTE = 'A little something between the big steps. You can always do one.';

export function paintUpgrades(
  host: HTMLElement, career: Career, voices: FactoryVoices, view: UpgradesView, onChange: () => void, repaint: () => void,
  toBuilding: (id: DepartmentId) => void,
): void {
  const t = career.myTeam;
  if (!t || !career.myTeamRecord()) return;
  const id = view.department, grid = el('div', 'tm-up', host);

  // --- Which department ----------------------------------------------------
  const list = el('div', 'tm-depts', grid);
  for (const d of DEPARTMENT_IDS) {
    const job = t.projects.find((p) => p.department === d), none = t.departments[d].level < 1;
    const b = btn(list, '', 'tm-dept' + (d === id ? ' on' : ''), () => {
      view.department = d; view.step = undefined; repaint();
    });
    b.setAttribute('aria-pressed', String(d === id));
    b.setAttribute('aria-label', departmentName(d));
    const top = el('div', 'tm-dept-top', b), name = el('span', 'tm-dept-name', top);
    el('span', 'long', name, departmentName(d));
    el('span', 'short', name, SHORT[d]);
    const idle = !job && !none && t.developmentBanRounds <= 0;
    el('span', 'tm-tag' + (idle ? ' free' : ''), top,
      job ? races(job.roundsLeft) : none ? 'Not built' : idle ? 'Free' : 'Banned');
    el('div', 'tm-dept-place', b, d === 'durability' ? 'Stops in ' + raceIn(career.stopsWith('durability'))
      : nth(carLadder(career, WORTH_OF_DEPARTMENT[d](TYPICAL_LAP)).findIndex((r) => r.id === t.teamId) + 1) + ' of ' + career.world.tiers.F1.teams.length);
  }

  // --- Its tree -------------------------------------------------------------
  const pane = el('div', 'tm-pane', grid), head = el('div', 'tm-pane-words', pane);
  el('h2', 'tm-pane-title', head, departmentName(id));
  el('div', 'tm-pane-sub', head, id === 'durability' ? 'Worth the most to a team that is in front.'
    : 'Worth the most at ' + listOf(bestTracks(career, upgradeKey(id, false))) + '.');
  headOf(pane, career, voices, id);
  if (t.departments[id].level < 1) { emptyPlot(pane, career, id, toBuilding); return; }
  if (t.developmentBanRounds > 0) {
    el('div', 'tm-empty', pane, 'The team is not allowed to develop the car for another '
      + races(t.developmentBanRounds) + '. It is the penalty for last season’s spending.');
  }

  const pick = engineersPick(career, id), job = t.projects.find((p) => p.department === id);
  const chosen = view.step ?? (job ? job.step ?? 'small' : pick ? pick.step?.id ?? 'small'
    : stepsOf(id).find((s) => stepState(t, s) === 'open')?.id ?? 'small');
  const wanted = job ? null : pick && (pick.step?.id ?? 'small');
  const choose = (step: string): void => {
    view.step = step;
    repaint();
    const side = host.querySelector<HTMLElement>('.tm-choice');
    // On a phone the answer is under the tree and not beside it.
    if (side && matchMedia('(max-width: 760px)').matches) side.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };

  const tree = el('div', 'tm-tree', pane);
  tree.setAttribute('role', 'group');
  tree.setAttribute('aria-label', 'Steps for ' + departmentName(id));
  drawLines(tree, stepsOf(id), (s) => stepState(t, s));
  for (const s of stepsOf(id)) {
    const state = stepState(t, s);
    const b = node(tree, s.name, gives(career, s, state), state, s.id === chosen, s.id === wanted, () => choose(s.id));
    b.style.setProperty('--along', String(s.at[0] + 1));
    b.style.setProperty('--down', String(s.at[1] + 1));
  }
  const small = career.quoteProject(id, 'refinement'), doingSmall = !!job && !job.step;
  const between = node(pane, 'Small update', doingSmall ? 'Being built' : worth(career, small), doingSmall ? 'building' : 'open',
    chosen === 'small', wanted === 'small', () => choose('small'));
  between.classList.add('small');
  if (id === 'aero') hours(pane, career);

  // --- The one that is chosen -----------------------------------------------
  const side = el('section', 'tm-card tm-choice', grid), s = stepById(chosen);
  const open = job && (job.step ?? 'small') === chosen;
  if (open) paintJob(side, career, job, onChange);
  else paintStep(side, career, id, s, wanted === chosen, job, onChange, toBuilding, choose);
}

/** What a step is worth, short enough for the drawing. */
const worth = (career: Career, q: ReturnType<Career['quoteProject']>): string => q.lapS > 0 ? secs(q.lapS) : fewer(career, q.stops) + ' fewer';

/** How many of today's breakdowns a part takes away. */
export const fewer = (career: Career, stops: number): string =>
  Math.round((1 - stops / career.stopsWith('durability')) * 100) + '%';

function gives(career: Career, s: TreeStep, state: StepState): string {
  return state === 'done' ? 'On the car' : state === 'building' ? 'Being built' : worth(career, career.quoteStep(s));
}

const MARK: Record<StepState, string> = {
  done: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 4.8"/></svg>',
  building: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3.5V8l3 2"/><circle cx="8" cy="8" r="6"/></svg>',
  locked: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 7.5h8v6H4zM5.5 7.5V5.2a2.5 2.5 0 0 1 5 0v2.3"/></svg>',
  open: '',
};
const SAID: Record<StepState, string> = { done: 'on the car', building: 'being built', locked: 'not possible yet', open: 'can be built' };

function node(host: HTMLElement, name: string, gain: string, state: StepState, on: boolean, wanted: boolean, go: () => void): HTMLButtonElement {
  const b = btn(host, '', 'tm-node ' + state + (on ? ' on' : ''), go, name + ', ' + SAID[state] + ', ' + gain + (wanted ? ', what they want' : ''));
  b.setAttribute('aria-pressed', String(on));
  el('span', 'tm-node-name', b, name);
  const foot = el('span', 'tm-node-foot', b);
  el('span', 'tm-node-gain', foot, gain);
  if (wanted) el('span', 'tm-tag pick', foot, 'Next');
  else if (MARK[state]) el('span', 'tm-node-mark', foot).innerHTML = MARK[state];
  return b;
}

/** Drawn from middle to middle, behind the boxes. Once along the page, and once down it for a phone. */
function drawLines(tree: HTMLElement, steps: readonly TreeStep[], state: (s: TreeStep) => StepState): void {
  for (const down of [false, true]) {
    let paths = '';
    for (const s of steps) {
      for (const from of s.needs) {
        const a = stepById(from)!, x1 = a.at[0] * 100 + 50, y1 = a.at[1] * 100 + 50, x2 = s.at[0] * 100 + 50, y2 = s.at[1] * 100 + 50, m = (x1 + x2) / 2;
        const d = down ? `M${y1} ${x1}C${y1} ${m} ${y2} ${m} ${y2} ${x2}` : `M${x1} ${y1}C${m} ${y1} ${m} ${y2} ${x2} ${y2}`;
        paths += `<path class="${state(a) === 'done' ? 'done' : ''}" d="${d}"/>`;
      }
    }
    const box = el('div', 'tm-lines ' + (down ? 'down' : 'along'), tree);
    box.innerHTML = `<svg viewBox="0 0 ${down ? '300 400' : '400 300'}" preserveAspectRatio="none" aria-hidden="true">${paths}</svg>`;
  }
}

/** The rules give everybody so many hours, and the slowest teams the most. */
function hours(host: HTMLElement, career: Career): void {
  const a = career.aeroHours(), box = el('div', 'tm-hours', host);
  const one = (name: string, left: number, of: number): void => {
    const m = el('div', 'tm-hours-one', box), top = el('div', 'tm-line-top', m);
    el('span', '', top, name);
    el('b', '', top, left.toLocaleString('en') + ' of ' + of.toLocaleString('en') + ' left');
    meter(m, left / of);
  };
  one('Wind tunnel hours', a.hoursLeft, a.hours);
  one('Computer tests', a.runsLeft, a.runs);
  el('div', 'tm-line-note', box, (a.place === null ? 'New teams get the most.' : a.place >= 10 ? 'The slowest teams get the most.' : nth(a.place) + ' place gets ' + Math.round(a.share * 100) + '% of the normal hours.')
    + ' New hours in ' + races(a.racesToNew) + '.');
}

function emptyPlot(host: HTMLElement, career: Career, id: DepartmentId, toBuilding: (id: DepartmentId) => void): void {
  const work = career.myTeam!.works?.find((w) => w.department === id), box = el('div', 'tm-empty', host);
  el('div', 'tm-busy-name', box, work ? 'The test house is being built' : 'There is no test house yet');
  el('div', '', box, work ? 'It opens in ' + races(work.roundsLeft) + '. After that you can start here.'
    : 'Build one, and the car stops less often. New parts from everybody will fail less often too.');
  btn(box, 'See the test house', 'btn' + (work ? '' : ' primary'), () => toBuilding(id));
}

/** A step nobody is working on: what it gives, what it takes, and what is in the way. */
function paintStep(
  host: HTMLElement, career: Career, id: DepartmentId, s: TreeStep | undefined, wanted: boolean, job: UpgradeProject | undefined,
  onChange: () => void, toBuilding: (id: DepartmentId) => void, choose: (step: string) => void,
): void {
  const t = career.myTeam!, q = s ? career.quoteStep(s) : career.quoteProject(id, 'refinement');
  const state = s ? stepState(t, s) : 'open', name = s?.name ?? 'Small update', key = upgradeKey(id, !!s?.efficiency);
  const top = el('div', 'tm-option-top', host);
  el('h3', 'tm-option-name', top, name);
  if (wanted) el('span', 'tm-tag pick', top, 'What they want');
  el('p', 'tm-text', host, s?.gives ?? SMALL_NOTE);
  if (state === 'done') { el('p', 'tm-good', host, 'It is on the car.'); return; }

  const gain = el('div', 'tm-option-gain', host);
  if (q.lapS > 0) {
    el('b', '', gain, secs(q.lapS));
    el('span', '', gain, 'faster a lap');
    const worthNow = averageLapWorth(career.circuitsLeft()), place = (r: ReturnType<typeof carLadder>): number => r.findIndex((x) => x.id === t.teamId) + 1;
    const now = place(carLadder(career, worthNow)), then = place(carLadder(career, worthNow, { key, gain: q.gain }));
    el('div', 'tm-option-rank' + (then < now ? ' up' : ''), host, then < now
      ? 'From ' + nth(now) + ' to ' + nth(then) + ' fastest car' : 'Still the ' + nth(now) + ' fastest car, but closer');
  } else {
    el('b', '', gain, fewer(career, q.stops));
    el('span', '', gain, 'fewer breakdowns');
    el('div', 'tm-option-rank', host, 'Now the car stops in ' + raceIn(career.stopsWith('durability')) + '.');
  }

  const facts = el('div', 'tm-facts', host), ready = readyFor(career, q.rounds);
  fact(facts, 'Price', usd(q.costUsd));
  fact(facts, job || state === 'locked' ? 'Takes' : 'Ready', job || state === 'locked' ? races(q.rounds)
    : ready === 'next season' ? 'Next season' : 'For ' + ready + ', in ' + races(q.rounds));
  fact(facts, 'Could fail the check', oneIn(q.qcFailure));
  if (q.use) {
    fact(facts, 'Wind tunnel', q.use.hours + ' hours');
    fact(facts, 'Computer', q.use.runs.toLocaleString('en') + ' tests');
  }
  const next = s ? opensNext(s.id) : [];
  if (next.length > 0) fact(facts, 'Opens', next.map((n) => n.name).join(', '));
  const repeats = s ? 0 : t.departments[id].smallSteps ?? 0;
  if (repeats > 0) {
    el('div', 'tm-option-note', host, 'You have done ' + repeats + ' in a row, so this one finds '
      + Math.round((1 - smallStepFactor(repeats)) * 100) + '% less. A step of the tree resets that.');
  }

  if (state === 'locked') {
    const first = missing(t, s!);
    if (first.length > 0) {
      const bar = el('div', 'tm-first', host);
      el('span', '', bar, 'Build first:');
      for (const f of first) btn(bar, f.name, 'btn ghost', () => choose(f.id));
    } else {
      el('div', 'tm-warn', host, 'It needs a larger building, level ' + s!.level + '.');
      btn(host, 'See the building', 'btn tm-start', () => toBuilding(id));
    }
    return;
  }
  if (job) {
    el('div', 'tm-line-note', host, 'They are building something else. This can start in ' + races(job.roundsLeft) + '.');
    return;
  }
  if (t.developmentBanRounds > 0) return;

  const check = career.canCommit(q.costUsd, { underCap: true }), left = t.cashUsd - q.costUsd, enough = career.hoursFor(q.use);
  const said = el('div', 'tm-said', host);
  said.setAttribute('role', 'status');
  if (!enough) el('div', 'tm-warn', host, 'Not enough hours left. There are new ones in ' + races(career.aeroHours().racesToNew) + '.');
  else if (!check.ok) el('div', 'tm-warn', host, 'You have ' + usd(t.cashUsd) + '. This costs more.');
  else if (check.overCap) el('div', 'tm-warn', host, 'Over the season’s spending limit.');
  else if (left < 12_000_000) el('div', 'tm-warn', host, 'Leaves only ' + usd(left) + ' in the bank.');
  const go = btn(host, 'Build it for ' + usd(q.costUsd), 'btn primary tm-start', () => void commit(
    (o) => s ? career.startStep(s.id, o) : career.startProject(id, 'refinement', false, o), onChange,
    (text) => { said.textContent = text; }),
  'Build it: ' + name + ', ' + departmentName(id) + ', ' + usd(q.costUsd));
  go.disabled = !check.ok || !enough;
}

/** A job that is under way, and the only thing that can be done about it. */
function paintJob(host: HTMLElement, career: Career, p: UpgradeProject, onChange: () => void): void {
  const s = stepById(p.step);
  el('h3', 'tm-option-name', host, nameOfJob(p));
  el('p', 'tm-text', host, s?.gives ?? (p.ambition === 'refinement' ? SMALL_NOTE : AMBITION[p.ambition].note));
  const ready = readyFor(career, p.roundsLeft), key = upgradeKey(p.department, p.efficiency), lapS = career.lapGainOf(key, p.gain);
  const gain = el('div', 'tm-option-gain', host);
  el('b', '', gain, lapS > 0 ? secs(lapS) : fewer(career, career.stopsWith(key, p.gain)));
  el('span', '', gain, (lapS > 0 ? 'faster a lap' : 'fewer breakdowns') + ', if it works');
  el('div', 'tm-busy-when', host, ready === 'next season'
    ? 'Ready next season, in ' + races(p.roundsLeft)
    : 'On the car for ' + ready + ', in ' + races(p.roundsLeft));
  const total = jobLength(career, p.startedRound, p.roundsLeft);
  pips(host, total - p.roundsLeft, total).classList.add('big');
  btn(host, 'Stop and get ' + usd(p.costUsd / 2) + ' back', 'btn ghost tm-start', () => {
    career.cancelProject(p.id);
    onChange();
  });
}

/** Rounds from start to finish. A job can carry on over the winter. */
export function jobLength(career: Career, startedRound: number, roundsLeft: number): number {
  const gone = career.round - startedRound;
  return roundsLeft + (gone >= 0 ? gone : career.calendar.length - startedRound + career.round);
}

// ===========================================================================

export function fact(host: HTMLElement, label: string, value: string): void {
  const f = el('div', 'tm-fact', host);
  el('span', '', f, label);
  el('b', '', f, value);
}

/** Odds a person can picture. */
export function oneIn(chance: number): string {
  return '1 in ' + Math.max(2, Math.round(1 / Math.max(0.005, chance)));
}

export const raceIn = (chance: number): string => '1 race in ' + Math.max(2, Math.round(1 / Math.max(0.005, chance)));

const listOf = (names: string[]): string =>
  names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
