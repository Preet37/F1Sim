import { RadioChain, SPEECH_LEAD_MS, SQUELCH_CLOSE_MS } from './RadioChain';
import type { Said } from './phrases';
import type { Playing, Take, VoiceBank } from './VoiceBank';
import { clamp, clamp01 } from '../core/MathUtils';

/**
 * Team radio: the queue, the voices, and the clock the radio card types to.
 *
 * `RadioChain` is the sound of the link and `VoiceBank` has the recordings. This decides
 * whose turn it is, whether a line is still worth saying by then, and tells the HUD when
 * each word is heard.
 *
 * THE EVENTS ARE NOT THE SOUND. `open`, `speech`, `word` and `end` come at the pace the
 * line is spoken WHETHER OR NOT anybody hears it: with the voices off, with a file that
 * did not arrive, with a browser that has not been clicked yet. The card is the feature
 * and the voice is on top of it. Then the pace is `estimateSpeechMs`, which was fitted to
 * the recordings.
 *
 * WITH A VOICE, THE RECORDING IS THE CLOCK. Every line knows when each of its words
 * starts, so the card cannot run ahead of the man talking.
 *
 * FOR WHOEVER WRITES THE LINES: they are in `src/audio/script/radio.ts`, and a new one is
 * heard once `tools/voice/record.py` has recorded it. Until then it is shown and not said.
 */

export type RadioSpeaker = 'engineer' | 'driver';

/** How far the engine and the crowd are turned down while somebody is talking. */
const DUCK: Readonly<Record<RadioSpeaker, number>> = { engineer: 0.68, driver: 0.64 };

/**
 * How fast a line goes by when there is no recording to go by: letters a second, and what
 * a full stop adds. Fitted to seven hundred of the recordings; `probe:radio` checks it.
 */
export const SPEECH_CHARS_PER_SEC = 18.6;
export const SPEECH_SENTENCE_PAUSE_MS = 100;

/** Nobody says more than this in one go. */
const MAX_LINE_CHARS = 220;
const DEFAULT_TTL_MS = 8000;
/**
 * How long a line waits for its recording before the key goes down. Reading one takes a few
 * hundredths of a second, except on a computer that is busy starting a race, and there a line
 * used to go by with only its words.
 */
const PATIENCE_MS = 4000;
/** How long a clip that is not decoded yet is waited for, once the key is down. */
const LATE_MS = 700;
/** What a line that cannot wait is queued at. */
export const URGENT = 2;

/** How long a line takes to say, ms. */
export function estimateSpeechMs(text: string, rate = 1): number {
  const stops = (text.match(/[.!?]/g) ?? []).length;
  const base = (text.length / SPEECH_CHARS_PER_SEC) * 1000 + stops * SPEECH_SENTENCE_PAUSE_MS;
  return Math.max(350, base / clamp(rate, 0.25, 4));
}

export interface RadioSpeakOptions {
  /** Default `engineer`. */
  speaker?: RadioSpeaker;
  /** Higher goes first. Strictly higher than what is being said cuts it off. */
  priority?: number;
  /** A line that has not started by then is dropped. Short for a gap, long for a flag. */
  ttlMs?: number;
  /** A new line with the same tag takes the old one's place in the queue. */
  tag?: string;
  /** False for a line that is shown at the pace of speech and not said. Default true. */
  voiced?: boolean;
  /** The recordings of it. Without them the line is only shown. */
  said?: Said;
  /** Said in answer to the line before it. */
  answers?: boolean;
  /** Asked once more as the first word is about to be said. When it is no longer so, nobody says it, or answers it. */
  still?: () => boolean;
  /** How long the line takes, when somebody else has the recording of it. Left out, it is estimated. */
  lengthMs?: number;
}

export interface RadioTransmission {
  readonly id: number;
  readonly text: string;
  readonly speaker: RadioSpeaker;
  /** ms between the click of the key and the first word. */
  readonly leadMs: number;
  readonly estimatedMs: number;
  readonly voiced: boolean;
}

export type RadioEndReason = 'complete' | 'cancelled' | 'error' | 'stale' | 'hidden' | 'untrue';

/**
 * What the HUD listens to.
 *
 *   open    the key is down. Show the card; nothing has been said yet.
 *   speech  the first word is heard now. Start typing.
 *   word    show the line up to `charIndex + charLength`. `estimated` when nobody is
 *           actually saying it.
 *   end     it is over. Show the WHOLE line, whatever the words did: a line that was cut
 *           off never sent the rest of them.
 */
type RadioEventBody =
  | { type: 'open'; transmission: RadioTransmission }
  | { type: 'speech'; transmission: RadioTransmission }
  | { type: 'word'; transmission: RadioTransmission; charIndex: number; charLength: number; estimated: boolean }
  | { type: 'end'; transmission: RadioTransmission; reason: RadioEndReason };

