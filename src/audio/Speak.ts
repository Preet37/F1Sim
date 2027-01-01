import type { CastId, Line } from '../story/types';
import type { Speak, Spoken } from '../story/contracts';
import type { SpeakerId } from '../career/story/types';
import type { Tone } from '../career/Said';
import { answerIn, answerPress, minePack, talkIn } from './career';
import { RAIL_PACK, ROOM_PACK, railIn, hostIn } from './rail';
import type { Said } from './phrases';
import { RadioChain, SPEECH_LEAD_MS } from './RadioChain';
import { storyClip, storyIndex, storyPack } from './story';
import { breaths } from '../story/careerLines';
import { RoomChain } from './VoiceChains';
import { LEVELS_PER_S, type Playing, type VoiceBank } from './VoiceBank';
import { mouthAt, mouthCurve, type Manner } from './mouth';
import { MANNERS } from '../story/people/moods';

/** Between what somebody says first and what they came to ask. */
const BREATH_S = 0.4;

/** A paragraph as it was recorded: whoever directed the scene decided where it is cut. */
function pieces(text: string, said: readonly string[]): string[] {
  const out: string[] = [];
  for (let rest = text.trim(); rest;) {
    const next = said.filter((t) => rest.startsWith(t)).sort((a, b) => b.length - a.length)[0];
    if (!next) return breaths(text);
    out.push(next); rest = rest.slice(next.length).trim();
  }
  return out;
}

/**
 * The people in the story, talking: `Speak` from `src/story/contracts.ts`.
 *
 * A line is found by who says it, how, and the words, so nothing has to be numbered. It is
 * heard in a room, or through the headset when the scene says so, and `mouthAt` gives the
 * shape of the mouth at any moment of it. With no recording the answer is null, and the
 * scene shows the words for as long as they take to read.
 */
export class StoryVoices {
  /** Which of the two drivers. */
  you: 'm' | 'f' = 'm';

  private ctx: BaseAudioContext | null = null;
  private room: RoomChain | null = null;
  private headset: RadioChain | null = null;
  private out: { scene: AudioNode; radio: AudioNode; duck: (depth: number, seconds: number) => void } | null = null;
  private chapters: Map<string, string> | null = null;
  private stopNow: (() => void) | null = null;

  constructor(private readonly bank: VoiceBank) {}

  attach(ctx: BaseAudioContext, scene: AudioNode, radio: AudioNode, duck: (depth: number, seconds: number) => void): void {
    this.ctx = ctx;
    this.out = { scene, radio, duck };
  }

  /** Fetches everybody in a chapter, before its first scene opens. */
  async ready(chapter: string): Promise<boolean> {
    const [all] = await Promise.all([this.bank.load(storyPack(chapter, 'owen', this.you)), this.bank.choose(storyPack(chapter, 'you', this.you))]);
    return all;
  }

  readonly speak: Speak = async (line: Line): Promise<Spoken | null> => {
    const clip = storyClip(line.who, line.mood, line.text);
    this.chapters ??= storyIndex();
    const chapter = this.chapters.get(clip);
    if (!chapter || !this.awake) return null;
    const pack = storyPack(chapter, line.who, this.you);
    if (!await (line.who === 'you' ? this.bank.choose(pack) : this.bank.load(pack))) return null;
    return this.say(clip, line.text, MANNERS[line.who]);
  };

  /**
   * Somebody in a conversation of the career. `actor` is who is on the screen. When any of
   * what they can say in this scene has no recording, they say none of it.
   */
  talk(scene: string, who: SpeakerId, actor: string): Speak {
    const lines = talkIn(scene, who, actor);
    // Asked every time. It is fetched once, and again if it did not arrive.
    const ready = async (): Promise<boolean> => !!lines && await this.bank.load(lines[0].pack) && lines.every((l) => this.bank.has(l.clip));
    void ready();
    const own = this.mine(scene);
    return async (line) => {
      if (line.who === 'you') return own(line);
      const l = lines?.find((x) => x.text === line.text);
      return l && line.who === actor && await ready() && this.awake ? this.say(l.clip, l.text, MANNERS[actor]) : null;
    };
  }

  /**
   * The same conversation on a page, for somebody nobody has built an actor for, or a device
   * that cannot draw one. What it returns says a paragraph, and drops the one before.
   */
  read(scene: string, who: SpeakerId, actor: string): (text: string) => Promise<void> {
    const speak = this.talk(scene, who, actor);
    return async (text) => {
      this.hush();
      const turn = this.turn;
      for (const t of pieces(text, talkIn(scene, who, actor)?.map((l) => l.text) ?? [])) {
        const spoken = await speak({ who: actor as CastId, text: t });
        if (!spoken || turn !== this.turn) return;
        spoken.play();
        await new Promise((r) => setTimeout(r, (spoken.seconds + 0.28) * 1000));
        if (turn !== this.turn) return;
      }
    };
  }
  private turn = 0;

