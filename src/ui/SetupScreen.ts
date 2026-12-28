import './setup.css';

import { applySetup, specForTeam, baselineSetupFor, type CarSetup, type VehicleSpec } from '../physics/VehicleSpec';
import { DRY_COMPOUNDS, WET_COMPOUNDS, getCompound, type CompoundId } from '../data/tires';
import type { Team } from '../data/teams';
import type { TrackDefinition } from '../data/tracks/TrackDefinition';
import { button, el } from './frontendKit';

/**
 * The car setup page.
 *
 * Every control writes into a `CarSetup`, which `applySetup` turns into the
 * `VehicleSpec` the physics runs. The figures at the top are worked out from
 * that same spec, so they move because the car changed, and they stay in view
 * because a figure you have to scroll to find is one nobody sees change.
 *
 * Every control moves at least one of those figures. A slider that changes
 * nothing on the page is a slider nobody can learn from.
 */

/** One adjustable part of the car, and how it reads. */
interface Param {
  key: keyof CarSetup;
  name: string;
  min: number;
  max: number;
  step: number;
  /** The two ends of the travel. */
  low: string;
  high: string;
  format: (v: number) => string;
  /** What you get and what you give up. */
  what: string;
}

const split = (front: string, back: string) => (v: number): string =>
  (Math.abs(v) < 0.05 ? 'Middle' : Math.round(Math.abs(v) * 100) + '% ' + (v > 0 ? front : back));

const PARAMS: Param[] = [
  {
    key: 'downforceLevel', name: 'Wings', min: 0, max: 1, step: 0.05,
    low: 'Small', high: 'Big',
    format: (v) => (v * 100).toFixed(0) + '%',
    what: 'Big wings push the car on to the road, so it grips in corners. They also slow it down on the straights.',
  },
  {
    key: 'gearing', name: 'Gears', min: 0, max: 1, step: 0.05,
    low: 'Short', high: 'Long',
    format: (v) => (v * 100).toFixed(0) + '%',
    what: 'Short gears pull harder out of slow corners. Long gears keep pulling to the end of a long straight.',
  },
  {
    key: 'aeroBalance', name: 'Wing balance', min: -1, max: 1, step: 0.1,
    low: 'Grip at the back', high: 'Grip at the front',
    format: split('front', 'back'),
    what: 'Works at high speed. More at the front and the car turns in harder, but the back can slide.',
  },
  {
    key: 'suspensionBalance', name: 'Anti-roll bars', min: -1, max: 1, step: 0.1,
    low: 'Stiff back', high: 'Stiff front',
    format: split('front', 'back'),
    what: 'Works at every speed. A stiff back helps the car turn and makes it easier to spin. A stiff front is safer and slower to turn.',
  },
  {
    key: 'diffLock', name: 'Differential', min: 0, max: 1, step: 0.05,
    low: 'Open', high: 'Locked',
    format: (v) => (v * 100).toFixed(0) + '%',
    what: 'Ties the two back wheels together. Locked is steady when you put the power down. Open turns more easily in slow corners.',
  },
  {
    key: 'brakeBias', name: 'Brake balance', min: 0.5, max: 0.68, step: 0.01,
    low: 'More at the back', high: 'More at the front',
    format: (v) => (v * 100).toFixed(0) + '% front',
    what: 'Too much at the front and the front wheels lock, so you go straight on. Too much at the back and you spin.',
  },
];

/** Changes from the engineers' setup, for somebody who does not want six sliders. */
const QUICK: { name: string; note: string; change: Partial<Record<keyof CarSetup, number>> }[] = [
  { name: 'The engineers\' setup', note: 'Made for this circuit', change: {} },
  { name: 'Faster on the straights', note: 'Less grip in corners', change: { downforceLevel: -0.2, gearing: 0.15 } },
  { name: 'More grip in corners', note: 'Slower on the straights', change: { downforceLevel: 0.2, gearing: -0.1 } },
  { name: 'Harder to spin', note: 'Slower to turn', change: { aeroBalance: -0.4, suspensionBalance: 0.4, diffLock: 0.2 } },
];

