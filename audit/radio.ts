import {
  RadioChain, BAND_LOW_HZ, BAND_HIGH_HZ, BAND_ORDER, CASCADE_EDGE_FACTOR,
  SQUELCH_OPEN_MS, SQUELCH_CLOSE_MS, SPEECH_LEAD_MS, BED_LEVEL,
} from '../src/audio/RadioChain';
import { CAST } from '../src/audio/cast';
import type { Phrase, Said } from '../src/audio/phrases';
import { fillIn } from '../src/audio/phrases';
import { RADIO } from '../src/audio/script/radio';
import { estimateSpeechMs, TeamRadio } from '../src/audio/TeamRadio';
import { VoiceBank } from '../src/audio/VoiceBank';

/**
 * Renders the REAL radio chain into an OfflineAudioContext so it can be
 * measured instead of admired.
 *
 * The point of doing this in a browser rather than reimplementing the filters
 * in Node is that a reimplementation is a second thing that can be wrong, and
 * a test that agrees with your own model of a biquad tells you nothing about
 * the biquad the browser will actually run. Everything here instantiates
 * `RadioChain` exactly as `TeamRadio` does, at the same sample rate, through
 * the same WebAudio implementation that ships the game.
 *
 * The Node side (`scripts/probeRadio.ts`) owns all the asserting. This file
 * only produces numbers.
 */

const SR = 48000;

export interface ResponsePoint { hz: number; db: number; }

/**
 * Magnitude response of the chain, dB, normalised to its own in-band plateau.
 *
 * One short offline render per frequency. The drive level is deliberately tiny
 * — 0.02, which is -34 dBFS, so it stays far under `LIMIT_THRESHOLD_DB` (-8 dB)
 * and the limiter never engages on it — so that what is being measured is the
 * FILTER and not the compressor's gain reduction. Measuring a band-pass through
 * an engaged limiter would flatten exactly the skirts we care about.
 */
export async function measureResponse(freqs: number[]): Promise<ResponsePoint[]> {
  const out: ResponsePoint[] = [];
  for (const hz of freqs) {
    const dur = 0.25;
    const ctx = new OfflineAudioContext(1, Math.floor(SR * dur), SR);
    const chain = new RadioChain(ctx, ctx.destination, { level: 1 });
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = hz;
    const g = ctx.createGain();
    g.gain.value = 0.02;
    osc.connect(g).connect(chain.input);
    osc.start(0);
    osc.stop(dur);
    const buf = await ctx.startRendering();
    const d = buf.getChannelData(0);
    // Second half only: the cascade needs time to settle, and at 300 Hz a
    // six-section filter's transient is a good fraction of a tenth of a second.
    let sum = 0;
    const from = Math.floor(d.length / 2);
    for (let i = from; i < d.length; i++) sum += d[i] * d[i];
    const rms = Math.sqrt(sum / (d.length - from));
    out.push({ hz, db: 20 * Math.log10(Math.max(rms, 1e-12)) });
  }
  const peak = Math.max(...out.map((p) => p.db));
  return out.map((p) => ({ hz: p.hz, db: p.db - peak }));
}

export interface TransmissionMeasurement {
  /** Peak absolute sample per millisecond. */
  envelope: number[];
  peak: number;
  rms: number;
  crest: number;
  /** Sample rate of the envelope, always 1000 Hz. */
  envelopeHz: number;
  openAtMs: number;
  closeAtMs: number;
  totalMs: number;
}

/**
 * A whole transmission with nothing said in it.
 *
 * What gets rendered is the squelch at both ends and the bed in between. `speechSec`
 * stands in for how long somebody would have been talking. `measureOnAir` has the
 * voice in it.
 */
