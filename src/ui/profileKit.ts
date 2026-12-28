import './profile.css';
import { button, el } from './frontendKit';
import { nationOf } from '../career/Identity';
import type { FormRace, HeadToHead, Milestone, SeasonLine } from '../career/DriverRecords';
import {
  RATING_KEYS, RATING_NAME, type DriverRatings, type RatingKey, type RatingSample,
} from '../career/DriverRatings';
import { TIER_CAR } from '../career/World';
import type { TierId } from '../data/roster';
import { getCircuit } from '../data/tracks/circuits';

/**
 * The parts every page about a person is made of.
 *
 * The player, a rival and a team principal are read the same way: who they are
 * at the top, then cards. One set of parts keeps those pages one family.
 */

export { button, el };

/** Fills the frame from the top, so the picture's own edges are the frame's edges. */
export function framed(picture: HTMLElement): HTMLElement {
  picture.style.objectFit = 'cover';
  picture.style.objectPosition = '50% 0';
  return picture;
}

/** A circuit by name, or whatever is left of it: a save can outlive a track. */
export function circuitName(id: string | undefined): { name: string; country: string; code: string } {
  try {
    const c = getCircuit(id ?? '');
    return { name: c.name, country: c.country, code: nationOf(c.country).code };
  } catch {
    return { name: 'a circuit that is no longer on the calendar', country: '', code: '' };
  }
}

