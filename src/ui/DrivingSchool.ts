import './school.css';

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
}

export interface SchoolOptions {
  parent: HTMLElement;
  keys: () => SchoolKeys;
  /** True when the car brakes for corners by itself. */
  autoBrake: boolean;
  onRace: () => void;
  onLeave: () => void;
}

interface Step {
  title: string;
  say: (k: SchoolKeys) => string;
  /** True once they have done it. Missing for something there is only to read. */
  done?: (car: SchoolCar, start: SchoolCar, seconds: number) => boolean;
}

function steps(autoBrake: boolean): Step[] {
  let slowedFrom = 0;
  let cornered = 0;
  return [
    {
      title: 'Drive out of the garage',
      say: (k) => `Hold ${k.throttle}. The pit lane has a speed limit, and the car holds it for you.`,
      done: (car) => !car.inPitLane && car.speedKmh > 40,
    },
    {
      title: 'Get up to speed',
      say: (k) => `Keep ${k.throttle} down until you pass 200 km/h. The big number is your speed and the small one is your gear.`,
      done: (car) => car.speedKmh > 200,
    },
    {
      title: 'Follow the coloured line',
      say: (k) => `Green means go, yellow means lift, red means brake. ${k.steer} to steer. Take a corner on the line.`,
      done: (car, _start, seconds) => {
        if (Math.abs(car.steer) > 0.25 && car.speedKmh > 50) cornered += 1;
        return cornered > 60 && seconds > 6;
      },
    },
    {
      title: 'Brake hard',
      say: (k) => (autoBrake ? 'The car will slow for corners by itself, but you will be faster doing it. ' : '')
        + `Next time the line turns red, press ${k.brake} until you have lost 80 km/h. Brake first, then turn.`,
      done: (car) => {
        if (car.brake < 0.3) slowedFrom = car.speedKmh;
        return slowedFrom - car.speedKmh > 80;
      },
    },
    {
      title: 'Use the battery',
      say: (k) => `Your car has an electric motor. Press ${k.battery} to change how hard it pushes. Attack and Full power are faster and drain it. Charge is slower and fills it up.`,
      done: (car, start) => car.battery !== start.battery,
    },
    {
      title: 'DRS, for overtaking',
      say: (k) => `Get within a second of the car in front and DRS lights up on the next straight. Hold ${k.drs} and your rear wing opens, which makes you faster. There is nobody to chase today.`,
    },
    {
      title: 'Find your view',
      say: (k) => `Press ${k.camera} to change camera. Try the cockpit, then go back to whichever you like.`,
      done: (car, start) => car.camera !== start.camera,
    },
    {
      title: 'Call a pit stop',
      say: (k) => `Tyres wear out, so you will need new ones. Press ${k.pit} to tell the team you are coming in.`,
      done: (car) => car.pitCalled || car.inPitLane,
    },
    {
      title: 'Come into the pits',
      say: (k) => `Pick your tyres with ${k.tyre} and lock them in with ${k.confirm}. Then follow the arrows to the pit lane and stop in your box. The crew does the rest.`,
      done: (car) => car.stopped,
    },
    {
      title: 'Back out you go',
      say: (k) => `When the crew is clear, hold ${k.throttle} and rejoin the track.`,
      done: (car) => !car.inPitLane && car.speedKmh > 60,
    },
  ];
}

export class DrivingSchool {
  private readonly root: HTMLElement;
  private readonly plan: Step[];
  private at = -1;
  private start: SchoolCar | null = null;
  private since = 0;
  /** When the tick for the finished step goes away. */
  private praise = 0;
  private lastWords = '';
  private readonly title: HTMLElement;
  private readonly text: HTMLElement;
  private readonly count: HTMLElement;
  private readonly skip: HTMLButtonElement;

  constructor(private readonly opts: SchoolOptions) {
    this.plan = steps(opts.autoBrake);
    this.root = document.createElement('div');
    this.root.className = 'school';
    this.root.setAttribute('role', 'status');
    const add = (tag: string, cls: string): HTMLElement => {
      const e = document.createElement(tag);
      e.className = cls;
      this.root.appendChild(e);
      return e;
    };
    this.count = add('div', 'school-count');
    this.title = add('div', 'school-title');
    this.text = add('div', 'school-text');
    this.skip = add('button', 'school-skip') as HTMLButtonElement;
    this.skip.type = 'button';
    this.skip.addEventListener('click', () => { this.skip.blur(); this.next(); });
    window.addEventListener('keydown', this.onKey);
    opts.parent.appendChild(this.root);
    // Nobody else is out, so there is no order to show.
    opts.parent.classList.add('in-school');
  }

  /** Once a frame while the session is on screen. */
  update(car: SchoolCar, now: number): void {
    if (this.at < 0) { this.at = 0; this.begin(car, now); }
    const step = this.plan[this.at];
    if (!step) return;
    if (!this.start) this.begin(car, now);
    if (this.praise) {
      if (now > this.praise) { this.praise = 0; this.next(); }
      return;
    }
    if (step.done?.(car, this.start ?? car, (now - this.since) / 1000)) {
      this.root.classList.add('is-done');
      this.praise = now + 1100;
      return;
    }
    // The words change if they pick up a pad half way through.
    const words = step.say(this.opts.keys());
    if (words !== this.lastWords) { this.lastWords = words; this.text.textContent = words; }
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKey);
    this.root.remove();
    this.opts.parent.classList.remove('in-school');
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.key.toLowerCase() === 'k' && !e.repeat) this.next();
  };

  private begin(car: SchoolCar, now: number): void {
    const step = this.plan[this.at];
    this.start = { ...car };
    this.since = now;
    this.root.classList.remove('is-done');
    this.count.textContent = `Driving school · ${this.at + 1} of ${this.plan.length}`;
    this.title.textContent = step.title;
    this.skip.textContent = step.done ? 'Skip this · K' : 'Got it · K';
  }

  private next(): void {
    if (this.at >= this.plan.length) return;
    this.at += 1;
    this.start = null;
    this.praise = 0;
    this.lastWords = '';
    if (this.at < this.plan.length) return;
    this.root.classList.remove('is-done');
    this.root.classList.add('is-over');
    this.count.textContent = 'Driving school';
    this.title.textContent = 'That is everything you need';
    this.text.textContent = 'Stay out as long as you like, or go and race somebody.';
    this.skip.remove();
    const row = document.createElement('div');
    row.className = 'school-actions';
    const button = (label: string, cls: string, fn: () => void): void => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn ' + cls;
      b.textContent = label;
      b.addEventListener('click', fn);
      row.appendChild(b);
    };
    button('Race now', 'primary', this.opts.onRace);
    button('Main menu', 'ghost', this.opts.onLeave);
    this.root.appendChild(row);
  }
}
