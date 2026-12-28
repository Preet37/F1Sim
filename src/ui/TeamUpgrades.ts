import { btn, commit, departmentName, el, jobName, meter, nth, pips, races, readyFor, secs, usd } from './teamKit';
import { headOf } from './HeadCard';
import type { FactoryVoices } from '../audio/heads';
import { carLadder, engineersPick } from '../career/Advice';
import type { Career } from '../career/Career';
import { TYPICAL_LAP, averageLapWorth, lapWorth, type LapWorth } from '../career/CarPace';
import {
  AMBITION, AMBITION_IDS, DEPARTMENT_EFFECT, DEPARTMENT_IDS, smallStepFactor, upgradeKey,
  type DepartmentId,
} from '../career/MyTeam';
import { UPGRADE_LIMIT, type TeamUpgrades } from '../career/World';
import { getCircuit } from '../data/tracks/circuits';

/** Where the car gets faster: what to build next, and who builds it. */

export interface UpgradesView { department: DepartmentId; efficiency: boolean }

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

// ===========================================================================
// Upgrades
// ===========================================================================

/** The part of a lap each department answers for. */
const WORTH_OF_DEPARTMENT: Record<DepartmentId, (w: LapWorth) => LapWorth> = {
  aero: (w) => ({ power: 0, load: w.load, grip: 0, drag: w.drag }),
  chassis: (w) => ({ power: 0, load: 0, grip: w.grip, drag: 0 }),
  powertrain: (w) => ({ power: w.power, load: 0, grip: 0, drag: 0 }),
};

