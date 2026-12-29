import { NEAR_M, type Nearby } from '../race/Nearby';

/**
 * Two short lines about the cars around the player: whether there is a slipstream, and
 * whether there is room to go by. Where they are is on the road itself, see `NearArcs`.
 */
export class NearView {
  readonly root = document.createElement('div');
  private readonly tow = document.createElement('div');
  private readonly way = document.createElement('div');
  private shown = 0;

  constructor(parent: HTMLElement) {
    this.root.className = 'hud-near';
    this.tow.className = 'near-tow';
    this.way.className = 'near-way';
    this.root.append(this.tow, this.way);
    parent.appendChild(this.root);
  }

  update(n: Nearby | null, dt: number): void {
    const want = n !== null && (n.tow > 0.03 || (n.way !== null && (n.cars[0]?.gapM ?? 99) < NEAR_M));
    // Goes slowly, so a car hanging about at the edge of near does not make it blink.
    this.shown = Math.max(0, Math.min(1, this.shown + (want ? dt * 6 : -dt * 1.5)));
    this.root.style.opacity = this.shown.toFixed(2);
    this.root.style.visibility = this.shown > 0 ? 'visible' : 'hidden';
    if (!n || !want) return;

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
