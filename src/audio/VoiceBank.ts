import type { Part } from './phrases';
import { PACKS } from './packs';

/**
 * The recordings: fetching them, decoding them, and putting pieces end to end.
 *
 * A PACK IS ONE FILE. It starts with a table of what is in it, so a table can never belong
 * to a different version of the sound, and it is fetched once, when somebody is about to
 * need it. It stays in memory as it was sent, which is small. Only the few clips that are
 * about to be heard are ever decoded, and the last minute and a half of them are kept.
 *
 *   'F1VX' · length of the table (uint32) · the table as JSON · sound, sound, sound...
 *   table.clips[id] = [offset, bytes, ms, pre, words?, mouth?]
 *
 * WHERE A CLIP REALLY STARTS. Every browser puts its own few hundredths of a second of
 * silence in front of a sound, and none of them says how much. So the recorder writes down
 * where the first loud sample is, `pre` milliseconds in, and this finds that sample in
 * what the browser made and counts back. That is what makes "Gap to" and "Verstappen"
 * and "one point four" one sentence on every machine.
 *
 * WITH NO FILES THE GAME STILL WORKS. `load` answers false, `has` answers false, and
 * everybody who speaks through this falls back to words on a screen.
 */
type Row = [offset: number, bytes: number, ms: number, pre: number, words?: number[] | 0, mouth?: string];

interface Pack { data: ArrayBuffer; base: number; clips: Record<string, Row> }
interface Decoded { buffer: AudioBuffer; start: number; seconds: number; loudness: Float32Array; hiss: Float32Array }

/** Some pieces, decoded and laid out in time. */
export interface Take {
  seconds: number;
  /** Which characters of the line start being said when. */
  words: { at: number; index: number; length: number }[];
  pieces: { clip: string; sound: Decoded; at: number }[];
}

/** Something being heard now. */
export interface Playing {
  /** Stops it, over this many seconds. */
  stop(fade?: number): void;
  /** Seconds in. */
  at(): number;
  readonly done: boolean;
}

/** Loudness is kept this many times a second, for a face. */
export const LEVELS_PER_S = 60;
const KEEP_S = 90;
const MAGIC = 0x58563146; // 'F1VX', read little end first

export class VoiceBank {
  private ctx: BaseAudioContext | null = null;
  private readonly packs = new Map<string, Promise<Pack | null>>();
  private readonly table = new Map<string, { pack: Pack; row: Row }>();
  private readonly decoded = new Map<string, Promise<Decoded | null>>();
  private held = 0;
  private live: { take: Take; from: number; ends: number }[] = [];

  constructor(private readonly base = basePath() + 'assets/voice/') {}

  attach(ctx: BaseAudioContext): void { this.ctx = ctx; }

  /** Fetches a pack, once. False when there is not one, or it did not arrive. */
  async load(name: string): Promise<boolean> {
    let p = this.packs.get(name);
    if (!p) {
      p = this.fetchPack(name).catch(() => null);
      this.packs.set(name, p);
      // Try again next time somebody asks: a train goes through a tunnel.
      void p.then((got) => { if (!got && PACKS[name]) this.packs.delete(name); });
    }
    return (await p) !== null;
  }

  /**
   * The same lines by somebody else. The two driver voices have the same names for the
   * same sentences, so the one chosen last is the one that is heard.
   */
  async choose(name: string): Promise<boolean> {
    if (!await this.load(name)) return false;
    const pack = await this.packs.get(name);
    if (!pack) return false;
    for (const [clip, row] of Object.entries(pack.clips)) {
      if (this.table.get(clip)?.pack === pack) continue;
      this.table.set(clip, { pack, row });
      if (this.decoded.delete(clip)) this.held -= row[2] / 1000;
    }
    return true;
  }

  async loadAll(names: readonly string[]): Promise<void> {
    await Promise.all(names.map((n) => this.load(n)));
  }

  private async fetchPack(name: string): Promise<Pack | null> {
    const version = PACKS[name];
    if (!version || typeof fetch === 'undefined') return null;
    const r = await fetch(`${this.base}${name}.bin?v=${version}`);
    return r.ok ? this.addPack(await r.arrayBuffer()) : null;
  }