export interface SetupScreenOptions {
  setup: CarSetup;
  compound: CompoundId;
  team: Team;
  track: TrackDefinition;
  /** True when the session is expected to be wet, so inters and wets are offered. */
  offerWets: boolean;
  /**
   * Set for a race, where the grid tyre belongs to the strategy and not to this
   * sheet. The section becomes a statement of what is being fitted and where
   * that was decided.
   *
   * A third place to pick the same tyre is a third answer to one question, and
   * the last one to run wins by accident rather than by intent. The setup sheet
   * is about the car; the strategy page is about the race.
   */
  compoundLocked?: boolean;
  onChange: (setup: CarSetup, compound: CompoundId) => void;
}

/**
 * What drives the car at the end of the longest straight, W. A 2026 car is on
 * its engine alone by then: the electric motor fades out from 290 km/h.
 */
function topEndPowerW(spec: VehicleSpec): number {
  return spec.rules === 'f1' ? spec.icePowerW : spec.icePowerW + spec.ersPowerW;
}

/**
 * Drag-limited top speed, m/s.
 *
 * At terminal velocity the drag force equals the tractive force, and tractive
 * force is power over speed: cd*v^2 = P*eff/v, so v = cbrt(P*eff/cd). Rolling
 * resistance shaves a little off, which the 0.96 accounts for. A 2026 car has
 * its wings open there, and runs into the end of its power curve as well.
 */
function dragLimitedMs(spec: VehicleSpec): number {
  const f1 = spec.rules === 'f1';
  const cd = spec.cdBase * (f1 ? 1 - spec.drsDragReduction : 1);
  return Math.cbrt((topEndPowerW(spec) * spec.driveEfficiency) / cd) * (f1 ? 0.92 : 0.96);
}

/** Road speed at the limiter in top gear, km/h. */
function topGearSpeedKph(spec: VehicleSpec): number {
  const ratio = spec.gearRatios[spec.gearRatios.length - 1];
  return ((spec.redlineRpm / 9.5493 / ratio) * spec.tireRadiusM * 3.6);
}

/**
 * The top speed the car will actually see, m/s.
 *
 * Whichever runs out first: the drag the wing is making, or the limiter in top
 * gear. Quoting only the drag limit was why the gearing slider appeared to do
 * nothing to the headline number — gear a car short enough and it hits the rev
 * limiter long before it runs out of power, which is exactly the mistake the
 * slider exists to let you make.
 */
function topSpeedMs(spec: VehicleSpec): number {
  return Math.min(dragLimitedMs(spec), topGearSpeedKph(spec) / 3.6);
}

/** Steady-state lateral g at a given speed, from downforce and weight. */
function lateralG(spec: VehicleSpec, speedMs: number, massKg: number): number {
  const load = massKg * 9.81 + spec.clBase * speedMs * speedMs;
  return (spec.baseMu * load) / (massKg * 9.81);
}

/**
 * Braking limit and the axle that gives up first, at a reference speed.
 *
 * This is the cell that makes the brake bias slider mean something. An axle
 * locks when the braking force asked of it exceeds the grip its load can
 * supply, and both sides of that move: the bias decides the share of force each
 * axle is asked for, while weight transfer under braking loads the front and
 * unloads the rear, and downforce adds load to both in the aero split.
 *
 * Front locks when     bias*m*a = mu*(Wf + aeroF*DF + m*a*h/L)
 * Rear locks when  (1-bias)*m*a = mu*(Wr + (1-aeroF)*DF - m*a*h/L)
 *
 * Solve each for the deceleration `a` at which it happens; the smaller one is
 * the limit, and its axle is the one that locks. Bias the brakes far enough
 * forward and the front term goes negative — the front can never out-grip the
 * force it is given, which is the front-lock understeer every driver knows.
 */
