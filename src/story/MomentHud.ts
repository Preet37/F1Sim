import './moments.css';
import { button, el } from '../ui/frontendKit';
import type { MomentResult } from './contracts';
import { COUNT_S, READY_S, type GoalView } from './MomentDirector';
import { ORDINALS, type NeedPlace } from './season';
import type { Chapter } from './types';

/**
 * What the story puts on the screen around a race: the brief while it loads,
 * the title and the count when it starts, the goals while it goes on, the words
 * over the slow-down lap, and how it went.
 *
 * The goals live inside the race HUD, so they come and go with it. The rest
 * stands on its own.
 */

const MARK: Record<GoalView['state'], string> = { on: '✓', off: '', done: '✓', missed: '✕' };
export const TITLE_S = 4.2;

export class MomentHud {
  private readonly goals: HTMLElement;
  private readonly rows: { root: HTMLElement; mark: HTMLElement; label: HTMLElement; note: HTMLElement; key: string }[] = [];
  private readonly title: HTMLElement;
  private readonly count: HTMLElement;
  private readonly words: HTMLElement;
  private brief: HTMLElement | null = null;
  private card: HTMLElement | null = null;
  private placedAt = -1e9;
  private counted = -1;

  /** `app` is the page, `hud` the race HUD's own element, `loading` the loading screen. */
  constructor(
    private readonly app: HTMLElement, hud: HTMLElement, loading: HTMLElement,
    private readonly number: number, private readonly chapter: Chapter,
  ) {
    this.brief = el('div', 'moment-brief', loading);
    el('div', 'moment-number', this.brief, 'Chapter ' + number + ' · ' + chapter.title);
    el('div', 'moment-name', this.brief, chapter.moment.title);
    el('div', 'moment-text', this.brief, chapter.moment.brief);
    loading.classList.add('has-brief');

    this.goals = el('div', 'moment-goals', hud);
    this.goals.setAttribute('aria-label', 'What to do');
    this.goals.hidden = true;
    this.title = el('div', 'moment-title', app);
    this.title.hidden = true;
    this.count = el('div', 'moment-count', app);
    this.count.setAttribute('role', 'status');
    this.count.hidden = true;
    this.words = el('div', 'moment-words', app);
    this.words.setAttribute('role', 'status');
    this.words.hidden = true;
  }

  /** The race is on the screen. */
  begin(goal: string): void {
    this.dropBrief();
    el('div', 'moment-number', this.title, this.number + ' · ' + this.chapter.title);
    el('div', 'moment-name', this.title, this.chapter.moment.title);
    el('div', 'moment-text', this.title, goal);
    this.title.classList.toggle('is-grid', this.chapter.moment.start === 'grid');
    this.title.hidden = false;
  }

  private dropBrief(): void {
    this.brief?.parentElement?.classList.remove('has-brief');
    this.brief?.remove();
    this.brief = null;
  }

  /** Once a frame. `handover` is the seconds until the player has the car, `t` those since the start. */
  update(goals: readonly GoalView[], started: boolean, handover: number, t: number, now: number): void {
    // The start lights hang where the goals go.
    this.goals.hidden = !started;
    if (!this.title.hidden && t > TITLE_S) this.title.hidden = true;
    const grid = this.chapter.moment.start === 'grid';
    const n = handover > 0 ? (handover <= COUNT_S ? Math.ceil(handover) : -1) : grid || t > READY_S + 1.4 ? -1 : 0;
    if (n !== this.counted) {
      this.counted = n;
      this.count.hidden = n < 0;
      this.count.classList.toggle('is-go', n === 0);
      this.count.replaceChildren();
      el('b', '', this.count, n === 0 ? 'Yours' : String(n));
      if (n > 0) el('span', '', this.count, 'You have the car in');
    }
    goals.forEach((g, i) => this.row(g, i));
    if (now - this.placedAt < 250) return;
    this.placedAt = now;
    // Under whatever race control has up at the top.
    const strip = this.app.querySelector('.hud-controls')?.getBoundingClientRect();
    this.goals.style.setProperty('--under', (strip && strip.height > 0 ? Math.round(strip.bottom + 10) : 0) + 'px');
  }

  private row(g: GoalView, i: number): void {
    let r = this.rows[i];
    if (!r) {
      const root = el('div', 'moment-goal' + (i === 0 ? ' is-main' : ''), this.goals);
      r = this.rows[i] = {
        root, mark: el('span', 'moment-mark', root), label: el('span', 'moment-label', root), note: el('span', 'moment-note', root), key: '',
      };
      r.mark.setAttribute('aria-hidden', 'true');
    }
    const key = g.state + '|' + g.label + '|' + g.note;
    if (key === r.key) return;
    r.key = key;
    r.root.dataset.state = g.state;
    r.mark.textContent = MARK[g.state];
    r.label.textContent = g.label;
    r.note.textContent = g.note;
  }

  /** Something said while there is no radio card to say it on. `racing` keeps it off the road. */
  say(who: string, text: string, racing = false): void {
    this.words.classList.toggle('is-racing', racing);
    this.words.replaceChildren();
    el('b', '', this.words, who);
    el('span', '', this.words, text);
    this.words.hidden = false;
  }
  hush(): void { this.words.hidden = true; }

  /** How it went, and what now. */
  result(goals: readonly GoalView[], r: MomentResult, out: string, on: { next: () => void; again: () => void }): void {
    this.title.hidden = this.count.hidden = this.goals.hidden = true;
    this.hush();
    const { moment } = this.chapter;
    const veil = el('div', 'moment-over screen', this.app);
    this.card = veil;
    veil.setAttribute('role', 'dialog');
    veil.setAttribute('aria-modal', 'true');
    veil.setAttribute('aria-label', 'How it went');
    const box = el('div', 'moment-result', veil);
    el('div', 'moment-number', box, this.number + ' · ' + moment.title);
    el('div', 'moment-head', box, headline(r, moment.start === 'lap', out));
    const list = el('div', 'moment-list', box);
    for (const [i, g] of goals.entries()) {
      const row = el('div', 'moment-goal' + (i === 0 ? ' is-main' : ''), list);
      row.dataset.state = g.state;
      el('span', 'moment-mark', row, MARK[g.state]).setAttribute('aria-hidden', 'true');
      el('span', 'moment-label', row, g.label);
      el('span', 'moment-note', row, g.state === 'done' ? 'Done' : 'Not this time');
    }
    el('div', 'moment-text', box, r.goal ? 'The story goes on from here.' : 'The story goes on either way. It will just go differently.');
    const actions = el('div', 'moment-actions', box);
    const next = button('btn primary', actions, on.next);
    next.textContent = 'Continue';
    const again = button('btn secondary', actions, on.again);
    again.textContent = 'Try again';
    next.focus({ preventScroll: true });
  }

  get resultShown(): boolean { return this.card !== null; }

  dispose(): void {
    this.dropBrief();
    for (const e of [this.goals, this.title, this.count, this.words, this.card]) e?.remove();
  }
}

/** Plain words for the end of a race. */
export function headline(r: MomentResult, lap: boolean, out: string): string {
  if (r.place === null) return out ? 'Out of the race' : 'Not home in time';
  if (lap) return out || 'You start ' + nth(r.place);
  return r.place === 1 ? 'You won' : 'You finished ' + nth(r.place);
}

export function nth(n: number): string {
  const known = ORDINALS[n as NeedPlace];
  if (known) return known;
  const t = n % 100;
  return n + (t > 10 && t < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
}