  /** Reads a pack that is already here. A web page sent in its place is not one. */
  addPack(data: ArrayBuffer): Pack | null {
    if (data.byteLength < 8) return null;
    const v = new DataView(data);
    if (v.getUint32(0, true) !== MAGIC) return null;
    const n = v.getUint32(4, true);
    const head = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 8, n))) as { clips: Record<string, Row> };
    const pack: Pack = { data, base: 8 + n, clips: head.clips };
    for (const [clip, row] of Object.entries(head.clips)) this.table.set(clip, { pack, row });
    return pack;
  }

  /** Whether there is a recording, in the packs that have arrived. */
  readonly has = (clip: string): boolean => this.table.has(clip);

  /** How long some pieces last, without decoding anything. */
  secondsOf(parts: readonly Part[]): number {
    return parts.reduce((s, p) => s + p.pause + (this.table.get(p.clip)?.row[2] ?? 0) / 1000, 0);
  }

  /** The mouth shapes of a clip, as the recorder wrote them. */
  mouthOf(clip: string): string { return this.table.get(clip)?.row[5] ?? ''; }

  /** Decodes what is needed. Call it before the line is due, and it starts on time. */
  async prepare(parts: readonly Part[]): Promise<Take | null> {
    if (!this.ctx || parts.length === 0) return null;
    const sounds = await Promise.all(parts.map((p) => this.decode(p.clip)));
    const take: Take = { seconds: 0, words: [], pieces: [] };
    let index = 0;
    for (const [i, p] of parts.entries()) {
      const sound = sounds[i];
      if (!sound) return null;
      const at = take.seconds + p.pause;
      take.pieces.push({ clip: p.clip, sound, at });
      wordTimes(p.text, this.table.get(p.clip)?.row, at, index, take.words);
      index += p.text.length;
      take.seconds = at + sound.seconds;
    }
    return take;
  }

  /** Starts a take at a time on the audio clock. */
  play(take: Take, into: AudioNode, at?: number, gain = 1): Playing {
    const ctx = this.ctx!;
    const from = Math.max(at ?? 0, ctx.currentTime + 0.01);
    const out = ctx.createGain();
    out.gain.value = gain;
    out.connect(into);
    const sources = take.pieces.map(({ sound, at: t }) => {
      const src = ctx.createBufferSource();
      src.buffer = sound.buffer;
      src.connect(out);
      src.start(from + t, sound.start, sound.seconds);
      return src;
    });
    const entry = { take, from, ends: from + take.seconds };
    this.live = this.live.filter((l) => l.ends > ctx.currentTime);
    this.live.push(entry);
    const last = sources[sources.length - 1];
    if (last) last.onended = () => { for (const s of sources) s.disconnect(); out.disconnect(); };
    return {
      stop: (fade = 0.03) => {
        const now = ctx.currentTime;
        if (now >= entry.ends) return;
        out.gain.cancelScheduledValues(now);
        out.gain.setValueAtTime(gain, now);
        out.gain.linearRampToValueAtTime(0, now + fade);
        entry.ends = now + fade;
        for (const s of sources) { try { s.stop(now + fade); } catch { /* it had not begun */ } }
      },
      // What has reached the ear, not what has left the page: wireless headphones are a fifth of a
      // second behind, and lips that far ahead of the words look like a bad dub.
      at: () => Math.max(0, ctx.currentTime - ((ctx as AudioContext).outputLatency || 0) - from),
      get done() { return ctx.currentTime >= entry.ends; },
    };
  }

  /** How loud whoever is talking is now, 0 to 1. */
  getLevel(): number {
    const now = this.ctx?.currentTime ?? 0;
    let top = 0;
    for (const { take, from, ends } of this.live) {
      if (now < from || now >= ends) continue;
      for (const { sound, at } of take.pieces) {
        const t = now - from - at;
        if (t >= 0 && t < sound.seconds) top = Math.max(top, sound.loudness[Math.floor(t * LEVELS_PER_S)] ?? 0);
      }
    }
    return top;
  }

  /** Loudness through a clip, 0 to 1, `LEVELS_PER_S` a second. */
  async envelope(clip: string): Promise<Float32Array | null> {
    return (await this.decode(clip))?.loudness ?? null;
  }

  private decode(clip: string): Promise<Decoded | null> {
    const kept = this.decoded.get(clip);
    if (kept) {
      // Used again, so it is now the last one to be thrown away.
      this.decoded.delete(clip);
      this.decoded.set(clip, kept);
      return kept;
    }
    const found = this.table.get(clip);
    const ctx = this.ctx;
    if (!found || !ctx) return Promise.resolve(null);
    const { pack, row } = found;
    const [offset, bytes, ms, pre] = row;
    // A copy, because decoding takes the memory away from whoever had it.
    const file = pack.data.slice(pack.base + offset, pack.base + offset + bytes);
    const made = decodeAudio(ctx, file).then((buffer): Decoded => {
      const d = trim(buffer, ms / 1000, pre / 1000);
      this.held += d.seconds;
      this.forget();
      return d;
    }).catch(() => null);
    this.decoded.set(clip, made);
    return made;
  }

  private forget(): void {
    for (const [clip, d] of this.decoded) {
      if (this.held <= KEEP_S) return;
      this.decoded.delete(clip);
      const seconds = (this.table.get(clip)?.row[2] ?? 0) / 1000;
      this.held -= seconds;
      void d;
    }
  }
}

