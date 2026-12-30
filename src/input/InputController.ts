import { clamp, clamp01, damp, moveToward } from '../core/MathUtils';
import type { ErsMode, VehicleControls } from '../physics/VehiclePhysics';
import { GamepadManager } from './GamepadManager';
import {
  applySteerCurve, buttonPressed, pedalValue, rawAxis, steerValue,
  BUTTON_ACTIONS, DEFAULT_GAMEPAD_SETTINGS,
  type AxisCal, type ButtonAction, type GamepadLike, type GamepadSettings,
} from './GamepadProfile';
import { DEFAULT_STEERING_FEEL, STEERING_FEELS } from './SteeringFeel';
import { NO_INSETS, touchPads, touchRole, type SafeArea, type TouchPads, type TouchRole, type TouchSteering } from './TouchPads';

/**
 * Unified input.
 *
 * Every source — keyboard, gamepad, touch joystick, device tilt — writes into the
 * same three normalised targets (`targetSteer`, `targetThrottle`, `targetBrake`),
 * and one place turns those into the actual `VehicleControls`. Nothing downstream
 * knows or cares which device is in use, and the physics receives identical inputs
 * from a phone and a desktop.
 *
 * The important design point is that digital sources are RAMPED, not applied
 * instantly. A keyboard gives 0 or 1, but a car given an instantaneous full-lock
 * steering input at 300km/h simply spins. Ramping the digital input at a rate a
 * human hand or foot could actually achieve is what makes a keyboard playable
 * without giving the car artificial stability — the car is unchanged; the input is
 * made physically plausible.
 */

export type InputSource = 'keyboard' | 'gamepad' | 'touch' | 'tilt';

/**
 * What the physics is handed for a frame in which the digital wheel MOVED.
 *
 * `end` is the value the wheel finished the frame on, which is what this class
 * has always published. `mean` is the time-weighted average of the wheel's
 * position across the frame — the same trajectory, integrated rather than
 * sampled at its right-hand edge.
 *
 * The distinction only exists because the car is a fixed-step solver fed one
 * input per frame (the zero-order hold, mechanism B in `probe:framerate`'s
 * closing note). A ramp sampled at the end of each frame is not the ramp; it is
 * a staircase half a frame ahead of it, and the error is signed — which is
 * exactly how a 30ms press at 15fps ends up worth 0.000m (the ramp buys 0.10 of
 * lock and the 37ms of spring afterwards takes 0.20 back, and the frame's ONLY
 * observation is the zero at the end). Publishing the mean makes the frame
 * report what the wheel did rather than where it stopped.
 *
 * The wheel's own state (`targetSteer`) integrates identically either way. Only
 * the number handed downstream changes.
 */
export type SteerPublishMode = 'end' | 'mean';

export interface InputConfig {
  /** Steering rate for digital input, units per second. */
  keyboardSteerRate: number;
  /** How fast digital steering returns to centre. */
  keyboardCentreRate: number;
  /**
   * Whether a frame publishes the wheel's end position or its mean over the
   * frame. See `SteerPublishMode`. Only affects digital (keyboard) steering —
   * an analogue source has one sample per frame and no trajectory to average.
   */
  keyboardSteerPublish: SteerPublishMode;
  /**
   * How gently a key's lock comes on and goes off, seconds. Hands do not start
   * and stop a wheel dead, which is what a straight ramp does at both ends. 0 is off.
   */
  keyboardSteerSoftS: number;
  /** Pedal ramp rates for digital input. */
  keyboardThrottleRate: number;
  keyboardBrakeRate: number;
  /**
   * Deadzone applied to analogue sticks.
   *
   * Now only a documented default: the live value is per-device and lives in
   * the controller profile, because one number cannot be right for a thumbstick
   * that rattles and a wheel with a hall sensor that does not.
   */
  gamepadDeadzone: number;
  /** How far the phone is turned for full lock, in degrees. Level is straight ahead. */
  tiltFullLockDeg: number;
  /** Steering assist: scales lock down with speed, as a real rack does. */
  speedSensitiveSteering: boolean;
  /** Optional traction assist for less experienced players. */
  tractionAssist: boolean;
  /** Optional braking assist that prevents lock-ups. */
  brakingAssist: boolean;
}

export const DEFAULT_INPUT_CONFIG: InputConfig = {
  // The three steering-feel numbers come from the named preset rather than
  // being written here, so that "which feel is the default" is one line in one
  // file and every probe, the settings screen and the game read the same answer.
  // See `src/input/SteeringFeel.ts` and issue #46.
  keyboardSteerRate: STEERING_FEELS[DEFAULT_STEERING_FEEL].keyboardSteerRate,
  keyboardCentreRate: STEERING_FEELS[DEFAULT_STEERING_FEEL].keyboardCentreRate,
  keyboardSteerPublish: STEERING_FEELS[DEFAULT_STEERING_FEEL].keyboardSteerPublish,
  keyboardSteerSoftS: STEERING_FEELS[DEFAULT_STEERING_FEEL].keyboardSteerSoftS,
  keyboardThrottleRate: 4.5,
  /**
   * Brake pedal ramp, pedal-fraction per second.
   *
   * Deliberately SLOWER than the throttle, which is the opposite of what it was.
   *
   * The brake needs finer modulation than the throttle, not coarser. Measured
   * against the tyre model: from about 100 km/h upward the brakes out-grip the
   * tyres, so the fronts lock at 0.64 pedal at 150 km/h and 0.84 at 200, while
   * the throttle can be held at 0.99 and 1.00 at those speeds. Only above
   * 250 km/h, once downforce has caught up, is full pedal usable at all.
   *
   * At the old 6.5 the brake reached full travel in 0.154s against the
   * throttle's 0.222s — 1.44x faster — so a keyboard tap blew straight through
   * the lock-up threshold before the player could feel it. That is why braking
   * felt so much harder than accelerating. At 3.2 a tap lands around 0.3 pedal
   * and holding builds to the limit over a third of a second, which is roughly
   * how quickly a real driver rolls onto the pedal.
   */
  keyboardBrakeRate: 3.2,
  gamepadDeadzone: 0.09,
  tiltFullLockDeg: 26,
  speedSensitiveSteering: true,
  tractionAssist: false,
  brakingAssist: false,
};

/**
 * How long a digital control has actually been held, in wall-clock time.
 *
 * This exists because ramping a digital input by the FRAME time is not the same
 * thing as ramping it by the time the key was down, and the difference is a
 * frame-rate dependency in the handling.
 *
 * A key held for 200ms is only seen by the frames that happen to tick while it
 * is down, and each of those ramps the input by `rate * its own frame time`. So
 * the steering produced is proportional to (number of ticks inside the press) x
 * (frame period) rather than to the length of the press. Measured by
 * `probe:framerate` on the real controller: the same 200ms of key produced 0.447
 * of steering lock at 15fps and 0.652 at 144fps — 46% more steering for the same
 * input — rising monotonically with frame rate the whole way. A 40ms tap was
 * discarded entirely on 40% of attempts at 15fps and always registered at 60.
 *
 * It is unbiased in expectation over random press phase, which is why it never
 * showed up as a wrong average; what it produces is SPREAD, and spread in how
 * much lock a press buys is felt directly as the car darting more on one press
 * than the next. The player's frame rate recently went from 19-30 to 50-60 and
 * the same presses started buying up to a third more lock.
 *
 * Recording the edges against the event clock and integrating the real held time
 * removes it. Note this changes nothing at all when a key is held across whole
 * frames — which is the steady-state case — so the car's response to a sustained
 * input is untouched. Only the edges move, and the edges are where the bug was.
 */
class HoldClock {
  private downAt = -1;
  private accumMs = 0;

  press(tMs: number): void {
    if (this.downAt < 0) this.downAt = tMs;
  }

