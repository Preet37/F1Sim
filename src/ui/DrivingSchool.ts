import { TaskCard, type Task } from './TaskCard';

/**
 * Ten minutes with an empty circuit and somebody in your ear.
 *
 * One thing at a time, and each one waits until you have actually done it. It
 * ends with a real pit stop, because that is the part nobody can guess.
 */

/** What the car is doing this frame. */
export interface SchoolCar {
  speedKmh: number;
  brake: number;
  throttle: number;
  /** How far across the road from the middle, in metres. */
  steer: number;
  inPitLane: boolean;
  pitCalled: boolean;
  stopped: boolean;
  battery: string;
  camera: string;
}

/** What to press, in the words of whatever is in the player's hands. */
export interface SchoolKeys {
  throttle: string; brake: string; steer: string; battery: string; drs: string; camera: string; pit: string;
  tyre: string; confirm: string;
  /** On to the next step. */
  skip: string;
}

export interface SchoolOptions {
  parent: HTMLElement;
  keys: () => SchoolKeys;
  /** True when the car brakes for corners by itself. */
  autoBrake: boolean;
  /** The engineer talks as well: which line, and whether it waits for the one before. */
  speak: (key: string, waits: boolean) => void;
  onRace: () => void;
  onLeave: () => void;
}

/** What Owen says as each one comes up, in the same order as the steps. */
const SAID = ['out', 'speed', 'line', 'brake', 'battery', 'override', 'view', 'pit', 'box', 'leave'];

function steps(autoBrake: boolean, k: () => SchoolKeys): Task<SchoolCar>[] {
  let slowedFrom = 0;
  let cornered = 0;
  return [
    {
      title: 'Drive out of the garage',
      say: () => `Hold ${k().throttle}. The pit lane has a speed limit, and the car holds it for you.`,
      done: (car) => !car.inPitLane && car.speedKmh > 40,
    },
    {
      title: 'Get up to speed',
      say: () => `Keep ${k().throttle} down until you pass 200 km/h. The big number is your speed and the small one is your gear.`,
      done: (car) => car.speedKmh > 200,
    },
    {
      title: 'Follow the coloured line',
      say: () => `Green means go, yellow means lift, red means brake. ${k().steer} to steer. Take a corner on the line.`,
      done: (car, _start, seconds) => {
        if (Math.abs(car.steer) > 0.25 && car.speedKmh > 50) cornered += 1;
        return cornered > 60 && seconds > 6;
      },
    },
    {
      title: 'Brake hard',
      say: () => (autoBrake ? 'The car will slow for corners by itself, but you will be faster doing it. ' : '')
        + `Next time the line turns red, press ${k().brake} until you have lost 80 km/h. Brake first, then turn.`,
      done: (car) => {
        if (car.brake < 0.3) slowedFrom = car.speedKmh;
        return slowedFrom - car.speedKmh > 80;
      },
    },
    {
      title: 'Use the battery',
      say: () => `Your car has an electric motor. Press ${k().battery} to change how hard it pushes. Attack and Full power are faster and drain it. Charge is slower and fills it up.`,
      done: (car, start) => car.battery !== start.battery,
    },
    {
      title: 'Override, for overtaking',
      say: () => `Both wings open on the straights and shut for the corners, by themselves. Get within a second of the car in front and you also have Override: hold ${k().drs} for full power. There is nobody to chase today.`,
    },
    {
      title: 'Find your view',
      say: () => `Press ${k().camera} to change camera. Try the cockpit, then go back to whichever you like.`,
      done: (car, start) => car.camera !== start.camera,
    },
    {
      title: 'Call a pit stop',
      say: () => `Tyres wear out, so you will need new ones. Press ${k().pit} to tell the team you are coming in.`,
      done: (car) => car.pitCalled || car.inPitLane,
    },
    {
      title: 'Come into the pits',
      say: () => `Pick your tyres with ${k().tyre} and lock them in with ${k().confirm}. Then follow the arrows to the pit lane and stop in your box. The crew does the rest.`,
      done: (car) => car.stopped,
    },
    {
      title: 'Back out you go',
      say: () => `When the crew is clear, hold ${k().throttle} and rejoin the track.`,
      done: (car) => !car.inPitLane && car.speedKmh > 60,
    },
  ];
}

/** Pictures that have to be drawn before anybody says anything. */
const FIRST_FRAMES = 8;

export class DrivingSchool {
  private readonly card: TaskCard<SchoolCar>;
  /** What was said before there was a picture. It is held back until the car can be seen. */
  private early: (() => void) | null = null;
  private frames = 0;

  constructor(private readonly opts: SchoolOptions) {
    // After a "good" the next thing waits its turn. After a skipped one it does not.
    let praised = false;
    const say = (what: string): void => {
      const waits = praised;
      praised = false;
      const now = (): void => opts.speak('school.' + what, waits);
      // The first pictures of a circuit can take seconds, and a line would be over, or too old, by then.
      if (this.frames < FIRST_FRAMES) this.early = now; else now();
    };
    this.card = new TaskCard({
      parent: opts.parent,
      label: 'Driving school',
      key: () => opts.keys().skip,
      tasks: steps(opts.autoBrake, opts.keys).map((t, i) => ({ ...t, begin: () => say(SAID[i]) })),
      onWon: () => { say('good'); praised = true; },
      onEnd: () => say('end'),
      end: {
        title: 'That is everything you need',
        text: () => 'Stay out as long as you like, or go and race somebody.',
        actions: [
          { label: 'Race now', cls: 'primary', key: true, run: opts.onRace },
          { label: 'Main menu', cls: 'ghost', run: opts.onLeave },
        ],
      },
    });
    // Nobody else is out, so there is no order to show.
    opts.parent.classList.add('in-school');
  }

  /** Once a frame while the session is on screen. */
  update(car: SchoolCar, now: number): void {
    if (++this.frames === FIRST_FRAMES) { this.early?.(); this.early = null; }
    this.card.update(car, now);
  }

  /** The pad's way past a step. */
  press(): void { this.card.press(); }

  dispose(): void {
    this.card.dispose();
    this.opts.parent.classList.remove('in-school');
  }
}
