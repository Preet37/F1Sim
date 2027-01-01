const NS = 'http://www.w3.org/2000/svg';
/** The dial runs from lower left to lower right over the top, in degrees clockwise from straight up. */
const FROM = -130, SWEEP = 260;
/** Where the last colour begins, as a share of the red line. */
const RED = 0.92;

const at = (r: number, deg: number): string => {
  const a = (deg * Math.PI) / 180;
  return (100 + Math.sin(a) * r).toFixed(2) + ' ' + (100 - Math.cos(a) * r).toFixed(2);
};
const arc = (r: number, a: number, b: number): string => `M${at(r, a)}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${at(r, b)}`;

/**
 * The revs as a needle would show them: an arc that fills towards a red end, with the
 * thousands round it. The gear and the speed are the race display's own elements and stand
 * in the middle of it.
 */
export class RevDial {
  readonly root = document.createElementNS(NS, 'svg');
  private readonly fill: SVGPathElement;
  private readonly marks: SVGGElement;
  private redline = 0;
  private seen = '';

  constructor() {
    this.root.setAttribute('viewBox', '0 0 200 200');
    this.root.setAttribute('class', 'hud-dial');
    this.root.setAttribute('aria-hidden', 'true');
    this.path('dial-back', arc(86, FROM, FROM + SWEEP));
    this.path('dial-red', arc(86, FROM + SWEEP * RED, FROM + SWEEP));
    this.fill = this.path('dial-fill', arc(86, FROM, FROM + SWEEP));
    this.fill.setAttribute('pathLength', '100');
    this.marks = document.createElementNS(NS, 'g');
    this.root.append(this.marks);
  }

  private path(cls: string, d: string): SVGPathElement {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('class', cls);
    p.setAttribute('d', d);
    this.root.append(p);
    return p;
  }

  /** `share` is of the red line. `dark` is the moment between two flashes at the limiter. */
  update(share: number, dark: boolean, redline: number): void {
    if (redline !== this.redline) this.number(redline);
    const of = Math.round(share * 200) / 2, cls = 'dial-fill' + (share >= RED ? ' is-red' : share >= 0.8 ? ' is-near' : '') + (dark ? ' is-dark' : '');
    const key = of + cls;
    if (key === this.seen) return;
    this.seen = key;
    this.fill.setAttribute('stroke-dasharray', of + ' 200');
    this.fill.setAttribute('class', cls);
  }

  private number(redline: number): void {
    this.redline = redline;
    this.marks.replaceChildren();
    for (let k = 0; k * 1000 <= redline; k++) {
      const a = FROM + SWEEP * ((k * 1000) / redline), long = k % 2 === 0, line = document.createElementNS(NS, 'path');
      line.setAttribute('class', 'dial-tick');
      line.setAttribute('d', `M${at(77, a)}L${at(long ? 70 : 73, a)}`);
      this.marks.append(line);
      if (!long) continue;
      const t = document.createElementNS(NS, 'text'), [x, y] = at(60, a).split(' ');
      t.setAttribute('x', x);
      t.setAttribute('y', y);
      t.setAttribute('class', 'dial-number');
      t.textContent = String(k);
      this.marks.append(t);
    }
  }
}