export const ordinal = (n: number): string => {
  const t = n % 100;
  return n + (t >= 11 && t <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
};

export const plural = (n: number, one: string, many = one + 's'): string =>
  n.toLocaleString('en-GB') + ' ' + (n === 1 ? one : many);

/** A card with a heading. Returns the inside of it. */
export function card(parent: HTMLElement, title: string, note = '', cls = ''): HTMLElement {
  const c = el('section', 'pf-card' + (cls ? ' ' + cls : ''), parent);
  if (title) {
    const head = el('div', 'pf-card-head', c);
    el('h2', 'pf-card-title', head, title);
    if (note) el('p', 'pf-card-note', head, note);
  }
  return c;
}

/** Big numbers in a row. */
export function tiles(parent: HTMLElement, items: { value: string; label: string; best?: boolean }[]): HTMLElement {
  const row = el('div', 'pf-tiles', parent);
  for (const t of items) {
    const b = el('div', 'pf-tile' + (t.best ? ' best' : ''), row);
    el('div', 'pf-tile-value', b, t.value);
    el('div', 'pf-tile-label', b, t.label);
  }
  return row;
}

export type Tone = 'good' | 'mid' | 'bad' | 'plain';

/** How much of something there is, and what it means in a sentence. */
export function meter(
  parent: HTMLElement, m: { label: string; value: number; word: string; text?: string; tone?: Tone },
): HTMLElement {
  const box = el('div', 'pf-meter ' + (m.tone ?? 'plain'), parent);
  const head = el('div', 'pf-meter-head', box);
  el('span', 'pf-meter-label', head, m.label);
  el('span', 'pf-meter-word', head, m.word);
  const track = el('div', 'pf-meter-track', box);
  track.setAttribute('role', 'meter');
  track.setAttribute('aria-label', m.label);
  track.setAttribute('aria-valuemin', '0');
  track.setAttribute('aria-valuemax', '100');
  track.setAttribute('aria-valuenow', String(Math.round(m.value)));
  track.setAttribute('aria-valuetext', m.word);
  el('i', '', track).style.width = Math.max(2, Math.min(100, m.value)) + '%';
  if (m.text) el('p', 'pf-meter-text', box, m.text);
  return box;
}

export function chips(parent: HTMLElement, words: readonly string[], cls = ''): HTMLElement {
  const row = el('div', 'pf-chips' + (cls ? ' ' + cls : ''), parent);
  for (const w of words) el('span', 'pf-chip', row, w);
  return row;
}

export function facts(parent: HTMLElement, rows: [string, string | HTMLElement][]): HTMLElement {
  const list = el('dl', 'pf-facts', parent);
  for (const [label, value] of rows) {
    const row = el('div', 'pf-fact', list);
    el('dt', '', row, label);
    const dd = el('dd', '', row);
    if (typeof value === 'string') dd.textContent = value; else dd.appendChild(value);
  }
  return list;
}

/** A row of page tabs. `cls` goes on every button, for whoever looks them up. */
export function tabs<T extends string>(
  parent: HTMLElement, items: readonly (readonly [T, string])[], on: T, pick: (id: T) => void, cls = '',
): HTMLElement {
  const strip = el('div', 'pf-tabs', parent);
  strip.setAttribute('role', 'group');
  for (const [id, label] of items) {
    const b = button('pf-tab' + (cls ? ' ' + cls : '') + (id === on ? ' on' : ''), strip, () => pick(id));
    b.textContent = label;
    b.setAttribute('aria-pressed', String(id === on));
  }
  // On a phone the strip scrolls, and the tab that is open must be in it.
  requestAnimationFrame(() => {
    const at = strip.querySelector<HTMLElement>('.on');
    if (at) strip.scrollLeft = at.offsetLeft - (strip.clientWidth - at.offsetWidth) / 2;
  });
  return strip;
}

/** The top of a person's page: the picture, and who this is. Returns the text side. */
export function hero(
  parent: HTMLElement, h: { picture: HTMLElement; colour: string; number?: number; tall?: boolean },
): HTMLElement {
  const box = el('section', 'pf-hero' + (h.tall ? ' tall' : ''), parent);
  box.style.setProperty('--team', h.colour);
  const art = el('div', 'pf-hero-art', box);
  el('div', 'pf-hero-pic', art).appendChild(h.picture);
  if (h.number !== undefined) {
    const n = el('div', 'pf-hero-number', box, String(h.number));
    n.setAttribute('aria-hidden', 'true');
  }
  return el('div', 'pf-hero-text', box);
}

/** Things that happened, in order, with when. */
export function timeline(
  parent: HTMLElement, items: { when: string; text: string; note?: string; strong?: boolean }[],
): HTMLElement {
  const list = el('ol', 'pf-time', parent);
  for (const i of items) {
    const row = el('li', 'pf-time-row' + (i.strong ? ' strong' : ''), list);
    el('div', 'pf-time-when', row, i.when);
    el('div', 'pf-time-text', row, i.text);
    if (i.note) el('div', 'pf-time-note', row, i.note);
  }
  return list;
}

const MILESTONE_TEXT: Record<Milestone['id'], string> = {
  start: 'First race', points: 'First points', podium: 'First podium', pole: 'First pole position',
  win: 'First win', f1: 'First Formula 1 race', promotion: 'Moved up', title: 'Champion',
};

export function milestoneItems(list: readonly Milestone[]): Parameters<typeof timeline>[1] {
  return list.map((m) => ({
    when: String(m.year),
    text: m.id === 'title' ? TIER_CAR[m.tier].shortName + ' champion'
      : m.id === 'promotion' ? 'Moved up to ' + TIER_CAR[m.tier].shortName : MILESTONE_TEXT[m.id],
    note: m.circuitId ? circuitName(m.circuitId).name + ', race ' + m.round
      : m.id === 'title' || m.id === 'promotion' ? 'At the end of the season' : '',
    strong: m.id === 'win' || m.id === 'title' || m.id === 'f1',
  }));
}

/** Who has finished in front, as a split bar. */
export function headToHeadBar(parent: HTMLElement, h: HeadToHead, them: string): void {
  const total = h.you + h.them;
  if (total === 0) {
    el('p', 'pf-empty', parent, 'You have not both finished the same race yet.');
    return;
  }
  const row = el('div', 'pf-h2h', parent);
  const side = (cls: string, name: string, n: number): void => {
    const s = el('div', 'pf-h2h-side ' + cls, row);
    el('div', 'pf-h2h-n', s, String(n));
    el('div', 'pf-h2h-name', s, name);
  };
  side('me', 'You ahead', h.you);
  side('them', them + ' ahead', h.them);
  const bar = el('div', 'pf-h2h-bar', parent);
  bar.setAttribute('role', 'img');
  bar.setAttribute('aria-label', `You finished ahead ${h.you} times, ${them} ${h.them} times.`);
  if (h.you > 0) el('i', 'me', bar).style.flexGrow = String(h.you);
  if (h.them > 0) el('i', 'them', bar).style.flexGrow = String(h.them);
  const season = h.seasonYou + h.seasonThem;
  el('p', 'pf-small', parent, season === total
    ? 'Races you both finished this season.'
    : `Races you both finished. This season: ${h.seasonYou} to ${h.seasonThem}.`);
}

/** Five ratings as bars, with somebody or something to measure them against. */
export function ratingBars(
  parent: HTMLElement, r: DriverRatings,
  o: { against?: DriverRatings; againstName?: string; effects?: Readonly<Record<RatingKey, string>>; order?: readonly RatingKey[] } = {},
): HTMLElement {
  const list = el('div', 'pf-ratings', parent);
  for (const k of o.order ?? RATING_KEYS) {
    const row = el('div', 'pf-rating', list);
    el('div', 'pf-rating-name', row, RATING_NAME[k]);
    el('div', 'pf-rating-value', row, String(r[k]));
    const track = el('div', 'pf-rating-track', row);
    el('i', '', track).style.width = r[k] + '%';
    if (o.against) {
      const mark = el('b', '', track);
      mark.style.left = o.against[k] + '%';
      mark.title = (o.againstName ?? 'Grid average') + ': ' + o.against[k];
    }
    if (o.effects) el('p', 'pf-rating-text', row, o.effects[k]);
  }
  if (o.against) {
    const key = el('p', 'pf-small pf-key', parent);
    el('b', 'pf-key-mark', key);
    key.append((o.againstName ?? 'Grid average') + '. All ratings are out of 100.');
  }
  return list;
}

/** Every season somebody has raced, newest first. */
export function seasonTable(
  parent: HTMLElement, lines: readonly SeasonLine[], teamName: (id: string) => string,
): HTMLElement {
  const wrap = el('div', 'pf-table-wrap', parent);
  const table = el('table', 'pf-table', wrap);
  const head = el('tr', '', el('thead', '', table));
  for (const [t, cls] of [['Season', ''], ['Championship', 'wide'], ['Team', ''], ['Finished', 'num'], ['Points', 'num'],
    ['Wins', 'num'], ['Podiums', 'num'], ['Poles', 'num wide'], ['Best', 'num wide']] as const) {
    el('th', cls, head, t).scope = 'col';
  }
  const body = el('tbody', '', table);
  for (const l of lines.slice().reverse()) {
    const row = el('tr', l.current ? 'now' : l.position === 1 ? 'won' : '', body);
    const known = l.best > 0 || l.current;
    el('td', '', row, String(l.year));
    el('td', 'wide', row, TIER_CAR[l.tier].shortName);
    el('td', 'team', row, teamName(l.teamId));
    el('td', 'num', row, (l.position > 0 ? ordinal(l.position) : '–') + (l.current ? ' so far' : ''));
    el('td', 'num', row, String(l.points));
    // An old save knows where a season ended and not how it got there.
    for (const [n, cls] of [[l.wins, 'num'], [l.podiums, 'num'], [l.poles, 'num wide']] as const) {
      el('td', cls, row, known ? String(n) : '–');
    }
    el('td', 'num wide', row, l.best > 0 ? ordinal(l.best) : '–');
  }
  return wrap;
}

/** Three championships as a switch. */
export function tierSwitch(parent: HTMLElement, on: TierId, pick: (t: TierId) => void): HTMLElement {
  return tabs(parent, (['F1', 'F2', 'F3'] as const).map((t) => [t, TIER_CAR[t].shortName] as const), on, pick);
}

// ---------------------------------------------------------------------------
// Season form
// ---------------------------------------------------------------------------

const NS = 'http://www.w3.org/2000/svg';

function node<K extends keyof SVGElementTagNameMap>(
  tag: K, attrs: Record<string, string | number>, parent: SVGElement, text = '',
): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  if (text) e.textContent = text;
  parent.appendChild(e);
  return e;
}

