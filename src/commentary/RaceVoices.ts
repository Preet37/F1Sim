import type { AudioEngine } from '../audio/AudioEngine';
import { surnameKey, SURNAMES } from '../audio/names';
import { BOOTH_NAMES, callByNumber } from '../audio/people';
import { Picker } from '../audio/Picker';
import { radioPicker, setPlayerName } from '../audio/radioLines';
import { RadioTalk, type RadioOutlet } from '../audio/RadioTalk';
import type { VoiceSettings } from '../audio/voiceSettings';
import type { RaceEngine } from '../race/RaceEngine';
import { Commentary } from './Commentary';
import { RaceWatch } from './RaceWatch';
import type { Beat } from './PreRace';
import { LAP, STORIES } from './script/live';
import { CIRCUIT_TALK, RACE } from './script/race';
import { SHOW } from './script/show';
import { TOLD } from './script/told';
import type { Told } from './Told';

/**
 * Everybody who talks during a session, behind four calls: `set` when the settings change,
 * `begin` when a session is built, `update` every frame, `over` at the end.
 *
 * WHO GIVES WAY. The radio is somebody talking to the player, and the commentary is
 * somebody talking about them, so the radio wins. An urgent call cuts the commentators
 * off. Anything else waits for the end of their sentence, and then they are quiet until
 * the radio is.
 *
 * FILES. A session fetches what it can need and nothing else: the lines, the voice of the
 * driver that was chosen, and the names of the people who are in it. With none of them
 * there, the radio card still types and nobody commentates.
 */
export interface VoiceScreen extends RadioOutlet {
  driverSpeaks: boolean;
  /** Somebody on the radio is ready, and is waiting for the commentators. */
  readonly radioWaiting: boolean;
  boothTalking: (() => boolean) | null;
  setSubtitle(s: { speaker: string; text: string } | null): void;
}

/** How long a session waits for its voices. After that it starts, and they join in when they arrive. */
const WAIT_MS = 2500;

export class RaceVoices {
  private readonly picker = new Picker([RACE, LAP, STORIES, CIRCUIT_TALK, TOLD, SHOW], Math.floor(Math.random() * 0x7fffffff), 'f1sim.booth.said');
  private settings: VoiceSettings = { radio: false, driver: 'off', commentary: false, captions: false, called: 'name' };
  private watch: RaceWatch | null = null;
  private talk: RadioTalk | null = null;
  private commentary: Commentary | null = null;
  private engine: RaceEngine | null = null;
  /** A race out of the story. The people in it have the radio, and nobody commentates over them. */
  private story = false;
  /** What the player told the press after the last race. */
  private told: Told | null = null;
  private outro = 0;
  /** There is a show before this race, and the welcome is in it. */
  private show = false;

  constructor(private readonly audio: AudioEngine, private readonly screen: VoiceScreen) {
    const { radio, booth } = audio;
    booth.holdOff = (big) => radio.isEnabled && (big ? radio.onAir : radio.busy || screen.radioWaiting);
    screen.boothTalking = () => radio.isEnabled && booth.speaking;
    radio.addListener((e) => { if (e.type === 'open' && radio.isEnabled && booth.speaking) booth.stop(0.12); });
    booth.onSubtitle = (s) => screen.setSubtitle(s && this.settings.captions ? { speaker: BOOTH_NAMES[s.speaker], text: s.text } : null);
  }

  set(v: VoiceSettings): void {
    this.settings = v;
    const { radio, booth } = this.audio;
    radio.setEnabled(v.radio);
    booth.enabled = v.commentary;
    this.screen.driverSpeaks = v.driver !== 'off';
    if (!v.commentary) booth.stop();
    if (!v.captions) this.screen.setSubtitle(null);
    if (this.engine) {
      callByNumber(v.called === 'number' ? this.engine.config.playerIndex : -1);
      void this.fetch(this.engine);
    }
  }

  /** Whether the commentators know this surname. Otherwise the player is a number. */
  static knows(surname: string): boolean { return surnameKey(surname) !== null; }

