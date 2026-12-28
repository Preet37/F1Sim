/**
 * How many pixels the frame gets, from how long frames are taking.
 *
 * On its own so that `probe:autotier` can drive the rule that ships.
 *
 * It has to get four things right, and an earlier version got each of the
 * first three wrong on a real machine:
 *
 *   1. It must be able to go back up. "Faster than 68fps" is a thing a display
 *      that shows sixty can never report. See `CLIMB_MS`.
 *   2. It must ignore the start of a session: shader compilation and the first
 *      uploads run at 3 to 15fps on hardware that then holds 60. See `GRACE_S`.
 *   3. It must see sustained judder but not a single hitch. See `costMs`.
 *   4. It must know a slow display from a slow machine. A phone saving its
 *      battery hands out thirty frames a second however little is drawn, and a
 *      50Hz panel fifty. Shrinking the picture there costs sharpness and buys
 *      nothing, for ever, because the frames never come any faster. So if two
 *      cuts in a row change nothing the pixels are given back.
 */

/** Never below this fraction of native resolution. */
export const MIN_SCALE = 0.5;
export const MAX_SCALE = 1.0;
/** Frames of history each decision is taken on. About 0.75s at 60Hz. */
const WINDOW = 45;
/**
 * Frame cost above which the image shrinks. 18.4ms is one frame in five missed.
 *
 * It was 20, one in three, chosen when the processor and not the picture was
 * what held the game back. A race missing a frame in four looked "slightly
 * laggy" for its whole length and nothing was done about it.
 */
export const DROP_MS = 18.4;
/**
 * Frame cost below which the image grows. 17.2ms is 58fps.
 *
 * Sitting AT the refresh rate is what headroom looks like when a display is the
 * limit, so that is what this tests for.
 */
const CLIMB_MS = 17.2;
/**
 * How far one decision moves the scale. Down grows with how far over budget the
 * frame is: at a fixed 0.1 a device managing 10fps would spend six unplayable
 * seconds walking to the floor.
 */
const STEP_DOWN = 0.1;
const STEP_DOWN_MAX = 0.25;
const STEP_UP = 0.05;
/** Seconds after a session loads during which it watches and does not act. */
export const GRACE_S = 3.5;
/** A drop this soon after a climb is blamed on the climb. */
const CLIMB_VERDICT_S = 5;
/**
 * How long a ceiling learned that way survives before it is retried, doubling
 * each time the retry fails: every try is a stutter and a softer picture.
 */
const CEILING_RELAX_S = 25;
const CEILING_RELAX_MAX_S = 400;

/** A cut in resolution that saves less of the frame than this has bought nothing. */
const WORTH = 0.05;
/** Cuts in a row that must buy nothing before pixels are ruled out as the cause. */
const USELESS_DROPS = 2;
/** Our own share of the frame below which the wait is somebody else's. */
const IDLE_SHARE = 0.6;
/**
 * Seconds a verdict stands before it is tried again, because machines cool down.
 * Each time it is confirmed it stands twice as long: trying it softens the
 * picture for a few seconds, and a player should not see that all race.
 */
const VERDICT_S = 60;
const VERDICT_MAX_S = 960;

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));

export class ResolutionScaler {
  scale = MAX_SCALE;
  /** The highest scale believed affordable, relaxed over time. */
  ceiling = MAX_SCALE;
  /** What the player or the tier allows. */
  limit = MAX_SCALE;
  /**
   * The interval the display is handing out, in milliseconds, once the picture
   * has been shown not to be the reason for it. Zero while pixels still matter.
   */
  capMs = 0;
  /** Whether our own work was a small part of that interval. */
  private idle = false;
  /** The trimmed cost of the last full window. */
  cost = 0;

  private readonly times = new Float64Array(WINDOW);
  private readonly work = new Float64Array(WINDOW);
  private readonly sorted = new Float64Array(WINDOW);
  private at = 0;
  private filled = 0;
  private cooldown = 0;
  private clock = 0;
  private grace = GRACE_S;
  private lastClimb = -1e9;
  private lastDrop = -1e9;
  private cappedAt = -1e9;
  private relax = CEILING_RELAX_S;
  private stands = VERDICT_S / 2;
  /** What the frame cost before the cut now being judged. */
  private before = 0;
  private useless = 0;
  /** Where the picture was before the run of cuts being judged. */
  private from = MAX_SCALE;

  /** A new session: the timers go, and so does anything learned about the display. */
  reset(limit: number): void {
    this.limit = Math.min(MAX_SCALE, limit);
    this.clearWindow();
    this.clock = this.cooldown = 0;
    this.grace = GRACE_S;
    this.ceiling = this.limit;
    this.lastClimb = this.lastDrop = -1e9;
    this.capMs = this.before = this.useless = 0;
    this.stands = VERDICT_S / 2;
  }

  /** Starts where the last visit to this page ended up, and looks up from there. */
  startAt(scale: number): void {
    this.scale = clamp(scale, MIN_SCALE, this.limit);
  }

  /** The frames either side of a change describe two different pictures. */
  clearWindow(): void {
    this.at = this.filled = 0;
  }

  /** True once there is a window to judge by. */
  get ready(): boolean {
    return this.grace <= 0 && this.filled >= WINDOW;
  }

