import type { CarEntry } from '../race/CarEntry';
import type { HelmetDesign } from '../career/Identity';
import { driverPicture } from './people/Portrait';

/** How long two drivers have the screen, s. The front row gets longer. */
const FIRST_S = 2.6, PAIR_S = 1.45, LEAVE_S = 1.6;

export interface StartingGridSpec {
  cars: readonly CarEntry[];
  me: CarEntry | null;
  /** The circuit and how far. */
  where: string;
  helmet(c: CarEntry): HelmetDesign;
  name(c: CarEntry): string;
}

const ORDINAL = new Intl.PluralRules('en', { type: 'ordinal' });
const TAIL: Record<string, string> = { one: 'st', two: 'nd', few: 'rd', other: 'th' };
const css = (c: number): string => '#' + c.toString(16).padStart(6, '0');
/** White words stand on the team's colour, so a pale one is taken down until they read. */
function ground(c: number): string {
  const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255, light = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return `rgb(${[r, g, b].map((v) => Math.round(v * Math.min(1, 0.42 / Math.max(light, 0.01)))).join(' ')})`;
}

/**
 * The starting grid, two at a time from the front: pole on the left, second on the right,
 * each in their own suit and helmet on their team's colour. The order between them fills in
 * as they come, staggered the way the cars stand on the road.
 */
export class StartingGrid {
  readonly root = document.createElement('div');
  readonly seconds: number;
  private readonly sides: [HTMLElement, HTMLElement];
  private readonly slots: HTMLElement[] = [];
  private pair = -1;

  constructor(private readonly spec: StartingGridSpec) {
    this.seconds = FIRST_S + (this.pairs - 1) * PAIR_S + LEAVE_S;
    this.root.className = 'lineup';
    const left = this.add('lineup-side is-left', this.root), middle = this.add('lineup-middle', this.root);
    this.sides = [left, this.add('lineup-side is-right', this.root)];
    this.add('lineup-title', middle, 'Starting grid');
    this.add('lineup-where', middle, spec.where);
    const list = this.add('lineup-list', middle);
    spec.cars.forEach((c, i) => {
      const s = this.add('lineup-slot' + (c === spec.me ? ' is-me' : ''), list);
      s.style.setProperty('--team', css(c.team.colour));
      this.add('lineup-at', s, String(i + 1));
      this.add('lineup-code', s, c.driver.code);
      if (c === spec.me) this.add('lineup-you', s, 'You');
      this.slots.push(s);
    });
    this.show(0);
  }

  private get pairs(): number { return Math.ceil(this.spec.cars.length / 2); }

  private add(cls: string, to: HTMLElement, words = ''): HTMLElement {
    const e = document.createElement('div');
    e.className = cls;
    if (words) e.textContent = words;
    to.append(e);
    return e;
  }

  private ready = 0;
  private wait = 0;
  /** Called while something else is on: paints them one at a time, so that nobody arrives as an empty space. */
  prepare(dt: number): void {
    this.wait -= dt;
    if (this.wait > 0 || this.ready >= this.spec.cars.length) return;
    this.wait = 0.3;
    this.card(this.ready++);
  }

  /** `t` is the time since it came up. */
  update(t: number): void {
    this.show(Math.min(this.pairs - 1, t < FIRST_S ? 0 : 1 + Math.floor((t - FIRST_S) / PAIR_S)));
  }

  private readonly cards = new Map<number, HTMLElement>();
  private card(i: number): HTMLElement | null {
    const c = this.spec.cars[i];
    if (!c) return null;
    let e = this.cards.get(i);
    if (e) return e;
    const { team, driver } = c, place = i + 1;
    e = document.createElement('div');
    e.className = 'lineup-card' + (c === this.spec.me ? ' is-me' : '');
    e.style.setProperty('--ground', ground(team.colour));
    e.style.setProperty('--accent', css(team.accent));
    const at = this.add('lineup-place', e, String(place));
    this.add('lineup-tail', at, TAIL[ORDINAL.select(place)]);
    const figure = this.add('lineup-figure', e);
    figure.append(driverPicture(this.spec.helmet(c), { suit: team.colour, accent: team.accent, number: driver.raceNumber, mirrored: i % 2 === 1 }));
    const plate = this.add('lineup-plate', e);
    this.add('lineup-team', plate, team.name);
    const name = this.spec.name(c);
    // One line, however long: a name broken in two reads as two names.
    this.add('lineup-name', plate, name).style.setProperty('--fit', String(Math.min(1, 9.5 / Math.max(1, name.length))));
    this.cards.set(i, e);
    return e;
  }

  private show(pair: number): void {
    if (pair === this.pair) return;
    this.pair = pair;
    for (const side of [0, 1] as const) {
      const e = this.card(pair * 2 + side);
      this.sides[side].replaceChildren(...(e ? [e] : []));
      this.card(pair * 2 + 2 + side);
    }
    this.slots.forEach((s, i) => {
      s.classList.toggle('is-in', i < pair * 2 + 2);
      s.classList.toggle('is-now', i >> 1 === pair);
    });
  }
}