/** `atMs` is when it was sent. Nothing in the game reads it; `probe:radio` does. */
export type RadioEvent = RadioEventBody & { atMs: number };
export type RadioListener = (ev: RadioEvent) => void;

/** One turn of a conversation. */
export interface RadioTurnSpec {
  speaker: RadioSpeaker;
  text: string;
  voiced?: boolean;
  said?: Said;
}

interface QueueItem {
  transmission: RadioTransmission;
  priority: number;
  expiresAt: number;
  tag?: string;
  /** The next turn of a conversation that has begun. Nobody else gets a word in between. */
  answers: boolean;
  /** Being decoded while it waits. Null when there is nothing to hear. */
  take: Promise<Take | null> | null;
  /** Whether the recording is here, or is known not to be coming. */
  ready: boolean;
  askedAt: number;
  still?: () => boolean;
}

/** Turns the rest of the mix down, supplied by whoever owns it. */
export type DuckFn = (depth: number, seconds: number) => void;

export class TeamRadio {
  private ctx: BaseAudioContext | null = null;
  private destination: AudioNode | null = null;
  private chain: RadioChain | null = null;
  private bank: VoiceBank | null = null;
  private duckFn: DuckFn | null = null;

  private enabled = false;
  private linkQuality = 1;

  private readonly queue: QueueItem[] = [];
  private readonly listeners = new Set<RadioListener>();

  private active: RadioTransmission | null = null;
  private activePriority = -Infinity;
  private playing: Playing | null = null;
  private nextId = 1;
  private timers: number[] = [];
  private speechStarted = false;
  private lastCharEnd = 0;
  private chainOpen = false;
  /** Nobody keys down before the last key-up has rung out. */
  private pumpNotBefore = 0;

  private onVisibility = (): void => {
    if (typeof document !== 'undefined' && document.hidden) this.cancelAll('hidden');
  };

  attach(ctx: BaseAudioContext, destination: AudioNode, duck: DuckFn, bank: VoiceBank | null = null): void {
    if (this.destination) return;
    this.ctx = ctx;
    this.destination = destination;
    this.duckFn = duck;
    this.bank = bank;
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', this.onVisibility);
  }

  /** Built when somebody first talks: twelve nodes nobody needs in a silent game. */
  private ensureChain(): RadioChain | null {
    if (!this.chain && this.ctx && this.destination) {
      this.chain = new RadioChain(this.ctx, this.destination);
      this.chain.setLinkQuality(this.linkQuality);
    }
    return this.chain;
  }

  /** The voices, not the radio. Turned off in the middle of a line, the words carry on. */
  setEnabled(on: boolean): void {
    if (this.enabled === on) return;
    this.enabled = on;
    if (!on) this.silenceActive();
  }

  get isEnabled(): boolean { return this.enabled; }

  /** Somebody is talking, about to, or has only just let go of the key. */
  get busy(): boolean { return this.queue.length > 0 || this.onAir; }

  /** Somebody can be heard, or the key-up is still ringing out. */
  get onAir(): boolean { return this.active !== null || now() < this.pumpNotBefore || this.queue[0]?.answers === true; }

  /** 0 to 1. Under about a half it starts to break up. */
  setLinkQuality(q: number): void {
    this.linkQuality = clamp01(q);
    this.chain?.setLinkQuality(this.linkQuality);
  }

  addListener(fn: RadioListener): () => void {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }

  /**
   * Queues one line. Its id, or null when there is nothing to say or nobody to see it.
   * It does not matter here whether the voices are on.
   */
  speak(text: string, opts: RadioSpeakOptions = {}): number | null {
    if (typeof document !== 'undefined' && document.hidden) return null;
    const clean = text.trim().slice(0, MAX_LINE_CHARS);
    if (!clean) return null;

    const priority = opts.priority ?? 0;
    const said = opts.said;
    const voiced = opts.voiced !== false;
    // A line nobody has recorded is only words. It does not open an empty channel either.
    const parts = said && voiced && this.enabled && said.parts.every((p) => this.bank?.has(p.clip)) ? said.parts : null;
    const transmission: RadioTransmission = {
      id: this.nextId++,
      text: clean,
      speaker: opts.speaker ?? 'engineer',
      leadMs: SPEECH_LEAD_MS,
      estimatedMs: opts.lengthMs ?? ((parts && this.bank ? this.bank.secondsOf(parts) * 1000 : 0) || estimateSpeechMs(clean)),
      voiced,
    };
    const item: QueueItem = {
      transmission, priority, tag: opts.tag,
      expiresAt: now() + (opts.ttlMs ?? DEFAULT_TTL_MS),
      answers: opts.answers === true,
      take: parts && this.bank ? this.bank.prepare(parts) : null,
      // With the sound off there is nothing to wait for.
      ready: !parts || this.ctx?.state !== 'running',
      askedAt: now(),
      still: opts.still,
    };
    if (item.take && !item.ready) {
      void item.take.catch(() => null).then(() => { item.ready = true; this.pump(); });
      window.setTimeout(() => this.pump(), PATIENCE_MS);
    }

    if (opts.tag) {
      const at = this.queue.findIndex((q) => q.tag === opts.tag);
      if (at >= 0) this.queue.splice(at, 1);
    }
    // By priority, and in the order they came within one.
    let at = this.queue.length;
    for (let i = 0; i < this.queue.length; i++) {
      if (this.queue[i].priority < priority) { at = i; break; }
    }
    this.queue.splice(at, 0, item);

    // Only something more urgent cuts in. `finish` holds the next one back until the
    // key-up has rung out, or its own key-down would wipe that sound away.
    if (this.active && priority > this.activePriority) this.stopActive('cancelled');
    this.pump();
    return transmission.id;
  }