  release(tMs: number): void {
    if (this.downAt < 0) return;
    this.accumMs += Math.max(0, tMs - this.downAt);
    this.downAt = -1;
  }

  /** Seconds held since the previous call. Resets the window. */
  consumeS(tMs: number): number {
    let ms = this.accumMs;
    this.accumMs = 0;
    if (this.downAt >= 0) {
      ms += Math.max(0, tMs - this.downAt);
      this.downAt = tMs;
    }
    return ms * 0.001;
  }

  clear(): void {
    this.downAt = -1;
    this.accumMs = 0;
  }

  /**
   * Whether the control is still down at the end of the window.
   *
   * Needed to get the ORDER of a frame's two portions right. A frame in which a
   * key went down partway through is chronologically "released, then held", and
   * a frame in which one came up is "held, then released" — and applying them
   * the wrong way round is not a rounding error. At 15fps a press landing 50ms
   * into a 66.7ms frame buys 0.057 of lock, and centring the other 50ms at
   * 5.5/s afterwards takes 0.275 back: the press is erased outright. That is
   * exactly the "flick produced nothing" case, and it is why a tap at 15fps
   * registered 0.048 against 0.264 at 90fps.
   */
  get isDown(): boolean {
    return this.downAt >= 0;
  }
}

/**
 * One `moveToward` segment, with the area under it.
 *
 * `moveToward` already gives the end point; what the mean-lock publish mode
 * needs as well is the integral of the value over the segment, and the integral
 * is not `(start + end) / 2 * t` in general because the value SATURATES: once it
 * reaches the target it stops moving and sits there for the rest of the segment.
 * Getting that wrong under-reports every held key that reaches full lock inside
 * a frame, which at 15fps is most of them.
 *
 * Exactly two shapes, both closed-form and both exact — there is no quadrature
 * here and nothing to tune:
 *   - it does not arrive: a straight line from `cur` to `end`, area = mean x t.
 *   - it arrives at t1 = |target - cur| / rate: a trapezium to t1 plus a
 *     rectangle at `target` for the remaining t - t1.
 */
function rampIntegral(
  cur: number, target: number, rate: number, t: number,
): { end: number; area: number } {
  if (t <= 0) return { end: cur, area: 0 };
  const d = target - cur;
  const travel = rate * t;
  if (Math.abs(d) <= travel) {
    const t1 = rate > 1e-12 ? Math.abs(d) / rate : 0;
    return { end: target, area: ((cur + target) * 0.5) * t1 + target * (t - t1) };
  }
  const end = cur + (d > 0 ? travel : -travel);
  return { end, area: (cur + end) * 0.5 * t };
}

/** How long the brake is held on a car that has stopped before it goes backwards, and what counts as stopped. */
const REVERSE_AFTER_S = 0.4;
const STOPPED_MS = 0.8;
/** How much of a pad's brake counts as holding it. A trigger that is only rested on does not. */
const PAD_BRAKE_HELD = 0.6;

/** How far a thumb slides down from where it landed to let the pedal right off, and before it starts to, CSS px. */
const TOUCH_PEDAL_TRAVEL_PX = 90;
const TOUCH_PEDAL_SLACK_PX = 14;

/**
 * How far the phone is turned like a steering wheel, degrees, clockwise positive.
 *
 * Worked out from which way is up as seen on the screen, so it is the same for a
 * phone held upright, on its left side or on its right, and flat or standing.
 */
export function phoneTurnDeg(betaDeg: number, gammaDeg: number, screenAngleDeg: number): number {
  const b = betaDeg * Math.PI / 180, g = gammaDeg * Math.PI / 180, a = screenAngleDeg * Math.PI / 180;
  // "Up" along the phone's own right edge, top edge and face.
  const x = -Math.cos(b) * Math.sin(g), y = Math.sin(b), z = Math.cos(b) * Math.cos(g);
  const right = x * Math.cos(a) - y * Math.sin(a);
  const top = x * Math.sin(a) + y * Math.cos(a);
  return Math.atan2(-right, Math.hypot(top, z)) * 180 / Math.PI;
}

/** Tracks one active touch. */
interface ActiveTouch {
  id: number;
  role: TouchRole;
  startX: number;
  startY: number;
  x: number;
  y: number;
}

function touchPedal(t: ActiveTouch): number {
  return 1 - clamp01((t.y - t.startY - TOUCH_PEDAL_SLACK_PX) / TOUCH_PEDAL_TRAVEL_PX);
}

export class InputController {
  config: InputConfig = { ...DEFAULT_INPUT_CONFIG };

  /** The unified targets every source writes into. */
  targetSteer = 0;
  targetThrottle = 0;
  targetBrake = 0;

  /**
   * What the wing button does, which goes with the car. 'drs' opens the flap of
   * a junior car. On a 2026 car 'hand' opens both wings, and 'auto' leaves them
   * to the car, so the same button gives full electric power instead.
   */
  wings: 'drs' | 'auto' | 'hand' = 'drs';
  /** True while the wing button is held. */
  drsHeld = false;
  /** True while reverse is being requested from the keyboard/gamepad. */
  reverseHeld = false;
  /**
   * Whether holding the brake may put the car into reverse just now. The shell
   * keeps it up to date: not on the grid, in the pit box, or while anything else
   * has the car.
   */
  mayReverse = true;
  ersMode: ErsMode = 'balanced';
  /** Set for one frame when the camera key is pressed. */
  cameraCyclePressed = false;
  /** Set for one frame when the help key is pressed. */
  helpToggled = false;
  /** True on the frame the racing-line key was pressed. */
  racingLineToggled = false;
  pausePressed = false;
  /**
   * Which gearbox the player is driving, and the gear they last asked for.
   *
   * These used to be one number, and that was issue #45. `gearRequest` was a
   * LATCH: pressing `4` once set it to 4 and only `0` ever cleared it, `0`
   * appeared in no UI and in no help text, and `VehiclePhysics.updateGearbox`
   * returned early on any non-zero request — so the automatic block below it was
   * dead code for the rest of the session and the car could neither upshift nor
   * downshift. The player found it by pressing a digit on the careers page and
   * arrived at 205 km/h in fourth on the limiter with every shift light red.
   *
   * Splitting the mode out of the number is what makes the state SAYABLE. A
   * single integer cannot be displayed as "you are in manual" without inventing
   * a gear to show, and a mode nothing displays is a mode nobody can leave.
   * `gearMode` is what the HUD prints and what `G` toggles; `gearRequest` is
   * only meaningful while it reads 'manual', and `update` publishes 0 otherwise
   * so the physics sees a clean automatic request rather than a stale level.
   */
  gearMode: 'auto' | 'manual' = 'auto';
  /**
   * The player has chosen to change gear themselves, for good: in Settings, or
   * with `G`. Without that a number key or a paddle only borrows the gearbox,
   * and it goes back to automatic a few seconds after the last shift.
   *
   * It used to be for good either way. A player looking for `T` or `F` on the
   * way into the pits hit `G`, and spent the next lap in eighth at 150 km/h
   * wondering why the car had stopped changing down.
   */
  ownGears = false;
  /** Seconds left before a borrowed gearbox goes back. */
  private borrowed = 0;
  /** Set for one frame when `G` has changed who shifts, so that it can be said. */
  gearsToggled = false;
  /** The gear last asked for. Only published while `gearMode` is 'manual'. */
  gearRequest = 0;
  /** Set for one frame when the player asks to be put back on the road. */
  private softSteer = 0;
  private softRate = 0;
  resetPressed = false;
  /** Set for one frame when the player asks to pit. */
  pitRequestToggled = false;
  /**
   * The pit sheet's three controls, each set for one frame.
   *
   * They live here rather than on the panel because a panel that listens to the
   * keyboard itself is a panel that only works on a keyboard. Everything the
   * car obeys already arrives through this class — profile-mapped gamepad,
   * wheel, keyboard, touch — and the pit sheet is a control of the car.
   */
  pitTyreCyclePressed = false;
  pitRepairTogglePressed = false;
  pitConfirmPressed = false;
  /** Yes or no to the pit wall, when it has asked. */
  answerPressed: boolean | null = null;
  /** Set for one frame when the driver wants a word with the engineer. */
  askPressed = false;
  /**
   * Set for one frame on a paddle shift.
   *
   * Deliberately NOT turned into a `gearRequest` here. A paddle asks for "one
   * gear up from whatever I am in", and this class does not know what gear the
   * car is in — only the caller holding the physics does. Guessing here would
   * mean tracking a shadow gear that drifts out of step with the gearbox the
   * moment it shifts on its own.
   */
  shiftUpPressed = false;
  shiftDownPressed = false;
  /** True for as long as the player is looking over their shoulder. */
  lookBackHeld = false;
  /** Clicks of the brake balance knob asked for this frame, positive forwards. */
  brakeBiasClicks = 0;
  /** Full battery power for as long as the button is held. */
  private overtakeHeld = false;
  /** What the battery is being asked for this frame. */
  get ersModeNow(): ErsMode {
    return this.overtakeHeld || (this.wings === 'auto' && this.drsHeld) ? 'overtake' : this.ersMode;
  }

