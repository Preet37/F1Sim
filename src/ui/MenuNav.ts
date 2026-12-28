/**
 * Getting round the menus without a mouse.
 *
 * Arrow keys, a D-pad or a left stick move between the things on screen; Enter
 * or the pad's bottom button presses them; Escape or the right-hand button goes
 * back; the shoulder buttons change tab; the right stick scrolls.
 *
 * Movement is by where things ARE, not by their order in the page, so pressing
 * right goes to the thing on the right.
 */

export interface MenuNavOptions {
  /** The screen the player is looking at. Ignored while a dialog is open. */
  screen: () => HTMLElement;
  /** False while the car is being driven. */
  active: () => boolean;
  /** A pad has just been used, so the game can speak its language. */
  onPad?: () => void;
  /** True while the stick is being calibrated, and is not for getting about. */
  stickBusy?: () => boolean;
}

type Dir = 'up' | 'down' | 'left' | 'right';

const FOCUSABLE = 'button, summary, input, select, textarea, a[href], [tabindex="0"]';

// Standard gamepad layout.
const PAD = { a: 0, b: 1, lb: 4, rb: 5, up: 12, down: 13, left: 14, right: 15 } as const;
const FIRST_REPEAT_MS = 380;
const REPEAT_MS = 120;

export class MenuNav {
  /**
   * A screen that is a row of things (the paddock's teams) can take left and
   * right for itself. Cleared whenever a new screen is built.
   */
  sideways: ((step: -1 | 1) => void) | null = null;

  private held: Dir | null = null;
  private nextRepeat = 0;
  private down = new Set<string>();
  /** Buttons already down when a menu opened belong to the car, not to the menu. */
  private wasActive = false;

  constructor(private readonly opts: MenuNavOptions) {
    window.addEventListener('keydown', (e) => this.onKey(e));
    window.addEventListener('pointermove', () => document.documentElement.classList.remove('pad-nav'));
  }

  /** Once a frame. Browsers only report a gamepad to whoever asks. */
  poll(now: number): void {
    const active = this.opts.active();
    const pads = (navigator.getGamepads?.() ?? []).filter((p): p is Gamepad => !!p && p.connected);
    const was = this.down;
    this.down = new Set();
    let dir: Dir | null = null;
    let scroll = 0;
    for (const p of pads) {
      p.buttons.forEach((b, i) => { if (b.pressed) this.down.add(p.index + ':' + i); });
      // A wheel sits wherever it was left, so only a proper pad's sticks count.
      const stick = p.mapping === 'standard';
      const [x = 0, y = 0, , ry = 0] = stick && !this.opts.stickBusy?.() ? p.axes : [];
      const on = (i: number): boolean => !!p.buttons[i]?.pressed && stick;
      dir ??= on(PAD.up) || y < -0.6 ? 'up' : on(PAD.down) || y > 0.6 ? 'down'
        : on(PAD.left) || x < -0.6 ? 'left' : on(PAD.right) || x > 0.6 ? 'right' : null;
      if (Math.abs(ry) > 0.25) scroll = ry;
    }
    const opened = active && !this.wasActive;
    this.wasActive = active;
    if (!active || opened) { this.held = dir; this.nextRepeat = Infinity; return; }

    if (dir !== this.held) {
      this.held = dir;
      this.nextRepeat = now + FIRST_REPEAT_MS;
      if (dir) { this.opts.onPad?.(); this.press(dir); }
    } else if (dir && now >= this.nextRepeat) {
      this.nextRepeat = now + REPEAT_MS;
      this.press(dir);
    }
    if (scroll) this.scroller()?.scrollBy(0, scroll * 18);

    for (const id of this.down) {
      if (was.has(id)) continue;
      this.opts.onPad?.();
      const button = Number(id.split(':')[1]);
      if (button === PAD.a) this.activate();
      else if (button === PAD.b) this.back();
      else if (button === PAD.lb || button === PAD.rb) this.tab(button === PAD.lb ? -1 : 1);
    }
  }

