import { NEAR_M, type Nearby } from '../race/Nearby';

/**
 * The cars around the player, small and from above: an arc on the side somebody is, redder
 * as it gets closer, with the metres on it. Underneath, whether there is a slipstream and
 * whether there is room to go by.
 *
 * It has two shapes. From inside the car it is the whole picture. From outside, the arcs
 * are on the road round the car itself (`NearArcs`), and only the words are left here.
 */

/** Pixels a metre, and the size of the picture. */
const PX = 7.2;
const W = 150, H = 150;
/** The player's car sits below the middle: what is ahead matters sooner. */
const CX = W / 2, CY = 92;
const NS = 'http://www.w3.org/2000/svg';
const SHOWN = 4;

export const nearColour = (m: number): string => (m < 1.2 ? '#ff3b30' : m < 4 ? '#ffb020' : '#d7dee8');

const make = (name: string, attrs: Record<string, string | number>, parent: Element): SVGElement => {
  const e = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  parent.appendChild(e);
  return e;
};

export class NearView {
  readonly root = document.createElement('div');
  private readonly svg: SVGElement;
  private readonly cars: { box: SVGElement; arc: SVGElement; text: SVGElement }[] = [];
  private readonly tow = document.createElement('div');
  private readonly way = document.createElement('div');
  private shown = 0;

  constructor(parent: HTMLElement) {
    this.root.className = 'hud-near';
    this.svg = make('svg', { viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true' }, this.root);
    const own = make('g', { transform: `translate(${CX} ${CY})` }, this.svg);
    drawCar(own, '#f4f7fb');
    for (let i = 0; i < SHOWN; i++) {
      const box = make('g', { visibility: 'hidden' }, this.svg);
      drawCar(box, 'currentColor');
      this.cars.push({
        box,
        arc: make('path', { fill: 'none', 'stroke-linecap': 'round', visibility: 'hidden' }, this.svg),
        text: make('text', { 'text-anchor': 'middle', 'dominant-baseline': 'central', visibility: 'hidden' }, this.svg),
      });
    }
    this.tow.className = 'near-tow';
    this.way.className = 'near-way';
    this.root.append(this.svg, this.tow, this.way);
    parent.appendChild(this.root);
  }

  /** `inside` is a view from the car, where there is nothing else to say who is beside it. */
  update(n: Nearby | null, inside: boolean, dt: number): void {
    const words = n !== null && (n.tow > 0.03 || (n.way !== null && (n.cars[0]?.gapM ?? 99) < NEAR_M));
    const want = n !== null && (words || (inside && n.cars.length > 0));
    // Goes slowly, so a car hanging about at the edge of near does not make it blink.
    this.shown = Math.max(0, Math.min(1, this.shown + (want ? dt * 6 : -dt * 1.5)));
    this.root.style.opacity = this.shown.toFixed(2);
    this.root.style.visibility = this.shown > 0 ? 'visible' : 'hidden';
    if (!n || !want) return;
    this.root.classList.toggle('is-words', !inside);

    if (inside) {
      for (let i = 0; i < SHOWN; i++) {
        const { box, arc, text } = this.cars[i], c = n.cars[i];
        for (const e of [box, arc, text]) e.setAttribute('visibility', c ? 'visible' : 'hidden');
        if (!c) continue;
        const colour = nearColour(c.gapM);
        box.setAttribute('transform', `translate(${(CX + c.right * PX).toFixed(1)} ${(CY - c.ahead * PX).toFixed(1)}) rotate(${(c.turn * 57.3).toFixed(1)})`);
        box.setAttribute('color', c.gapM < 1.2 ? '#ff3b30' : '#8d99a8');
        const [rx, ry] = [16, 27];
        const half = 0.62, at = (a: number, grow = 0): string =>
          `${(CX + Math.sin(a) * (rx + grow)).toFixed(1)} ${(CY - Math.cos(a) * (ry + grow)).toFixed(1)}`;
        arc.setAttribute('d', `M ${at(c.bearing - half)} Q ${at(c.bearing, 5)} ${at(c.bearing + half)}`);
        arc.setAttribute('stroke', colour);
        arc.setAttribute('stroke-width', (c.gapM < 1.2 ? 5 : c.gapM < 4 ? 3.5 : 2).toString());
        const [tx, ty] = at(c.bearing, 13).split(' ');
        text.setAttribute('x', tx); text.setAttribute('y', ty);
        text.setAttribute('fill', colour);
        const said = c.gapM.toFixed(c.gapM < 10 ? 1 : 0);
        // The metres that matter are the closest ones on each side of the car.
        const same = n.cars.slice(0, i).some((o) => Math.abs(Math.atan2(Math.sin(o.bearing - c.bearing), Math.cos(o.bearing - c.bearing))) < 0.9);
        if (same) for (const e of [arc, text]) e.setAttribute('visibility', 'hidden');
        if (text.textContent !== said) text.textContent = said;
      }
    }

    const tow = n.tow > 0.03 ? `Slipstream −${Math.round(n.tow * 100)}% drag` : '';
    if (this.tow.textContent !== tow) this.tow.textContent = tow;
    const w = n.way;
    const way = !w ? '' : w.fits
      ? `${w.side < 0 ? '◀ ' : ''}Room ${w.widthM.toFixed(1)} m${w.side > 0 ? ' ▶' : ''}`
      : `No room ${w.widthM.toFixed(1)} m`;
    if (this.way.textContent !== way) this.way.textContent = way;
    this.way.classList.toggle('is-shut', w !== null && !w.fits);
  }
}

/** A racing car from above, nose up, 5.6 by 2 metres. */
function drawCar(g: Element, colour: string): void {
  const m = (v: number): number => v * PX;
  const box = (x: number, y: number, w: number, h: number, r = 1): void => {
    make('rect', { x: m(x), y: m(y), width: m(w), height: m(h), rx: r, fill: colour }, g);
  };
  box(-0.95, -2.8, 1.9, 0.45);
  box(-0.28, -2.5, 0.56, 4.6);
  box(-0.7, -0.4, 1.4, 1.9, 2);
  box(-0.65, 2.2, 1.3, 0.5);
  for (const x of [-1, 0.62]) { box(x, -1.95, 0.38, 0.75); box(x, 1.25, 0.38, 0.8); }
}
