import './crewchief.css';
import { PitStopStage, type StopView } from '../render/PitStopStage';
import {
  PIT_CREW, PIT_CREW_SIZE, WHEEL_CORNERS, type WheelCorner,
  type PitProblem, type PitRole,
} from '../race/PitStopChoreography';

/**
 * CREW CHIEF — the pit stop, from outside, at whatever speed you like.
 *
 * ===========================================================================
 * WHAT THIS SCREEN IS FOR
 * ===========================================================================
 *
 * The simulation has always known that a stop is four independent races that
 * all have to finish before anybody goes anywhere. `PitStopChoreography`
 * resolves each corner on its own, each with its own chance of its own kind of
 * problem, and gates the release on the SLOWEST one rather than on an average —
 * which is the single fact that makes a pit stop interesting, because it means
 * three brilliant corners and one bad one is a bad stop.
 *
 * None of that was ever visible. It happened for two seconds, once every twenty
 * laps, to a player facing forwards through a halo who could not turn round.
 *
 * So this screen is the stop with the clock handed over: play it, pause it,
 * quarter-speed it, scrub it, run another one. And underneath it, the thing
 * that makes the difference legible — FOUR BARS, one per corner, each ending
 * when that corner's gun reported, with the slowest one called out. A stop
 * where the right rear cross-threaded looks completely different from a clean
 * 2.1, and until now the only evidence a player got for either was a number.
 *
 * ===========================================================================
 * WHY THE ROLES ARE LISTED AND NOT JUST DRAWN
 * ===========================================================================
 *
 * Twenty-three people is a scrum. Watching it at full speed, even from overhead,
 * you cannot tell the wheel-off man from the wheel-on man — they are a metre
 * apart, doing opposite things, in the same colour kit.
 *
 * `PIT_CREW` already knows exactly who everybody is, so the legend is generated
 * from it rather than written out: if a role is added to the crew it appears
 * here, and if the count changes the heading changes. A hand-written list would
 * be a second description of the crew, and this project has been bitten by
 * second descriptions of things enough times to know better.
 */

/** What each role does, in the fewest words that are still true. */
const ROLE_NOTE: Record<PitRole, string> = {
  'gun': 'One big nut holds each wheel. Off with the gun, then back on.',
  'wheel-off': 'Pulls the used wheel off and carries it away.',
  'wheel-on': 'Holds the new wheel ready and pushes it on.',
  'front-jack': 'Stands where the nose should stop, then lifts the front.',
  'rear-jack': 'Steps in behind the car and lifts the back.',
  'spare-jack': 'Waits with a second jack in case the first one fails.',
  'stabiliser': 'Holds the car still while the guns are pulling at it.',
  'front-wing': 'Adjusts the front wing, or changes the whole nose.',
  'spotter': 'Watches the pit lane and turns the light green.',
  'fire': 'Stands by with a fire extinguisher, just in case.',
};

/** The order the legend reads in: the wheels first, because they are the stop. */
const ROLE_ORDER: PitRole[] = [
  'gun', 'wheel-off', 'wheel-on',
  'front-jack', 'rear-jack', 'spare-jack',
  'stabiliser', 'front-wing', 'spotter', 'fire',
];

const WHEEL_NAME: Record<WheelCorner, string> = {
  FL: 'Front left', FR: 'Front right', RL: 'Rear left', RR: 'Rear right',
};

/** What went wrong, in the words a race engineer would use on the radio. */
const PROBLEM_NOTE: Record<PitProblem, string> = {
  'gun-slip': 'The gun slipped off the nut and had to go back on.',
  'cross-thread': 'The nut went on crooked. It had to come off and go back on.',
  'wheel-late': 'The new wheel was not ready when the old one came off.',
  'jack': 'The jack did not lift. The spare came in.',
  'held': 'A good stop, but the light was held for a car going past.',
};

const CAMERAS = [
  { id: 'three-quarter', label: 'Behind' },
  { id: 'overhead', label: 'Overhead' },
  { id: 'front-corner', label: 'Driver’s view' },
  { id: 'low', label: 'Left front' },
] as const;

const RATES = [0.1, 0.25, 0.5, 1] as const;

export interface CrewChiefOptions {
  teamId: string;
  teamName: string;
  colour: number;
  accent: number;
  number?: number;
  code?: string;
  /** `Team.performance.pitCrewTimeS`. The one input that changes the stop. */
  crewTimeS: number;
  quality?: 'low' | 'high';
}

export interface CrewChiefScreen {
  /** Tear down the GL context. The caller owns when. */
  dispose(): void;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K, cls: string, parent: HTMLElement, text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  parent.appendChild(node);
  return node;
}

/**
 * Builds the screen into `host` and returns its handle.
 *
 * Returns null if the stage could not take a GL context — the same rule
 * `mountStage` follows, and for the same reason: a screen that cannot draw its
 * car must still be a screen rather than a crash.
 */