  /**
   * A whole conversation, one line after another. They share a priority, so nothing equal
   * can land between two people talking, and each is allowed to wait for those before it.
   */
  speakExchange(turns: readonly RadioTurnSpec[], opts: RadioSpeakOptions = {}): number[] {
    const ids: number[] = [];
    let budget = opts.ttlMs ?? DEFAULT_TTL_MS;
    for (const [i, turn] of turns.entries()) {
      const id = this.speak(turn.text, {
        ...opts,
        speaker: turn.speaker,
        voiced: turn.voiced ?? opts.voiced,
        said: turn.said,
        answers: i > 0,
        still: i === 0 ? opts.still : undefined,
        ttlMs: budget,
        tag: opts.tag ? `${opts.tag}#${i}` : undefined,
      });
      if (id !== null) ids.push(id);
      budget += estimateSpeechMs(turn.text) * 1.3 + SPEECH_LEAD_MS + SQUELCH_CLOSE_MS + LATE_MS;
    }
    return ids;
  }

  /** Stops everything now, and forgets what was waiting. */
  cancelAll(reason: RadioEndReason = 'cancelled'): void {
    const waiting = this.queue.splice(0);
    for (const item of waiting) this.emit({ type: 'end', transmission: item.transmission, reason });
    if (this.active) this.stopActive(reason);
  }

  /**
   * Starts the next line that is still worth saying. The others are dropped: a gap from
   * four corners ago is worse than silence.
   */
  private pump(): void {
    if (this.active) return;
    if (now() < this.pumpNotBefore) return;
    if (typeof document !== 'undefined' && document.hidden) { this.cancelAll('hidden'); return; }

    const t = now();
    while (this.queue.length) {
      const item = this.queue[0];
      if (item.expiresAt <= t) {
        this.queue.shift();
        this.emit({ type: 'end', transmission: item.transmission, reason: 'stale' });
        continue;
      }
      if (!item.ready && t < item.askedAt + PATIENCE_MS) return;
      this.queue.shift();
      if (item.still?.() === false) { this.emit({ type: 'end', transmission: item.transmission, reason: 'untrue' }); this.dropAnswers(); continue; }
      this.begin(item);
      return;
    }
  }

  /** What would have been said back to a line that nobody says. */
  private dropAnswers(): void {
    while (this.queue[0]?.answers) this.emit({ type: 'end', transmission: this.queue.shift()!.transmission, reason: 'untrue' });
  }

  private begin(item: QueueItem): void {
    const t = item.transmission;
    this.active = t;
    this.activePriority = item.priority;
    this.speechStarted = false;
    this.lastCharEnd = 0;
    this.chainOpen = false;
    this.playing = null;

    const running = this.ctx !== null && this.ctx.state === 'running';
    const take = running && this.enabled ? item.take : null;
    const chain = take ? this.ensureChain() : null;
    if (chain && this.ctx) {
      chain.open(this.ctx.currentTime);
      this.chainOpen = true;
      this.duckFn?.(DUCK[t.speaker], 0.06);
      this.breakUp(chain, t);
    }

    this.emit({ type: 'open', transmission: t });

    this.after(SPEECH_LEAD_MS, () => {
      if (item.still?.() === false) { this.dropAnswers(); this.finish('untrue'); return; }
      if (!chain || !take) { this.runSilent(t, 0); return; }
      let late = false;
      this.after(LATE_MS, () => { late = true; this.runSilent(t, 0); });
      void take.then((ready) => {
        if (late || this.active !== t) return;
        this.clearTimers();
        if (item.still?.() === false) { this.dropAnswers(); this.finish('untrue'); return; }
        if (ready && this.chainOpen) this.say(t, ready, chain);
        else this.runSilent(t, 0);
      });
    });
  }