  /** Which source produced the most recent meaningful input. */
  lastSource: InputSource = 'keyboard';
  /** True when a touch device has been detected. */
  touchAvailable = false;
  /** The parts of the screen the pads keep clear of. The race display measures them. */
  touchSafe: SafeArea = NO_INSETS;

  /** How the player wants to steer on a touchscreen. */
  get touchSteering(): TouchSteering { return this.wantedSteering; }
  set touchSteering(v: TouchSteering) {
    if (this.wantedSteering === v) return;
    this.wantedSteering = v;
    this.touches.clear();
    this.joystickActive = false;
    if (this.usingTouch) this.lastSource = this.touchSource;
  }
  private wantedSteering: TouchSteering = 'turn';

  /**
   * Whether this phone has said how it is turned.
   *
   * Only a reading with numbers in it proves that. A tablet with no sensor, a page
   * that is not https and a refused permission all have the event and never send
   * one, or send one that is empty. Until then the thumb stick steers.
   */
  private tiltLive = false;
  /** True when turning the phone is what steers on this touchscreen. */
  get tiltEnabled(): boolean { return this.wantedSteering === 'turn' && this.tiltLive; }
  private get touchSource(): InputSource { return this.tiltEnabled ? 'tilt' : 'touch'; }
  private get usingTouch(): boolean { return this.lastSource === 'touch' || this.lastSource === 'tilt'; }

  /**
   * Whether keystrokes are driving inputs at all.
   *
   * `attach` is called once when the shell starts and released only on teardown,
   * so this object's `keydown` listener is live on the menu, the settings page
   * and every career screen — everywhere in the game. The text-field guard in
   * `onKeyDown` stops a key aimed at an `<input>`, and it works; what it cannot
   * stop is a key pressed with a BUTTON focused, which is most of a career
   * screen. Nothing downstream noticed because `main.ts` only READS this object
   * while `screen === 'racing'` — but three pieces of state here are persistent
   * rather than per-frame (the gear mode, the ERS mode, the DRS flag), so a
   * digit or an `E` pressed on a menu was still sitting in the car when the
   * session started. That is precisely how issue #45 was reached: the player was
   * "trying to run something on the careers page".
   *
   * Defaults to true so that a controller used without a shell — every probe in
   * `scripts/` — behaves exactly as before. The shell opts out.
   */
  private enabledFlag = true;

  /** True while a menu is open over the track, so its keys go to the menu. */
  get menuOpen(): boolean { return this.menuOpenFlag; }
  set menuOpen(v: boolean) {
    this.menuOpenFlag = v;
    // A key held as the menu opened is not still held when it closes.
    if (v) this.keys.clear();
  }

  private menuOpenFlag = false;

  get enabled(): boolean { return this.enabledFlag; }

  /**
   * Turning it off also puts everything down.
   *
   * The same reasoning as the `blur` handler: a key held at the moment focus
   * leaves never sends its `keyup` to us, and a control left held is a car that
   * drives itself the next time a session starts.
   */
  set enabled(v: boolean) {
    if (this.enabledFlag === v) return;
    this.enabledFlag = v;
    if (v) return;
    this.keys.clear();
    for (const c of Object.values(this.holds)) c.clear();
    this.targetSteer = 0;
    this.targetThrottle = 0;
    this.targetBrake = 0;
    this.drsHeld = false;
    this.reverseHeld = false;
    this.letGoOfReverse();
    this.touches.clear();
    this.joystickActive = false;
    this.lookBackHeld = false;
  }

  /** Live joystick state, for the on-screen overlay to draw. */
  joystickActive = false;
  joystickCentreX = 0;
  joystickCentreY = 0;
  joystickX = 0;
  joystickY = 0;
  throttleHeld = false;
  brakeHeld = false;

  /** Device enumeration, profiles and rumble. */
  readonly gamepads = new GamepadManager();
  /**
   * The persisted controller configuration.
   *
   * Replaced wholesale by the shell once settings have been loaded. It starts
   * as a copy of the defaults so that an InputController used without a shell —
   * in a test, or before settings arrive — still has somewhere to put the
   * profile it auto-detects rather than throwing on first poll.
   */
  gamepadSettings: GamepadSettings = { ...DEFAULT_GAMEPAD_SETTINGS, profiles: {} };
  /**
   * Suspends gamepad reading.
   *
   * Set while the controller screen is binding or calibrating, so pressing the
   * button you are trying to bind does not also cycle the camera, and so a
   * throttle held to its stop during calibration is not fed to a car.
   */
  gamepadSuspended = false;

  private readonly keys = new Set<string>();
  /**
   * How long each digital control has been held, against the event clock.
   * Keyed by the logical control rather than by the key, so that Left and A
   * are one control and holding both does not count twice.
   */
  private readonly holds = {
    left: new HoldClock(), right: new HoldClock(), throttle: new HoldClock(),
    brake: new HoldClock(), down: new HoldClock(),
  };
  /**
   * The clock the held-time integration is measured against, milliseconds.
   *
   * Overridable so that `probe:framerate` can drive the real controller on a
   * simulated clock and get a repeatable answer. In the game it is
   * `performance.now()`, which is the same clock a KeyboardEvent's `timeStamp`
   * is expressed in — so a press is timed by when the browser says it arrived,
   * not by when a busy main thread got round to dispatching it.
   */
  timeSourceMs: () => number = () => performance.now();
  private readonly touches = new Map<number, ActiveTouch>();
  private element: HTMLElement | null = null;
  private tiltDeg = 0;
  /** Previous frame's held state per action, for edge detection. */
  private readonly padHeld = new Map<ButtonAction, boolean>();

  /** Joystick travel, in pixels, that corresponds to full lock. */
  private joystickRadiusPx = 90;

  private boundKeyDown = (e: KeyboardEvent) => this.onKeyDown(e);
  private boundKeyUp = (e: KeyboardEvent) => this.onKeyUp(e);
  private boundBlur = () => {
    this.keys.clear();
    for (const c of Object.values(this.holds)) c.clear();
  };
  private boundOrientation = (e: DeviceOrientationEvent) => this.onOrientation(e);
  private boundTouchStart = (e: TouchEvent) => this.onTouchStart(e);
  private boundTouchMove = (e: TouchEvent) => this.onTouchMove(e);
  private boundTouchEnd = (e: TouchEvent) => this.onTouchEnd(e);
  private boundGamepadConnected = () => { this.lastSource = 'gamepad'; };
  private boundPointer = (e: PointerEvent) => {
    if (e.pointerType === 'touch') this.lastSource = this.touchSource;
  };