function brakingLimit(spec: VehicleSpec, speedMs: number, massKg: number): { g: number; axle: string } {
  const g = 9.81;
  const L = spec.wheelbaseM;
  const h = spec.cogHeightM;
  const df = spec.clBase * speedMs * speedMs;
  // cogToFrontM is the distance from the CoG to the front axle, so the front
  // carries the fraction of static weight that sits behind it.
  const frontStatic = (L - spec.cogToFrontM) / L;
  const wf = frontStatic * massKg * g + spec.aeroBalanceFront * df;
  const wr = (1 - frontStatic) * massKg * g + (1 - spec.aeroBalanceFront) * df;
  const b = spec.brakeBalanceFront;
  const mu = spec.baseMu;

  const frontDen = b * massKg - mu * massKg * h / L;
  const aFront = frontDen > 1e-6 ? (mu * wf) / frontDen : Infinity;
  const aRear = (mu * wr) / ((1 - b) * massKg + mu * massKg * h / L);

  // Report the grip limit, not the smaller of that and what the calipers can
  // physically apply. Clamping to the pedal would flatten the readout across
  // most of the bias range and leave the slider apparently doing nothing.
  const limit = Math.min(aFront, aRear);
  return { g: limit / g, axle: aFront < aRear ? 'The front wheels lock first' : 'The back wheels lock first' };
}

/**
 * Handling balance: how much of the cornering work each axle can do, against
 * how much it is asked to do.
 *
 * Two things decide it and this combines both, because on a real car they trade
 * against each other. The aero term is the front axle's share of total vertical
 * load measured against the 45% share of lateral force a bicycle model demands
 * of it. The mechanical term is the ratio of the axles' cornering stiffnesses,
 * which is what the anti-roll bars and the differential move.
 *
 * Positive is a car that rotates, negative is a car that pushes.
 */
function balanceIndex(spec: VehicleSpec, speedMs: number, massKg: number): number {
  const df = spec.clBase * speedMs * speedMs;
  const weight = massKg * 9.81;
  const frontCapacity = (spec.aeroBalanceFront * df + 0.45 * weight) / (df + weight);
  const aeroTerm = frontCapacity / 0.45 - 1;
  const mechTerm = spec.corneringStiffnessFront / spec.corneringStiffnessRear - 1;
  return (aeroTerm * 0.6 + mechTerm * 0.4) * 100;
}

/** How much more willing to turn than the engineers' car this one is. */
function sharpness(spec: VehicleSpec, ref: VehicleSpec, massKg: number): number {
  return balanceIndex(spec, 200 / 3.6, massKg) - balanceIndex(ref, 200 / 3.6, massKg);
}

/**
 * Builds the page into `parent`.
 *
 * The figures update in place. Rebuilding the page would destroy the slider
 * somebody has their finger on.
 */
