import type { Said } from './phrases';
import { BroadcastChain } from './VoiceChains';
import type { Playing, Take, VoiceBank } from './VoiceBank';

/**
 * The commentary box: says a line, or two people's lines one after the other.
 *
 * What to say is decided in `src/commentary/`. This only says it, and stops the moment
 * the radio needs the air: a commentator who talks over the driver is a commentator who
 * has not noticed the race.
 */

/** How far the race is turned down under the commentary. As far as under the radio: it was half
 * as far, and people said there was somebody talking and could not say what. */
const DUCK = 0.72;
/** Between one voice and the other answering. */
const TURN_S = 0.16;

/** What is on the screen while they talk: one sentence, and who is saying it. */
export interface Subtitle { speaker: 'lead' | 'colour'; text: string }

export class Booth {
  private ctx: BaseAudioContext | null = null;
  private destination: AudioNode | null = null;
  private chain: BroadcastChain | null = null;
  private duck: ((depth: number, seconds: number) => void) | null = null;

  private turns: { said: Said; take: Promise<Take | null> }[] = [];
  private playing: Playing | null = null;
  private talking = false;
  private timers: number[] = [];
  private run = 0;
  private first: Promise<void> = Promise.resolve();

  enabled = false;
  /** True while somebody else needs the air. Asked before every turn, with whether it is one the whole race has been waiting for. */
  holdOff: ((big: boolean) => boolean) | null = null;
  onSubtitle: ((s: Subtitle | null) => void) | null = null;

  constructor(private readonly bank: VoiceBank) {}

  attach(ctx: BaseAudioContext, destination: AudioNode, duck: (depth: number, seconds: number) => void): void {
    this.ctx = ctx;
    this.destination = destination;
    this.duck = duck;
  }

  /** Whether a line given to it now would be heard. */
  get ready(): boolean { return this.enabled && this.ctx?.state === 'running'; }
  get speaking(): boolean { return this.talking; }
  free(big = false): boolean { return !this.holdOff?.(big); }

  /** Has these ready, so they start the moment they are wanted. */
  warm(turns: readonly Said[]): void {
    for (const t of turns) void this.bank.prepare(t.parts);
  }

  /**
   * Says these, one after another. Whatever was being said stops. The first of something
   * `big` goes ahead of a radio call that is waiting, though not over one that is on.
   */
  say(turns: readonly Said[], big = false): void {
    this.stop(0.08);
    if (!this.ready || turns.length === 0) return;
    if (!this.chain && this.ctx && this.destination) this.chain = new BroadcastChain(this.ctx, this.destination);
    this.turns = turns.map((said) => ({ said, take: this.bank.prepare(said.parts) }));
    this.talking = true;
    this.first = this.turns[0].take.then(() => undefined);
    this.next(++this.run, big);
  }

  /** When the line it was given is being heard, or is not going to be. */
  async started(): Promise<void> { await this.first; }

  private next(run: number, big = false): void {
    const turn = this.turns.shift();
    if (!turn || !this.free(big)) { this.stop(); return; }
    void turn.take.then((take) => {
      if (run !== this.run) return;
      if (!take || !this.ready || !this.chain) { this.stop(); return; }
      this.duck?.(DUCK, 0.12);
      this.playing = this.bank.play(take, this.chain.voice);
      this.caption(turn.said, take);
      this.after(take.seconds + TURN_S, () => this.next(run));
    });
  }

  /** One sentence at a time, as each begins. */
  private caption(said: Said, take: Take): void {
    const speaker = said.voice === 'colour' ? 'colour' : 'lead';
    let from = 0;
    for (const m of said.text.matchAll(/[^.!?]+[.!?]+\s*|[^.!?]+$/g)) {
      const text = m[0].trim();
      const first = take.words.find((w) => w.index + w.length > m.index);
      if (!text) continue;
      const at = from === 0 ? 0 : first?.at ?? 0;
      this.after(at, () => this.onSubtitle?.({ speaker, text }));
      from += 1;
    }
  }

  /** Stops, and lets the race be heard again. */
  stop(fade = 0.2): void {
    this.run++;
    for (const t of this.timers) window.clearTimeout(t);
    this.timers = [];
    this.turns = [];
    if (this.playing && !this.playing.done) this.playing.stop(fade);
    this.playing = null;
    if (!this.talking) return;
    this.talking = false;
    this.duck?.(0, 0.3);
    this.onSubtitle?.(null);
  }

  private after(seconds: number, fn: () => void): void {
    this.timers.push(window.setTimeout(fn, seconds * 1000));
  }
}
