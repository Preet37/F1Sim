import type { RaceEngine } from '../race/RaceEngine';

/**
 * The formation lap's way out of it, and the dark between a lap that is over and
 * the grid that the cars are standing on. The simulation puts them there from one
 * step to the next; this is what is seen of that.
 */
export class GridCut {
  private readonly skip = document.createElement('button');
  private readonly dark = document.createElement('div');
  private engine: RaceEngine | null = null;
  private seen = 0;
  private left = 0;

  /** @param onCut the picture has nothing to do with the last one. */
  constructor(host: HTMLElement, private readonly onCut: () => void) {
    this.dark.style.cssText = 'position:absolute;inset:0;z-index:40;background:#05070a;color:#f4f6f8;display:none;align-items:center;'
      + 'justify-content:center;pointer-events:none;font:800 clamp(20px,3.4vw,34px)/1.2 var(--font-ui,system-ui,sans-serif)';
    this.skip.type = 'button';
    this.skip.textContent = 'Skip to the grid (Enter)';
    this.skip.style.cssText = 'position:absolute;z-index:41;display:none;left:50%;transform:translateX(-50%);'
      + 'top:calc(16px + env(safe-area-inset-top,0px));min-height:44px;padding:10px 18px;border-radius:9px;'
      + 'border:1px solid rgba(255,255,255,0.3);background:rgba(8,10,15,0.7);color:#f4f6f8;font:600 15px system-ui,sans-serif';
    this.skip.addEventListener('click', () => { this.skip.blur(); this.engine?.endFormation(); });
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.repeat || this.skip.style.display === 'none') return;
      e.preventDefault();
      this.engine?.endFormation();
    });
    host.append(this.dark, this.skip);
  }

  /** Once a frame. @param driving the session is on the screen and nothing is in front of it. */
  update(engine: RaceEngine | null, driving: boolean, dt: number): void {
    if (engine !== this.engine) {
      this.engine = engine;
      this.seen = engine?.lineUps ?? 0;
      this.left = 0;
    }
    if (engine && engine.lineUps !== this.seen) {
      this.seen = engine.lineUps;
      this.left = HOLD_S + FADE_S;
      this.dark.textContent = engine.raceControl.stoppages > 0 ? 'Race restart' : 'The grid';
      this.onCut();
    }
    this.left = Math.max(0, this.left - dt);
    const show = driving && this.left > 0 ? 'flex' : 'none';
    if (this.dark.style.display !== show) this.dark.style.display = show;
    this.dark.style.opacity = String(Math.min(1, this.left / FADE_S));
    const offer = driving && engine?.formation ? 'block' : 'none';
    if (this.skip.style.display !== offer) this.skip.style.display = offer;
  }
}

const HOLD_S = 0.7, FADE_S = 0.8;
