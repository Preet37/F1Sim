import { clamp01 } from '../core/MathUtils';

/** Metres between one rib of a kerb and the next. */
const RIB_M = 1.05;
const WHEELS = 4;
/** Metres a tyre rolls in one turn. */
const TURN_M = 2.26;
/** Stones thrown at the floor by one wheel in gravel, for each metre it goes. */
const STONES_PER_M = 1.7;
/** How long the longest of these takes to die away, seconds. */
const RING_S = 0.4;

const quiet = (k: number): boolean => k < 0.02;

/** A decaying sine, set going by a knock: one mode of a carbon tub, or of a wheel. */
class Mode {
  private y1 = 0;
  private y2 = 0;
  private readonly a1: number;
  private readonly a2: number;
  private readonly g: number;
  constructor(hz: number, decayS: number, gain: number, sr: number) {
    const r = Math.exp(-1 / (decayS * sr)), w = 2 * Math.PI * hz / sr;
    this.a1 = 2 * r * Math.cos(w);
    this.a2 = -r * r;
    this.g = gain * Math.sin(w);
  }

  run(x: number): number {
    const y = this.g * x + this.a1 * this.y1 + this.a2 * this.y2;
    this.y2 = this.y1;
    this.y1 = y;
    return y;
  }
}

/** One side of the car: its two wheels, and the half of the tub they shake. */
class Side {
  readonly thud: Mode;
  readonly slap: Mode;
  readonly crack: Mode;
  readonly rattle: Mode;
  private readonly stone: Mode[];
  constructor(sr: number, spread: number) {
    this.thud = new Mode(62 * spread, 0.036, 1.0, sr);
    this.slap = new Mode(178 * spread, 0.017, 0.62, sr);
    // A laptop's speakers have nothing under 200 Hz. These two are what is left of a kerb on them.
    this.crack = new Mode(410 * spread, 0.010, 1.15, sr);
    this.rattle = new Mode(905 * spread, 0.006, 0.75, sr);
    this.stone = [[1130, 0.0045], [1870, 0.0035], [2960, 0.0025], [4350, 0.0016]]
      .map(([hz, s]) => new Mode(hz * spread, s, 1, sr));
  }

  run(knock: number): number {
    return this.thud.run(knock) + this.slap.run(knock) + this.crack.run(knock) + this.rattle.run(knock);
  }

  /** A stone of a random size, or none: `which` picks the panel it hits. */
  gravel(which: number, hit: number): number {
    let y = 0;
    for (let i = 0; i < this.stone.length; i++) y += this.stone[i].run(i === which ? hit : 0);
    return y;
  }
}

/**
 * What the road does to the car itself, as the driver hears it: a knock from
 * every rib of a kerb as each wheel meets it, the skid blocks under the floor
 * grinding along the tarmac, stones hitting that floor in a gravel trap, a tyre
 * that has stopped turning, and what is wrong with it afterwards.
 *
 * A kerb used to be a filtered hiss that got louder. Nothing about it said how
 * fast the ribs were going by, or which side of the car was on them.
 *
 * No browser types, like `EngineVoice`, and rendered beside it.
 */
export class BodyVoice {
  /** Speed of the car, m/s. */
  speed = 0;
  /** How much of a kerb each wheel is on, 0..1: front left, front right, rear left, rear right. */
  readonly kerb = [0, 0, 0, 0];
  /** How hard the floor is on the road, 0..1. */
  scrape = 0;
  /** How much of each wheel is in gravel, 0..1. */
  readonly gravel = [0, 0, 0, 0];
  /** How flat a flat spot each tyre has, 0..1, and how much of its air has gone. */
  readonly flat = [0, 0, 0, 0];
  readonly soft = [0, 0, 0, 0];
  /** How locked each axle is, 0..1. */
  readonly lock = [0, 0];