  /** Attaches listeners. `element` receives the touch events. */
  attach(element: HTMLElement): void {
    this.element = element;
    this.touchAvailable = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    // A phone has no keyboard to have been touched last. Until its owner happened
    // to put a thumb on the road there was no accelerator on the screen, and the
    // driving school told them to hold the up arrow.
    if (this.touchAvailable && window.matchMedia?.('(pointer: coarse)').matches) this.lastSource = 'touch';
    window.addEventListener('pointerdown', this.boundPointer, true);
    if (this.touchAvailable) void this.listenToTilt();

    window.addEventListener('keydown', this.boundKeyDown, { passive: false });
    window.addEventListener('keyup', this.boundKeyUp);
    window.addEventListener('blur', this.boundBlur);
    window.addEventListener('gamepadconnected', this.boundGamepadConnected);
    this.gamepads.attach();

    element.addEventListener('touchstart', this.boundTouchStart, { passive: false });
    element.addEventListener('touchmove', this.boundTouchMove, { passive: false });
    element.addEventListener('touchend', this.boundTouchEnd, { passive: false });
    element.addEventListener('touchcancel', this.boundTouchEnd, { passive: false });

    // The joystick's full-lock travel scales with screen size so it feels the
    // same on a phone and a tablet.
    this.joystickRadiusPx = clamp(Math.min(window.innerWidth, window.innerHeight) * 0.16, 55, 130);
  }

  detach(): void {
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    window.removeEventListener('blur', this.boundBlur);
    window.removeEventListener('gamepadconnected', this.boundGamepadConnected);
    window.removeEventListener('pointerdown', this.boundPointer, true);
    window.removeEventListener('deviceorientation', this.boundOrientation);
    this.gamepads.detach();
    if (this.element) {
      this.element.removeEventListener('touchstart', this.boundTouchStart);
      this.element.removeEventListener('touchmove', this.boundTouchMove);
      this.element.removeEventListener('touchend', this.boundTouchEnd);
      this.element.removeEventListener('touchcancel', this.boundTouchEnd);
    }
    this.element = null;
  }

  /**
   * Starts listening to how the phone is turned.
   *
   * Most phones just answer. An iPhone wants its owner asked, and shows that
   * question only from inside a real tap; without one it answers straight away
   * where they have already said yes, and throws where they have not. So this is
   * safe to call at any time and `askForTilt` is for a tap.
   */
  private async listenToTilt(): Promise<'granted' | 'denied' | 'unasked'> {
    const DOE = (window as unknown as {
      DeviceOrientationEvent?: { requestPermission?: () => Promise<'granted' | 'denied'> };
    }).DeviceOrientationEvent;
    if (!DOE) return 'denied';
    if (typeof DOE.requestPermission === 'function') {
      try {
        if (await DOE.requestPermission() !== 'granted') { this.tiltNeedsAsking = false; return 'denied'; }
      } catch {
        this.tiltNeedsAsking = true;
        return 'unasked';
      }
    }
    this.tiltNeedsAsking = false;
    window.addEventListener('deviceorientation', this.boundOrientation);
    return 'granted';
  }

  /** Whether this phone will not say how it is turned until its owner has been asked. */
  tiltNeedsAsking = false;

  /**
   * Asks for the sensor. Call it straight from a tap, in a menu and never in a
   * race: the phone puts its own question over the whole screen. False when the
   * answer was no, or there is nothing to ask.
   */
  async askForTilt(): Promise<boolean> {
    return await this.listenToTilt() === 'granted';
  }

  // =========================================================================
  // Event handlers
  // =========================================================================

  private onKeyDown(e: KeyboardEvent): void {
    // A key typed into a text field belongs to the text field.
    //
    // These listeners are on `window`, so they see every keystroke in the
    // document including the ones aimed at an input. `GAME_KEYS` covers w, a,
    // s, d, b, h, c, p, e, l, t, f, the digits, space and Enter — so with no
    // guard here, typing a driver's name into the career screen silently lost
    // more than half its letters, could not contain a space, and could not be
    // submitted with Enter. The player sees some keys work and others do
    // nothing, which is exactly how it was reported.
    //
    // Released as well as pressed: bailing out of keydown alone would leave a
    // key stuck in `this.keys` if focus moved to a field mid-press, and the car
    // would drive itself. `onKeyUp` runs unconditionally for the same reason.
    if (isTextEntry(e.target)) return;
    // And a key pressed anywhere outside a session belongs to no car. See
    // `enabled` — this is the other half of the same rule, for the case where
    // the focused element is a button rather than a field.
    if (!this.enabled) return;

    const k = e.key.toLowerCase();
    // With a menu over the track the keyboard is the menu's: Enter and Space
    // press its buttons and the arrows walk it. Only the way back is ours.
    if (this.menuOpen || ((e.target as Element | null)?.tagName === 'BUTTON' && (k === 'enter' || k === ' '))) {
      if (k === 'p' || k === 'escape') { e.preventDefault(); this.pausePressed = true; }
      return;
    }
    // Only swallow keys the game actually uses, so browser shortcuts still work.
    if (GAME_KEYS.has(k) || GAME_KEYS.has(e.code)) e.preventDefault();
    if (this.keys.has(k)) return;
    this.keys.add(k);
    this.syncHolds(stampOf(e, this.timeSourceMs));
    this.lastSource = 'keyboard';

    switch (k) {
      case 'c': this.cameraCyclePressed = true; break;
      case 'h': this.helpToggled = true; break;
      case 'r': this.racingLineToggled = true; break;
      case 'p': case 'escape': this.pausePressed = true; break;
      case 'e': this.cycleErsMode(); break;
      case 'l': this.pitRequestToggled = true; break;
      // The pit sheet, on three keys next to each other under the left hand,
      // none of which does anything while the sheet is down. T for tyre, F for
      // the front wing, Enter to send it.
      case 't': this.pitTyreCyclePressed = true; break;
      case 'f': this.pitRepairTogglePressed = true; break;
      case 'enter': this.pitConfirmPressed = true; break;
      case 'y': this.answerPressed = true; break;
      case 'n': this.answerPressed = false; break;
      case 'x': this.askPressed = true; break;
      case 'backspace': this.resetPressed = true; break;
      // The gearbox mode, on its own key, printed in the controls overlay and
      // shown on the HUD beside the gear. Issue #45's second requirement: there
      // has to be a way back that a player can FIND. `0` was the old way back
      // and it is kept below, but it was in no menu, on no screen and in no help
      // text, so in practice the mode was one-way.
      case 'g': this.toggleGearMode(); break;
      case 'u': this.brakeBiasClicks--; break;
      case 'i': this.brakeBiasClicks++; break;
      default: break;
    }
    // Manual gears on the number keys. A digit now says "manual, this gear"
    // rather than silently latching a value that outlives the press: the mode is
    // explicit, it is on screen, and G or 0 leaves it.
    if (k >= '1' && k <= '8') this.selectGear(Number(k));
    if (k === '0') this.setGearMode('auto');
  }

  /**
   * Asks for a gear, entering manual if the car was not already there.
   *
   * The single entry point for every manual selection — number keys here, and
   * the paddles, which `main.ts` resolves against the gear the gearbox is
   * actually in. See `ownGears` for how long it lasts.
   */
  selectGear(gear: number): void {
    this.gearMode = 'manual';
    this.borrowed = GEARS_BORROWED_S;
    this.gearRequest = clamp(Math.round(gear), 1, 8);
  }

  setGearMode(mode: 'auto' | 'manual'): void {
    this.gearMode = mode;
    if (mode === 'auto') { this.gearRequest = 0; this.ownGears = false; }
  }

  /** The player's standing choice, from Settings. */
  setOwnGears(on: boolean): void {
    if (!on) this.setGearMode('auto');
    else if (!this.ownGears) this.selectGear(this.gearRequest > 0 ? this.gearRequest : this.inGear);
    this.ownGears = on;
  }

