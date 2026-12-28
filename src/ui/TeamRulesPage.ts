import { btn, el, usd } from './teamKit';
import { prizeMoneyFor } from '../career/MyTeam';
import {
  BUDGETS, BUDGET_MAX_USD, BUDGET_MIN_USD, BUDGET_STEP_USD, CAP_MAX_USD, CAP_MIN_USD, PRESETS, REAL_SEASON,
  type Inspectors, type PrizeShare, type Rivals, type Speed, type TeamRules,
} from '../career/TeamRules';

/**
 * The money and the rules of a new team.
 *
 * Three ready-made answers on top, and everything they are made of below. Each part says in
 * one line what it does, and touching one makes the whole your own.
 */
export interface RulesPage { paint(): void }

type Choice<T> = readonly (readonly [T, string])[];

/** The last place on the grid of a career with a team of your own. */
const LAST = 12;

export function rulesPage(host: HTMLElement, read: () => TeamRules, write: (r: TeamRules) => void): RulesPage {
  const presets = el('div', 'tr-presets', host), list = el('div', 'tr-list', host);
  const same = (a: TeamRules, b: Readonly<TeamRules>): boolean =>
    a.budgetUsd === b.budgetUsd && a.capUsd === b.capUsd && a.speed === b.speed && a.prize === b.prize && a.inspectors === b.inspectors
    && a.rivals === b.rivals;

  const change = (part: Partial<TeamRules>): void => {
    const next = { ...read(), ...part };
    const known = Object.values(PRESETS).find((p) => same(next, p.rules));
    next.preset = known ? known.rules.preset : 'own';
    write(next);
  };

  function row(name: string, value: string): { root: HTMLElement; value: HTMLElement; note: (text: string) => void } {
    const root = el('div', 'tr-row', list), top = el('div', 'tr-top', root);
    el('span', 'tr-name', top, name);
    const v = el('b', 'tr-value', top, value);
    let line: HTMLElement | null = null;
    return { root, value: v, note: (text) => { (line ??= el('p', 'tr-note', root)).textContent = text; } };
  }

  function pick<T>(parent: HTMLElement, name: string, of: Choice<T>, now: T, take: (v: T) => void): void {
    const seg = el('div', 'tm-seg', parent);
    seg.setAttribute('role', 'group');
    seg.setAttribute('aria-label', name);
    for (const [v, label] of of) {
      const b = btn(seg, label, v === now ? 'on' : '', () => take(v), name + ': ' + label);
      b.setAttribute('aria-pressed', String(v === now));
    }
  }

  /** Moves without painting the page again: that would take the handle out of the player's hand. */
  function slide(parent: HTMLElement, name: string, lo: number, hi: number, now: number, moved: (v: number) => void): void {
    const input = document.createElement('input');
    input.type = 'range';
    input.className = 'tr-slider';
    Object.assign(input, { min: String(lo), max: String(hi), step: String(BUDGET_STEP_USD), value: String(now) });
    input.setAttribute('aria-label', name);
    const show = (v: number): void => {
      input.style.setProperty('--at', (v - lo) / (hi - lo) * 100 + '%');
      input.setAttribute('aria-valuetext', usd(v));
    };
    show(now);
    input.addEventListener('input', () => { const v = Number(input.value); show(v); moved(v); paintPresets(); });
    input.addEventListener('change', paint);
    parent.appendChild(input);
  }

  function paintPresets(): void {
    const r = read(), at = [...presets.children].indexOf(document.activeElement as HTMLElement);
    presets.innerHTML = '';
    const one = (name: string, note: string, on: boolean, go: () => void): void => {
      const b = btn(presets, '', 'tr-preset' + (on ? ' on' : ''), go);
      b.setAttribute('aria-pressed', String(on));
      el('span', 'tm-job-name', b, name);
      el('span', 'tm-job-dept', b, note);
    };
    for (const p of Object.values(PRESETS)) one(p.name, p.note, r.preset === p.rules.preset, () => { write({ ...p.rules }); paint(); });
    one('Your own', r.preset === 'own' ? 'You have changed something below.' : 'Change anything below.', r.preset === 'own', () => {
      write({ ...read(), preset: 'own' });
      paint();
      list.querySelector<HTMLElement>('button, input')?.focus();
    });
    if (at >= 0) (presets.children[at] as HTMLElement).focus({ preventScroll: true });
  }

  function paintList(): void {
    const r = read(), at = [...list.querySelectorAll('button, input')].indexOf(document.activeElement as HTMLElement);
    list.innerHTML = '';
    const set = (part: Partial<TeamRules>): void => { change(part); paint(); };

    const money = row('Money on the first day', usd(r.budgetUsd));
    pick(money.root, 'Money on the first day', BUDGETS.map((b) => [b.usd, b.name] as const), r.budgetUsd, (v) => set({ budgetUsd: v }));
    slide(money.root, 'Money on the first day', BUDGET_MIN_USD, BUDGET_MAX_USD, r.budgetUsd, (v) => { change({ budgetUsd: v }); money.value.textContent = usd(v); });
    money.note('It pays for the factory, the engine and your teammate first. What is left builds the car.');

    const cap = row('Spending limit', r.capUsd === null ? 'None' : usd(r.capUsd) + ' a season');
    pick(cap.root, 'Spending limit', [[true, 'On'], [false, 'Off']], r.capUsd !== null, (on) => set({ capUsd: on ? REAL_SEASON.capUsd : null }));
    if (r.capUsd !== null) {
      slide(cap.root, 'Spending limit', CAP_MIN_USD, CAP_MAX_USD, r.capUsd, (v) => { change({ capUsd: v }); cap.value.textContent = usd(v) + ' a season'; });
    }
    cap.note(r.capUsd === null ? 'You may spend everything you have on the car.'
      : 'Wages, buildings and upgrades count. Going over it costs a fine and points.');

    const speed = row('How long upgrades take', '');
    pick<Speed>(speed.root, 'How long upgrades take', [['slow', 'Long'], ['normal', 'Normal'], ['fast', 'Short']], r.speed, (v) => set({ speed: v }));
    speed.note(r.speed === 'slow' ? 'Every upgrade takes half as long again.'
      : r.speed === 'fast' ? 'Every upgrade is ready in a little over half the time.' : 'A small upgrade takes about 2 races, a big one most of a season.');

    const others = row('The other teams', '');
    pick<Rivals>(others.root, 'The other teams', [['still', 'Wait'], ['normal', 'Improve'], ['fast', 'Improve fast']], r.rivals, (v) => set({ rivals: v }));
    others.note(r.rivals === 'still' ? 'Their cars only change in the winter.'
      : r.rivals === 'fast' ? 'They bring large new parts all year. Standing still costs you places.' : 'They bring new parts during the year, as you do.');

    const prize = row('Prize money', '');
    pick<PrizeShare>(prize.root, 'Prize money', [['equal', 'Equal'], ['normal', 'Normal'], ['winners', 'Winners take more']], r.prize, (v) => set({ prize: v }));
    prize.note(r.prize === 'equal' ? 'Every team gets the same, ' + usd(prizeMoneyFor(1, r)) + ' a year.'
      : 'First place gets ' + usd(prizeMoneyFor(1, r)) + ' a year, last place ' + usd(prizeMoneyFor(LAST, r)) + '.');

    const strict = row('Inspectors', '');
    pick<Inspectors>(strict.root, 'Inspectors', [['relaxed', 'Relaxed'], ['normal', 'Normal'], ['strict', 'Strict']], r.inspectors, (v) => set({ inspectors: v }));
    strict.note(r.inspectors === 'relaxed' ? 'New parts fail the check half as often, and penalties are half as big.'
      : r.inspectors === 'strict' ? 'New parts fail the check more often, and penalties are bigger.' : 'About 1 new part in 10 fails the check.');

    if (at >= 0) [...list.querySelectorAll<HTMLElement>('button, input')][at]?.focus({ preventScroll: true });
  }

  function paint(): void { paintPresets(); paintList(); }
  return { paint };
}
