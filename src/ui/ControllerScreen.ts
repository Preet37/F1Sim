import './controller.css';
import './frontend.css';

import type { InputController } from '../input/InputController';
import { optBlock, optSlider, optSwitch } from './frontendKit';
import { pressable } from './MenuNav';
import {
  autoProfileFor, axisFromCapture, baselineOf, buttonFromCapture, buttonPressed,
  captureInput, describeAxis, describeButton, pedalTravel, pedalValue,
  signatureOf, steerResponse, steerTravel,
  AXIS_LABELS, AXIS_ROLES, BUTTON_ACTIONS, BUTTON_LABELS,
  type AxisRole, type ButtonAction, type GamepadLike,
  type GamepadProfile, type GamepadSettings, type PadBaseline,
} from '../input/GamepadProfile';

/** What the car is driven with. A clutch can be stored in a profile, and nothing uses one. */
const DRIVEN_AXES = AXIS_ROLES.filter((r) => r !== 'clutch');

/**
 * The controller setup and calibration page.
 *
 * WHY THIS IS A LIVE SCREEN AND NOT A FORM
 *
 * Every other settings page in this game can be a list of choices, because the
 * player knows what they are choosing. Controller configuration is the one place
 * where that is not true: the player does not know what their device reports,
 * cannot know, and neither can the game. A wheel that idles its throttle at +1
 * and a pad that idles it at 0 are indistinguishable from a single sample, and
 * the difference between them is whether the car sits at half throttle in the
 * garage.
 *
 * So the design principle for this page is that NOTHING IS ASSERTED WITHOUT
 * BEING SHOWN. Every axis has a bar that moves while you touch the control, and
 * that bar draws two things: the raw travel and the value the car will actually
 * receive. Those two being different is what a deadzone IS, and being able to
 * see the gap between them is the difference between a calibration screen and a
 * screen of numbers you have to take on faith.
 *
 * The other consequence is that the page has to run at frame rate. `tick()` is
 * called from the game loop; the screen never polls on its own timer, because a
 * second timer would drift against the one the input layer samples on and the
 * bars would lag behind the hands moving the control.
 */

export interface ControllerScreenOptions {
  input: InputController;
  settings: GamepadSettings;
  /** Called after any change, so the caller can persist. */
  onChange: () => void;
}

export interface ControllerScreenHandle {
  /** Call once per animation frame while the screen is open. */
  tick(): void;
  /** Waiting for the button or stick to use, so nothing pressed is for the page. */
  readonly binding: boolean;
  /** Measuring how far something travels. */
  readonly calibrating: boolean;
  /** Releases the input layer and the device-change hook. */
  dispose(): void;
}

/** A binding in progress. */
interface Pending {
  target: { kind: 'axis'; role: AxisRole } | { kind: 'button'; action: ButtonAction };
  baseline: PadBaseline;
  startedAt: number;
}

/** A calibration in progress. */
interface Calibration {
  role: AxisRole;
  phase: 'rest' | 'sweep';
  /** Running extremes seen during the sweep, in raw device units. */
  lo: number;
  hi: number;
  /** The rest value captured in phase one. */
  rest: number;
}

/** Binding gives up after this long so the page cannot get stuck. */
const BIND_TIMEOUT_MS = 8000;