  /**
   * Flips between the two, keeping the gear the car is in.
   *
   * Going manual with `gearRequest` left at 0 would publish an automatic request
   * while the HUD said MANUAL, which is the disagreement between display and
   * behaviour this whole change exists to remove. So it asks for the gear the
   * car is in. Asking for one that is too low is safe: `updateGearbox` raises any
   * request to the lowest gear that will not over-rev the engine.
   */
  toggleGearMode(): void {
    this.setOwnGears(this.gearMode !== 'manual');
    this.gearsToggled = true;
  }

  /**
   * Brings the selector to the gear the car is really in. Call after the car
   * has moved, and only once it has read the last request: doing it before
   * published the old gear a frame later and took the change straight back.
   */
  followGearbox(gear: number, served: number): void {
    this.inGear = Math.max(1, gear);
    if (this.gearMode !== 'manual' || served !== this.publishedGear) return;
    if (this.gearRequest !== this.publishedGear) return;
    this.gearRequest = Math.max(1, gear);
  }
  private publishedGear = 0;
  /** The gear the car is in, whoever picked it. */
  private inGear = 1;

  /** Hands over a gear picked after this frame's `update`, which is the paddles. */
  publishGear(out: VehicleControls): void {
    out.gearRequest = this.gearRequest;
    this.publishedGear = this.gearRequest;
  }

