import { PHYSICS_DT } from '../core/SimClock';
import type { TrackDefinition } from '../data/tracks/TrackDefinition';
import type { Driver } from '../data/teams';
import type { VehicleControls } from '../physics/VehiclePhysics';
import type { RaceEngine, SessionConfig } from '../race/RaceEngine';
import type { Hud } from '../ui/Hud';
import { estimateSpeechMs } from '../audio/TeamRadio';
import { CAST } from './cast';
import type { MomentResult, Speak, StorySave } from './contracts';
import { MomentDirector, momentSession, type MomentOptions, type Say } from './MomentDirector';
import { MomentHud, TITLE_S } from './MomentHud';
import type { Chapter, Line } from './types';

/**
 * One moment, on the screen: the director watches the race, and this shows and
 * says what it finds. The game's loop calls `before` and `after` round every
 * step and `frame` once a frame; everything else is worked out here.
 */

export interface StoryRunSpec {
  number: number;
  chapter: Chapter;
  save: StorySave;
  difficulty: MomentOptions['difficulty'];
  name?: MomentOptions['name'];
  app: HTMLElement;
  loading: HTMLElement;
  hud: Hud;
  /** The world stands still behind the pause menu, and so does the talk. */
  paused: () => boolean;
  /** Holds the race still behind the result. */
  freeze: () => void;
  /** Recorded voices. Left out, the words go on the radio card at the speed of speech. */
  speak?: Speak;
  /** Takes over the talking altogether. */
  say?: Say;
  onDone: (result: MomentResult) => void;
  onAgain: () => void;
}

/** The brief can be read in this time. The loading is often quicker. */
const BRIEF_MS = 2600;
/** From the crash to being told that it is over. */
const OUT_S = 4;

const sleep = (ms: number): Promise<void> => new Promise((r) => { window.setTimeout(r, ms); });

export class StoryRun {
  readonly def: TrackDefinition;
  readonly config: SessionConfig;
  readonly field: Driver[];
  readonly read = sleep(BRIEF_MS);
  director: MomentDirector | null = null;
  private readonly show: MomentHud;
  private readonly opts: MomentOptions;
  private engine: RaceEngine | null = null;
  private home = false;
  private gone = false;
  private outAt = -1;
  private stopVoice: (() => void) | null = null;

  constructor(private readonly spec: StoryRunSpec) {
    const { chapter, difficulty, name } = spec;
    this.opts = {
      difficulty, name, seed: (Math.random() * 0x7fffffff) | 0,
      say: spec.say ?? ((lines) => this.say(lines)),
    };
    const s = momentSession(chapter.moment, this.opts);
    this.def = s.def; this.config = s.config; this.field = s.field;
    this.show = new MomentHud(spec.app, spec.hud.root, spec.loading, spec.number, chapter);
  }

  /** The engine is built, and nothing has been drawn. */
  begin(engine: RaceEngine): void {
    this.engine = engine;
    this.director = new MomentDirector(engine, this.spec.chapter.moment, this.spec.save, this.opts);
    this.spec.hud.setEngineer(CAST.owen.name);
    this.spec.hud.setStoryRadio(true);
    this.show.begin(this.director.goals[0].label);
  }

  before(controls: VehicleControls): void { this.director?.drive(PHYSICS_DT, controls); }
  after(): void { this.director?.update(PHYSICS_DT); }

  /** The player has had the flag, or has done the lap: time for the slow-down lap. */
  get flagged(): boolean {
    const d = this.director;
    return !!d?.result && d.result.place !== null && !this.home;
  }

  /** The title has gone, and there is room for the list of keys. */
  get titled(): boolean { return !!this.director && this.director.t > TITLE_S; }
  /** The result is up. */
  get over(): boolean { return this.show.resultShown; }
  /** The computer has the car, before the race is the player's or after it. */
  get busy(): boolean { return !this.director || this.director.handover > 0 || this.director.result !== null; }

  /** Somebody is still talking about it. */
  get speaking(): boolean { return !!this.director && !this.director.quiet; }

  /** The words for the pause menu: what there is to do. */
  get goal(): string { return this.director?.goals[0].label ?? ''; }

  frame(now: number): void {
    const { director: d, engine } = this;
    if (!d || !engine || this.show.resultShown) return;
    this.show.update(d.goals, engine.started, d.handover, d.t, now);
    // In the wall, or never home. The flag has a slow-down lap; this has a few seconds to look at it.
    if (!d.result || d.result.place !== null) return;
    if (this.outAt < 0) this.outAt = engine.time;
    if (engine.time - this.outAt > OUT_S) this.end();
  }

  /** The slow-down lap has been watched. */
  end(): void {
    const { director: d } = this;
    if (!d?.result || this.show.resultShown) return;
    this.home = true;
    this.stopVoice?.();
    this.spec.freeze();
    const { result } = d;
    const out = d.car.retired ? d.car.retirementReason || 'Accident'
      : d.moment.start === 'lap' && d.car.bestLapTime <= 0 ? 'No time that counts' : '';
    this.show.result(d.goals, result, out, {
      next: () => this.spec.onDone(result),
      again: () => this.spec.onAgain(),
    });
  }

  dispose(): void {
    this.gone = true;
    this.stopVoice?.();
    this.director?.dispose();
    this.spec.hud.setStoryRadio(false);
    this.show.dispose();
  }

  /**
   * One line after another, on the radio card while there is a race to drive and
   * at the foot of the picture after it.
   */
  private async say(lines: Line[]): Promise<void> {
    const { hud, speak, paused } = this.spec;
    const car = this.engine?.playerCar;
    if (!car) return;
    for (const line of lines) {
      await sleep((line.wait ?? 0) * 1000);
      while (paused() && !this.gone) await sleep(150);
      if (this.gone || this.home) return;
      const who = CAST[line.who];
      const mine = line.who === 'you';
      // First names on the radio, which also fit on a phone.
      const name = mine ? car.driver.lastName : who.name.split(' ')[0];
      const voice = await speak?.(line).catch(() => null) ?? null;
      const ms = voice ? voice.seconds * 1000 : estimateSpeechMs(line.text);
      const playing = voice?.play({ radio: true });
      this.stopVoice = playing ? () => playing.stop() : null;
      if (this.director?.result && this.director.result.place !== null) {
        this.show.say(name, line.text);
        await sleep(ms + 450);
        this.show.hush();
      } else {
        await hud.storyLine(car, { name, driver: mine }, line.text, () => this.show.say(name, line.text, true), voice ? ms : undefined);
        this.show.hush();
      }
      this.stopVoice = null;
    }
  }
}