export function buildControllerScreen(
  parent: HTMLElement,
  opts: ControllerScreenOptions,
): ControllerScreenHandle {
  const input = opts.input;
  const pads = input.gamepads;
  const settings = opts.settings;

  const root = document.createElement('div');
  root.className = 'ctrl';
  parent.appendChild(root);

  /** Redraws that run every frame. */
  let ticks: (() => void)[] = [];
  /** Set when the page's structure — not just its values — has to be rebuilt. */
  let dirty = true;
  let pending: Pending | null = null;
  let calib: Calibration | null = null;

  const previousDevicesHook = pads.onDevicesChanged;
  pads.onDevicesChanged = () => { dirty = true; };

  const el = (tag: string, cls: string, p: HTMLElement, text = ''): HTMLElement => {
    const d = document.createElement(tag);
    if (cls) d.className = cls;
    if (text) d.textContent = text;
    p.appendChild(d);
    return d;
  };

  const button = (label: string, p: HTMLElement, onClick: () => void, cls = 'ctrl-btn'): HTMLButtonElement => {
    const b = document.createElement('button');
    b.className = cls;
    b.textContent = label;
    b.addEventListener('click', onClick);
    p.appendChild(b);
    return b;
  };

  const persist = () => opts.onChange();

  /** The profile being edited, created on demand for whatever is plugged in. */
  function currentProfile(): GamepadProfile | null {
    const pad = pads.activePad();
    if (!pad) return null;
    const sig = signatureOf(pad);
    let p = settings.profiles[sig];
    if (!p) {
      p = autoProfileFor(pad);
      settings.profiles[sig] = p;
      persist();
    }
    return p;
  }

  // =========================================================================
  // Binding and calibration state machines
  // =========================================================================

  function beginBind(target: Pending['target']): void {
    const pad = pads.activePad();
    if (!pad) return;
    calib = null;
    pending = { target, baseline: baselineOf(pad), startedAt: performance.now() };
    // The device must not drive the car — or this page's own buttons — while
    // the player is mashing it to bind something.
    input.gamepadSuspended = true;
    dirty = true;
  }

  function cancelBind(): void {
    pending = null;
    input.gamepadSuspended = calib !== null;
    dirty = true;
  }

  function resolveBind(pad: GamepadLike): void {
    if (!pending) return;
    if (performance.now() - pending.startedAt > BIND_TIMEOUT_MS) { cancelBind(); return; }

    const profile = currentProfile();
    if (!profile) return;

    // The button that pressed 'Change' was down when this began. Once it is let
    // go it can be the answer like any other.
    const { buttons } = pending.baseline;
    pad.buttons.forEach((b, i) => { buttons[i] = Math.min(buttons[i] ?? 0, b.value || (b.pressed ? 1 : 0)); });

    const prefer = pending.target.kind === 'axis' ? 'axis' : 'button';
    const cap = captureInput(pad, pending.baseline, prefer);
    if (!cap) return;

    if (pending.target.kind === 'axis') {
      const role = pending.target.role;
      // An axis role can legitimately end up on a button — an Xbox trigger IS
      // the throttle — and `axisFromCapture` keeps the kind it actually got
      // rather than refusing the input the player just gave.
      profile.axes[role] = axisFromCapture(cap, profile.axes[role], role);
    } else {
      // And a button action can legitimately end up on an axis: wheel rims put
      // rotary encoders and hats on axes, and a paddle on a cheap wheel often
      // reports as one too.
      profile.buttons[pending.target.action] = buttonFromCapture(cap);
    }
    pending = null;
    input.gamepadSuspended = calib !== null;
    persist();
    dirty = true;
  }

  function beginCalibration(role: AxisRole): void {
    pending = null;
    calib = { role, phase: 'rest', lo: 0, hi: 0, rest: 0 };
    input.gamepadSuspended = true;
    dirty = true;
  }

  function endCalibration(): void {
    calib = null;
    input.gamepadSuspended = pending !== null;
    dirty = true;
  }

  /**
   * Turns the recorded sweep into a calibration.
   *
   * For steering, the two extremes are the two stops and the captured rest is
   * the centre — kept separate on purpose, because a wheel's centre is rarely
   * exactly halfway between its stops and forcing it to be would leave the car
   * pulling to one side with the wheel straight.
   *
   * For a pedal there is only one direction that means anything, so the "full"
   * end is whichever extreme ended up further from rest. That single line is
   * what makes a pedal resting at +1 and travelling to -1 work identically to
   * a trigger resting at 0 and travelling to +1, with no per-device special
   * cases anywhere else in the codebase.
   */
  function commitCalibration(profile: GamepadProfile, c: Calibration): void {
    const cal = profile.axes[c.role];
    cal.rest = c.rest;
    if (c.role === 'steer') {
      cal.max = Math.max(c.hi, c.rest);
      cal.min = Math.min(c.lo, c.rest);
    } else {
      const upTravel = Math.abs(c.hi - c.rest);
      const downTravel = Math.abs(c.rest - c.lo);
      cal.max = upTravel >= downTravel ? c.hi : c.lo;
      cal.min = c.rest;
    }
    // A sweep that never left the rest position has told us nothing; keeping it
    // would produce a zero-width range and an axis that reads 0 forever.
    const usable = Math.abs(cal.max - cal.rest) > 0.15;
    cal.calibrated = usable;
    if (!usable) {
      // Fall back to the full nominal range rather than leaving a zero-width
      // one behind. A player who pressed Finish without moving anything gets a
      // working axis and a screen that still says "not calibrated".
      cal.max = 1;
      cal.min = -1;
    }
    persist();
  }

  // =========================================================================
  // Small reusable pieces
  // =========================================================================

  /**
   * Writes a style property only when it actually changes.
   *
   * This is not a micro-optimisation, it is what makes the page usable. The
   * screen redraws at frame rate, and assigning to `style` unconditionally
   * marks the element dirty every single frame — which invalidates style and
   * paint for a page that is around 1900px tall and full of borders, rounded
   * corners and an SVG. Measured in a software rasteriser, writing every frame
   * dropped the whole application from 61fps to 2, and the controller page is
   * the ONE page whose entire purpose is showing you a control responding in
   * real time. Writing only on change puts it back to 61.
   */
  function setStyle(node: HTMLElement, prop: 'left' | 'width', value: string): void {
    if (node.style[prop] !== value) node.style[prop] = value;
  }

  function setText(node: HTMLElement, value: string): void {
    if (node.textContent !== value) node.textContent = value;
  }

  /** Quantised so sub-pixel jitter on an analogue axis does not cause a write. */
  function pct(v: number): string {
    return v.toFixed(2) + '%';
  }

  /**
   * A live bar.
   *
   * `bipolar` bars grow from the centre, which is the only honest way to draw
   * a steering axis: a bar that grows from the left would show "hard left" and
   * "centred" as the same visual quantity of nothing.
   */
  function liveBar(p: HTMLElement, bipolar: boolean) {
    const bar = el('div', 'ctrl-bar', p);
    const fill = el('div', 'ctrl-bar-fill', bar);
    if (bipolar) el('div', 'ctrl-bar-centre', bar);
    const raw = el('div', 'ctrl-bar-raw', bar);
    return {
      set(value: number, rawValue: number) {
        if (bipolar) {
          const v = Math.max(-1, Math.min(1, value));
          const half = Math.abs(v) * 50;
          setStyle(fill, 'left', pct(v >= 0 ? 50 : 50 - half));
          setStyle(fill, 'width', pct(half));
          setStyle(raw, 'left', pct(50 + Math.max(-1, Math.min(1, rawValue)) * 50));
        } else {
          const v = Math.max(0, Math.min(1, value));
          setStyle(fill, 'left', '0%');
          setStyle(fill, 'width', pct(v * 100));
          setStyle(raw, 'left', pct(Math.max(0, Math.min(1, rawValue)) * 100));
        }
      },
    };
  }

  const slider = (
    p: HTMLElement, name: string, note: string,
    min: number, max: number, step: number,
    get: () => number, set: (v: number) => void,
    format: (v: number) => string,
  ): void => optSlider(p, {
    name, note, value: get(), min, max, step, format, onInput: set, onCommit: persist,
  });

  // =========================================================================
  // The page
  // =========================================================================

  /** Rebuilds, and leaves the keyboard or the pad where it was. */
  function rebuild(): void {
    const at = document.activeElement as HTMLElement | null;
    const row = at && root.contains(at) ? at.closest<HTMLElement>('[data-row]')?.dataset.row ?? '' : null;
    const label = at?.textContent ?? '', name = at?.getAttribute('aria-label');
    draw();
    if (row === null) return;
    const inRow = [...root.querySelectorAll<HTMLButtonElement>(row ? `[data-row="${row}"] button` : 'button, input, [tabindex="0"]')]
      .filter((b) => !b.disabled);
    (inRow.find((b) => (name ? b.getAttribute('aria-label') === name : b.textContent === label)) ?? (row ? inRow[0] : undefined))
      ?.focus({ preventScroll: true });
  }

  function draw(): void {
    ticks = [];
    root.innerHTML = '';

    const devices = pads.list();
    const pad = pads.activePad();
    const profile = currentProfile();

    // --- Devices -----------------------------------------------------------
    if (devices.length === 0) {
      optBlock(root, {
        head: 'No controller yet',
        line: 'Plug in a gamepad or a wheel, then press any button on it.',
        note: 'The browser only shows a controller to the game once it has been used. Keyboard and touch keep working.',
      });
      return;
    }

    const grid = el('div', 'card-grid', root);
    for (const d of devices) {
      const selected = pad !== null && d.index === pad.index;
      const card = el('div', 'card' + (selected ? ' selected' : ''), grid);
      // The browser adds its own notes to the name, in brackets.
      el('div', 'card-name', card, d.id.replace(/\s*\(.*$/, '').replace(/^[0-9a-f]{4}-[0-9a-f]{4}-/i, '') || 'Controller');
      el('div', 'card-meta', card,
        d.cls === 'wheel' ? 'Racing wheel' : d.cls === 'standard' ? 'Gamepad' : 'Controller');
      pressable(card, () => {
        pads.preferredSignature = d.signature;
        settings.activeSignature = d.signature;
        persist();
        dirty = true;
      });
    }

    if (!pad || !profile) return;

    // A wheel's starting profile is a guess, and saying so is the difference
    // between a player calibrating it and a player concluding the game is broken.
    const uncalibrated = DRIVEN_AXES.filter(
      (r) => profile.axes[r].kind !== 'none' && !profile.axes[r].calibrated,
    );
    if (uncalibrated.length > 0 && profile.deviceClass !== 'standard') {
      const names = uncalibrated.map((r) => AXIS_LABELS[r].toLowerCase());
      optBlock(root, {
        head: 'Set this one up first',
        line: 'Press Calibrate for ' + (names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' : '') + names[names.length - 1] + ' below.',
        note: 'The game cannot know how far your pedals travel until you show it. Until then the car may drive off, or brake, by itself.',
      }).classList.add('ctrl-warn');
    }

    // --- Axes --------------------------------------------------------------
    el('div', 'section-title', root, 'Steering and pedals');
    const axisList = el('div', 'ctrl-list', root);
    for (const role of DRIVEN_AXES) buildAxisRow(axisList, profile, role);

    // --- Buttons -----------------------------------------------------------
    el('div', 'section-title', root, 'Buttons');
    const btnGrid = el('div', 'ctrl-buttons', root);
    for (const action of BUTTON_ACTIONS) buildButtonRow(btnGrid, profile, action);

    // --- Steering response -------------------------------------------------
    el('div', 'section-title', root, 'How the steering feels');
    const tune = el('div', 'ctrl-tune', root);
    const sliders = el('div', 'ctrl-sliders', tune);
    const steerCal = profile.axes.steer;

    slider(sliders, 'Dead zone',
      'How far you can move before the car turns. Raise it if the car wanders with your hands off.',
      0, 0.35, 0.01,
      () => steerCal.deadzone, (v) => { steerCal.deadzone = v; },
      (v) => (v * 100).toFixed(0) + '%');

    slider(sliders, 'Full steering sooner',
      'The front wheels are fully turned before you reach the end. Good for a wheel you do not want to turn all the way.',
      0, 0.35, 0.01,
      () => steerCal.saturation, (v) => { steerCal.saturation = v; },
      (v) => (v * 100).toFixed(0) + '%');

    slider(sliders, 'Gentle in the middle',
      'Above 1, small movements steer less and a full one still steers fully. Try 1.3 to 1.8 for a stick and 1 for a wheel.',
      0.4, 3, 0.05,
      () => profile.steer.curve, (v) => { profile.steer.curve = v; },
      (v) => v.toFixed(1));

    slider(sliders, 'Sensitivity',
      'Above 1, every movement steers more.',
      0.4, 2, 0.05,
      () => profile.steer.sensitivity, (v) => { profile.steer.sensitivity = v; },
      (v) => v.toFixed(1));

    slider(sliders, 'Steering speed',
      'How fast the front wheels may turn. A low number stops a flick of the thumb from spinning the car.',
      0, 12, 0.5,
      () => profile.steer.rateLimit, (v) => { profile.steer.rateLimit = v; },
      (v) => (v === 0 ? 'Any' : v.toFixed(1)));

    buildPlot(tune, profile);

    // --- Rumble ------------------------------------------------------------
    el('div', 'section-title', root, 'Vibration');
    const ffb = el('div', 'ctrl-list', root);
    if (!pads.hasRumble) {
      optBlock(ffb, { head: 'This controller cannot vibrate here', line: 'Everything else on this page works.' });
    } else {
      optSwitch(ffb, {
        name: 'Vibration',
        note: 'You feel kerbs, grass and gravel, a wheel that locks when you brake and one that spins on the way out of a corner.',
        value: settings.forceFeedback,
        onChange: (v) => {
          settings.forceFeedback = v;
          if (!v) pads.stopRumble();
          persist();
          dirty = true;
        },
      });
      if (settings.forceFeedback) {
        slider(ffb, 'Strength', 'How hard it shakes.', 0, 1, 0.05,
          () => settings.ffbStrength, (v) => { settings.ffbStrength = v; },
          (v) => (v * 100).toFixed(0));
        button('Try it', el('div', 'btn-row', ffb), () => pads.rumble(0.85, 0.5, 350), 'btn ghost');
      }
    }
    if (profile.deviceClass === 'wheel') {
      optBlock(ffb, {
        head: 'The wheel does not push back',
        line: 'A browser cannot turn a steering wheel in your hands.',
        note: 'Set how far it turns in its own software: 360 degrees suits these cars. Then calibrate it above.',
      });
    }

    // --- Reset -------------------------------------------------------------
    const row = el('div', 'btn-row', root);
    button('Reset this controller', row, () => {
      const p = pads.activePad();
      if (!p) return;
      settings.profiles[signatureOf(p)] = autoProfileFor(p);
      persist();
      dirty = true;
    }, 'btn ghost');
  }

  // --- One analogue axis ---------------------------------------------------

  function buildAxisRow(parentEl: HTMLElement, profile: GamepadProfile, role: AxisRole): void {
    const cal = profile.axes[role];
    const binding = pending && pending.target.kind === 'axis' && pending.target.role === role;
    const calibrating = calib?.role === role;
    const bipolar = role === 'steer';

    const row = el('div', 'ctrl-row' + (binding || calibrating ? ' active' : ''), parentEl);
    row.dataset.row = role;
    const head = el('div', 'ctrl-row-head', row);
    el('div', 'ctrl-name', head, AXIS_LABELS[role]);

    el('div', 'ctrl-binding' + (binding ? ' waiting' : cal.kind === 'none' ? ' none' : ''), head,
      binding ? 'Press or move it now' : describeAxis(cal, profile));

    el('div', 'ctrl-spacer', head);

    if (binding) {
      button('Cancel', head, cancelBind);
    } else if (!calibrating) {
      button(cal.kind === 'none' ? 'Choose' : 'Change', head, () => beginBind({ kind: 'axis', role }));
      const calBtn = button('Calibrate', head, () => beginCalibration(role));
      calBtn.disabled = cal.kind === 'none';
      const inv = button('Flip', head, () => {
        cal.invert = !cal.invert;
        persist();
        dirty = true;
      }, 'ctrl-btn' + (cal.invert ? ' on' : ''));
      inv.disabled = cal.kind === 'none';
      inv.setAttribute('aria-pressed', String(cal.invert));
      if (cal.kind !== 'none') {
        button('Clear', head, () => {
          profile.axes[role] = { ...cal, kind: 'none', index: -1, calibrated: false };
          persist();
          dirty = true;
        });
      }
    }

    const bar = liveBar(row, bipolar);
    const outText = el('span', 'val', el('div', 'ctrl-readout', row));

    if (calibrating) buildCalibration(row, profile, role);

    ticks.push(() => {
      const p = pads.activePad();
      if (!p || cal.kind === 'none') {
        bar.set(0, 0);
        setText(outText, 'Nothing is chosen for this');
        return;
      }
      const travel = bipolar ? steerTravel(p, cal) : pedalTravel(p, cal);
      const shown = bipolar ? steerResponse(travel, cal, profile.steer) : pedalValue(p, cal);
      bar.set(shown, travel);
      const full = Math.round(Math.abs(shown) * 100);
      setText(outText, full === 0 ? (bipolar ? 'Straight' : 'Not pressed')
        : bipolar ? (shown < 0 ? 'Left ' : 'Right ') + full + '%' : full + '%');
    });
  }

  /** The two-step calibration wizard, rendered inside an axis row. */
  function buildCalibration(row: HTMLElement, profile: GamepadProfile, role: AxisRole): void {
    const c = calib;
    if (!c) return;
    const box = el('div', 'ctrl-calib', row);
    const step = el('div', 'ctrl-calib-step', box);
    const controls = el('div', 'ctrl-calib-row', box);

    if (c.phase === 'rest') {
      step.innerHTML = role === 'steer'
        ? '<b>Step 1 of 2.</b> Let the wheel or stick go back to the middle and take your hands off it. Then press Set middle.'
        : '<b>Step 1 of 2.</b> Take your foot or finger off completely. Then press Set released.';
      button(role === 'steer' ? 'Set middle' : 'Set released', controls, () => {
        const p = pads.activePad();
        if (!p) return;
        const cal = profile.axes[role];
        const raw = cal.kind === 'axis' ? (p.axes[cal.index] ?? 0) : (p.buttons[cal.index]?.value ?? 0);
        c.rest = raw;
        c.lo = raw;
        c.hi = raw;
        c.phase = 'sweep';
        dirty = true;
      });
      button('Cancel', controls, endCalibration);
      return;
    }

    step.innerHTML = role === 'steer'
      ? '<b>Step 2 of 2.</b> Turn all the way <b>left</b>, then all the way <b>right</b>. Then press Finish.'
      : '<b>Step 2 of 2.</b> Press it all the way down and let go. Then press Finish.';

    const nums = el('div', 'ctrl-calib-nums', controls, '');
    button('Finish', controls, () => {
      commitCalibration(profile, c);
      endCalibration();
    });
    button('Cancel', controls, endCalibration);

    ticks.push(() => {
      const p = pads.activePad();
      const cal = profile.axes[role];
      if (!p || cal.kind === 'none') return;
      const raw = cal.kind === 'axis' ? (p.axes[cal.index] ?? 0) : (p.buttons[cal.index]?.value ?? 0);
      c.lo = Math.min(c.lo, raw);
      c.hi = Math.max(c.hi, raw);
      const moved = c.hi - c.lo;
      setText(nums, moved < 0.15 ? 'It has not moved yet' : 'It has moved ' + Math.round(moved / (cal.kind === 'axis' ? 2 : 1) * 100) + '% of the way');
    });
  }

  // --- One button action ---------------------------------------------------

  function buildButtonRow(parentEl: HTMLElement, profile: GamepadProfile, action: ButtonAction): void {
    const ref = profile.buttons[action];
    const binding = pending && pending.target.kind === 'button' && pending.target.action === action;

    const row = el('div', 'ctrl-row' + (binding ? ' active' : ''), parentEl);
    row.dataset.row = action;
    const head = el('div', 'ctrl-row-head', row);
    const dot = el('div', 'ctrl-dot', head);
    el('div', 'ctrl-name', head, BUTTON_LABELS[action]);
    el('div', 'ctrl-binding' + (binding ? ' waiting' : ref.kind === 'none' ? ' none' : ''), head,
      binding ? 'Press it now' : describeButton(ref, profile));
    el('div', 'ctrl-spacer', head);
    if (binding) {
      button('Cancel', head, cancelBind);
    } else {
      button(ref.kind === 'none' ? 'Choose' : 'Change', head, () => beginBind({ kind: 'button', action }));
      if (ref.kind !== 'none') {
        button('Clear', head, () => {
          profile.buttons[action] = { kind: 'none', index: -1, dir: 1, rest: 0 };
          persist();
          dirty = true;
        });
      }
    }

    let lit = false;
    ticks.push(() => {
      const p = pads.activePad();
      const now = p !== null && buttonPressed(p, ref);
      if (now !== lit) {
        lit = now;
        dot.classList.toggle('on', now);
      }
    });
  }

  // --- The response plot ---------------------------------------------------

  /**
   * The steering curve, drawn from `steerResponse` — the same function the car
   * is steered by — with a live dot showing where the device currently sits on
   * it.
   *
   * The dot is the part that matters. A static curve tells you what the setting
   * would do; the dot tells you what your hands are doing to it right now, and
   * a deadzone that is too large is instantly obvious as a dot that sits at the
   * bottom of the plot while the wheel is visibly moving.
   */
  function buildPlot(parentEl: HTMLElement, profile: GamepadProfile): void {
    const box = el('div', 'ctrl-plot', parentEl);
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    box.appendChild(svg);

    const mk = (tag: string, attrs: Record<string, string>, cls: string) => {
      const n = document.createElementNS(NS, tag);
      for (const k of Object.keys(attrs)) n.setAttribute(k, attrs[k]);
      n.setAttribute('class', cls);
      svg.appendChild(n);
      return n;
    };

    mk('line', { x1: '50', y1: '0', x2: '50', y2: '100' }, 'ctrl-plot-grid');
    mk('line', { x1: '0', y1: '50', x2: '100', y2: '50' }, 'ctrl-plot-grid');
    // The 1:1 reference, so "what the curve is doing" is measured against
    // "what the device is doing" rather than against nothing.
    mk('line', { x1: '0', y1: '100', x2: '100', y2: '0' }, 'ctrl-plot-ref');

    const curve = mk('path', { d: '' }, 'ctrl-plot-curve');
    const dot = mk('circle', { cx: '50', cy: '50', r: '2.6' }, 'ctrl-plot-dot');

    el('div', 'ctrl-plot-caption', box,
      'Left to right is how far you move. Up and down is how much the car steers. The dot is you, now.');

    const toX = (t: number) => 50 + t * 50;
    const toY = (v: number) => 50 - v * 50;

    // The curve only changes when a tuning value does, so it is keyed on those
    // five numbers rather than recomputed and reassigned sixty times a second.
    let lastKey = '';
    let lastDot = '';

    ticks.push(() => {
      const cal = profile.axes.steer;
      const key = [cal.deadzone, cal.saturation, cal.invert, profile.steer.curve, profile.steer.sensitivity].join(',');
      if (key !== lastKey) {
        lastKey = key;
        let d = '';
        for (let i = 0; i <= 60; i++) {
          const t = -1 + (2 * i) / 60;
          const v = steerResponse(t, cal, profile.steer);
          d += (i === 0 ? 'M' : 'L') + toX(t).toFixed(2) + ' ' + toY(v).toFixed(2) + ' ';
        }
        curve.setAttribute('d', d);
      }

      const p = pads.activePad();
      const t = p ? steerTravel(p, cal) : 0;
      const cx = toX(t).toFixed(2);
      const cy = toY(steerResponse(t, cal, profile.steer)).toFixed(2);
      if (cx + ',' + cy !== lastDot) {
        lastDot = cx + ',' + cy;
        dot.setAttribute('cx', cx);
        dot.setAttribute('cy', cy);
      }
    });
  }

  // =========================================================================

  function tick(): void {
    if (dirty) {
      dirty = false;
      rebuild();
    }
    const pad = pads.activePad();
    if (pad && pending) resolveBind(pad);
    for (const f of ticks) f();
  }

  function dispose(): void {
    pads.onDevicesChanged = previousDevicesHook;
    input.gamepadSuspended = false;
    pending = null;
    calib = null;
    ticks = [];
  }

  // Paint once immediately so the page is not blank for a frame.
  tick();

  return {
    tick, dispose,
    get binding() { return pending !== null; },
    get calibrating() { return calib !== null; },
  };
}