export function paintUpgrades(
  host: HTMLElement, career: Career, voices: FactoryVoices, view: UpgradesView, onChange: () => void, repaint: () => void,
): void {
  const t = career.myTeam;
  const team = career.myTeamRecord();
  if (!t || !team) return;
  const pick = engineersPick(career, view.department);
  const grid = el('div', 'tm-up', host);

  // --- Which department ----------------------------------------------------
  const list = el('div', 'tm-depts', grid);
  for (const id of DEPARTMENT_IDS) {
    const job = t.projects.find((p) => p.department === id);
    const b = btn(list, '', 'tm-dept' + (id === view.department ? ' on' : ''), () => {
      view.department = id; view.efficiency = false; repaint();
    });
    b.setAttribute('aria-pressed', String(id === view.department));
    const top = el('div', 'tm-dept-top', b);
    el('span', 'tm-dept-name', top, departmentName(id));
    el('span', 'tm-tag' + (job ? '' : t.developmentBanRounds > 0 ? '' : ' free'), top,
      job ? races(job.roundsLeft) + ' to go' : t.developmentBanRounds > 0 ? 'Banned' : 'Free');
    el('div', 'tm-dept-what', b, DEPARTMENT_EFFECT[id]);
    // Against the other cars, because a department is only behind or ahead of somebody.
    const place = carLadder(career, WORTH_OF_DEPARTMENT[id](TYPICAL_LAP)).findIndex((r) => r.id === t.teamId) + 1;
    el('div', 'tm-dept-place', b, nth(place) + ' of ' + career.world.tiers.F1.teams.length);
  }

  // --- What it can build ---------------------------------------------------
  const id = view.department;
  const dept = t.departments[id];
  const key = upgradeKey(id, view.efficiency);
  const pane = el('div', 'tm-pane', grid);
  const head = el('div', 'tm-pane-head', pane);
  const words = el('div', 'tm-pane-words', head);
  el('h2', 'tm-pane-title', words, departmentName(id));
  el('div', 'tm-pane-sub', words, 'Worth most at ' + listOf(bestTracks(career, key)) + '.');
  const found = (team.upgrades?.[key] ?? 0) / UPGRADE_LIMIT[key];
  const room = el('div', 'tm-room', head);
  el('div', 'tm-room-label', room,
    found < 0.02 ? 'Nothing found here yet'
      : found > 0.97 ? 'Everything has been found here'
        : Math.round(found * 100) + '% found. The next step gets smaller.');
  meter(room, found);

  headOf(pane, career, voices, id);

  const job = t.projects.find((p) => p.department === id);
  if (job) paintJob(pane, career, job.id, onChange);
  if (t.developmentBanRounds > 0) {
    el('div', 'tm-empty', pane, 'The team is not allowed to develop the car for another '
      + races(t.developmentBanRounds) + '. It is the penalty for last season’s spending.');
    return;
  }

  if (job) el('h3', 'tm-after', pane, 'What it could do after that');
  if (id === 'aero') {
    const pickOne = el('div', 'tm-seg', pane);
    for (const [eff, label] of [[false, 'More downforce'], [true, 'Less drag']] as const) {
      const b = btn(pickOne, label, view.efficiency === eff ? 'on' : '', () => {
        view.efficiency = eff; repaint();
      });
      b.setAttribute('aria-pressed', String(view.efficiency === eff));
    }
    if (!job) el('div', 'tm-seg-note', pane, view.efficiency
      ? 'Faster on the straights. No help in the corners.'
      : 'Faster in the corners, and a little slower on the straights.');
  }

  const worth = averageLapWorth(career.circuitsLeft());
  const now = carLadder(career, worth).findIndex((r) => r.id === t.teamId) + 1;
  const nextId = career.currentCircuitId;
  const cards = el('div', 'tm-options', pane);
  const said = el('div', 'tm-said', pane);
  said.setAttribute('role', 'status');

  for (const size of AMBITION_IDS) {
    const q = career.quoteProject(id, size, view.efficiency);
    const check = career.canCommit(q.costUsd, { underCap: true });
    const isPick = !!pick && pick.department === id && pick.ambition === size && pick.efficiency === view.efficiency;
    const c = el('div', 'tm-option' + (isPick ? ' pick' : ''), cards);
    const top = el('div', 'tm-option-top', c);
    el('div', 'tm-option-name', top, AMBITION[size].name);
    if (isPick) el('span', 'tm-tag pick', top, 'What they want');

    const gain = el('div', 'tm-option-gain', c);
    el('b', '', gain, secs(q.lapS));
    el('span', '', gain, 'faster a lap');
    const then = carLadder(career, worth, { key, gain: q.gain }).findIndex((r) => r.id === t.teamId) + 1;
    el('div', 'tm-option-rank' + (then < now ? ' up' : ''), c, then < now
      ? 'From ' + nth(now) + ' to ' + nth(then) + ' fastest car'
      : 'Still the ' + nth(now) + ' fastest car, but closer');

    const facts = el('div', 'tm-facts', c);
    fact(facts, 'Price', usd(q.costUsd));
    if (job) fact(facts, 'Takes', races(q.rounds));
    else {
      const ready = readyFor(career, q.rounds);
      fact(facts, 'Ready', ready === 'next season' ? 'Next season' : 'For ' + ready + ', in ' + races(q.rounds));
    }
    fact(facts, 'Could fail', oneIn(q.qcFailure));
    fact(facts, 'At ' + getCircuit(nextId).name,
      secs(q.lapS * worthOf(key, lapWorth(nextId)) / Math.max(1e-6, worthOf(key, worth))));

    const repeats = dept.smallSteps ?? 0;
    el('div', 'tm-option-note', c, size === 'refinement' && repeats > 0
      ? 'You have done ' + repeats + ' in a row here, so this one finds '
        + Math.round((1 - smallStepFactor(repeats)) * 100) + '% less. A bigger job resets that.'
      : AMBITION[size].note);

    if (job) continue;
    const left = t.cashUsd - q.costUsd;
    if (!check.ok) el('div', 'tm-warn', c, 'You have ' + usd(t.cashUsd) + '. This costs more.');
    else if (check.overCap) el('div', 'tm-warn', c, 'Over the season’s spending limit.');
    else if (left < 12_000_000) el('div', 'tm-warn', c, 'Leaves only ' + usd(left) + ' in the bank.');

    const go = btn(c, 'Start', 'btn tm-start' + (isPick ? ' primary' : ''), () => void commit(
      (o) => career.startProject(id, size, view.efficiency, o), onChange,
      (text) => { said.textContent = text; }),
    'Start: ' + AMBITION[size].name + ', ' + departmentName(id) + ', ' + usd(q.costUsd));
    go.disabled = !check.ok;
  }
}

/** A job that is under way, and the only thing that can be done about it. */
function paintJob(host: HTMLElement, career: Career, id: string, onChange: () => void): void {
  const p = career.myTeam?.projects.find((x) => x.id === id);
  if (!p) return;
  const box = el('div', 'tm-busy', host);
  el('div', 'tm-busy-name', box, jobName(p));
  const ready = readyFor(career, p.roundsLeft);
  el('div', 'tm-busy-when', box, ready === 'next season'
    ? 'Ready next season, in ' + races(p.roundsLeft)
    : 'On the car for ' + ready + ', in ' + races(p.roundsLeft));
  const total = jobLength(career, p.startedRound, p.roundsLeft);
  pips(box, total - p.roundsLeft, total);
  const gain = el('div', 'tm-option-gain', box);
  el('b', '', gain, secs(career.lapGainOf(upgradeKey(p.department, p.efficiency), p.gain)));
  el('span', '', gain, 'faster a lap, if it works');
  btn(box, 'Stop this job and get ' + usd(p.costUsd / 2) + ' back', 'btn ghost', () => {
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

const listOf = (names: string[]): string =>
  names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
