import './career.css';
import './myteam.css';
import { buildLiveryEditor, type LiveryChoice } from './LiveryEditor';
import { btn, el, face, hexOf, secs, usd } from './teamKit';
import { NATIONS, helmetForDriver } from '../career/Identity';
import { Career, FOUNDING_REPUTATION } from '../career/Career';
import { TYPICAL_LAP } from '../career/CarPace';
import {
  NEW_TEAM_CHASSIS, defaultDepartments, engineOffers, factoryAnnualCostUsd,
} from '../career/MyTeam';
import { PRESETS, REAL_SEASON, type TeamRules } from '../career/TeamRules';
import { rulesPage } from './TeamRulesPage';
import { DEFAULT_LIVERY_DESIGN, drawMark, type LiveryDesign } from '../render/LiveryDesign';
import type { WorldDriver } from '../career/World';
import { ratingsFor } from '../career/DriverRatings';

/**
 * Founding a team, one question at a time.
 *
 * The car and the budget never leave the screen. The engine and the teammate
 * are paid from the same money, so the steps are separate but the bill is not:
 * every choice moves the same bar.
 */

export interface CreatedTeam {
  name: string;
  shortName: string;
  code: string;
  baseCountry: string;
  colour: number;
  accent: number;
  design: LiveryDesign;
  powerUnitId: string;
  teammate: WorldDriver;
  rules: TeamRules;
}

export interface TeamCreateOptions {
  seed: number;
  /** The player's own number and code, so the preview is their car. */
  number: number;
  driverCode: string;
  driverName: string;
  quality?: 'low' | 'high';
  /** Where Back, Next and the last button go. */
  actions: HTMLElement;
  onSubmit: (team: CreatedTeam) => void;
}

export interface TeamCreateHandle {
  submit(): void;
  /** One step back. False on the first, where the screen itself closes. */
  back(): boolean;
  dispose(): void;
}

const DEFAULT_NAME = 'Northgate Racing';

const STEPS = [
  { id: 'name', label: 'Name', title: 'What is your team called?', note: 'This is the name on the entry list and the timing screen.' },
  { id: 'colours', label: 'Colours', title: 'What does the car look like?', note: 'You can repaint it whenever you like, for free.' },
  { id: 'rules', label: 'Money', title: 'How hard should it be?', note: 'Pick one, or change what you like. It stays like this for the whole career.' },
  { id: 'engine', label: 'Engine', title: 'Who builds your engine?', note: 'A faster engine costs more every year. The deal is for three years.' },
  { id: 'teammate', label: 'Teammate', title: 'Who drives the other car?', note: 'They score points for the team too. A better driver wants more pay.' },
  { id: 'review', label: 'Check', title: 'Ready to race?', note: 'Look it over. You can change anything by going back.' },
] as const;
type StepId = (typeof STEPS)[number]['id'];
const stepAt = (id: StepId): number => STEPS.findIndex((s) => s.id === id);

/** Nobody signs away the last of the money. This much always stays for the car. */
const KEEP_USD = 5_000_000;