export function buildCrewChief(
  host: HTMLElement, opts: CrewChiefOptions,
): CrewChiefScreen | null {
  let stage: PitStopStage;
  try {
    stage = new PitStopStage({
      colour: opts.colour,
      accent: opts.accent,
      number: opts.number,
      code: opts.code,
      wing: opts.teamName,
      crewTimeS: opts.crewTimeS,
      teamId: opts.teamId,
      quality: opts.quality,
    });
  } catch (err) {
    console.warn('Pit stop stage unavailable.', err);
    return null;
  }

  const root = el('div', 'crewchief', host);

  // --- the box ------------------------------------------------------------
  const view = el('div', 'cc-view', root);
  stage.mount(view);

  // The live clock, over the picture. Big, monospace, and the only figure on
  // this screen that moves — everything else settles when the stop ends.
  const clockBox = el('div', 'cc-clock', view);
  const clockNum = el('div', 'cc-clock-num', clockBox, '0.00');
  const lightBox = el('div', 'cc-light', clockBox);
  const lamps = WHEEL_CORNERS.map(() => el('i', 'cc-lamp', lightBox));
  const phase = el('div', 'cc-phase', clockBox, 'WAITING');

  // --- transport ----------------------------------------------------------
  const transport = el('div', 'cc-transport', root);
  const scrub = el('input', 'cc-scrub', transport) as HTMLInputElement;
  scrub.type = 'range';
  scrub.min = '0';
  scrub.step = '0.01';
  scrub.max = String(stage.durationS);
  scrub.value = '0';
  scrub.setAttribute('aria-label', 'Scrub through the stop');
  // `input` rather than `change`: dragging has to move the crew, or the scrub
  // is a commit button with a groove drawn round it.
  scrub.addEventListener('input', () => {
    stage.pause();
    stage.seek(Number(scrub.value));
  });

  const buttons = el('div', 'cc-buttons', transport);
  const playBtn = el('button', 'cc-btn cc-play', buttons, 'Pause');
  playBtn.addEventListener('click', () => {
    const v = stage.view();
    if (v.playing) stage.pause();
    else if (stage.durationS - (v.t + PitStopStage.LEAD_S) < 0.05) stage.restart();
    else stage.play();
  });

  const rateWrap = el('div', 'cc-rates', buttons);
  const rateBtns = RATES.map((r) => {
    const b = el('button', 'cc-btn cc-rate', rateWrap, r === 1 ? '1x' : `${r}x`);
    b.addEventListener('click', () => {
      stage.setRate(r);
      for (const other of rateBtns) other.classList.remove('on');
      b.classList.add('on');
      stage.play();
    });
    return b;
  });
  rateBtns[RATES.indexOf(1)].classList.add('on');

  el('button', 'cc-btn', buttons, 'Replay').addEventListener('click', () => {
    stage.restart();
    playBtn.textContent = 'Pause';
  });
  el('button', 'cc-btn cc-again', buttons, 'Another stop').addEventListener('click', () => {
    stage.again();
    scrub.max = String(stage.durationS);
    playBtn.textContent = 'Pause';
  });

  const camWrap = el('div', 'cc-cams', transport);
  const camBtns = CAMERAS.map((c) => {
    const b = el('button', 'cc-btn cc-cam', camWrap, c.label);
    b.addEventListener('click', () => {
      stage.setLook(c.id);
      for (const other of camBtns) other.classList.remove('on');
      b.classList.add('on');
    });
    return b;
  });
  camBtns[0].classList.add('on');

  // --- the four corners ---------------------------------------------------
  //
  // THE POINT OF THE WHOLE SCREEN. Four bars, four times, and the slowest one
  // named — because the release is gated on the slowest corner and not on the
  // average, and a player who has only ever seen "2.9s" has no way to know
  // whether that was four mediocre corners or three good ones and a disaster.
  /**
   * The reading of the stop, in one column beside the picture.
   *
   * Wrapped rather than laid out as two independent grid areas because the
   * timeline is short and the legend is tall: as siblings of the view they left
   * two thirds of the right-hand column empty and the legend stranded across
   * the full width underneath. Stacked in one column they fill the height the
   * picture sets, which is the shape this screen wanted all along.
   */
  const side = el('div', 'cc-side', root);

  const timeline = el('div', 'cc-timeline', side);
  el('h3', 'cc-h', timeline, 'Four wheels, and the slowest one decides');
  el('p', 'cc-note', timeline,
    'The car may only go when the last wheel is tight. Three quick ones and one slow one '
    + 'is a slow stop.');

  const rows = WHEEL_CORNERS.map((corner) => {
    const row = el('div', 'cc-row', timeline);
    el('div', 'cc-corner', row, WHEEL_NAME[corner]);
    const track = el('div', 'cc-track', row);
    const fill = el('i', 'cc-fill', track);
    const time = el('div', 'cc-time', row, '—');
    const problem = el('div', 'cc-problem', row, '');
    return { row, fill, time, problem };
  });

  const verdict = el('div', 'cc-verdict', timeline, '');

  // --- who is out there ---------------------------------------------------
  const crewBox = el('div', 'cc-crew', side);
  el('h3', 'cc-h', crewBox,
    `${PIT_CREW_SIZE} people over the wall`);
  el('p', 'cc-note', crewBox,
    'Everybody you can see around the car, and what they are there to do.');
  const grid = el('div', 'cc-roles', crewBox);
  for (const role of ROLE_ORDER) {
    const count = PIT_CREW.filter((s) => s.role === role).length;
    if (count === 0) continue;
    const card = el('div', 'cc-role', grid);
    const head = el('div', 'cc-role-head', card);
    el('span', 'cc-role-n', head, String(count));
    el('span', 'cc-role-name', head, role === 'gun' ? 'Wheel gun' : role === 'fire' ? 'Fire watch' : (role[0].toUpperCase() + role.slice(1)).replace(/-/g, ' '));
    el('p', 'cc-role-note', card, ROLE_NOTE[role]);
  }

  // --- the tick -----------------------------------------------------------
  const PHASE_LABEL: Record<string, string> = {
    waiting: 'Ready', 'penalty-hold': 'Serving a penalty',
    jacking: 'Lifting', wheels: 'Changing wheels', dropping: 'Down',
    held: 'Waiting for traffic', released: 'Go',
  };

  let lastResult: unknown = null;

  stage.onTick = (v: StopView): void => {
    const r = v.result;
    clockNum.textContent = Math.min(v.t, r.stationaryS).toFixed(2);
    scrub.value = String(v.t + PitStopStage.LEAD_S);
    playBtn.textContent = v.playing ? 'Pause' : 'Play';

    // The release light, as four lamps: one per corner, lit as that corner's
    // gun reports. This is the same information the bars carry, in the place
    // the eye is already looking, and it is why a stop that is waiting on one
    // corner is obvious a second before the clock says so.
    for (let i = 0; i < lamps.length; i++) {
      const done = v.t >= r.corners[i].doneS;
      lamps[i].classList.toggle('on', done);
    }
    const p = stage.view();
    phase.textContent = PHASE_LABEL[phaseOf(v)] ?? '';
    clockBox.classList.toggle('green', v.t >= r.stationaryS && p.t > 0);

    // The bars only need rewriting when the STOP changes, not every frame —
    // but the fill does, because it is the thing that grows.
    const slowest = r.corners.reduce((a, b) => (b.doneS > a.doneS ? b : a));
    for (let i = 0; i < rows.length; i++) {
      const c = r.corners[i];
      const frac = Math.max(0, Math.min(1, v.t / Math.max(c.doneS, 0.001)));
      rows[i].fill.style.width = (frac * (c.doneS / slowest.doneS) * 100).toFixed(2) + '%';
      rows[i].time.textContent = v.t >= c.doneS ? c.doneS.toFixed(2) : '—';
      rows[i].row.classList.toggle('slowest', c === slowest && v.t >= c.doneS);
      rows[i].problem.textContent = v.t >= c.doneS && c.problem
        ? PROBLEM_NOTE[c.problem] : '';
      rows[i].row.classList.toggle('bad', !!c.problem);
    }

    if (lastResult !== r) {
      lastResult = r;
      scrub.max = String(stage.durationS);
    }
    verdict.textContent = v.t >= r.stationaryS
      ? (r.problem
        ? `${r.stationaryS.toFixed(2)} seconds, held up by the ${WHEEL_NAME[slowest.corner].toLowerCase()}.`
        : `${r.stationaryS.toFixed(2)} seconds. Nothing went wrong.`)
      : '';
  };

  return {
    dispose(): void {
      stage.onTick = null;
      stage.dispose();
      root.remove();
    },
  };
}

/**
 * Which phase the stop is in, derived rather than stored.
 *
 * `PitStopProgress.phase` is the authority during a race, but this screen also
 * has a lead-in and a tail that the race does not, so the label is worked out
 * from the same times the bars are drawn from.
 */
function phaseOf(v: StopView): string {
  const r = v.result;
  if (v.t <= 0) return 'waiting';
  if (v.t >= r.stationaryS) return 'released';
  const last = Math.max(...r.corners.map((c) => c.doneS));
  if (v.t >= last) return r.heldS > 0 ? 'held' : 'dropping';
  if (v.t < r.holdBeforeWorkS) return 'penalty-hold';
  if (v.t < r.holdBeforeWorkS + 0.22) return 'jacking';
  return 'wheels';
}
