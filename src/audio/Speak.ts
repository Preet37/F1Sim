import type { CastId, Line } from '../story/types';
import type { Mouth, Speak, Spoken } from '../story/contracts';
import type { SpeakerId } from '../career/story/types';
import { talkIn } from './career';
import { RAIL_PACK, railIn } from './rail';
import type { Said } from './phrases';
import { RadioChain, SPEECH_LEAD_MS } from './RadioChain';
import { storyClip, storyIndex, storyPack } from './story';
import { breaths } from '../story/careerLines';
import { RoomChain } from './VoiceChains';
import { LEVELS_PER_S, type Playing, type VoiceBank } from './VoiceBank';

/** Between what somebody says first and what they came to ask. */
const BREATH_S = 0.4;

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

  /**
   * The same conversation on a page, for somebody nobody has built an actor for, or a device
   * that cannot draw one. What it returns says a paragraph, and drops the one before.
   */
  read(scene: string, who: SpeakerId, actor: string): (text: string) => Promise<void> {
    const speak = this.talk(scene, who, actor);
    return async (text) => {
      this.hush();
      const turn = this.turn;
      for (const t of breaths(text)) {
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

  /**
   * The three with the questions after a race. A question with a name in it is not recorded:
   * then they say what they have of their own, and it is there to be read when they stop.
   */
  rail(): Speak {
    const ready = this.bank.load(RAIL_PACK);
    return async (line) => {
      const found = railIn(line);
      if (found.length === 0 || !await ready || !this.awake || !found.every((l) => this.bank.has(l.clip))) return null;
      return this.sayAll(found);
    };
  }

  /** Nothing can be heard before the player has touched something: the browser says so. */
  private get awake(): boolean { return this.ctx?.state === 'running'; }

  private say(clip: string, text: string): Promise<Spoken | null> { return this.sayAll([{ clip, text }]); }

  /** One thing after another, with a breath between them. */
  private async sayAll(parts: readonly { clip: string; text: string }[]): Promise<Spoken | null> {
    const { ctx, out, bank } = this;
    if (!ctx || !out) return null;
    const take = await bank.prepare(parts.map(({ clip, text }, i) => ({ clip, text, pause: i > 0 ? BREATH_S : 0 })));
    if (!take) return null;
    const mouths = take.pieces.map(({ clip, sound, at }) => ({ shapes: mouthTrack(bank.mouthOf(clip)), loud: against(sound.loudness), at }));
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
        return mouthAt(m.shapes, m.loud, t - m.at);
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

// --- The mouth ----------------------------------------------------------------------------

/**
 * One letter for each sound, as `tools/voice/record.py` writes them. `jaw` is how far it drops
 * and how much the sound cares: a consonant leaves it where the vowels round it have it.
 */
const SOUNDS: Readonly<Record<string, { jaw: readonly [number, number]; wide?: number; round?: number; teeth?: number }>> = {
  m: { jaw: [0.02, 0.85] },
  f: { jaw: [0.1, 0.6], teeth: 1 },
  o: { jaw: [1, 1] },
  u: { jaw: [0.26, 0.9], round: 1 },
  c: { jaw: [0.62, 1], round: 0.55 },
  e: { jaw: [0.46, 0.9], wide: 0.85 },
  s: { jaw: [0.12, 0.38], wide: 0.22, teeth: 0.55 },
  x: { jaw: [0, 0.5] },
};
/** The track counts in fortieths of a second. */
const TICK = 40;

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

/** The face is on its way to a sound this long before it is heard. */
const AHEAD_S = 0.055;
const bell = (d: number, width: number): number => { const u = d / width; return Math.abs(u) >= 1 ? 0 : (1 - u * u) ** 2; };

/**
 * The shape at a moment. The jaw is heavy and goes with the syllable, the lips are quick, and
 * lips that have to meet, for an M, a B or a P, do meet: the nearest of those counts by itself
 * and is not averaged with what is on either side of it.
 *
 * Which shape it is comes from the words. How far the mouth opens comes from the sound
 * itself: a stressed word is a bigger mouth than a mumbled one, and a pause is a shut one.
 */
export function mouthAt(track: string, loud: Float32Array, t: number): Mouth {
  if (!track || t < -0.12) return {};
  const at = (t + AHEAD_S) * TICK, c = Math.floor(at);
  let jaw = 0, care = 0, wide = 0, round = 0, teeth = 0, lips = 0, shut = 0, bite = 0;
  for (let i = c - 4; i <= c + 4; i++) {
    const letter = track[i] ?? 'x', sound = SOUNDS[letter] ?? SOUNDS.x, d = (i + 0.5 - at) / TICK;
    const slow = bell(d, 0.095) * sound.jaw[1], quick = bell(d, 0.062);
    jaw += sound.jaw[0] * slow; care += slow; lips += quick;
    wide += (sound.wide ?? 0) * quick; round += (sound.round ?? 0) * quick; teeth += (sound.teeth ?? 0) * quick;
    const near = bell(Math.max(0, Math.abs(d) - 0.5 / TICK), 0.05);
    if (letter === 'm') shut = Math.max(shut, near); else if (letter === 'f') bite = Math.max(bite, near);
  }
  // Loudness over a syllable, not over a sixtieth of a second.
  const j = (t + AHEAD_S * 0.6) * LEVELS_PER_S;
  let level = 0, sum = 0;
  for (let i = Math.round(j) - 5; i <= Math.round(j) + 5; i++) { const w = bell((i - j) / LEVELS_PER_S, 0.09); level += (loud[i] ?? 0) * w; sum += w; }
  level /= sum || 1;
  const far = level < 0.03 ? level * 3 : Math.min(1, 0.34 + 0.95 * level), free = 1 - shut;
  return {
    open: jaw / (care || 1) * far * free * (1 - 0.6 * bite),
    wide: wide / (lips || 1) * far * free,
    round: round / (lips || 1) * Math.min(1, 0.45 + 0.6 * far) * (1 - 0.5 * shut),
    closed: Math.max(shut, 0.3 * bite),
    teeth: Math.max(teeth / (lips || 1), bite) * free,
  };
}