export function buildSetupScreen(parent: HTMLElement, opts: SetupScreenOptions): void {
  const page = el('div', 'su', parent);
  const setup = opts.setup;
  let compound = opts.compound;
  const teamSpec = specForTeam(opts.team.performance);
  const base = baselineSetupFor(opts.track.downforceDemand, setup.fuelLoadL);
  const ref = applySetup(teamSpec, base);
  const mass = teamSpec.dryMassKg + setup.fuelLoadL * teamSpec.fuelDensity;

  /** Everything that has to be redrawn when a value changes. */
  const refresh: (() => void)[] = [];
  const changed = (): void => {
    const now = applySetup(teamSpec, setup);
    for (const f of figures) f(now);
    for (const fn of refresh) fn();
    opts.onChange(setup, compound);
  };

  // --- What the car will do ---
  const bar = el('div', 'su-now', page);
  const figures: ((now: VehicleSpec) => void)[] = [];
  const figure = (label: string, read: (now: VehicleSpec) => [value: string, note: string, tone: string]): HTMLElement => {
    const cell = el('div', 'su-fig', bar);
    el('div', 'su-fig-label', cell, label);
    const value = el('div', 'su-fig-value', cell);
    const note = el('div', 'su-fig-note', cell);
    let last = '';
    figures.push((now) => {
      const [v, n, tone] = read(now);
      if (last && v + n !== last) {
        cell.classList.remove('bump');
        void cell.offsetWidth; // Restarts the flash when the last one is still running.
        cell.classList.add('bump');
      }
      last = v + n;
      value.textContent = v;
      note.textContent = n;
      cell.dataset.tone = tone;
    });
    return cell;
  };
  const than = 'than the engineers\' setup';
  const share = (now: number, was: number): [string, string, string] => {
    const d = Math.round((now / was - 1) * 100);
    return d === 0 ? ['Standard', 'as the engineers set it', ''] : [Math.abs(d) + '% ' + (d > 0 ? 'more' : 'less'), than, d > 0 ? 'good' : 'bad'];
  };

  figure('Top speed', (now) => {
    const v = topSpeedMs(now) * 3.6, d = Math.round(v) - Math.round(topSpeedMs(ref) * 3.6);
    return [v.toFixed(0) + ' km/h', d === 0 ? 'as the engineers set it' : `${Math.abs(d)} km/h ${d > 0 ? 'faster' : 'slower'}`, d > 0 ? 'good' : d < 0 ? 'bad' : ''];
  });
  figure('Grip in fast corners', (now) => share(lateralG(now, 250 / 3.6, mass), lateralG(ref, 250 / 3.6, mass)));
  figure('Braking', (now) => {
    const b = brakingLimit(now, 250 / 3.6, mass);
    const [v, , tone] = share(b.g, brakingLimit(ref, 250 / 3.6, mass).g);
    return [v, b.axle, tone];
  });
  const turn = figure('Turning', (now) => {
    const d = sharpness(now, ref, mass);
    return d > 0.7 ? ['Sharper', 'turns harder, slides sooner', ''] : d < -0.7 ? ['Calmer', 'harder to spin, slower to turn', ''] : ['Balanced', 'as the engineers set it', ''];
  });
  const scale = el('div', 'su-scale', turn);
  scale.setAttribute('aria-hidden', 'true');
  const dot = el('i', '', scale);
  figures.push((now) => { dot.style.left = 50 + 46 * Math.max(-1, Math.min(1, sharpness(now, ref, mass) / 14)) + '%'; });
  figure('Top gear is good for', (now) => {
    const v = topGearSpeedKph(now), held = v < dragLimitedMs(now) * 3.6;
    return [v.toFixed(0) + ' km/h', held ? 'this is holding you back' : 'more than you will reach', held ? 'bad' : ''];
  });

  // --- One press ---
  el('h2', 'su-title', page, 'Quick choices');
  const quick = el('div', 'su-quick', page);
  const same = (want: CarSetup): boolean => PARAMS.every((p) => Math.abs((setup[p.key] as number) - (want[p.key] as number)) < p.step / 2);
  for (const q of QUICK) {
    const want: CarSetup = { ...base };
    for (const p of PARAMS) {
      const v = Math.max(p.min, Math.min(p.max, (base[p.key] as number) + (q.change[p.key] ?? 0)));
      (want[p.key] as number) = v;
    }
    const b = button('su-pick', quick, () => {
      for (const p of PARAMS) (setup[p.key] as number) = want[p.key] as number;
      changed();
    });
    // At Monaco the wings are already as big as they go.
    const wing = q.change.downforceLevel;
    const full = wing !== undefined && Math.abs(want.downforceLevel - base.downforceLevel) < 0.01;
    b.disabled = full;
    el('span', 'su-pick-name', b, q.name);
    el('span', 'su-pick-note', b, full ? 'The wings are already at their limit here' : q.note);
    if (!full) refresh.push(() => { b.classList.toggle('on', same(want)); b.setAttribute('aria-pressed', String(same(want))); });
  }

  // --- Every part ---
  el('h2', 'su-title', page, 'Or set each part yourself');
  const list = el('div', 'su-list', page);
  for (const p of PARAMS) {
    const item = el('div', 'su-item', list);
    const top = el('div', 'su-item-top', item);
    el('div', 'su-item-name', top, p.name);
    const value = el('div', 'su-item-value', top);

    const row = el('div', 'su-row', item);
    // Many small steps do not add up to a round number, so each lands on the grid.
    const set = (v: number): void => {
      (setup[p.key] as number) = Math.round(Math.min(p.max, Math.max(p.min, v)) / p.step) * p.step;
      changed();
    };
    const step = (text: string, dir: 1 | -1): void => {
      const b = button('su-step', row, () => set((setup[p.key] as number) + dir * p.step));
      b.textContent = text;
      b.setAttribute('aria-label', p.name + (dir > 0 ? ' up' : ' down'));
    };
    step('−', -1);
    const slider = document.createElement('input');
    slider.type = 'range';
    slider.className = 'su-slider';
    slider.min = String(p.min); slider.max = String(p.max); slider.step = String(p.step);
    slider.setAttribute('aria-label', p.name);
    slider.addEventListener('input', () => { (setup[p.key] as number) = Number(slider.value); changed(); });
    row.appendChild(slider);
    step('+', 1);

    const ends = el('div', 'su-ends', item);
    el('span', '', ends, p.low);
    el('span', '', ends, p.high);
    el('p', 'su-what', item, p.what);

    refresh.push(() => {
      const v = setup[p.key] as number;
      value.textContent = p.format(v);
      slider.value = String(v);
      slider.style.setProperty('--at', (100 * (v - p.min)) / (p.max - p.min) + '%');
    });
  }

  // --- Tyres ---
  el('h2', 'su-title', page, opts.compoundLocked ? 'Tyres you start on' : 'Tyres');
  const tyres = el('div', 'su-tyres', page);
  const offered = opts.compoundLocked ? [compound] : opts.offerWets ? [...DRY_COMPOUNDS, ...WET_COMPOUNDS] : [...DRY_COMPOUNDS];
  for (const id of offered) {
    const c = getCompound(id);
    const t = opts.compoundLocked ? el('div', 'su-tyre', tyres) : button('su-tyre', tyres, () => { compound = id; changed(); });
    const ring = el('span', 'su-ring', t, c.code);
    ring.style.setProperty('--compound', '#' + c.colour.toString(16).padStart(6, '0'));
    const words = el('span', 'su-tyre-text', t);
    el('span', 'su-pick-name', words, c.name);
    el('span', 'su-pick-note', words, opts.compoundLocked ? 'Set by your tyre plan. Change it there.' : TYRE_NOTE[id] ?? '');
    if (t instanceof HTMLButtonElement) {
      refresh.push(() => { t.classList.toggle('on', compound === id); t.setAttribute('aria-pressed', String(compound === id)); });
    }
  }

  // Draw everything once, so the page is right before anything is touched.
  const now = applySetup(teamSpec, setup);
  for (const f of figures) f(now);
  for (const fn of refresh) fn();
}