export async function measureTransmission(
  speechSec: number, quality = 1, dropoutAtSec: number | null = null,
): Promise<TransmissionMeasurement> {
  const openAt = 0.05;
  const closeAt = openAt + SPEECH_LEAD_MS / 1000 + speechSec;
  const total = closeAt + SQUELCH_CLOSE_MS / 1000 + 0.15;

  const ctx = new OfflineAudioContext(1, Math.ceil(SR * total), SR);
  const chain = new RadioChain(ctx, ctx.destination, { level: 1 });
  chain.setLinkQuality(quality);
  chain.open(openAt);
  if (dropoutAtSec !== null) chain.dropout(openAt + dropoutAtSec, 1 - quality);
  chain.close(closeAt);

  const buf = await ctx.startRendering();
  const d = buf.getChannelData(0);

  const blocks = Math.floor(total * 1000);
  const per = Math.floor(SR / 1000);
  const envelope = new Array<number>(blocks).fill(0);
  let peak = 0;
  let sum = 0;
  for (let b = 0; b < blocks; b++) {
    let m = 0;
    for (let i = b * per; i < (b + 1) * per && i < d.length; i++) {
      const a = Math.abs(d[i]);
      if (a > m) m = a;
      sum += d[i] * d[i];
    }
    envelope[b] = m;
    if (m > peak) peak = m;
  }
  const rms = Math.sqrt(sum / d.length);
  return {
    envelope, peak, rms,
    crest: rms > 0 ? peak / rms : 0,
    envelopeHz: 1000,
    openAtMs: openAt * 1000,
    closeAtMs: closeAt * 1000,
    totalMs: total * 1000,
  };
}

// --- The recordings -------------------------------------------------------------

/** The game's own bank, with the engineer and the driver in it. */
async function voices(ctx: BaseAudioContext): Promise<{ bank: VoiceBank; engineer: boolean; driver: boolean }> {
  const bank = new VoiceBank();
  bank.attach(ctx);
  return { bank, engineer: await bank.load('radio'), driver: await bank.choose('driver-m') };
}

/** Lines that are one recording from end to end. */
function wholeLines(voice: Phrase['voice']): Said[] {
  const out = new Map<string, Said>();
  for (const ways of RADIO.values()) {
    for (const way of ways) {
      for (const p of way.turns) {
        const said = p.voice === voice && p.pieces.length === 1 ? fillIn(p, {}, () => true) : null;
        if (said) out.set(said.parts[0].clip, said);
      }
    }
  }
  return [...out.values()];
}

/** The line that is the closest to so many letters. */
const lineOf = (lines: readonly Said[], letters: number): Said =>
  [...lines].sort((a, b) => Math.abs(a.text.length - letters) - Math.abs(b.text.length - letters))[0];

export interface VoiceSample { text: string; ms: number; estimateMs: number; pitchHz: number; peak: number }

export interface VoiceReport {
  engineer: boolean;
  driver: boolean;
  /** Every voice in the cast that the game calls the engineer. */
  voices: string[];
  samples: VoiceSample[];
  missing: number;
}

/** Every whole line of the engineer's, decoded the way the game decodes it, and measured. */
export async function measureVoices(): Promise<VoiceReport> {
  const ctx = new OfflineAudioContext(1, SR, SR);
  const { bank, engineer, driver } = await voices(ctx);
  const out: VoiceReport = {
    engineer, driver, voices: Object.keys(CAST).filter((v) => /engineer/.test(v)), samples: [], missing: 0,
  };
  if (!engineer) return out;
  for (const said of wholeLines('engineer')) {
    const take = await bank.prepare(said.parts);
    if (!take) { out.missing++; continue; }
    const { buffer, start, seconds } = take.pieces[0].sound;
    const x = buffer.getChannelData(0).subarray(Math.floor(start * buffer.sampleRate), Math.floor((start + seconds) * buffer.sampleRate));
    out.samples.push({
      text: said.text, ms: seconds * 1000, estimateMs: estimateSpeechMs(said.text),
      pitchHz: pitchOf(x, buffer.sampleRate), peak: x.reduce((m, v) => Math.max(m, Math.abs(v)), 0),
    });
  }
  return out;
}