export function buildTeamCreate(root: HTMLElement, opts: TeamCreateOptions): TeamCreateHandle {
  const agents = Career.freeAgentsFor(opts.seed);
  const offers = engineOffers('myteam', 2026, FOUNDING_REPUTATION)
    .slice().sort((a, b) => b.powerMult - a.powerMult);
  const factory = factoryAnnualCostUsd(defaultDepartments());
  const factoryUsd = factory.staffUsd + factory.facilityUsd;

  // The first choice offered is one that leaves money to build with.
  const cheapest = offers.filter((o) => o.available).sort((a, b) => a.costUsd - b.costUsd)[0];
  const state = {
    name: DEFAULT_NAME, shortName: 'Northgate', code: 'NGR', baseCountry: 'United Kingdom',
    powerUnitId: cheapest.unit.id, teammate: agents[0], rules: { ...REAL_SEASON } as TeamRules,
  };
  let livery: LiveryChoice = {
    colour: 0x0f4d35,
    accent: 0xe0a72c,
    design: { ...DEFAULT_LIVERY_DESIGN, family: 'halo', trim: 0xe8e0d0, mark: 3 },
  };
  let step = 0;
  /** The editor reports its first paint before anything below exists. */
  let ready = false;

  root.classList.add('tm');
  const bar = el('ol', 'tc-steps', root);
  const work = el('div', 'tc', root);
  const editor = buildLiveryEditor(work, {
    initial: livery, number: opts.number, code: opts.driverCode, quality: opts.quality,
    onChange: (choice) => { livery = choice; if (ready) paintCar(); },
  });

  // --- Left: the car, its name and the money ------------------------------
  const left = el('div', 'tc-left', work);
  const stage = work.querySelector<HTMLElement>('.ps-stage');
  if (stage) left.appendChild(stage);
  const plate = el('div', 'tc-plate', left);
  const mark = document.createElement('canvas');
  mark.width = mark.height = 96;
  plate.appendChild(mark);
  const plateText = el('div', '', plate);
  const plateName = el('div', 'tm-person-name', plateText);
  const plateSub = el('div', 'tm-job-dept', plateText);
  const purse = el('div', 'tc-purse', left);

  // --- Right: one question ------------------------------------------------
  const right = el('div', 'tc-right', work);
  const title = el('h2', 'tm-pane-title', right);
  title.tabIndex = -1;
  const note = el('p', 'tm-text', right);
  const pages = STEPS.map((s) => el('div', 'tc-page tc-' + s.id, right));
  const pageOf = (id: StepId): HTMLElement => pages[stepAt(id)];
  pageOf('colours').appendChild(editor.panel);
  const rules = rulesPage(pageOf('rules'), () => state.rules, (r) => { state.rules = r; fitBudget(); paintPurse(); paintChoices(); });

  // Name. The short name and the code follow the full one until edited.
  let shortEdited = false;
  let codeEdited = false;
  field(pageOf('name'), 'Team name', state.name, 28, (v) => {
    state.name = v;
    if (!shortEdited) { state.shortName = v.trim().split(/\s+/)[0] ?? ''; short.value = state.shortName; }
    if (!codeEdited) { state.code = autoCode(v); code.value = state.code; }
    paintCar();
  });
  const short = field(pageOf('name'), 'Short name', state.shortName, 16, (v) => { shortEdited = true; state.shortName = v; });
  const code = field(pageOf('name'), 'Three letters for the timing screen', state.code, 3, (v) => {
    codeEdited = true; state.code = v.toUpperCase(); paintCar();
  });
  const base = el('label', 'tc-field', pageOf('name'));
  el('span', '', base, 'Where it is based');
  const select = document.createElement('select');
  for (const n of NATIONS) {
    const o = document.createElement('option');
    o.value = o.textContent = n.name;
    select.appendChild(o);
  }
  select.value = state.baseCountry;
  select.addEventListener('change', () => { state.baseCountry = select.value; paintCar(); });
  base.appendChild(select);

  function paintCar(): void {
    plate.style.setProperty('--team', hexOf(livery.colour));
    plateName.textContent = state.name.trim() || DEFAULT_NAME;
    plateSub.textContent = (state.code || autoCode(state.name)) + ', ' + state.baseCountry;
    const ctx = mark.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, 96, 96);
    if (livery.design.mark >= 0) {
      drawMark(ctx, 48, 48, 88, livery.design.mark, hexOf(livery.colour), hexOf(livery.accent));
    } else {
      ctx.fillStyle = hexOf(livery.colour);
      ctx.beginPath();
      ctx.arc(48, 48, 44, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const engine = (): (typeof offers)[number] => offers.find((o) => o.unit.id === state.powerUnitId)!;
  const spareWith = (engineUsd: number, payUsd: number): number => state.rules.budgetUsd - factoryUsd - engineUsd - payUsd;
  const leftUsd = (): number => spareWith(engine().costUsd, state.teammate.salaryUsd);

  /** A smaller budget may not pay for what was chosen with a larger one. */
  function fitBudget(): void {
    if (leftUsd() >= KEEP_USD) return;
    state.powerUnitId = cheapest.unit.id;
    if (leftUsd() < KEEP_USD) state.teammate = agents.slice().sort((a, b) => a.salaryUsd - b.salaryUsd)[0];
  }

  /** Where the starting money goes. The last part is what builds the car. */
  function paintPurse(): void {
    purse.innerHTML = '';
    const spare = leftUsd();
    const top = el('div', 'tm-line-top', purse);
    el('span', '', top, 'You start with ' + usd(state.rules.budgetUsd));
    el('b', spare < 25_000_000 ? 'low' : '', top, usd(spare) + ' left to improve the car');
    const parts: [string, number, string][] = [
      ['Factory', factoryUsd, 'f'], ['Engine', engine().costUsd, 'e'],
      ['Teammate', state.teammate.salaryUsd, 't'], ['Left', Math.max(0, spare), 'l'],
    ];
    const track = el('div', 'tc-track', purse);
    const key = el('div', 'tc-key', purse);
    for (const [name, value, cls] of parts) {
      el('i', cls, track).style.width = value / state.rules.budgetUsd * 100 + '%';
      const k = el('span', cls, key);
      k.append(name + ' ');
      el('b', '', k, usd(value));
    }
  }

  function choice(
    host: HTMLElement, on: boolean, name: string, facts: [string, string][],
    pick: (() => void) | null, why = '', portrait?: WorldDriver,
  ): void {
    const b = btn(host, '', 'tc-choice' + (on ? ' on' : ''), () => { pick?.(); });
    b.disabled = !pick;
    b.setAttribute('aria-pressed', String(on));
    if (portrait) face(b, helmetForDriver(portrait.id), livery.colour, livery.accent);
    const words = el('span', 'tm-job-words', b);
    el('span', 'tm-job-name', words, name);
    if (why) el('span', 'tm-job-dept', words, why);
    for (const [label, value] of facts) {
      const f = el('span', 'tc-fact', b);
      el('b', '', f, value);
      el('span', '', f, label);
    }
  }

  function paintChoices(): void {
    const top = offers[0].powerMult, engines = pageOf('engine'), drivers = pageOf('teammate');
    engines.innerHTML = '';
    for (const o of offers) {
      const slower = (top / o.powerMult - 1) * 100 * TYPICAL_LAP.power;
      const paid = o.unit.id === state.powerUnitId || spareWith(o.costUsd, state.teammate.salaryUsd) >= KEEP_USD;
      choice(engines, o.unit.id === state.powerUnitId, o.unit.shortName, [
        ['a lap', slower < 0.005 ? 'Fastest' : '+' + secs(slower)],
        ['a year', o.costUsd > 0 ? usd(o.costUsd) : 'Free'],
      ], o.available && paid ? () => { state.powerUnitId = o.unit.id; refresh(); } : null,
      // The whole car, not the engine alone, so Team HQ shows the same number later.
      !o.available ? o.reason + '.' : !paid ? 'You cannot pay for this one.' : 'Breaks down in about 1 race in '
        + Math.round(1 / (NEW_TEAM_CHASSIS.failureRate + o.failureRate)));
    }
    drivers.innerHTML = '';
    for (const d of agents) {
      const paid = d === state.teammate || spareWith(engine().costUsd, d.salaryUsd) >= KEEP_USD;
      choice(drivers, d === state.teammate, d.firstName + ' ' + d.lastName, [
        ['rating', String(ratingsFor(d).rtg)], ['a year', usd(d.salaryUsd)],
      ], paid ? () => { state.teammate = d; refresh(); } : null,
      !paid ? 'You cannot pay for them.'
        : d.age + ', ' + d.nationality + (d.experience === 0 ? ', new to racing at this level' : ''), d);
    }
  }

  function paintReview(): void {
    const p = pageOf('review');
    p.innerHTML = '';
    const line = (label: string, value: string, to: StepId): void => {
      const r = el('div', 'tc-line', p);
      const words = el('div', 'tm-job-words', r);
      el('span', 'tm-job-dept', words, label);
      el('span', 'tm-job-name', words, value);
      btn(r, 'Change', 'btn ghost', () => go(stepAt(to)), 'Change: ' + label);
    };
    line('Team', state.name.trim() || DEFAULT_NAME, 'name');
    const r = state.rules;
    line('Money and rules', (r.preset === 'own' ? 'Your own' : PRESETS[r.preset].name) + ', ' + usd(r.budgetUsd)
      + (r.capUsd === null ? ', no spending limit' : ''), 'rules');
    line('Engine', engine().unit.shortName + (engine().costUsd > 0 ? ', ' + usd(engine().costUsd) + ' a year' : ', free'), 'engine');
    line('Drivers', opts.driverName + ' and ' + state.teammate.firstName + ' ' + state.teammate.lastName, 'teammate');
    el('p', 'tm-text', p, 'You start with the slowest car on the grid, or close to it. That is normal. '
      + 'You have ' + usd(leftUsd()) + ' to make it faster, and the sponsors pay after every race. '
      + 'Most new teams need three or four seasons to reach the middle of the field.');
  }

  /** Redraws what the choices changed, and keeps the keyboard on the one chosen. */
  function refresh(): void {
    const at = [...pages[step].querySelectorAll('button')].indexOf(document.activeElement as HTMLButtonElement);
    paintPurse();
    if (STEPS[step].id === 'rules') rules.paint();
    paintChoices();
    paintReview();
    if (at >= 0) pages[step].querySelectorAll('button')[at]?.focus();
  }

  // --- Moving between the steps -------------------------------------------
  const stepButtons = STEPS.map((s, i) => btn(el('li', '', bar), s.label, 'tc-step', () => go(i)));
  opts.actions.innerHTML = '';
  const backBtn = btn(opts.actions, 'Back', 'btn ghost', () => go(step - 1));
  el('div', 'spacer', opts.actions).style.flex = '1';
  const nextBtn = btn(opts.actions, 'Next', 'btn primary', () => {
    if (step < STEPS.length - 1) go(step + 1);
    else submit();
  });

  function go(to: number): void {
    step = Math.max(0, Math.min(STEPS.length - 1, to));
    pages.forEach((p, i) => { p.hidden = i !== step; });
    title.textContent = STEPS[step].title;
    note.textContent = STEPS[step].note;
    stepButtons.forEach((b, i) => {
      b.className = 'tc-step' + (i === step ? ' on' : i < step ? ' done' : '');
      if (i === step) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
    });
    backBtn.style.visibility = step === 0 ? 'hidden' : 'visible';
    nextBtn.textContent = step === STEPS.length - 1
      ? 'Enter the championship' : 'Next: ' + STEPS[step + 1].label.toLowerCase();
    paintCar();
    refresh();
    root.scrollTop = 0;
    right.scrollTop = 0;
    if (ready) title.focus({ preventScroll: true });
  }

  function submit(): void {
    const paint = editor.choice();
    const name = state.name.trim() || DEFAULT_NAME;
    opts.onSubmit({
      name,
      shortName: state.shortName.trim() || name,
      code: (state.code.trim() || autoCode(name)).toUpperCase().slice(0, 3),
      baseCountry: state.baseCountry,
      colour: paint.colour, accent: paint.accent, design: paint.design,
      powerUnitId: state.powerUnitId, teammate: state.teammate, rules: state.rules,
    });
  }

  go(0);
  ready = true;

  return {
    submit,
    back: () => { if (step === 0) return false; go(step - 1); return true; },
    dispose: () => editor.dispose(),
  };
}

/** Three letters from a team name, the way an entry list shortens one. */
function autoCode(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'TBC';
  if (words.length === 1) return words[0].slice(0, 3).toUpperCase().padEnd(3, 'X');
  return (words[0][0] + words[1][0] + (words[2]?.[0] ?? words[0][1] ?? 'X')).toUpperCase();
}

function field(
  parent: HTMLElement, label: string, value: string, max: number, onInput: (v: string) => void,
): HTMLInputElement {
  const f = el('label', 'tc-field', parent);
  el('span', '', f, label);
  const i = document.createElement('input');
  i.type = 'text';
  i.value = value;
  i.maxLength = max;
  i.autocomplete = 'off';
  i.spellcheck = false;
  i.addEventListener('input', () => onInput(i.value));
  f.appendChild(i);
  return i;
}