  /** Whoever is reading a page stops, and does not go on with the next sentence. */
  hush(): void { this.turn++; this.stop(); }

  /** The player's own answers, in a conversation or to the press. */
  private mine(scene: string | null): Speak {
    const you = this.you, ready = this.bank.load(minePack(you, scene));
    return async ({ aloud }) => {
      if (!aloud) return null;
      const l = scene === null ? answerPress(you, aloud.tone as Tone, aloud.written) : answerIn(you, scene, aloud.written);
      return await ready && this.awake && this.bank.has(l.clip) ? this.say(l.clip, l.text) : null;
    };
  }

  /** The same answers on a page, where nobody is drawn. */
  async answer(scene: string, written: string): Promise<void> {
    this.hush();
    const spoken = await this.mine(scene)({ who: 'you', text: written, aloud: { written } });
    if (!spoken) return;
    spoken.play();
    await new Promise((r) => setTimeout(r, (spoken.seconds + 0.3) * 1000));
  }

  /** The three with the questions after a race, or on a Thursday, and what the player says to them. */
  rail(room = false): Speak {
    const ready = Promise.all([this.bank.load(RAIL_PACK), room ? this.bank.load(ROOM_PACK) : true]).then((all) => all.every(Boolean)), own = this.mine(null);
    return async (line) => {
      if (line.who === 'you') return own(line);
      const found = line.off ? hostIn(line.text) : railIn(line);
      if (found.length === 0 || !await ready || !this.awake || !found.every((l) => this.bank.has(l.clip))) return null;
      return this.sayAll(found, MANNERS[line.who]);
    };
  }

  /** Nothing can be heard before the player has touched something: the browser says so. */
  private get awake(): boolean { return this.ctx?.state === 'running'; }

  private say(clip: string, text: string, manner?: Manner): Promise<Spoken | null> { return this.sayAll([{ clip, text }], manner); }

  /** One thing after another, with a breath between them. */
  private async sayAll(parts: readonly { clip: string; text: string }[], manner?: Manner): Promise<Spoken | null> {
    const { ctx, out, bank } = this;
    if (!ctx || !out) return null;
    const take = await bank.prepare(parts.map(({ clip, text }, i) => ({ clip, text, pause: i > 0 ? BREATH_S : 0 })));
    if (!take) return null;
    const mouths = take.pieces.map(({ clip, sound, at }) => ({ curve: mouthCurve(bank.mouthOf(clip), { ...sound, perS: LEVELS_PER_S }, manner), at }));
    return {
      seconds: take.seconds,
      play: ({ radio = false } = {}) => {
        this.stop();
        const from = ctx.currentTime + 0.02;
        let playing: Playing;
        if (radio) {
          const chain = this.headset ??= new RadioChain(ctx, out.radio);
          chain.open(from);
          playing = bank.play(take, chain.voice, from + SPEECH_LEAD_MS / 1000);
          out.duck(0.6, 0.06);
          const over = window.setTimeout(() => { if (this.stopNow === stop) stop(); }, SPEECH_LEAD_MS + take.seconds * 1000 + 60);
          const stop = (): void => {
            window.clearTimeout(over);
            this.stopNow = null;
            playing.stop();
            chain.close(ctx.currentTime);
            out.duck(0, 0.18);
          };
          this.stopNow = stop;
          return { stop: () => { if (this.stopNow === stop) stop(); }, at: () => playing.at() };
        }
        playing = bank.play(take, (this.room ??= new RoomChain(ctx, out.scene)).voice, from);
        const stop = (): void => { this.stopNow = null; playing.stop(0.05); };
        this.stopNow = stop;
        return { stop: () => { if (this.stopNow === stop) stop(); }, at: () => playing.at() };
      },
      mouthAt: (t) => {
        let m = mouths[0];
        for (const x of mouths) if (t >= x.at) m = x;
        return mouthAt(m.curve, t - m.at);
      },
    };
  }

  /** Whoever is talking stops. */
  stop(): void { this.stopNow?.(); }
}

/** A story line in the form the radio card takes, for one that is said in the middle of a race. */
export function storySaid(line: Line): Said {
  const clip = storyClip(line.who, line.mood, line.text);
  return {
    id: clip, key: 'story', voice: line.who === 'you' ? 'driver' : 'engineer', style: line.mood ?? 'plain', text: line.text,
    parts: [{ clip, text: line.text, pause: 0 }],
  };
}