/** Draws again whenever the width changes, so the type is never stretched with the picture. */
function drawnToFit(
  parent: HTMLElement, height: number, draw: (svg: SVGSVGElement, width: number, tip: Tip) => void,
): void {
  const host = el('div', 'pf-form', parent);
  host.style.minHeight = height + 'px';
  const box = el('div', 'pf-tip', host);
  box.hidden = true;
  const tip: Tip = (mark, at, title, note) => {
    const show = (): void => {
      box.textContent = '';
      el('b', '', box, title);
      el('span', '', box, note);
      box.hidden = false;
      const half = box.offsetWidth / 2 + 4;
      box.style.left = Math.max(half, Math.min(host.clientWidth - half, at.x)) + 'px';
      box.style.top = at.y + 'px';
      box.classList.toggle('under', at.y < box.offsetHeight + 6);
    };
    const hide = (): void => { box.hidden = true; };
    mark.addEventListener('pointerenter', show);
    mark.addEventListener('focus', show);
    mark.addEventListener('pointerleave', hide);
    mark.addEventListener('blur', hide);
  };
  let drawn = 0;
  const redraw = (): void => {
    const width = Math.round(host.clientWidth);
    if (width < 60 || width === drawn) return;
    drawn = width;
    host.querySelector('svg')?.remove();
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));
    svg.setAttribute('role', 'group');
    draw(svg, width, tip);
    host.insertBefore(svg, box);
  };
  new ResizeObserver(redraw).observe(host);
  requestAnimationFrame(redraw);
}

