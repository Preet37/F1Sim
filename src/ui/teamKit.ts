import './myteam.css';
import { el } from './frontendKit';
import { ask } from './Dialog';
import type { Career } from '../career/Career';
import { AMBITION, DEPARTMENT_NAME, type DepartmentId, type UpgradeProject } from '../career/MyTeam';
import { getCircuit } from '../data/tracks/circuits';
import type { HelmetDesign } from '../career/Identity';
import { driverPicture } from './people/Portrait';

/** Parts shared by the screens an owner runs the team from. */

export { el };

export const hexOf = (c: number): string => '#' + (c >>> 0).toString(16).padStart(6, '0').slice(-6);

/** A team colour that shows on a dark card: a black car still needs a visible bar. */
export function barColour(c: number): string {
  const rgb = [c >> 16 & 255, c >> 8 & 255, c & 255];
  const light = 0.3 * rgb[0] + 0.59 * rgb[1] + 0.11 * rgb[2];
  if (light >= 78) return hexOf(c);
  const k = (78 - light) / (255 - light);
  const [r, g, b] = rgb.map((v) => Math.round(v + (255 - v) * k));
  return hexOf(r << 16 | g << 8 | b);
}

/** Money the way it is said out loud. */
export function usd(v: number): string {
  const m = Math.abs(v) / 1e6;
  const text = m >= 100 ? m.toFixed(0) : m.toFixed(1);
  return (v < 0 ? '−$' : '$') + text.replace(/\.0$/, '') + 'M';
}

export const nth = (n: number): string => {
  const t = n % 100;
  return n + (t >= 11 && t <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
};

export const races = (n: number): string => n + (n === 1 ? ' race' : ' races');

/** A lap-time difference. Hundredths, because upgrades are worth tenths. */
export const secs = (s: number): string => Math.abs(s).toFixed(2) + ' s';

export function btn(
  parent: HTMLElement, label: string, cls: string, onClick: () => void, name?: string,
): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = cls;
  b.textContent = label;
  if (name) b.setAttribute('aria-label', name);
  b.addEventListener('click', onClick);
  parent.appendChild(b);
  return b;
}

export function card(parent: HTMLElement, title: string, cls = '', note = ''): HTMLElement {
  const c = el('section', 'tm-card' + (cls ? ' ' + cls : ''), parent);
  if (title) {
    const head = el('div', 'tm-card-head', c);
    el('h2', 'tm-card-title', head, title);
    if (note) el('div', 'tm-card-note', head, note);
  }
  return c;
}

/** A level or a share. `tone` colours it only when it means trouble or success. */
export function meter(parent: HTMLElement, share: number, tone = ''): HTMLElement {
  const m = el('div', 'tm-meter' + (tone ? ' ' + tone : ''), parent);
  const s = el('span', '', m);
  s.style.width = Math.max(0, Math.min(1, share)) * 100 + '%';
  return m;
}

export function pips(parent: HTMLElement, done: number, of: number): HTMLElement {
  const p = el('div', 'tm-pips', parent);
  for (let i = 0; i < of; i++) el('i', i < done ? 'on' : '', p);
  return p;
}

/** A driver in the team's suit. Drivers are shown by helmet: they are real people. */
export function face(parent: HTMLElement, helmet: HelmetDesign, colour: number, accent: number): void {
  const box = el('span', 'tm-face', parent);
  box.setAttribute('aria-hidden', 'true');
  box.appendChild(driverPicture(helmet, { suit: colour, accent, crop: 'face' }));
}

/** The first race a job's part will be on the car for. */
export function readyFor(career: Career, roundsLeft: number): string {
  const next = career.calendar[career.round + roundsLeft];
  return next ? getCircuit(next).name : 'next season';
}

export function jobName(p: UpgradeProject): string {
  return AMBITION[p.ambition].name + (p.efficiency ? ' for less drag' : '');
}

export const departmentName = (id: DepartmentId): string => DEPARTMENT_NAME[id];

type Outcome = { ok: boolean; reason: string; needsConfirmation?: boolean };

/**
 * Spends money, and asks first when it would break the season's spending limit.
 * The question names the penalty, which is what makes it a decision.
 */
export async function commit(
  run: (opts: { allowBreach?: boolean }) => Outcome, onDone: () => void, say: (text: string) => void,
): Promise<void> {
  let r = run({});
  if (!r.ok && r.needsConfirmation) {
    if (!await ask('This breaks the spending limit', r.reason, 'Spend it anyway')) return;
    r = run({ allowBreach: true });
  }
  if (r.ok) onDone();
  else say(r.reason);
}