  private onKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.key.toLowerCase());
    this.syncHolds(stampOf(e, this.timeSourceMs));
  }

  /**
   * Brings the hold clocks into line with the keys that are down.
   *
   * Driven off the key set rather than off the individual event, so that the two
   * keys bound to one control (Left and A) behave as one control: releasing A
   * while Left is still down does not stop the clock.
   *
   * The brake is tracked as its own keys only. `ArrowDown` is a separate clock
   * because whether it means "brake" or "reverse" depends on road speed, which
   * an event handler has no business knowing; `update` composes the two.
   */
  private syncHolds(tMs: number): void {
    const kb = this.keys;
    const set = (c: HoldClock, on: boolean): void => { if (on) c.press(tMs); else c.release(tMs); };
    set(this.holds.left, kb.has('a') || kb.has('arrowleft'));
    set(this.holds.right, kb.has('d') || kb.has('arrowright'));
    set(this.holds.throttle, kb.has('w') || kb.has('arrowup'));
    set(this.holds.brake, kb.has('b') || kb.has(' ') || kb.has('s'));
    set(this.holds.down, kb.has('arrowdown'));
  }

  private onOrientation(e: DeviceOrientationEvent): void {
    if (e.gamma === null || e.beta === null) return;
    const turned = window.screen?.orientation?.angle
      ?? (window as unknown as { orientation?: number }).orientation ?? 0;
    this.tiltDeg = phoneTurnDeg(e.beta, e.gamma, turned);
    // The pedals move when the phone takes over the steering, so not from under a thumb.
    if (!this.tiltLive && this.touches.size === 0) this.tiltLive = true;
    // A sensor sends these all day. It says nothing about what the player is using:
    // a tablet on a stand with a pad or a keyboard has one too.
    if (this.usingTouch) this.lastSource = this.touchSource;
  }

  /** Where the pedals and the stick are now. Drawn there, and answering there. */
  get pads(): TouchPads {
    const w = this.element?.clientWidth || window.innerWidth;
    const h = this.element?.clientHeight || window.innerHeight;
    return touchPads(this.tiltEnabled ? 'turn' : 'stick', w, h, this.touchSafe);
  }

  private onTouchStart(e: TouchEvent): void {
    e.preventDefault();
    this.lastSource = this.touchSource;
    const rect = (this.element as HTMLElement).getBoundingClientRect();
    const pads = this.pads;

    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      const role = touchRole(pads, t.clientX - rect.left, t.clientY - rect.top, rect.width, rect.height);

      this.touches.set(t.identifier, {
        id: t.identifier, role,
        startX: t.clientX, startY: t.clientY,
        x: t.clientX, y: t.clientY,
      });

      if (role === 'steer') {
        // The joystick centre is wherever the thumb landed. A fixed-position
        // stick forces the player to look at the screen to find it.
        this.joystickActive = true;
        this.joystickCentreX = t.clientX;
        this.joystickCentreY = t.clientY;
        this.joystickX = t.clientX;
        this.joystickY = t.clientY;
      }
    }
  }

  private onTouchMove(e: TouchEvent): void {
    e.preventDefault();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      const active = this.touches.get(t.identifier);
      if (!active) continue;
      active.x = t.clientX;
      active.y = t.clientY;
      if (active.role === 'steer') {
        this.joystickX = t.clientX;
        this.joystickY = t.clientY;
      }
    }
  }

  private onTouchEnd(e: TouchEvent): void {
    e.preventDefault();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      const active = this.touches.get(t.identifier);
      if (!active) continue;
      if (active.role === 'steer') this.joystickActive = false;
      this.touches.delete(t.identifier);
    }
  }

  /** The on-screen DRS button. It is a real button, so its touches never reach `onTouchStart`. */
  touchDrs(held: boolean): void {
    this.drsHeld = held;
    this.lastSource = this.touchSource;
  }

  // --- Reverse, on the brake ---------------------------------------------

  /** The keyboard's Down has stopped the car and is backing it up. */
  private downReverses = false;
  /** How long the car has stood still with the brake held. */
  private stoppedS = 0;
  private reversing = false;
  /** The brake went down while something else had the car. It has to come up first. */
  private brakeSpent = false;

  private letGoOfReverse(): void {
    this.stoppedS = 0;
    this.reversing = false;
    this.brakeSpent = false;
  }

  /**
   * The brake, still held once the car has stopped, backs it up.
   *
   * After a moment, so that an ordinary stop does not roll back. It lasts until the
   * brake comes up or the accelerator goes down, and not until the car is moving:
   * tested against its speed it would brake itself again at walking pace. A brake
   * that was already down when the lights went out or the crew let go was holding
   * the car still, so that one does nothing until it has been let go.
   */
  private brakeIntoReverse(dt: number, brake: boolean, throttle: boolean, speedMs: number): boolean {
    if (!brake || throttle) { this.letGoOfReverse(); return false; }
    if (!this.mayReverse) { this.reversing = false; this.stoppedS = 0; this.brakeSpent = true; }
    if (this.brakeSpent) return false;
    if (!this.reversing) {
      this.stoppedS = speedMs < STOPPED_MS ? this.stoppedS + dt : 0;
      this.reversing = this.stoppedS >= REVERSE_AFTER_S;
    }
    return this.reversing;
  }

  cycleErsMode(): void {
    const order: ErsMode[] = ['harvest', 'balanced', 'push', 'overtake'];
    const i = order.indexOf(this.ersMode);
    this.ersMode = order[(i + 1) % order.length];
  }

  // =========================================================================
  // Per-frame resolution
  // =========================================================================

  /**
   * Resolves every source into the unified targets, then into `out`.
   *
   * @param dt      real frame time, seconds
   * @param speedMs current car speed, for speed-sensitive steering
   * @param brakeLimit pedal fraction at which the fronts lock (for the assist)
   * @param tractionLimit pedal fraction at which the rears spin (for the assist)
   */
  update(
    dt: number,
    out: VehicleControls,
    speedMs: number,
    brakeLimit: number,
    tractionLimit: number,
  ): void {
    // --- Gamepad, polled rather than event-driven ---------------------------
    //
    // Everything here now goes through the device's PROFILE rather than through
    // a fixed mapping. That is the whole difference between supporting "a
    // gamepad" and supporting the player's gamepad: the profile knows that this
    // device's throttle is button 7 resting at 0 or axis 2 resting at +1, and
    // the code below does not have to.
    /**
     * What this frame hands the physics, when that is not simply where the
     * wheel ended up.
     *
     * Only the keyboard branch ever writes it, and only under
     * `keyboardSteerPublish === 'mean'`. Null means "publish `targetSteer`",
     * which is what every source has always done.
     */
    let publishSteer: number | null = null;
    let soft = false;

    let gamepadSteer = 0;
    let gamepadThrottle = 0;
    let gamepadBrake = 0;
    let gamepadActive = false;
    let padDrs = false;
    let padReverse = false;
    let padLookBack = false;
    let padOvertake = false;

    const pad = this.gamepadSuspended ? null : this.gamepads.activePad();
    const profile = pad ? this.gamepads.profileFor(this.gamepadSettings) : null;

    if (pad && profile) {
      const live = (a: 'steer' | 'throttle' | 'brake'): boolean => this.axisIsLive(pad, a, profile.axes[a]);
      if (live('steer')) gamepadSteer = applySteerCurve(steerValue(pad, profile.axes.steer), profile.steer);
      if (live('throttle')) gamepadThrottle = pedalValue(pad, profile.axes.throttle);
      if (live('brake')) gamepadBrake = pedalValue(pad, profile.axes.brake);

      if (Math.abs(gamepadSteer) > 0.001 || gamepadThrottle > 0.01 || gamepadBrake > 0.01) {
        gamepadActive = true;
        this.lastSource = 'gamepad';
      }

      // Every action's held state is sampled once, so the edge map stays in
      // step even for actions nothing is bound to. Sampling only the ones being
      // acted on would leave a stale `true` behind and swallow the next press.
      for (const action of BUTTON_ACTIONS) {
        const now = buttonPressed(pad, profile.buttons[action]);
        const was = this.padHeld.get(action) ?? false;
        this.padHeld.set(action, now);
        const pressed = now && !was;
        if (pressed) this.lastSource = 'gamepad';

        switch (action) {
          case 'drs': padDrs = now; break;
          // Reverse, like the keyboard's Down, only once the car is genuinely
          // stopped — selecting reverse at speed is not a thing a car does.
          case 'reverse': padReverse = now && (speedMs < 1.6 || (was && this.reverseHeld)); break;
          case 'camera': if (pressed) this.cameraCyclePressed = true; break;
          case 'ers': if (pressed) this.cycleErsMode(); break;
          case 'pit': if (pressed) this.pitRequestToggled = true; break;
          case 'pitTyre': if (pressed) this.pitTyreCyclePressed = true; break;
          case 'pitRepair': if (pressed) this.pitRepairTogglePressed = true; break;
          case 'pitConfirm': if (pressed) this.pitConfirmPressed = true; break;
          case 'pause': if (pressed) this.pausePressed = true; break;
          case 'shiftUp': if (pressed) this.shiftUpPressed = true; break;
          case 'shiftDown': if (pressed) this.shiftDownPressed = true; break;
          case 'lookBack': padLookBack = now; break;
          case 'overtake': padOvertake = now; break;
          case 'autoGears': if (pressed) this.toggleGearMode(); break;
          case 'biasFront': if (pressed) this.brakeBiasClicks++; break;
          case 'biasRear': if (pressed) this.brakeBiasClicks--; break;
          case 'reset': if (pressed) this.resetPressed = true; break;
          case 'racingLine': if (pressed) this.racingLineToggled = true; break;
          case 'help': if (pressed) this.helpToggled = true; break;
        }
      }
    } else {
      this.padHeld.clear();
    }

    // --- Keyboard -----------------------------------------------------------
    //
    // Layout:
    //   Up / W        accelerate
    //   B / Space / S brake
    //   Down          brake while moving forward, then REVERSE once stopped
    //   Left / Right  steer
    //
    // Down doing double duty is deliberate: it is the intuitive key to press when
    // you want to stop or back out of a gravel trap, and which of the two you meant
    // is unambiguous from whether the car is still moving.
    // Which keys are down still decides what the controls MEAN — reverse, DRS.
    // How much pedal or lock they have bought is no longer read from here but
    // from the hold clocks, which know how long each has been down rather than
    // merely that it is down on the frame that happened to look.
    const kb = this.keys;
    const kbDownArrow = kb.has('arrowdown');
    const kbDrs = kb.has('shift');
    this.lookBackHeld = kb.has('v') || padLookBack;
    this.overtakeHeld = kb.has('q') || padOvertake;

    // Reverse only once genuinely stopped, and only while Down is held.
    //
    // The pad's reverse is OR-ed in rather than overwritten. It used to be
    // assigned here unconditionally, a line after the gamepad block had just
    // set it — so the controller's reverse button was erased on every single
    // frame and had never once worked.
    // Once it is reversing it goes on until Down comes up. Asked again at every
    // frame, the car reached walking pace, braked itself, and started over.
    this.downReverses = kbDownArrow && (speedMs < 1.6 || (this.downReverses && !this.holds.throttle.isDown));
    const nearlyStopped = speedMs < 1.6 || this.downReverses;
    this.reverseHeld = this.downReverses || padReverse;
    // DRS is a held control on three different devices. Touch owns the flag
    // directly through its own handlers, so only clear it when the last input
    // actually came from a device represented here.
    if (kbDrs || padDrs) this.drsHeld = true;
    else if (this.lastSource === 'keyboard' || this.lastSource === 'gamepad') this.drsHeld = false;

    // --- Touch --------------------------------------------------------------
    let touchSteer = 0;
    let touchThrottle = 0;
    let touchBrake = 0;
    this.throttleHeld = false;
    this.brakeHeld = false;

    for (const t of this.touches.values()) {
      if (t.role === 'steer') {
        // Progressive steering from thumb displacement, not a binary press.
        touchSteer = clamp((t.x - this.joystickCentreX) / this.joystickRadiusPx, -1, 1);
      } else if (t.role === 'throttle') {
        // Sliding the thumb down lets the pedal off by degrees, which makes a
        // slow corner exit controllable on a touchscreen.
        this.throttleHeld = true;
        touchThrottle = touchPedal(t);
      } else if (t.role === 'brake') {
        this.brakeHeld = true;
        touchBrake = touchPedal(t);
      }
    }

    // --- Tilt ---------------------------------------------------------------
    //
    // Only for somebody who is playing on the glass. The sensor goes on sending
    // while a pad or a keyboard drives, and it has no say then.
    let tiltSteer = 0;
    const turning = this.tiltEnabled && this.usingTouch && !this.drivingKeyDown();
    if (turning) {
      const raw = this.tiltDeg / Math.max(this.config.tiltFullLockDeg, 1);
      // Squared response keeps small corrections gentle while leaving full lock
      // reachable; linear tilt steering is unusably twitchy.
      const mag = clamp01(Math.abs(raw));
      tiltSteer = Math.sign(raw) * mag * mag;
    }

    // A hand on the keys beats a device that is merely plugged in.
    if (this.drivingKeyDown()) gamepadActive = false;

    // --- Resolve into the unified targets ----------------------------------
    // Analogue sources are authoritative when present; digital sources ramp.
    if (gamepadActive) {
      // The rate limit is the one piece of shaping that cannot live in the
      // profile maths, because it is a limit on how fast the value may CHANGE
      // and so needs the previous frame and the frame time. Zero means off,
      // which is the default and reproduces the old direct assignment exactly.
      const rate = profile?.steer.rateLimit ?? 0;
      this.targetSteer = rate > 0
        ? moveToward(this.targetSteer, gamepadSteer, rate * dt)
        : gamepadSteer;
      this.targetThrottle = gamepadThrottle;
      this.targetBrake = gamepadBrake;
    } else if (turning || this.touches.size > 0) {
      this.targetSteer = turning ? tiltSteer : damp(this.targetSteer, touchSteer, 18, dt);
      this.targetThrottle = moveToward(this.targetThrottle, touchThrottle, this.config.keyboardThrottleRate * dt);
      this.targetBrake = moveToward(this.targetBrake, touchBrake, this.config.keyboardBrakeRate * dt);
    } else {
      // Keyboard: ramp toward the held direction, spring back to centre — by the
      // time each control was actually DOWN inside this frame, not by the frame
      // time. See HoldClock for the measurement that made this necessary.
      const now = this.timeSourceMs();
      // Clamped into the frame so the three portions partition `dt` exactly and
      // no ramp can outrun the frame it belongs to. Without the clamp a first
      // frame, a resumed tab or a drifting time source could hand over a hold
      // longer than the frame and snap the wheel to full lock.
      const held = (c: HoldClock): number => clamp(c.consumeS(now), 0, dt);
      const tRight = held(this.holds.right);
      const tLeft = held(this.holds.left);
      const tThrottle = held(this.holds.throttle);
      const tBrakeKey = held(this.holds.brake);
      const tDownArrow = held(this.holds.down);
      // Down doubles as the brake while the car is still rolling. The union of
      // the two is capped at the frame, which is exact whenever only one of them
      // is down and never over-credits when both are.
      const tBrake = nearlyStopped ? tBrakeKey : Math.min(dt, tBrakeKey + tDownArrow);
      // Whatever is left of the frame, the wheel is unattended and returning.
      const tCentre = Math.max(0, dt - tRight - tLeft);

      // The two portions of a frame are applied in the order they HAPPENED. A
      // key that is still down at the end went down partway through, so the
      // frame reads "centring, then lock"; one that is up went up partway
      // through, so it reads "lock, then centring". See HoldClock.isDown — the
      // wrong order erases a short press entirely rather than rounding it.
      const steerRate = this.config.keyboardSteerRate;
      // The wheel's trajectory across the frame is integrated as well as
      // stepped, so the frame can report the mean it held rather than only the
      // instant it ended on. `area` is units-of-lock x seconds; `span` is the
      // seconds it covers, which is `dt` except in the pathological frame where
      // both direction keys were down for most of it and the clamped portions
      // overlap. Normalising by `span` rather than by `dt` keeps the published
      // value a mean of something that actually happened in either case.
      let area = 0;
      let span = 0;
      const seg = (target: number, rate: number, t: number): void => {
        const r = rampIntegral(this.targetSteer, target, rate, t);
        this.targetSteer = r.end;
        area += r.area;
        span += t;
      };
      const ramp = (): void => {
        if (tRight > 0) seg(1, steerRate, tRight);
        if (tLeft > 0) seg(-1, steerRate, tLeft);
      };
      const centre = (): void => {
        if (tCentre > 0) seg(0, this.config.keyboardCentreRate, tCentre);
      };
      if (this.holds.right.isDown || this.holds.left.isDown) { centre(); ramp(); }
      else { ramp(); centre(); }
      if (this.config.keyboardSteerPublish === 'mean' && span > 1e-9) {
        publishSteer = area / span;
      }
      if (this.config.keyboardSteerSoftS > 0) {
        // A critically damped follow: no overshoot, and the same path at any frame rate.
        const to = publishSteer ?? this.targetSteer;
        // Small corrections at speed go straight through: easing them is a delay, and at
        // 280 km/h the driver ends up chasing it from side to side. See SteeringFeel.
        const lock = Math.max(Math.abs(to), Math.abs(this.softSteer));
        const ease = Math.max(clamp01((56 - speedMs) / 6), clamp01((lock - 0.1) / 0.1));
        const w = 2 / Math.max(this.config.keyboardSteerSoftS * ease, 0.002), x = this.softSteer - to;
        const k = this.softRate + w * x, fade = Math.exp(-w * dt);
        this.softSteer = to + (x + k * dt) * fade;
        this.softRate = (this.softRate - w * k * dt) * fade;
        publishSteer = this.softSteer;
        soft = true;
      }

      /** One pedal, same chronological ordering. */
      const pedal = (cur: number, tHeld: number, rate: number, downAtEnd: boolean): number => {
        const tOff = Math.max(0, dt - tHeld);
        if (downAtEnd) {
          return moveToward(moveToward(cur, 0, rate * tOff), 1, rate * tHeld);
        }
        return moveToward(moveToward(cur, 1, rate * tHeld), 0, rate * tOff);
      };
      const brakeDownAtEnd = this.holds.brake.isDown
        || (this.holds.down.isDown && !nearlyStopped);
      this.targetThrottle = pedal(
        this.targetThrottle, tThrottle, this.config.keyboardThrottleRate, this.holds.throttle.isDown,
      );
      this.targetBrake = pedal(
        this.targetBrake, tBrake, this.config.keyboardBrakeRate, brakeDownAtEnd,
      );
    }

    // --- Steering assist ----------------------------------------------------
    // Real steering racks are geared so full lock at speed is not available.
    // Applying it here rather than in the physics keeps the vehicle model honest
    // and makes the assist something the player can turn off.
    if (!soft) { this.softSteer = this.targetSteer; this.softRate = 0; }
    let steer = clamp(publishSteer ?? this.targetSteer, -1, 1);
    if (this.config.speedSensitiveSteering) {
      // Gentle, and deliberately much weaker than it looks like it should be.
      //
      // VehiclePhysics ALREADY applies a speed-sensitive limit to the steering
      // rack. Applying a second reduction here multiplies with that one: at
      // 300 km/h the two compounded to 0.66 x 0.32 = 21% of full lock, about
      // five degrees at the road wheel, and the car felt like it simply would
      // not turn. This now only takes the last of the twitchiness off the
      // keyboard's instant full-deflection input.
      const scale = 1 - clamp01((speedMs - 30) / 100) * 0.12;
      steer *= scale;
    }

    // --- Optional assists ---------------------------------------------------
    let throttle = clamp01(this.targetThrottle);
    let brake = clamp01(this.targetBrake);
    if (this.config.tractionAssist) throttle = Math.min(throttle, tractionLimit * 1.02);
    if (this.config.brakingAssist) brake = Math.min(brake, brakeLimit * 0.99);

    out.steer = steer;
    out.throttle = throttle;
    out.brake = brake;
    out.drsRequested = this.drsHeld && this.wings !== 'auto';
    out.wingsByHand = this.wings === 'hand';
    out.ersMode = this.ersModeNow;
    // 0 is "automatic", and it is published from the MODE rather than from the
    // number. Publishing the raw number is what made the old request a latch:
    // once written it was never unwritten, because nothing but a key press could
    // change it and the only key that could was undiscoverable.
    if (this.gearMode === 'manual' && !this.ownGears && (this.borrowed -= dt) <= 0) this.setGearMode('auto');
    out.gearRequest = this.gearMode === 'manual' ? this.gearRequest : 0;
    this.publishedGear = out.gearRequest;
    out.reverse = this.reverseHeld;
    // Reversing needs pedal input; Down alone should be enough to actually move.
    if (out.reverse && out.throttle < 0.35 && out.brake < 0.35) out.brake = 0.6;
    // A thumb on the brake, or a pad's own brake, is its own pedal: as hard as it is pressed.
    if (this.brakeIntoReverse(dt,
      gamepadActive ? gamepadBrake > PAD_BRAKE_HELD : touchBrake > 0.1 || this.holds.brake.isDown,
      gamepadActive ? gamepadThrottle > 0.05 : this.throttleHeld, speedMs)) out.reverse = true;
    // pitLimiter is owned by the race engine, which knows where the pit lane is.
  }

  private drivingKeyDown(): boolean {
    for (const h of Object.values(this.holds)) if (h.isDown) return true;
    return false;
  }

  /**
   * Whether an axis has shown it is a real control.
   *
   * Plenty of things that are not controllers turn up in the gamepad list —
   * headsets, keyboards, mice — and a guessed profile reads their idle zeros as
   * half throttle and half brake: the car sat on the grid and the keyboard did
   * nothing. So an axis first seen away from its rest is ignored until it moves.
   */
  private axisIsLive(pad: GamepadLike, name: string, cal: AxisCal): boolean {
    if (cal.kind !== 'axis') return true;
    const key = pad.id + '/' + name + '/' + cal.index;
    const raw = rawAxis(pad, cal);
    const seen = this.axisFirst.get(key);
    if (seen === undefined) {
      const span = Math.max(Math.abs(cal.max - cal.rest), 0.1);
      this.axisFirst.set(key, Math.abs(raw - cal.rest) / span > 0.2 ? raw : null);
      return this.axisFirst.get(key) === null;
    }
    if (seen === null) return true;
    if (Math.abs(raw - seen) < 0.08) return false;
    this.axisFirst.set(key, null);
    return true;
  }
  private readonly axisFirst = new Map<string, number | null>();

  /** Clears one-frame edge flags. Call at the end of each frame. */
  endFrame(): void {
    this.cameraCyclePressed = false;
    this.helpToggled = false;
    this.racingLineToggled = false;
    this.pausePressed = false;
    this.pitRequestToggled = false;
    this.resetPressed = false;
    this.pitTyreCyclePressed = false;
    this.pitRepairTogglePressed = false;
    this.pitConfirmPressed = false;
    this.answerPressed = null;
    this.askPressed = false;
    this.brakeBiasClicks = 0;
    this.shiftUpPressed = false;
    this.shiftDownPressed = false;
    this.gearsToggled = false;
  }

  /**
   * Drives the controller's rumble from what the car is doing.
   *
   * The inputs are the physics' own outputs, not invented effects, so what the
   * hands feel and what the camera shakes to are the same signal:
   *
   *  - `vibration` is the high-frequency term the tyre model produces on kerbs,
   *    grass and gravel. It goes to the STRONG (low-frequency) motor, because a
   *    kerb strike is a thump.
   *  - a lock-up is a distinct, sharper buzz on the weak motor. A driver feels
   *    a locked front through the wheel long before the tyre smoke appears, and
   *    it is the single most useful thing haptics can tell you in a braking zone.
   *  - wheelspin gets a lighter version of the same on corner exit.
   *
   * Everything degrades silently: a device with no actuator, or a browser that
   * has not implemented one, simply produces no calls. Nothing above this line
   * checks whether it worked.
   */
  updateForceFeedback(
    vibration: number,
    wheelsLocked: boolean,
    wheelSpin: number,
    speedMs: number,
  ): void {
    const settings = this.gamepadSettings;
    if (!settings.forceFeedback || settings.ffbStrength <= 0) return;
    if (this.gamepadSuspended || this.lastSource !== 'gamepad') return;
    if (!this.gamepads.hasRumble) return;

    // Below walking pace there is nothing to feel, and a stationary car buzzing
    // in the garage is just noise.
    const moving = clamp01(speedMs / 6);
    const strong = clamp01(Math.abs(vibration)) * 0.85 * moving;
    const lock = wheelsLocked ? 0.7 : 0;
    const spin = clamp01(wheelSpin) * 0.45;
    const weak = clamp01(Math.max(lock, spin)) * moving;

    const g = settings.ffbStrength;
    this.gamepads.rumble(strong * g, weak * g);
  }

  /** Stops any rumble in progress. Called when a session ends. */
  stopForceFeedback(): void {
    this.gamepads.stopRumble();
  }

  /** Normalised joystick displacement, for the overlay. */
  get joystickOffset(): { x: number; y: number; radius: number } {
    return {
      x: this.joystickX - this.joystickCentreX,
      y: this.joystickY - this.joystickCentreY,
      radius: this.joystickRadiusPx,
    };
  }

  /** True when the on-screen touch controls should be shown. */
  get showTouchOverlay(): boolean {
    return this.touchAvailable && (this.lastSource === 'touch' || this.lastSource === 'tilt');
  }
}