  private readonly turn = [0.1, 0.35, 0.6, 0.85];
  private readonly lockNow = [0, 0];
  private readonly howl = [0, 0];
  private readonly drift = [0, 0];
  private readonly slapNow = [0, 0];
  private slapZ = 0;
  private readonly phase = [0, 0.5, 0.24, 0.74];
  private readonly on = [0, 0, 0, 0];
  private readonly knock = [0, 0];
  private readonly left: Side;
  private readonly right: Side;
  private readonly slam: Mode;
  private readonly plate: Mode[];
  private scrapeNow = 0;
  private wasDown = 0;
  private grit = 0;
  private hold = 0;
  private lowZ = 0;
  private seed = 9241;
  private ringing = 0;
  private stoneRing = 0;

  constructor(private readonly sr: number) {
    this.left = new Side(sr, 1);
    this.right = new Side(sr, 1.07);
    this.slam = new Mode(84, 0.05, 1.1, sr);
    this.plate = [[1240, 0.004, 0.5], [2130, 0.003, 0.5], [3480, 0.002, 0.42]]
      .map(([hz, s, g]) => new Mode(hz, s, g, sr));
  }

  private uniform(): number {
    let x = this.seed;
    x ^= x << 13; x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5; x >>>= 0;
    this.seed = x;
    return x / 4294967296;
  }