type Tip = (mark: SVGElement, at: { x: number; y: number }, title: string, note: string) => void;

/**
 * Finishing positions over the season, first place at the top.
 *
 * Drawn at the width it is given, not scaled to it, so the type stays the same
 * size on a phone. A race that ended early has no position, so it breaks the
 * line and sits in its own row underneath.
 */
export function formChart(parent: HTMLElement, races: readonly FormRace[], rounds: number, who: string): void {
  if (races.length === 0) {
    el('p', 'pf-empty', parent, 'No races yet this season.');
    return;
  }
  const field = Math.max(20, ...races.map((r) => r.field));
  const said = (r: FormRace): string =>
    r.result === 'finished' ? ordinal(r.position) : r.result === 'retired' ? 'Did not finish' : 'Disqualified';

  const H = 212;
  drawnToFit(parent, H, (svg, W, tip) => {
    const L = 40; const R = 34; const T = 14; const B = 46;
    const out = H - B + 12;
    const n = Math.max(rounds, races.length, 2);
    const x = (round: number): number => L + ((round - 1) / (n - 1)) * (W - L - R);
    const y = (p: number): number => T + ((p - 1) / (field - 1)) * (H - T - B - 12);
    svg.setAttribute('aria-label', who + ', finishing positions this season');

    for (const p of [1, 10, 20]) {
      if (p > field) continue;
      node('line', { class: 'pf-grid', x1: L, x2: W - R, y1: y(p), y2: y(p) }, svg);
      node('text', { class: 'pf-tick', x: L - 10, y: y(p) + 5, 'text-anchor': 'end' }, svg, String(p));
    }
    let d = '';
    let pen = false;
    for (const r of races) {
      if (r.position === 0) { pen = false; continue; }
      d += (pen ? 'L' : 'M') + x(r.round).toFixed(1) + ' ' + y(r.position).toFixed(1) + ' ';
      pen = true;
    }
    node('path', { class: 'pf-line', d }, svg);

    const best = races.filter((r) => r.position > 0).sort((a, b) => a.position - b.position)[0];
    const last = races[races.length - 1];
    const step = Math.max(1, Math.ceil(44 / ((W - L - R) / (n - 1))));
    for (const r of races) {
      const cx = x(r.round);
      const cy = r.position > 0 ? y(r.position) : out;
      const where = circuitName(r.circuitId).name + ', race ' + r.round;
      const g = node('g', { class: 'pf-mark', tabindex: 0, role: 'img', 'aria-label': where + ': ' + said(r) }, svg);
      // A bigger target than the dot itself, for a thumb.
      node('rect', { class: 'pf-hit', x: cx - 14, y: T - 8, width: 28, height: H - T - 20 }, g);
      if (r.position > 0) node('circle', { class: 'pf-dot', cx, cy, r: 5 }, g);
      else node('path', { class: 'pf-out', d: `M${cx - 4} ${cy - 4}l8 8m0 -8l-8 8` }, g);
      tip(g, { x: cx, y: cy }, said(r), where);
      if ((r.round - 1) % step === 0) {
        node('text', { class: 'pf-tick', x: cx, y: H - 6, 'text-anchor': 'middle' }, svg, circuitName(r.circuitId).code);
      }
    }
    // The best day and the latest one, by name. The rest is in the tips.
    for (const r of best && best !== last ? [best, last] : [last]) {
      if (!r || r.position === 0) continue;
      const above = r === best && r !== last && y(r.position) > T + 16;
      node('text', {
        class: 'pf-label', x: x(r.round) + (above ? 0 : 11), y: y(r.position) + (above ? -11 : 5),
        'text-anchor': above ? 'middle' : 'start',
      }, svg, ordinal(r.position));
    }
    if (races.some((r) => r.position === 0)) {
      node('text', { class: 'pf-tick', x: L - 10, y: out + 5, 'text-anchor': 'end' }, svg, 'Out');
    }
  });
}

