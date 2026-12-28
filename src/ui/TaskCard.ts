import './school.css';

/**
 * Somebody in your ear, with one thing to do at a time.
 *
 * The driving school and the jobs in practice are both this card. Each task
 * waits until it has actually been done, and the words may change while it runs.
 */

export interface Task<T> {
  title: string;
  /** Called as this one comes up. */
  begin?: () => void;
  say: () => string;
  /** One line for when the card gets out of the way. Without it, it stays open. */
  short?: () => string;
  /** True once they have done it. Missing for something there is only to read. */
  done?: (now: T, start: T, seconds: number) => boolean;
  /** What it earned, read out before the next one. */
  won?: () => string;
}

export interface TaskCardOptions<T> {
  parent: HTMLElement;
  /** Who is talking: "Driving school". */
  label: string;
  /** What to press for "skip this", on whatever is in the player's hands. '' for a tap. */
  key: () => string;
  tasks: Task<T>[];
  end: {
    title: string;
    text: () => string;
    actions: { label: string; cls: string; key?: boolean; run: () => void }[];
  };
  /** One of them has been done, rather than skipped. */
  onWon?: () => void;
  /** All of them are over. */
  onEnd?: () => void;
}

/** How long the words stay up before the card shrinks to one line, ms. */
const READ_MS = 9000;

export class TaskCard<T extends object> {
  private readonly root: HTMLElement;
  private at = -1;
  private start: T | null = null;
  private since = 0;
  /** When the tick for the finished task goes away. */
  private praise = 0;
  /** When the words last changed, which is when there is something to read. */
  private spokeAt = 0;
  private lastWords = '';
  private lastShort = '';
  private placedAt = -1e9;
  private readonly title: HTMLElement;
  private readonly text: HTMLElement;
  private readonly count: HTMLElement;
  private readonly skip: HTMLButtonElement;

  constructor(private readonly opts: TaskCardOptions<T>) {
    this.root = document.createElement('div');
    this.root.className = 'school';
    this.root.setAttribute('role', 'status');
    const add = (tag: string, cls: string): HTMLElement => {
      const e = document.createElement(tag);
      e.className = cls;
      this.root.appendChild(e);
      return e;
    };
    this.count = add('div', 'school-count');
    this.title = add('div', 'school-title');
    this.text = add('div', 'school-text');
    this.skip = add('button', 'school-skip') as HTMLButtonElement;
    this.skip.type = 'button';
    this.skip.addEventListener('click', () => { this.skip.blur(); this.next(); });
    window.addEventListener('keydown', this.onKey);
    opts.parent.appendChild(this.root);
  }

  /** Under whatever the pit guide or race control has up at the top. */
  private place(now: number): void {
    if (now - this.placedAt < 250) return;
    this.placedAt = now;
    const strip = this.opts.parent.querySelector('.hud-controls')?.getBoundingClientRect();
    this.root.style.setProperty('--under', (strip && strip.height > 0 ? Math.round(strip.bottom + 10) : 0) + 'px');
  }

  /** Once a frame while the session is on screen. */
  update(input: T, now: number): void {
    this.place(now);
    if (this.at < 0) this.at = 0;
    this.nameKeys();
    const task = this.opts.tasks[this.at];
    if (!task) return;
    if (!this.start) this.begin(input, now);
    if (this.praise) {
      if (now > this.praise) { this.praise = 0; this.next(); }
      return;
    }
    if (task.done?.(input, this.start ?? input, (now - this.since) / 1000)) {
      this.root.classList.remove('is-small');
      this.root.classList.add('is-done');
      const won = task.won?.();
      if (won) this.text.textContent = won;
      this.praise = now + (won ? 5500 : 1100);
      this.opts.onWon?.();
      return;
    }
    // The words change if they pick up a pad half way through, or a lap is done.
    const words = task.say();
    if (words !== this.lastWords) { this.lastWords = words; this.lastShort = ''; this.spokeAt = now; }
    const small = task.short !== undefined && now - this.spokeAt > READ_MS;
    this.root.classList.toggle('is-small', small);
    const shown = small && task.short ? task.short() : words;
    if (shown !== this.lastShort) { this.lastShort = shown; this.text.textContent = shown; }
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKey);
    this.root.remove();
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.key.toLowerCase() === 'k' && !e.repeat) this.press();
  };

  /** The K key, or its button on a pad: past this one, or on from the last. */
  press(): void {
    if (this.at < this.opts.tasks.length) this.next();
    else this.opts.end.actions.find((a) => a.key)?.run();
  }

  /** Writes the key on the buttons that have one, whenever it changes. */
  private nameKeys(): void {
    const key = this.opts.key();
    for (const b of this.root.querySelectorAll<HTMLElement>('[data-keyed]')) {
      const text = b.dataset.keyed + (key ? ' · ' + key : '');
      if (b.textContent !== text) b.textContent = text;
    }
  }

  private begin(input: T, now: number): void {
    const task = this.opts.tasks[this.at];
    task.begin?.();
    this.start = { ...input };
    this.since = now;
    this.spokeAt = now;
    this.root.classList.remove('is-done', 'is-small');
    this.count.textContent = this.opts.label
      + (this.opts.tasks.length > 1 ? ' · ' + (this.at + 1) + ' of ' + this.opts.tasks.length : '');
    this.title.textContent = task.title;
    this.skip.dataset.keyed = task.done ? 'Skip this' : 'Got it';
    this.nameKeys();
  }

  private next(): void {
    if (this.at >= this.opts.tasks.length) return;
    this.at = Math.max(0, this.at) + 1;
    this.start = null;
    this.praise = 0;
    this.lastWords = '';
    this.lastShort = '';
    if (this.at < this.opts.tasks.length) return;
    const { end } = this.opts;
    this.opts.onEnd?.();
    this.root.classList.remove('is-done', 'is-small');
    this.root.classList.add('is-over');
    this.count.textContent = this.opts.label;
    this.title.textContent = end.title;
    this.text.textContent = end.text();
    this.skip.remove();
    const row = document.createElement('div');
    row.className = 'school-actions';
    for (const a of end.actions) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn ' + a.cls;
      b.textContent = a.label;
      if (a.key) b.dataset.keyed = a.label;
      b.addEventListener('click', a.run);
      row.appendChild(b);
    }
    this.root.appendChild(row);
  }
}
