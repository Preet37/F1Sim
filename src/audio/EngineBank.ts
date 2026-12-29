import { BodyVoice } from './BodyVoice';
import { EngineVoice } from './EngineVoice';

/** Numbers per voice in a control message: rpm, load, limiter, event, heard, electric motor. */
export const CONTROL_STRIDE = 6;
/** After the voices, the followed car's own body: speed, the four wheels on a kerb, the floor,
 * the four in gravel, their flat spots, the air gone from them, and the two axles locked. */
export const BODY_NUMBERS = 20;
/** Inside of the car, then its body for the left ear and the right. */
export const EXTRA_OUTPUTS = 3;
export const EVENT_NONE = 0;
export const EVENT_UP = 1;
export const EVENT_DOWN = 2;

/**
 * Voice 0 is the car being listened to; the rest are whoever is near it.
 *
 * Output 0 is voice 0's exhaust, output 1 the noise inside its car, and output
 * `k + 1` the exhaust of voice `k`. The last two are what kerbs and the road do
 * to the car being listened to, left and right. Shared by the worklet and the main-thread
 * fallback so the two cannot sound different.
 */
export class EngineBank {
  private readonly voices: EngineVoice[] = [];
  private readonly heard: boolean[] = [];
  private readonly body: BodyVoice;

  constructor(sampleRate: number, count: number) {
    this.body = new BodyVoice(sampleRate);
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
      v.motor = m[at + 5];
    }
    const at = this.voices.length * CONTROL_STRIDE;
    this.body.speed = m[at];
    for (let w = 0; w < 4; w++) this.body.kerb[w] = m[at + 1 + w];
    this.body.scrape = m[at + 5];
    for (let w = 0; w < 4; w++) {
      this.body.gravel[w] = m[at + 6 + w];
      this.body.flat[w] = m[at + 10 + w];
      this.body.soft[w] = m[at + 14 + w];
    }
    this.body.lock[0] = m[at + 18];
    this.body.lock[1] = m[at + 19];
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
    const left = out[this.voices.length + 1], right = out[this.voices.length + 2];
    if (left && right) this.body.render(left, right, n);
  }
}