  /** The player or the tier has moved the limit. Returns whether the scale had to follow. */
  setLimit(limit: number): boolean {
    this.limit = Math.min(MAX_SCALE, limit);
    this.ceiling = Math.min(this.ceiling, this.limit);
    if (this.scale <= this.limit) return false;
    this.scale = this.limit;
    this.clearWindow();
    return true;
  }

  /**
   * What the tier should be judged on.
   *
   * Behind a slow display the interval says nothing about the machine, so it is
   * reported as neither trouble nor comfort. A machine that is busy for most of
   * the frame, and whose pixels were not the reason, is in trouble all the same.
   */
  get tierCost(): number {
    return this.capMs > 0 && this.idle ? Math.min(this.cost, DROP_MS) : this.cost;
  }

  /** No more pixels to give up: at the floor, or shown not to help. */
  get spent(): boolean {
    return this.scale <= MIN_SCALE + 1e-6 || (this.capMs > 0 && !this.idle);
  }

  get atCeiling(): boolean {
    return this.scale >= Math.min(this.ceiling, MAX_SCALE) - 1e-6;
  }

  /**
   * One frame: the time since the last one, and how much of it this game spent
   * working. Returns true when the scale has moved.
   */
  update(dt: number, workMs = Infinity): boolean {
    // A tab switch, a breakpoint or a thermal stall is not a frame time.
    if (dt > 0 && dt < 0.5) {
      this.times[this.at] = dt * 1000;
      this.work[this.at] = Math.min(workMs, dt * 1000);
      this.at = (this.at + 1) % WINDOW;
      if (this.filled < WINDOW) this.filled++;
    }
    this.clock += dt;
    this.cooldown -= dt;
    if (this.grace > 0) { this.grace -= dt; return false; }
    if (this.filled < WINDOW) return false;

    const cost = this.cost = this.trimmed(this.times);
    if (this.cooldown > 0) return false;

    if (this.capMs > 0) {
      // Frames arriving faster than the display was thought to manage, or much
      // slower, or simply a long time: look again.
      if (cost > this.capMs * 0.85 && cost < this.capMs * 1.3 && this.clock - this.cappedAt < this.stands) return false;
      this.capMs = this.before = this.useless = 0;
    }

    // Machines get busy and then stop being busy.
    if (this.ceiling < this.limit && this.clock - this.lastDrop > this.relax) {
      this.ceiling = Math.min(this.limit, this.ceiling + STEP_UP);
      this.lastDrop = this.clock;
    }

    if (cost > DROP_MS) {
      if (this.before > 0) this.useless = cost > this.before * (1 - WORTH) ? this.useless + 1 : 0;
      if (this.useless >= USELESS_DROPS) return this.blameTheDisplay(cost);
      if (this.scale <= MIN_SCALE) return false;
      // Right after a climb, the climb is what caused it.
      if (this.clock - this.lastClimb < CLIMB_VERDICT_S) {
        this.ceiling = clamp(this.scale - STEP_UP, MIN_SCALE, this.limit);
        this.relax = Math.min(CEILING_RELAX_MAX_S, this.relax * 2);
      }
      if (this.useless === 0) this.from = this.scale;
      this.before = cost;
      this.lastDrop = this.clock;
      this.cooldown = 1.2;
      return this.move(this.scale - clamp(STEP_DOWN * (cost / DROP_MS), STEP_DOWN, STEP_DOWN_MAX));
    }
    this.before = this.useless = 0;
    this.stands = VERDICT_S / 2;
    if (cost < CLIMB_MS && this.scale < Math.min(this.limit, this.ceiling)) {
      this.cooldown = 2.5;
      this.lastClimb = this.clock;
      return this.move(Math.min(this.scale + STEP_UP, this.ceiling));
    }
    return false;
  }

  private blameTheDisplay(cost: number): boolean {
    this.capMs = cost;
    this.cappedAt = this.clock;
    this.stands = Math.min(VERDICT_MAX_S, this.stands * 2);
    this.idle = this.trimmed(this.work) < cost * IDLE_SHARE;
    this.before = this.useless = 0;
    this.ceiling = Math.max(this.ceiling, Math.min(this.from, this.limit));
    this.cooldown = 1.2;
    return this.move(this.from);
  }

  private move(to: number): boolean {
    const next = clamp(to, MIN_SCALE, this.limit);
    if (next === this.scale) return false;
    this.scale = next;
    this.clearWindow();
    return true;
  }

  /**
   * The mean of the fastest nine tenths of the window.
   *
   * A plain mean is what one 200ms hitch drags from 60fps to 30. A median
   * cannot see judder at all: a machine missing every other frame shows two
   * times, 16.7 and 33.3, and a bare majority of the fast one reads flawless.
   * Leaving out the slowest tenth removes the hitches and keeps the missed
   * frames, so a 60/40 split reads as 22ms, which is what it feels like.
   */
  private trimmed(of: Float64Array): number {
    const n = this.filled, a = this.sorted;
    for (let i = 0; i < n; i++) a[i] = of[i];
    // An insertion sort allocates nothing, and this is every frame.
    for (let i = 1; i < n; i++) {
      const v = a[i];
      let j = i - 1;
      while (j >= 0 && a[j] > v) { a[j + 1] = a[j]; j--; }
      a[j + 1] = v;
    }
    const keep = Math.max(1, Math.floor(n * 0.9));
    let sum = 0;
    for (let i = 0; i < keep; i++) sum += a[i];
    return sum / keep;
  }
}