  /** A session has been built. Comes back when there is something to say, or has waited long enough. */
  async begin(engine: RaceEngine, story = false, told: Told | null = null, show = false): Promise<void> {
    this.leave();
    this.engine = engine;
    this.story = story;
    this.told = told;
    this.show = show;
    radioPicker.newRace();
    this.picker.newRace();
    setPlayerName(engine.playerCar?.driver.firstName ?? '');
    callByNumber(this.settings.called === 'number' ? engine.config.playerIndex : -1);
    // In the lesson there is only the engineer, and the lesson says when. See `DrivingSchool`.
    if (engine.config.school) {
      await Promise.race([this.fetch(engine), new Promise((r) => { window.setTimeout(r, WAIT_MS); })]);
      return;
    }
    this.watch = new RaceWatch(engine);
    this.talk = new RadioTalk(engine, this.watch, this.screen, () => {
      const { booth } = this.audio;
      return this.commentary && booth.ready && this.settings.commentary ? booth.speaking ? 'talking' : 'quiet' : null;
    });
    if (engine.config.kind !== 'practice' && !story) this.commentary = new Commentary(engine, this.watch, this.audio.booth, this.picker, Math.random, told);
    await Promise.race([this.fetch(engine), new Promise((r) => { window.setTimeout(r, WAIT_MS); })]);
    if (this.engine === engine && !show) await this.commentary?.welcome();
  }

  private async fetch(engine: RaceEngine): Promise<void> {
    const { voices } = this.audio;
    const { radio, driver, commentary } = this.settings;
    const names = new Set<string>();
    if (radio || commentary) {
      for (const c of engine.cars) {
        const key = surnameKey(c.driver.lastName);
        if (key) names.add(SURNAMES.get(key)!.pack);
      }
    }
    const want = [
      ...names,
      ...(radio ? ['radio', 'radio-you'] : []),
      ...(commentary && engine.config.kind !== 'practice' && !this.story ? ['booth', 'at-' + engine.track.def.id, ...(this.told ? ['told'] : []), ...(this.show ? ['show'] : [])] : []),
    ];
    await Promise.all([...want.map((n) => voices.load(n)), radio && driver !== 'off' ? voices.choose(driver === 'man' ? 'driver-m' : 'driver-f') : null]);
    radioPicker.has = radio && await voices.load('radio') ? voices.has : null;
    this.picker.has = voices.has;
  }

  /** The show before the race: one subject of it, and whether they are still on it. */
  showing(b: Beat): void { if (this.audio.booth.ready) this.commentary?.show(b.say, b.then); }
  get talking(): boolean { return this.audio.booth.speaking; }

  /** Every frame, after the race has moved and before it is drawn. */
  update(dt: number): void {
    if (!this.watch || dt <= 0) return;
    const events = this.watch.update();
    // In the story the engineer still answers a question, and starts nothing.
    if (!this.story) this.talk?.update(events, dt);
    if (this.audio.booth.ready) this.commentary?.update(events, dt);
  }

  /** The driver asks how it is going. */
  ask(): void { this.talk?.ask(); }

  /** The flag is out and the results are up. They finish what they were saying, and say goodbye. */
  over(): void {
    if (!this.watch || !this.commentary || !this.audio.booth.ready) { this.leave(); return; }
    this.commentary.update(this.watch.update(), 0.1);
    this.talk = null;
    const { commentary } = this;
    this.outro = window.setInterval(() => {
      commentary.update([], 0.1);
      if (commentary.done) this.leave(false);
    }, 100);
  }

  /** Nobody is watching just now. The race may go on without them. */
  hush(): void {
    this.audio.booth.stop();
    this.audio.radio.cancelAll();
  }

  /** The session has gone. */
  leave(hush = true): void {
    window.clearInterval(this.outro);
    this.watch = null;
    this.talk = null;
    this.commentary = null;
    this.engine = null;
    if (hush) this.hush();
    this.screen.setSubtitle(null);
  }
}
