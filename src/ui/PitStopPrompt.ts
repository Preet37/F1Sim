import { type CompoundId } from '../data/tires';
import type { CarEntry } from '../race/CarEntry';
import {
  cyclePitCompound, pitSheet, setPitCompound, setPitRepair, togglePitRepair,
  type PitSheet, type RepairChoice,
} from '../race/PitStop';
import type { RaceEngine } from '../race/RaceEngine';
import type { PitBindingHints } from '../input/InputController';

/**
 * The pit stop, made a decision instead of a surprise.
 *
 * Before this, pressing PIT meant driving down the lane and finding out
 * afterwards what had been bolted on. Tyre choice is the biggest strategic
 * lever in a Grand Prix and the player's was the one car in the field that
 * could not pull it.
 *
 * THREE THINGS SHAPED THIS FILE, AND ALL THREE ARE FAULTS IT USED TO HAVE.
 *
 * 1. IT IS A RENDER, NOT A MEMORY. Every string and every highlight comes from
 *    one call to `pitSheet`, which reads the engine. The old version toggled a
 *    `selected` class inside a click handler and computed its status line
 *    separately, so the tile that looked chosen and the tyre that was going on
 *    the car were two different facts kept in step by hand — and they came
 *    apart. Nothing in this file decides what the stop is; it draws what the
 *    engine says the stop is.
 *
 * 2. IT IS OPERABLE WITHOUT A POINTER. "How is the user supposed to choose the
 *    tire compound when they are racing? I can't just move my cursor and click
 *    something." Correct. The keyboard, the gamepad and a wheel all drive it
 *    through `InputController`, the same layer the throttle arrives on, and the
 *    bindings are printed on the panel because a control nobody can find is not
 *    a control. The tiles remain tappable for a touchscreen.
 *
 * 3. IT LIVES IN THE RAIL. It used to be absolutely positioned over the left of
 *    the screen and drew straight across the top of the radio card. It is now a
 *    child of the notice column, so the layout engine — not a pair of hand-tuned
 *    `bottom` values — guarantees the two stack.
 *
 * It does NOT pause the race. A pit stop happens at racing speed and the whole
 * point of calling it a lap early is that the decision is made while driving.
 */

/** Left alone this long, the sheet folds. The crew's own choice stands. */
const SHEET_OPEN_MS = 9000;

export class PitStopPrompt {
  readonly root: HTMLElement;

  /** Called when the driver waves the stop off from the panel. */
  onCancel: (() => void) | null = null;

  private readonly note: HTMLElement;
  private readonly tyreRow: HTMLElement;
  private readonly noseLabel: HTMLElement;
  private readonly noseRow: HTMLElement;
  private readonly warning: HTMLElement;
  private readonly status: HTMLElement;
  private readonly hintRow: HTMLElement;
  private readonly confirmBtn: HTMLElement;
  private readonly cancelBtn: HTMLElement;
  private readonly slim: HTMLElement;

  private car: CarEntry | null = null;
  private shown = false;
  /** Down to one line: the driver has chosen, or has better things to do. */
  private folded = false;
  /** When the full sheet folds itself away, ms. */
  private foldAt = 0;
  /** The compound ids the row is currently built for, so it rebuilds rarely. */
  private builtFor = '';
  private hintFor = '';

  private readonly tiles = new Map<HTMLElement, CompoundId>();
  private readonly noseButtons: { el: HTMLElement; value: RepairChoice; label: HTMLElement }[] = [];

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'pitprompt hidden';

    const head = el('pitprompt-head', this.root);
    el('pitprompt-title', head, 'Choose your tyres');
    this.cancelBtn = button('pitprompt-wave', head, 'Cancel stop');
    tap(this.cancelBtn, () => this.onCancel?.());

    this.note = el('pitprompt-note', this.root);
    this.tyreRow = el('pitprompt-tyres', this.root);

    this.noseLabel = el('pitprompt-noselabel', this.root, 'FRONT WING');
    this.noseRow = el('pitprompt-nose', this.root);