/** The middle of the pitches in a recording, by how well the sound lines up with itself a little later. */
function pitchOf(x: Float32Array, rate: number): number {
  const step = Math.max(1, Math.round(rate / 8000));
  const hz = rate / step;
  const y = new Float32Array(Math.floor(x.length / step));
  for (let i = 0; i < y.length; i++) { let s = 0; for (let k = 0; k < step; k++) s += x[i * step + k]; y[i] = s / step; }
  const size = Math.floor(hz * 0.045);
  const found: number[] = [];
  for (let at = 0; at + size * 2 < y.length; at += Math.floor(size * 0.6)) {
    let power = 0;
    for (let i = 0; i < size; i++) power += y[at + i] ** 2;
    if (power / size < 0.0006) continue;
    let best = 0, lag = 0;
    for (let l = Math.floor(hz / 320); l <= Math.floor(hz / 62); l++) {
      let a = 0, b = 0;
      for (let i = 0; i < size; i++) { a += y[at + i] * y[at + i + l]; b += y[at + i + l] ** 2; }
      const r = a / Math.sqrt(power * b + 1e-9);
      // The first good one: twice as long fits as well, and is an octave too low.
      if (r > best * 1.06) { best = r; lag = l; }
    }
    if (best > 0.72) found.push(hz / lag);
  }
  found.sort((a, b) => a - b);
  return found[Math.floor(found.length / 2)] ?? 0;
}

export interface OnAir { voiceDb: number; bedDb: number; lowDb: number; highDb: number; peak: number }

/** One of his sentences through the real chain: how loud, and how much is left outside the band. */
export async function measureOnAir(): Promise<OnAir | null> {
  const seconds = 6;
  const ctx = new OfflineAudioContext(1, SR * seconds, SR);
  const { bank, engineer } = await voices(ctx);
  if (!engineer) return null;
  const take = await bank.prepare(lineOf(wholeLines('engineer'), 60).parts);
  if (!take) return null;
  const chain = new RadioChain(ctx, ctx.destination);
  chain.open(0.1);
  bank.play(take, chain.voice, 0.1 + SPEECH_LEAD_MS / 1000);
  const end = 0.1 + SPEECH_LEAD_MS / 1000 + take.seconds;
  // Long enough after the last word for the noise under him to be heard alone.
  chain.close(end + 0.5);
  const heard = await ctx.startRendering();
  const x = heard.getChannelData(0);
  const db = (from: number, to: number, y: Float32Array = x): number => {
    let s = 0;
    const a = Math.floor(from * SR), b = Math.floor(to * SR);
    for (let i = a; i < b; i++) s += y[i] ** 2;
    return 10 * Math.log10(s / (b - a) + 1e-14);
  };
  const only = async (type: BiquadFilterType, hz: number): Promise<number> => {
    const c = new OfflineAudioContext(1, x.length, SR);
    const src = c.createBufferSource();
    src.buffer = heard;
    let node: AudioNode = src;
    for (let i = 0; i < 4; i++) { const f = c.createBiquadFilter(); f.type = type; f.frequency.value = hz; node = node.connect(f); }
    node.connect(c.destination);
    src.start(0);
    return db(0.1 + SPEECH_LEAD_MS / 1000, end, (await c.startRendering()).getChannelData(0));
  };
  const voiceDb = db(0.1 + SPEECH_LEAD_MS / 1000, end);
  return {
    voiceDb, bedDb: db(end + 0.15, end + 0.42),
    lowDb: await only('lowpass', 130) - voiceDb, highDb: await only('highpass', 6500) - voiceDb,
    peak: x.reduce((m, v) => Math.max(m, Math.abs(v)), 0),
  };
}

export interface RadioEventRecord {
  type: string;
  id: number;
  speaker?: string;
  reason?: string;
  ci?: number;
  est?: boolean;
  /**
   * `performance.now()` when the event was emitted, relative to the start of
   * the exercise.
   *
   * THE POINT OF THIS FIELD. Without it the only thing assertable about the
   * event stream is the ORDER, and the order is the same whether `speech` is
   * emitted with the first word (correct) or with the click of the key (early,
   * and the exact fault `TeamRadio` exists to prevent). With it, `speech` and the
   * first real `word` can be required to land together.
   */
  atMs: number;
}

export interface ExerciseResult {
  events: RadioEventRecord[];
  /** Phase 1: two accepted messages plus one that must go stale. */
  spokenIds: number[];
  droppedStale: boolean;
  /** Phase 2: the transmission that got cut off, and the one that cut it. */
  interruptedId: number | null;
  interrupterId: number | null;
  /** Phase 3: the ids `speakExchange` returned, in order. */
  exchangeIds: number[];
  /** Whether there were recordings to play. */
  spoken: boolean;
}