  private say(t: RadioTransmission, take: Take, chain: RadioChain): void {
    const lead = 0.02;
    this.playing = this.bank!.play(take, chain.voice, this.ctx!.currentTime + lead);
    this.markSpeechStarted(t);
    for (const w of take.words) {
      this.after((w.at + lead) * 1000, () => this.reveal(t, w.index, w.length, false));
    }
    this.after((take.seconds + lead) * 1000 + 40, () => { if (this.active === t) this.finish('complete'); });
  }

  /** A poor link drops out here and there. */
  private breakUp(chain: RadioChain, t: RadioTransmission): void {
    const q = chain.quality;
    if (q >= 0.55) return;
    const severity = clamp01((0.55 - q) / 0.55);
    const count = Math.min(3, 1 + Math.floor(severity * 3));
    for (let i = 0; i < count; i++) {
      const frac = (i + 0.7) / (count + 0.4);
      chain.dropout(this.ctx!.currentTime + (SPEECH_LEAD_MS + t.estimatedMs * frac) / 1000, severity);
    }
  }

  /** A line nobody hears: it still takes as long as saying it. */
  private runSilent(t: RadioTransmission, doneMs: number): void {
    if (this.active !== t) return;
    this.markSpeechStarted(t);
    const left = Math.max(t.estimatedMs * 0.1, t.estimatedMs - doneMs);
    const words = [...t.text.matchAll(/\S+/g)].filter((w) => w.index + w[0].length > this.lastCharEnd);
    const letters = words.reduce((s, w) => s + w[0].length, 0) || 1;
    let said = 0;
    for (const w of words) {
      this.after((said / letters) * left, () => this.reveal(t, w.index, w[0].length, true));
      said += w[0].length;
    }
    this.after(left + 120, () => { if (this.active === t) this.finish('complete'); });
  }

  /** The voices were switched off in the middle of a line. The words go on at the same pace. */
  private silenceActive(): void {
    const t = this.active;
    this.playing?.stop();
    this.playing = null;
    this.closeChain();
    if (!t) return;
    this.clearTimers();
    this.runSilent(t, t.estimatedMs * clamp01(t.text.length ? this.lastCharEnd / t.text.length : 1));
  }

  private closeChain(): void {
    if (!this.chainOpen) return;
    this.chainOpen = false;
    if (this.chain && this.ctx) this.chain.close(this.ctx.currentTime);
    // The engine comes back under the click, not after it.
    this.duckFn?.(0, 0.18);
  }

  private markSpeechStarted(t: RadioTransmission): void {
    if (this.speechStarted) return;
    this.speechStarted = true;
    this.emit({ type: 'speech', transmission: t });
  }

  private reveal(t: RadioTransmission, charIndex: number, charLength: number, estimated: boolean): void {
    // Never backwards.
    if (this.active !== t || charIndex + charLength <= this.lastCharEnd) return;
    this.lastCharEnd = charIndex + charLength;
    this.emit({ type: 'word', transmission: t, charIndex, charLength, estimated });
  }

  private finish(reason: RadioEndReason): void {
    const transmission = this.active;
    if (!transmission) return;
    this.clearTimers();
    this.active = null;
    this.playing = null;
    this.activePriority = -Infinity;
    this.closeChain();
    // Both halves matter: the timer starts the next one, and this stops anything else
    // from starting it sooner.
    const quiet = SQUELCH_CLOSE_MS + 90;
    this.pumpNotBefore = now() + quiet;
    window.setTimeout(() => this.pump(), quiet + 5);
    this.emit({ type: 'end', transmission, reason });
  }

  private stopActive(reason: RadioEndReason): void {
    if (!this.active) return;
    this.playing?.stop();
    this.finish(reason);
  }

  /** A timer that dies with the line it belongs to. */
  private after(ms: number, fn: () => void): void {
    this.timers.push(window.setTimeout(fn, Math.max(0, ms)));
  }

  private clearTimers(): void {
    for (const id of this.timers) window.clearTimeout(id);
    this.timers.length = 0;
  }

  private emit(body: RadioEventBody): void {
    const ev = { ...body, atMs: now() } as RadioEvent;
    for (const fn of this.listeners) {
      // A fault in the HUD must not stop the sound, or the other way round.
      try { fn(ev); } catch { /* not ours */ }
    }
  }

  dispose(): void {
    this.cancelAll('cancelled');
    this.clearTimers();
    this.listeners.clear();
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this.onVisibility);
    this.chain?.dispose();
    this.chain = null;
    this.ctx = null;
  }
}

function now(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}