    this.warning = el('pitprompt-warn', this.root);
    this.warning.style.display = 'none';

    this.status = el('pitprompt-status', this.root);

    const foot = el('pitprompt-foot', this.root);
    this.hintRow = el('pitprompt-hints', foot);
    this.confirmBtn = button('pitprompt-confirm', foot, 'Fit these');
    tap(this.confirmBtn, () => this.fold());

    // What is left once it is chosen.
    this.slim = button('pitprompt-slim', this.root);
    tap(this.slim, () => this.unfold());

    parent.appendChild(this.root);
  }

  get visible(): boolean {
    return this.shown;
  }

  /**
   * Draws the sheet for the stop that is about to happen.
   *
   * Safe on every frame: the tile row is rebuilt only when the set of compounds
   * on offer changes, and everything else is a guarded text or class write.
   * `Hud.update` runs at 60fps beside twenty simulated cars, so this cannot
   * allocate or reflow per frame.
   */
  render(engine: RaceEngine, car: CarEntry, hints: PitBindingHints): void {
    this.car = car;
    if (!this.shown) this.unfold();
    if (!this.folded && performance.now() > this.foldAt) this.fold();
    const sheet = pitSheet(engine, car);

    const key = sheet.tiles.map((t) => t.id).join('/');
    if (key !== this.builtFor) {
      this.builtFor = key;
      this.buildTiles(sheet);
    }
    const hintKey = hints.tyre + '|' + hints.repair + '|' + hints.confirm + '|' + hints.cancel;
    if (hintKey !== this.hintFor) {
      this.hintFor = hintKey;
      this.buildHints(hints);
    }

    setText(this.note, sheet.note);
    setText(this.noseLabel, sheet.wingLabel);
    setText(this.status, sheet.status);
    const fit = sheet.tiles.find((t) => t.selected);
    if (fit) {
      setText(this.slim, fit.name + ' tyres are ready. ' + (hints.tyre === 'Tap' ? 'Tap' : 'Press ' + hints.tyre) + ' to change.');
      this.slim.style.setProperty('--chip', fit.colour);
    }
    // The front wing is only a question when there is something wrong with it.
    this.root.classList.toggle('wing-ok', !sheet.wingWorn);

    for (const [element, id] of this.tiles) {
      const tile = sheet.tiles.find((t) => t.id === id);
      if (!tile) continue;
      setClass(element, 'pitchip'
        + (tile.selected ? ' selected' : '')
        + (tile.used ? ' is-used' : '')
        + (tile.recommended ? ' is-crew' : ''));
    }
    for (const b of this.noseButtons) {
      const opt = sheet.repairs.find((r) => r.value === b.value);
      setClass(b.el, 'pitnose' + (opt?.selected ? ' selected' : ''));
      if (opt) setText(b.label, opt.label);
    }

    setStyle(this.warning, 'display', sheet.warning ? 'block' : 'none');
    if (sheet.warning) setText(this.warning, sheet.warning);

    this.root.classList.remove('hidden');
    this.shown = true;
  }

  close(): void {
    this.root.classList.add('hidden');
    this.shown = false;
    this.folded = false;
    this.car = null;
  }

  /**
   * The three controls, from whichever device the player is holding.
   *
   * Routed through here rather than read off the panel so a gamepad, a wheel, a
   * keyboard and a tap all mutate the choice by the same three functions.
   */
  cycleTyre(engine: RaceEngine, dir = 1): void {
    if (!this.shown || !this.car) return;
    this.unfold();
    cyclePitCompound(engine, this.car, dir);
  }

  toggleRepair(engine: RaceEngine): void {
    if (!this.shown || !this.car) return;
    this.unfold();
    togglePitRepair(engine, this.car);
  }

  /**
   * Chosen. The stop was already called, so this changes nothing on the car: it
   * puts the sheet away and leaves one line saying what is going on.
   */
  confirm(): void {
    if (this.shown) this.fold();
  }

  /** The full sheet is up and wants the driver's attention. */
  get choosing(): boolean { return this.shown && !this.folded; }

  private fold(): void {
    this.folded = true;
    this.root.classList.add('is-folded');
    this.root.classList.remove('confirmed');
    void this.root.offsetWidth;
    this.root.classList.add('confirmed');
  }

  private unfold(): void {
    this.folded = false;
    this.foldAt = performance.now() + SHEET_OPEN_MS;
    this.root.classList.remove('is-folded', 'confirmed');
  }

  private buildTiles(sheet: PitSheet): void {
    this.tyreRow.textContent = '';
    this.tiles.clear();
    for (const tile of sheet.tiles) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'pitchip';
      chip.style.setProperty('--chip', tile.colour);
      el('pitchip-code', chip, tile.code);
      // Five across a phone: the long names run into their neighbours. The line
      // under the tiles says the chosen one in full.
      el('pitchip-name', chip, tile.name === 'Intermediate' ? 'Inter' : tile.name.replace('Full ', ''));
      // A used dry compound is marked because the two-compound rule is about
      // which ones you have ALREADY had, and fitting the same tyre twice
      // without noticing is the commonest way to be disqualified.
      el('pitchip-used', chip, 'used');
      tap(chip, () => { this.unfold(); if (this.car) setPitCompound(this.car, tile.id); });
      this.tyreRow.appendChild(chip);
      this.tiles.set(chip, tile.id);
    }

    if (this.noseButtons.length === 0) {
      for (const opt of sheet.repairs) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'pitnose';
        const label = el('pitnose-label', b, opt.label);
        tap(b, () => { this.unfold(); if (this.car) setPitRepair(this.car, opt.value); });
        this.noseRow.appendChild(b);
        this.noseButtons.push({ el: b, value: opt.value, label });
      }
    }
  }

  private buildHints(hints: PitBindingHints): void {
    this.hintRow.textContent = '';
    const pairs: [string, string][] = [
      [hints.tyre, 'next tyre'],
      [hints.repair, 'wing'],
      [hints.cancel, 'cancel'],
    ];
    for (const [key, what] of pairs) {
      const h = el('pithint', this.hintRow);
      el('pithint-key', h, key);
      el('pithint-what', h, what);
      if (what === 'wing') h.classList.add('is-wing');
    }
    setText(this.confirmBtn, hints.confirm === 'Tap' ? 'Fit these' : 'Fit these · ' + hints.confirm);
  }
}