/** One rating over the races, with any lines it is measured against. */
export function ratingChart(
  parent: HTMLElement,
  o: { samples: readonly RatingSample[]; of: RatingKey | 'rtg'; name: string; height?: number; lines?: { at: number; label: string }[] },
): void {
  if (o.samples.length === 0) {
    el('p', 'pf-empty', parent, 'This starts after your first race.');
    return;
  }
  const H = o.height ?? 240;
  const values = [...o.samples.map((s) => s[o.of]), ...(o.lines ?? []).map((l) => l.at)];
  const lo = Math.max(0, Math.floor((Math.min(...values) - 3) / 5) * 5);
  const hi = Math.min(100, Math.max(lo + 10, Math.ceil((Math.max(...values) + 3) / 5) * 5));
  drawnToFit(parent, H, (svg, W, tip) => {
    const L = 38; const R = 40; const T = 12; const B = 34;
    const n = o.samples.length;
    const x = (i: number): number => (n === 1 ? (L + W - R) / 2 : L + (i / (n - 1)) * (W - L - R));
    const y = (v: number): number => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
    svg.setAttribute('aria-label', o.name + ', race by race');
    const step5 = hi - lo <= 15 ? 5 : hi - lo <= 40 ? 10 : 20;
    for (let v = Math.ceil(lo / step5) * step5; v <= hi; v += step5) {
      node('line', { class: 'pf-grid', x1: L, x2: W - R, y1: y(v), y2: y(v) }, svg);
      node('text', { class: 'pf-tick', x: L - 10, y: y(v) + 5, 'text-anchor': 'end' }, svg, String(v));
    }
    for (const l of o.lines ?? []) {
      node('line', { class: 'pf-rule', x1: L, x2: W - R, y1: y(l.at), y2: y(l.at) }, svg);
      // Its name goes at whichever end the curve is farther from.
      const near = (from: number, to: number): number => Math.min(...o.samples.slice(from, to).map((s) => Math.abs(s[o.of] - l.at)));
      const third = Math.max(1, Math.ceil(n / 3));
      const right = near(n - third, n) > near(0, third);
      node('text', { class: 'pf-rule-label', x: right ? W - R - 6 : L + 6, y: y(l.at) - 7, 'text-anchor': right ? 'end' : 'start' }, svg, l.label + ' ' + l.at);
    }
    node('path', { class: 'pf-line',
      d: o.samples.map((s, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(s[o.of]).toFixed(1)).join(' ') }, svg);
    const gap = n > 1 ? (W - L - R) / (n - 1) : W;
    const step = Math.max(1, Math.ceil(46 / gap));
    o.samples.forEach((s, i) => {
      const at = { x: x(i), y: y(s[o.of]) };
      const c = circuitName(s.circuitId);
      const note = `${c.name}, ${s.year}`;
      const g = node('g', { class: 'pf-mark', tabindex: 0, role: 'img', 'aria-label': `${note}: ${o.name} ${s[o.of]}` }, svg);
      const w = Math.min(30, Math.max(8, gap));
      node('rect', { class: 'pf-hit', x: at.x - w / 2, y: T, width: w, height: H - T - B }, g);
      node('circle', { class: 'pf-dot' + (gap < 16 && i < n - 1 ? ' quiet' : ''), cx: at.x, cy: at.y, r: 5 }, g);
      tip(g, at, String(s[o.of]), note);
      if (i % step === 0) node('text', { class: 'pf-tick', x: at.x, y: H - 8, 'text-anchor': 'middle' }, svg, c.code);
    });
    node('text', { class: 'pf-label', x: W - R + 10, y: y(o.samples[n - 1][o.of]) + 5 }, svg, String(o.samples[n - 1][o.of]));
  });
}