  render(outL: Float32Array, outR: Float32Array, n: number): void {
    // Once the last knock has rung out this costs nothing, which is most of a lap.
    this.ringing = this.idle ? this.ringing - n / this.sr : RING_S;
    if (this.ringing <= 0) {
      outL.fill(0);
      outR.fill(0);
      return;
    }
    const dt = 1 / this.sr;
    const ease = 1 - Math.exp(-dt / 0.012);
    const rate = this.speed / RIB_M * dt;
    // A slow roll over a kerb is a nudge. At racing speed each rib is a blow.
    // At speed they also come before the last has died, and would pile up into a roar.
    const force = (0.35 + 0.65 * clamp01((this.speed - 3) / 45)) * 1.25 / (1 + this.speed / 22);
    const slapFade = Math.exp(-dt / 0.016);
    const moving = clamp01((this.speed - 1.5) / 8);
    const each = Math.min(this.speed, 45) * STONES_PER_M;
    const left = each * (this.gravel[0] + this.gravel[2]), right = each * (this.gravel[1] + this.gravel[3]);
    const stones = left + right;
    for (let k = 0; k < n; k++) {
      this.knock[0] = this.knock[1] = 0;
      for (let w = 0; w < WHEELS; w++) {
        const was = this.on[w];
        this.on[w] += (this.kerb[w] - was) * ease;
        if (this.on[w] < 0.02) continue;
        this.phase[w] += rate;
        if (this.phase[w] < 1) continue;
        this.phase[w] %= 1;
        // No two ribs are cast the same height, nor met by the same bit of tyre.
        this.knock[w & 1] += this.on[w] * force * (0.72 + 0.56 * this.uniform()) * (w < 2 ? 1 : 0.8);
      }

      // A flat spot comes round once a turn as a knock, and a tyre with no air in it as a slap of loose rubber.
      for (let w = 0; w < WHEELS; w++) {
        const flat = this.flat[w], soft = this.soft[w];
        if (flat < 0.05 && soft < 0.05) continue;
        this.turn[w] += this.speed / TURN_M * dt * (1 - this.lockNow[w >> 1]);
        if (this.turn[w] < 1) continue;
        this.turn[w] %= 1;
        const rolling = clamp01(this.speed / 12);
        this.knock[w & 1] += rolling * (0.9 * flat * force + 0.95 * soft) * (0.85 + 0.3 * this.uniform());
        if (soft >= 0.05) this.slapNow[w & 1] = Math.max(this.slapNow[w & 1], soft * rolling);
      }
      let slapL = 0, slapR = 0;
      if (this.slapNow[0] > 0.004 || this.slapNow[1] > 0.004) {
        this.slapZ += (this.uniform() * 2 - 1 - this.slapZ) * 0.16;
        slapL = this.slapZ * this.slapNow[0] * 1.3;
        slapR = this.slapZ * this.slapNow[1] * 1.3;
        this.slapNow[0] *= slapFade;
        this.slapNow[1] *= slapFade;
      }

      let stoneL = 0, stoneR = 0;
      if (stones > 0 || this.stoneRing > 0) {
        this.stoneRing = stones > 0 ? 2000 : this.stoneRing - 1;
        let l = 0, r = 0;
        const which = (this.uniform() * 4) | 0;
        // Mostly grit, and now and then one worth flinching at.
        if (this.uniform() < left * dt) l = 0.12 + 0.75 * this.uniform() ** 4;
        if (this.uniform() < right * dt) r = 0.12 + 0.75 * this.uniform() ** 4;
        stoneL = this.left.gravel(which, l);
        stoneR = this.right.gravel(which, r);
      }

      // A tyre that has stopped turning screams: the rubber sticks and lets go about a
      // thousand times a second, never quite evenly, and lower as the car slows down.
      let scream = 0;
      for (let a = 0; a < 2; a++) {
        this.lockNow[a] += (this.lock[a] - this.lockNow[a]) * ease * 0.5;
        const on = this.lockNow[a];
        if (on < 0.02) continue;
        this.drift[a] += (this.uniform() * 2 - 1 - this.drift[a]) * 0.004;
        const hz = (a ? 640 : 820) + 5.2 * this.speed;
        this.howl[a] += hz * (1 + 0.9 * this.drift[a]) * dt;
        if (this.howl[a] >= 1) this.howl[a] -= 1;
        const p = this.howl[a] * 2 * Math.PI;
        scream += Math.sqrt(on) * moving * (Math.sin(p) + 0.5 * Math.sin(2 * p + 0.6) + 0.28 * Math.sin(3 * p))
          * (0.75 + 3 * this.drift[a]);
      }
      scream *= 0.23;

      this.scrapeNow += (this.scrape - this.scrapeNow) * ease;
      let floor = 0;
      if (this.scrapeNow > 0.01) {
        // Metal on stone is not a hiss: it catches and lets go, a few hundred times a second.
        if (--this.hold <= 0) {
          this.hold = Math.round(this.sr * (0.0006 + 0.0035 * this.uniform()));
          this.grit = (0.25 + 0.75 * this.uniform()) * (this.uniform() < 0.5 ? -1 : 1);
        }
        const x = (this.uniform() - 0.5) * 2 * Math.abs(this.grit) + 0.35 * this.grit;
        for (const mode of this.plate) floor += mode.run(x);
        floor = Math.tanh(floor * 2.4) * 0.42 * this.scrapeNow;
      }
      // The blow of the floor arriving, felt more than heard.
      const down = this.scrapeNow > 0.25 ? 1 : this.scrapeNow < 0.08 ? 0 : this.wasDown;
      floor += this.slam.run(down > this.wasDown ? 0.5 + 0.7 * this.scrapeNow : 0);
      this.wasDown = down;

      const l = this.left.run(this.knock[0]), r = this.right.run(this.knock[1]);
      // Both sides are one tub, so each ear gets some of the other wheel.
      const both = 0.34 * (l + r);
      this.lowZ += (both - this.lowZ) * 0.02;
      outL[k] = Math.tanh(l + 0.28 * r + this.lowZ + floor + scream + slapL + 0.3 * slapR + stoneL + 0.35 * stoneR);
      outR[k] = Math.tanh(r + 0.28 * l + this.lowZ + floor + scream + slapR + 0.3 * slapL + stoneR + 0.35 * stoneL);
    }
  }

  /** Nothing is happening to the car. */
  private get idle(): boolean {
    return this.scrape < 0.01 && this.scrapeNow < 0.01
      && this.kerb.every(quiet) && this.on.every(quiet) && this.gravel.every(quiet)
      && this.lock.every(quiet) && this.lockNow.every(quiet)
      && (this.speed < 0.5 || (this.flat.every((k) => k < 0.05) && this.soft.every((k) => k < 0.05)));
  }
}