/**
 * When an event actually happened, in milliseconds on the `performance.now()`
 * clock.
 *
 * `KeyboardEvent.timeStamp` is a DOMHighResTimeStamp on the same origin as
 * `performance.now()`, and it is the time the event was CREATED rather than the
 * time the handler ran. That distinction is the whole reason to prefer it: when
 * the main thread is busy — which on this game means a frame that took 50ms to
 * render — events queue and are dispatched late, all together. Reading the clock
 * inside the handler would time them all at the moment the thread came free and
 * report a press that lasted 90ms as one that lasted nothing.
 *
 * Falls back to the live clock for synthetic events that carry no stamp.
 */
function stampOf(e: { timeStamp?: number }, fallback: () => number): number {
  const t = e.timeStamp;
  // `>= 0`, not `> 0`. Zero is a legitimate instant on a simulated clock, and
  // rejecting it sent the very first press of a probe run down the fallback path
  // — which is the frame boundary, i.e. exactly the quantisation being measured.
  return typeof t === 'number' && Number.isFinite(t) && t >= 0 ? t : fallback();
}

/** Keys the game consumes, so everything else reaches the browser. */
/**
 * Is this event aimed at somewhere the player is typing?
 *
 * `contentEditable` is checked as well as the tag, because an inline-edit field
 * has no distinguishing tag name, and `<select>` counts too — it consumes
 * letter keys to jump between options.
 *
 * Duck-typed rather than `instanceof HTMLElement`. This module is driven
 * headlessly by `probe:framerate` and `validate:gamepad` against a DOM stub
 * where the `HTMLElement` global does not exist, so an `instanceof` test throws
 * a `ReferenceError` on the first synthetic keystroke and takes the probe with
 * it. Reading the two fields we actually care about works in both worlds.
 *
 * Deliberately NOT keyed off `document.activeElement`: the event's own target
 * is the element the browser is about to deliver the character to, and reading
 * global focus instead would be a second source of truth that can disagree with
 * it mid focus change.
 */