/**
 * Drives the real `TeamRadio` against a real AudioContext, end to end.
 *
 * Everything else in this file measures a part. This exercises the contract the
 * HUD actually consumes — that `open` precedes `speech`, that `speech` lands on
 * the first real word rather than a second before it, that words only ever move
 * forwards, that `end` is last, and that two transmissions never interleave.
 * Those are the properties the typewriter relies on and none of them is visible
 * in a rendered buffer.
 *
 * Three phases, because three different things go wrong:
 *
 *   1. QUEUE AND DROP.   Two messages spoken in order, and one given a
 *      one-millisecond lifetime while another is talking, which must never be
 *      heard.
 *   2. INTERRUPT.        Something more urgent arriving mid-sentence. This path
 *      was previously unexercised, and it held a real bug: the interrupter
 *      keyed down at the same context time as the interrupted message's key-up,
 *      and `RadioChain.open`'s `cancelScheduledValues` deleted the key-up
 *      swell. What is measured here is the SPACING — how long after one
 *      transmission's `end` the next one's `open` arrives.
 *   3. EXCHANGE.         `speakExchange`, which is what the HUD calls for every
 *      card, and which was likewise never exercised.
 */
export async function exerciseRadio(): Promise<ExerciseResult> {
  const ctx = new AudioContext();
  await ctx.resume();
  const { bank, engineer, driver } = await voices(ctx);
  const radio = new TeamRadio();
  const wall = wholeLines('engineer'), seat = wholeLines('driver');
  const out: ExerciseResult = {
    events: [], spokenIds: [], droppedStale: false,
    interruptedId: null, interrupterId: null, exchangeIds: [],
    spoken: engineer && driver,
  };
  const speak = (said: Said, o: Parameters<TeamRadio['speak']>[1]): number | null => radio.speak(said.text, { ...o, said });

  const t0 = performance.now();
  radio.attach(ctx, ctx.destination, () => { /* ducking is measured elsewhere */ }, bank);
  radio.setEnabled(true);

  radio.addListener((ev) => {
    const base = {
      type: ev.type, id: ev.transmission.id, speaker: ev.transmission.speaker,
      // `ev.atMs` is `performance.now()` taken inside `TeamRadio.emit`, so the
      // reading is the class's own and not this harness's view of when the
      // callback ran.
      atMs: Math.round(ev.atMs - t0),
    };
    if (ev.type === 'word') out.events.push({ ...base, ci: ev.charIndex, est: ev.estimated });
    else if (ev.type === 'end') out.events.push({ ...base, reason: ev.reason });
    else out.events.push(base);
  });

  /** Waits until `done()` or `ms` have passed. */
  const until = (done: () => boolean, ms: number): Promise<void> => new Promise((res) => {
    const from = performance.now();
    const tick = (): void => {
      if (done() || performance.now() - from > ms) return res();
      setTimeout(tick, 60);
    };
    tick();
  });

  const ended = (id: number | null): boolean =>
    id !== null && out.events.some((e) => e.id === id && e.type === 'end');

  // --- 1. Queue, order and drop ---------------------------------------------
  const a = speak(lineOf(wall, 40), { speaker: 'engineer' });
  // Queued behind `a` with a lifetime it cannot possibly survive: by the time
  // `a` has finished this is long dead and must be dropped unspoken.
  const stale = speak(lineOf(wall, 30), { speaker: 'engineer', ttlMs: 1 });
  const b = speak(lineOf(seat, 12), { speaker: 'driver' });
  if (a !== null) out.spokenIds.push(a);
  if (b !== null) out.spokenIds.push(b);

  await until(
    () => out.events.filter((e) => e.type === 'end' && e.reason === 'complete').length >= 2,
    20000,
  );

  out.droppedStale = out.events.some(
    (e) => e.id === stale && e.type === 'end' && e.reason === 'stale',
  ) && !out.events.some((e) => e.id === stale && e.type === 'speech');

  // --- 2. Interrupt ----------------------------------------------------------
  // Long enough that there is no chance of it finishing on its own before the
  // safety car call arrives.
  const c = speak(lineOf(wall, 110), { speaker: 'engineer', priority: 0, ttlMs: 20000 });
  out.interruptedId = c;
  // Wait until it is genuinely mid-transmission — not merely queued — so that
  // what follows is an interrupt rather than a reordering of the queue.
  await until(() => out.events.some((e) => e.id === c && e.type === 'speech'), 12000);
  const d = speak(lineOf(wall, 24), { speaker: 'engineer', priority: 5, ttlMs: 20000 });
  out.interrupterId = d;
  await until(() => ended(d), 20000);

  // --- 3. A whole exchange ---------------------------------------------------
  //
  // The second turn is one the player has switched off: "Your voice on the radio: Silent".
  // It must still produce `open`, `word` and `end`, and still take about as long as saying
  // it would, because a card that flicks instantly through the reply reads as a bug.
  out.exchangeIds = radio.speakExchange([
    { speaker: 'engineer', text: lineOf(wall, 45).text, said: lineOf(wall, 45) },
    { speaker: 'driver', text: lineOf(seat, 25).text, said: lineOf(seat, 25), voiced: false },
  ], { tag: 'exchange', ttlMs: 20000 });
  await until(
    () => out.exchangeIds.length > 0 && out.exchangeIds.every((id) => ended(id)),
    25000,
  );

  radio.dispose();
  await ctx.close();
  return out;
}