function button(cls: string, parent: HTMLElement, text = ''): HTMLElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = cls;
  b.textContent = text;
  parent.appendChild(b);
  return b;
}

function el(cls: string, parent: HTMLElement, text = ''): HTMLElement {
  const d = document.createElement('div');
  d.className = cls;
  if (text) d.textContent = text;
  parent.appendChild(d);
  return d;
}

/**
 * A control inside a `pointer-events: none` HUD.
 *
 * Both events are bound, and `touchstart` calls `preventDefault` so the browser
 * does not follow it with a synthesised click — a tyre choice that fires twice
 * cycles straight past the tyre the driver wanted.
 */
function tap(element: HTMLElement, handler: () => void): void {
  element.style.pointerEvents = 'auto';
  const fire = (e: Event) => { e.preventDefault(); e.stopPropagation(); handler(); };
  element.addEventListener('click', fire);
  element.addEventListener('touchstart', fire, { passive: false });
  // A tile keeps no focus: Space is the brake, and a focused button would take it.
  element.addEventListener('mousedown', (e) => e.preventDefault());
}

function setText(element: HTMLElement, value: string): void {
  if (element.textContent !== value) element.textContent = value;
}
function setClass(element: HTMLElement, value: string): void {
  if (element.className !== value) element.className = value;
}
function setStyle(element: HTMLElement, prop: string, value: string): void {
  const style = element.style as unknown as Record<string, string>;
  if (style[prop] !== value) style[prop] = value;
}
