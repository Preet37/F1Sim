import { EngineVoice } from './EngineVoice';

/** Numbers per voice in a control message: rpm, load, limiter, event, heard. */
export const CONTROL_STRIDE = 5;
export const EVENT_NONE = 0;
export const EVENT_UP = 1;
export const EVENT_DOWN = 2;

/**
 * Voice 0 is the car being listened to; the rest are whoever is near it.
 *
 * Output 0 is voice 0's exhaust, output 1 the noise inside its car, and output
 * `k + 1` the exhaust of voice `k`. Shared by the worklet and the main-thread
 * fallback so the two cannot sound different.
 */
export class EngineBank {
  private readonly voices: EngineVoice[] = [];
  private readonly heard: boolean[] = [];

  constructor(sampleRate: number, count: number) {
    for (let i = 0; i < count; i++) {
      this.voices.push(new EngineVoice(sampleRate, undefined, 11 + i * 37));
      this.heard.push(false);
    }
  }

  control(m: Float32Array): void {
    for (let i = 0; i < this.voices.length; i++) {
      const v = this.voices[i];
      const at = i * CONTROL_STRIDE;
      v.rpm = m[at];
      v.load = m[at + 1];
      v.limiter = m[at + 2] > 0;
      if (m[at + 3] === EVENT_UP) v.shiftUp();
      else if (m[at + 3] === EVENT_DOWN) v.shiftDown();
      this.heard[i] = m[at + 4] > 0;
    }
  }

  render(out: Float32Array[], n: number): void {
    for (let i = 0; i < this.voices.length; i++) {
      const exhaust = out[i === 0 ? 0 : i + 1];
      if (!exhaust) continue;
      // An engine out of earshot costs nothing at all.
      if (!this.heard[i]) {
        exhaust.fill(0);
        if (i === 0) out[1]?.fill(0);
        continue;
      }
      this.voices[i].render(exhaust, i === 0 ? out[1] ?? null : null, n);
    }
  }
}