export const TYRE_NOTE: Partial<Record<CompoundId, string>> = {
  soft: 'Fastest, and worn out first',
  medium: 'Quick enough, and it lasts',
  hard: 'Slowest, and it keeps going',
  intermediate: 'For a damp road',
  wet: 'For standing water',
};

/** The setup the engineers would hand you for a circuit. */
export function defaultSetupFor(track: TrackDefinition, fuelL = 100): CarSetup {
  return baselineSetupFor(track.downforceDemand, fuelL);
}

/**
 * What a setup does to the car, in two sentences, for the card on the way in.
 * Worked out from the same spec as the page and the car.
 */
export function setupSummary(
  team: Team,
  track: TrackDefinition,
  setup: CarSetup,
): { headline: string; detail: string; modified: boolean } {
  const own = specForTeam(team.performance);
  const spec = applySetup(own, setup);
  const base = baselineSetupFor(track.downforceDemand, setup.fuelLoadL);
  const mass = spec.dryMassKg + setup.fuelLoadL * spec.fuelDensity;
  const modified = (Object.keys(base) as (keyof CarSetup)[])
    .some((k) => Math.abs(setup[k] - base[k]) > 1e-6);

  const wing = setup.downforceLevel;
  const turn = sharpness(spec, applySetup(own, base), mass);
  return {
    headline: (modified ? 'Your own setup' : 'Set up by your engineers') + ' for ' + track.name,
    detail:
      'Tops out at ' + (topSpeedMs(spec) * 3.6).toFixed(0) + ' km/h. ' +
      (wing < 0.35 ? 'Small wings: fast on the straights, less grip in corners. '
        : wing > 0.65 ? 'Big wings: strong grip in corners, slower on the straights. '
          : 'Medium wings: good in corners and good on the straights. ') +
      (turn > 0.7 ? 'It turns in hard and the back can slide.' : turn < -0.7 ? 'It is calm and hard to spin.' : ''),
    modified,
  };
}