/** The promise form came late to Safari; the older one is everywhere. */
function decodeAudio(ctx: BaseAudioContext, data: ArrayBuffer): Promise<AudioBuffer> {
  return new Promise((yes, no) => { void ctx.decodeAudioData(data, yes, no)?.catch?.(no); });
}

/** Finds the recording inside what the browser decoded, and how loud it is as it goes. */
function trim(buffer: AudioBuffer, seconds: number, pre: number): Decoded {
  const x = buffer.getChannelData(0);
  const rate = buffer.sampleRate;
  let peak = 0;
  for (let i = 0; i < x.length; i++) { const v = x[i] < 0 ? -x[i] : x[i]; if (v > peak) peak = v; }
  let first = 0;
  while (first < x.length && Math.abs(x[first]) < peak * 0.05) first++;
  const start = Math.max(0, first / rate - pre);
  const long = Math.min(seconds, buffer.duration - start);
  const step = rate / LEVELS_PER_S;
  const loudness = new Float32Array(Math.ceil(long * LEVELS_PER_S)), hiss = new Float32Array(loudness.length);
  for (let i = 0; i < loudness.length; i++) {
    let sum = 0, turns = 0;
    const from = Math.floor(start * rate + i * step);
    const to = Math.min(x.length, Math.floor(from + step));
    for (let j = from; j < to; j++) { sum += x[j] * x[j]; if (j > from && x[j] < 0 !== x[j - 1] < 0) turns++; }
    loudness[i] = Math.min(1, Math.sqrt(sum / Math.max(1, to - from)) * 4);
    // An S crosses the middle thousands of times a second, a vowel some hundreds.
    if (loudness[i] > 0.02) hiss[i] = Math.min(1, Math.max(0, (turns * LEVELS_PER_S / 2 - 1800) / 1500));
  }
  return { buffer, start, seconds: long, loudness, hiss };
}

/** When each word of a piece starts. `1.4` is one word here and three in the recording. */
function wordTimes(
  text: string, row: Row | undefined, at: number, index: number, out: Take['words'],
): void {
  const starts = [0, ...(row?.[4] || [])].map((c) => c / 100);
  const words = [...text.matchAll(/\S*[\p{L}\p{N}]\S*/gu)];
  for (const [i, w] of words.entries()) {
    const k = words.length === starts.length ? i : Math.floor((i * starts.length) / words.length);
    out.push({ at: at + starts[k], index: index + w.index, length: w[0].length });
  }
}

function basePath(): string {
  const env = (import.meta as { env?: { BASE_URL?: string } }).env;
  return env?.BASE_URL ?? './';
}