  private press(dir: Dir): void {
    document.documentElement.classList.add('pad-nav');
    const at = document.activeElement;
    const step = dir === 'left' ? -1 : dir === 'right' ? 1 : 0;
    // A slider or a list is changed in place.
    if (step && at instanceof HTMLInputElement && at.type === 'range') {
      if (step > 0) at.stepUp(); else at.stepDown();
      at.dispatchEvent(new Event('input', { bubbles: true }));
      at.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    if (step && at instanceof HTMLSelectElement) {
      const to = Math.min(at.options.length - 1, Math.max(0, at.selectedIndex + step));
      if (to !== at.selectedIndex) { at.selectedIndex = to; at.dispatchEvent(new Event('change', { bubbles: true })); }
      return;
    }
    this.move(dir);
  }

  private onKey(e: KeyboardEvent): void {
    // The Escape `back` sends to a dialog comes past here too.
    if (!e.isTrusted) return;
    if (!this.opts.active() || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') { e.preventDefault(); this.back(); return; }
    const dir = ({ ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' } as Record<string, Dir>)[e.key];
    if (!dir) return;
    // Typing, sliders and lists keep their own arrow keys.
    const t = e.target as HTMLElement | null;
    if (t instanceof HTMLSelectElement || t instanceof HTMLTextAreaElement || t?.isContentEditable) return;
    if (t instanceof HTMLInputElement && (t.type === 'range' || t.type === 'radio' || dir === 'left' || dir === 'right')) return;
    e.preventDefault();
    this.move(dir);
  }

  /** The dialog on top, if there is one, otherwise the screen. */
  private root(): HTMLElement {
    const dialogs = [...document.querySelectorAll<HTMLElement>('[aria-modal="true"]')].filter(shown);
    return dialogs[dialogs.length - 1] ?? this.opts.screen();
  }

  private move(dir: Dir): void {
    const root = this.root();
    const at = document.activeElement as HTMLElement | null;
    const inside = !!at && at !== document.body && root.contains(at) && shown(at);
    if (this.sideways && (dir === 'left' || dir === 'right') && !at?.closest('.actionbar')) {
      this.sideways(dir === 'left' ? -1 : 1);
      return;
    }
    const all = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)]
      .filter((e) => e !== at && !(e as HTMLButtonElement).disabled && shown(e));
    const to = inside ? nearest(at.getBoundingClientRect(), all, dir)
      : root.querySelector<HTMLElement>('[aria-selected="true"], [data-first]') ?? all.find((e) => !e.classList.contains('navback')) ?? all[0];
    if (to) focus(to);
    else if (dir === 'up' || dir === 'down') this.scroller()?.scrollBy({ top: dir === 'up' ? -160 : 160, behavior: 'smooth' });
  }

  private activate(): void {
    document.documentElement.classList.add('pad-nav');
    const at = document.activeElement as HTMLElement | null;
    if (at && at !== document.body && this.root().contains(at) && shown(at)) { at.click(); return; }
    this.move('down');
  }

  private back(): void {
    const root = this.root();
    if (root.getAttribute('aria-modal') === 'true') {
      // A dialog knows for itself what "never mind" means.
      (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      return;
    }
    root.querySelector<HTMLElement>('.navback')?.click();
  }

  private tab(step: -1 | 1): void {
    const tabs = [...this.root().querySelectorAll<HTMLElement>('[role="tab"]')].filter(shown);
    if (tabs.length > 1) {
      const at = Math.max(0, tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true'));
      const to = tabs[(at + step + tabs.length) % tabs.length];
      to.click();
      const now = [...this.root().querySelectorAll<HTMLElement>('[role="tab"][aria-selected="true"]')][0];
      if (now) focus(now);
    } else this.sideways?.(step);
  }

  private scroller(): HTMLElement | null {
    const root = this.root();
    return [root, ...root.querySelectorAll<HTMLElement>('*')]
      .find((e) => e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY)) ?? null;
  }
}

/**
 * Makes a box that can be clicked into one that can also be tabbed to, pressed
 * with Enter or Space, and read out as a choice.
 */
export function pressable(el: HTMLElement, onPress: () => void): void {
  el.setAttribute('role', 'button');
  el.tabIndex = 0;
  if (el.classList.contains('selected')) el.setAttribute('aria-pressed', 'true');
  el.addEventListener('click', onPress);
  el.addEventListener('keydown', (e) => {
    if (e.target !== el || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    onPress();
  });
}

function focus(e: HTMLElement): void {
  e.focus({ preventScroll: true });
  e.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function shown(e: HTMLElement): boolean {
  const r = e.getBoundingClientRect();
  return r.width > 2 && r.height > 2 && getComputedStyle(e).visibility !== 'hidden';
}

/** The closest thing in that direction, strongly preferring one that lines up. */
function nearest(from: DOMRect, all: HTMLElement[], dir: Dir): HTMLElement | null {
  const flat = dir === 'left' || dir === 'right';
  const sign = dir === 'right' || dir === 'down' ? 1 : -1;
  const span = (r: DOMRect, along: boolean): [number, number] => (along === flat ? [r.left, r.right] : [r.top, r.bottom]);
  const [a0, a1] = span(from, true);
  const [b0, b1] = span(from, false);
  let best: HTMLElement | null = null;
  let least = Infinity;
  for (const e of all) {
    const r = e.getBoundingClientRect();
    const [c0, c1] = span(r, true);
    const [d0, d1] = span(r, false);
    if (sign * ((c0 + c1) / 2 - (a0 + a1) / 2) < 3) continue;
    const ahead = Math.max(0, sign > 0 ? c0 - a1 : a0 - c1);
    const overlap = Math.min(b1, d1) - Math.max(b0, d0);
    // Side by side things that overlap along the way are the next row, not this one.
    if (flat && overlap < 0 && ahead === 0) continue;
    const aside = overlap > 0 ? 0 : -overlap;
    const score = ahead + aside * 3 + Math.abs((d0 + d1) / 2 - (b0 + b1) / 2) * 0.15;
    if (score < least) { least = score; best = e; }
  }
  return best;
}
