import './career.css';

/**
 * The short film the game opens with.
 *
 * A browser plays nothing out loud until somebody has pressed something, so it
 * starts behind one line that asks for a press, and that press is what starts the
 * sound. After that any key, a tap or any button on a pad skips it. Where it cannot
 * be played `onFail` is called, and nobody waits for it: a slow connection has a few
 * seconds and not more.
 */
export interface FilmOptions {
  host: HTMLElement;
  src: string;
  /** What stands behind the name while it waits for a press. */
  still?: string;
  /** From 0 to 1. */
  volume: number;
  /** Somebody pressed a button to see it, so it does not ask for another. */
  asked?: boolean;
  onDone: () => void;
  onFail: () => void;
}

/** Longer than this without a picture, and the game goes on without it. */
const PATIENCE_MS = 6000;
/** Keys that are for the browser, or for the sound. */
const NOT_A_SKIP = new Set(['Shift', 'Control', 'Alt', 'Meta', 'Tab', 'm', 'M', 'F5', 'F11', 'F12']);

export class OpeningFilm {
  private readonly root = document.createElement('div');
  private readonly video = document.createElement('video');
  private readonly bar = document.createElement('span');
  private playing = false;
  private over = false;
  private timer = 0;
  private raf = 0;
  /** A pad has no key-up, so the press that got here has to be let go of first. */
  private padFree = false;

  constructor(private readonly o: FilmOptions) {
    const { root, video } = this;
    root.className = 'intro film';
    video.className = 'film-picture';
    video.playsInline = true;
    video.preload = 'auto';
    video.volume = Math.max(0, Math.min(1, o.volume));
    video.muted = o.volume <= 0;
    video.src = o.src;
    video.addEventListener('error', this.fail);
    video.addEventListener('ended', this.done);
    video.addEventListener('playing', () => window.clearTimeout(this.timer));
    // The same patience for a connection that gives up half way through.
    video.addEventListener('waiting', () => { if (this.playing) this.wait(); });

    const still = document.createElement('img');
    still.className = 'film-still';
    still.alt = '';
    still.decoding = 'async';
    // It comes up when it is whole. Without it the name stands on black.
    still.addEventListener('load', () => root.classList.add('has-still'));
    if (o.still && !o.asked) still.src = o.still;

    const gate = document.createElement('button');
    gate.type = 'button';
    gate.className = 'film-gate';
    const name = document.createElement('span'), touch = matchMedia('(pointer: coarse)').matches;
    name.className = 'film-name';
    name.append('F1');
    name.appendChild(document.createElement('i')).textContent = 'SIM';
    const ask = document.createElement('span');
    ask.className = 'film-ask';
    ask.textContent = touch ? 'Tap to start' : 'Press any key';
    gate.append(name, ask);

    const skip = document.createElement('button');
    skip.type = 'button';
    skip.className = 'intro-skip';
    skip.textContent = 'Skip';
    const line = document.createElement('div');
    line.className = 'intro-bar';
    line.appendChild(this.bar);

    root.append(still, video, gate, skip, line);
    root.addEventListener('click', this.press);
    window.addEventListener('keydown', this.key, true);
    o.host.appendChild(root);
    gate.focus({ preventScroll: true });
    this.raf = requestAnimationFrame(this.tick);
    if (o.asked) this.start();
  }

  private readonly press = (): void => { if (this.playing) this.done(); else this.start(); };

  private readonly key = (e: KeyboardEvent): void => {
    if (e.repeat || NOT_A_SKIP.has(e.key) || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    this.press();
  };

  private start(): void {
    this.playing = true;
    this.root.classList.add('is-on');
    this.root.querySelector<HTMLElement>('.intro-skip')?.focus({ preventScroll: true });
    this.wait();
    // Refused with its sound, it is worth seeing without.
    void this.video.play().catch(() => { this.video.muted = true; return this.video.play(); }).catch(this.fail);
  }

  private wait(): void {
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(this.fail, PATIENCE_MS);
  }

  private readonly tick = (): void => {
    if (this.over) return;
    this.raf = requestAnimationFrame(this.tick);
    const { currentTime, duration } = this.video;
    if (duration > 0) this.bar.style.width = (currentTime / duration) * 100 + '%';
    const down = [...(navigator.getGamepads?.() ?? [])].some((p) => p?.buttons.some((b) => b.pressed));
    if (!down) this.padFree = true;
    else if (this.padFree) { this.padFree = false; this.press(); }
  };

  private readonly done = (): void => { if (this.dispose()) this.o.onDone(); };
  private readonly fail = (): void => { if (this.dispose()) this.o.onFail(); };

  /** Ends it from outside. False when it had already ended. */
  dispose(): boolean {
    if (this.over) return false;
    this.over = true;
    window.clearTimeout(this.timer);
    cancelAnimationFrame(this.raf);
    window.removeEventListener('keydown', this.key, true);
    this.video.pause();
    this.video.removeAttribute('src');
    this.video.load();
    this.root.remove();
    return true;
  }
}