function isTextEntry(target: EventTarget | null): boolean {
  const el = target as { tagName?: unknown; isContentEditable?: unknown } | null;
  if (!el || typeof el.tagName !== 'string') return false;
  const tag = el.tagName.toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
    || el.isContentEditable === true;
}

/** How long a number key or a paddle keeps the gearbox, after the last shift. */
const GEARS_BORROWED_S = 4;

const GAME_KEYS = new Set([
  'w', 'a', 's', 'd', 'b', 'h', ' ', 'c', 'p', 'e', 'l', 'shift', 'escape',
  't', 'f', 'g', 'enter', 'backspace', 'v', 'q', 'u', 'i', 'x',
  'arrowup', 'arrowdown', 'arrowleft', 'arrowright',
  '0', '1', '2', '3', '4', '5', '6', '7', '8',
]);

/**
 * What to print on the pit sheet so the controls are discoverable.
 *
 * Keyed off the device the player last actually used, because a hint that says
 * `T` to somebody holding a controller is a hint that costs them the stop. The
 * gamepad's labels come out of the live profile rather than out of a table, so
 * a rebound button reads as the button it is now on.
 */
export interface PitBindingHints {
  tyre: string;
  repair: string;
  confirm: string;
  cancel: string;
}

export function pitBindingHints(
  source: InputSource, describe: (a: ButtonAction) => string,
): PitBindingHints {
  if (source === 'gamepad') {
    return {
      tyre: describe('pitTyre'),
      repair: describe('pitRepair'),
      confirm: describe('pitConfirm'),
      cancel: describe('pit'),
    };
  }
  if (source === 'touch' || source === 'tilt') {
    return { tyre: 'Tap', repair: 'Tap', confirm: 'Tap', cancel: 'PIT' };
  }
  return { tyre: 'T', repair: 'F', confirm: 'ENTER', cancel: 'L' };
}
