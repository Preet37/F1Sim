import type { Line } from '../story/types';
import type { Mouth, Speak, Spoken } from '../story/contracts';
import type { SpeakerId } from '../career/story/types';
import { talkIn } from './career';
import type { Said } from './phrases';
import { RadioChain, SPEECH_LEAD_MS } from './RadioChain';
import { storyClip, storyIndex, storyPack } from './story';
import { RoomChain } from './VoiceChains';
import { LEVELS_PER_S, type Playing, type VoiceBank } from './VoiceBank';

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
    return this.say(clip, line.text);
  };

  /**
   * Somebody in a conversation of the career. `actor` is who is on the screen. When any of
   * what they can say in this scene has no recording, they say none of it.
   */
  talk(scene: string, who: SpeakerId, actor: string): Speak {
    const lines = talkIn(scene, who, actor);
    const ready = lines && this.bank.load(lines[0].pack).then((ok) => ok && lines.every((l) => this.bank.has(l.clip)));
    return async (line) => {
      const l = lines?.find((x) => x.text === line.text);
      return l && line.who === actor && await ready && this.awake ? this.say(l.clip, l.text) : null;
    };
  }

  /** Nothing can be heard before the player has touched something: the browser says so. */
  private get awake(): boolean { return this.ctx?.state === 'running'; }

  private async say(clip: string, text: string): Promise<Spoken | null> {
    const { ctx, out, bank } = this;
    if (!ctx || !out) return null;
    const take = await bank.prepare([{ clip, text, pause: 0 }]);
    if (!take) return null;
    const shapes = mouthTrack(bank.mouthOf(clip));
    const { sound, at: begins } = take.pieces[0];
    const loud = against(sound.loudness);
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
      mouthAt: (t) => mouthAt(shapes, loud, t - begins),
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

// --- The mouth ----------------------------------------------------------------------------

/** One letter for each shape, as `tools/voice/record.py` writes them. */
const SHAPES: Readonly<Record<string, Mouth>> = {
  m: { closed: 1 },
  f: { teeth: 1, closed: 0.25 },
  o: { open: 1 },
  u: { round: 1, open: 0.2 },
  c: { round: 0.55, open: 0.6 },
  e: { wide: 0.85, open: 0.35 },
  s: { teeth: 0.55, wide: 0.3, open: 0.12 },
  x: {},
};
/** The track counts in fortieths of a second. */
const TICK = 40;
const NAMES = ['open', 'wide', 'round', 'closed', 'teeth'] as const;

/** `m2o5e3` as one letter for every fortieth of a second. */
function mouthTrack(track: string): string {
  let out = '';
  for (const [, shape, n] of track.matchAll(/([a-z])([0-9a-z])/g)) out += shape.repeat(parseInt(n, 36));
  return out;
}

/** How loud a recording is as it goes, against its own loud parts: 0 for a breath, 1 for a stressed word. */
function against(raw: Float32Array): Float32Array {
  const top = Math.max(0.02, Float32Array.from(raw).sort()[Math.floor(raw.length * 0.9)] ?? 0);
  return raw.map((v) => Math.min(1, v / top));
}

/**
 * The shape at a moment, softened over a tenth of a second. Lips have weight: they are on
 * their way to the next sound before it is heard, so it looks a little ahead.
 *
 * Which shape it is comes from the words. How far the mouth opens comes from the sound
 * itself: a stressed word is a bigger mouth than a mumbled one, and a pause is a shut one.
 */
function mouthAt(track: string, loud: Float32Array, t: number): Mouth {
  const out: Mouth = {};
  if (!track || t < -0.07) return out;
  for (const [ahead, weight] of [[0, 0.2], [0.035, 0.5], [0.07, 0.3]] as const) {
    const shape = SHAPES[track[Math.floor((t + ahead) * TICK)]];
    if (!shape) continue;
    const i = Math.floor((t + ahead) * LEVELS_PER_S), level = Math.max(loud[i - 1] ?? 0, loud[i] ?? 0, loud[i + 1] ?? 0);
    const far = level < 0.04 ? 0.1 : Math.min(1, 0.4 + 0.75 * level);
    for (const k of NAMES) if (shape[k]) out[k] = (out[k] ?? 0) + shape[k] * weight * (k === 'closed' || k === 'teeth' ? 1 : far);
  }
  return out;
}