/**
 * The same class with the voice switched OFF, or with no recordings to play.
 *
 * This is the check that the event stream and the audio switch are two
 * different things. An earlier version returned `null` from `speak` when
 * disabled, so a HUD driven off this clock would have received no `open`, no
 * `word` and no `end`, and would have shown NO CARD AT ALL, which is not a subtle
 * failure, and nothing tested it.
 */
export async function exerciseSilent(): Promise<ExerciseResult> {
  const ctx = new AudioContext();
  await ctx.resume();
  const radio = new TeamRadio();
  const out: ExerciseResult = {
    events: [], spokenIds: [], droppedStale: false,
    interruptedId: null, interrupterId: null, exchangeIds: [], spoken: false,
  };
  const t0 = performance.now();
  radio.attach(ctx, ctx.destination, () => { /* nothing to duck */ });
  // NOT enabled.
  radio.addListener((ev) => {
    const base = {
      type: ev.type, id: ev.transmission.id, speaker: ev.transmission.speaker,
      atMs: Math.round(ev.atMs - t0),
    };
    if (ev.type === 'word') out.events.push({ ...base, ci: ev.charIndex, est: ev.estimated });
    else if (ev.type === 'end') out.events.push({ ...base, reason: ev.reason });
    else out.events.push(base);
  });

  out.exchangeIds = radio.speakExchange([
    { speaker: 'engineer', text: 'Box box. Soft on the left.' },
    { speaker: 'driver', text: 'Understood, box this lap.' },
  ], { tag: 'silent', ttlMs: 20000 });

  await new Promise<void>((res) => {
    const from = performance.now();
    const tick = (): void => {
      const done = out.exchangeIds.length > 0 && out.exchangeIds.every(
        (id) => out.events.some((e) => e.id === id && e.type === 'end'),
      );
      if (done || performance.now() - from > 20000) return res();
      setTimeout(tick, 60);
    };
    tick();
  });

  radio.dispose();
  await ctx.close();
  return out;
}

export const CONSTANTS = {
  BAND_LOW_HZ, BAND_HIGH_HZ, BAND_ORDER, CASCADE_EDGE_FACTOR,
  SQUELCH_OPEN_MS, SQUELCH_CLOSE_MS, SPEECH_LEAD_MS, BED_LEVEL,
};

declare global {
  interface Window {
    RADIO_PROBE: {
      measureResponse: typeof measureResponse;
      measureTransmission: typeof measureTransmission;
      measureVoices: typeof measureVoices;
      measureOnAir: typeof measureOnAir;
      exerciseRadio: typeof exerciseRadio;
      exerciseSilent: typeof exerciseSilent;
      CONSTANTS: typeof CONSTANTS;
    };
  }
}

window.RADIO_PROBE = {
  measureResponse, measureTransmission, measureVoices, measureOnAir, exerciseRadio, exerciseSilent,
  CONSTANTS,
};
