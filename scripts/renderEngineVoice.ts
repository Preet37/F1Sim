/**
 * Renders `src/audio/EngineVoice.ts` over a recorded rpm/load trace, for
 * `scripts/compareEngineVoice.py` to set beside `film/src/engine.py`.
 *
 *   npx tsx scripts/renderEngineVoice.ts trace.json out.f32 [mech.f32]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { EngineVoice, V6 } from '../src/audio/EngineVoice';

const [, , tracePath, outPath, mechPath] = process.argv;
const trace = JSON.parse(readFileSync(tracePath, 'utf8')) as {
  sr: number; block: number; rpm: number[]; load: number[]; up: number[]; down: number[];
};
const voice = new EngineVoice(trace.sr, V6, 7);
const n = trace.rpm.length * trace.block;
const out = new Float32Array(n);
const mech = new Float32Array(n);
voice.rpm = trace.rpm[0];
const t0 = performance.now();
for (let b = 0; b < trace.rpm.length; b++) {
  const from = b * trace.block;
  voice.rpm = trace.rpm[b];
  voice.load = trace.load[b];
  if (trace.up.some((i) => i >= from && i < from + trace.block)) voice.shiftUp();
  if (trace.down.some((i) => i >= from && i < from + trace.block)) voice.shiftDown();
  voice.render(out.subarray(from, from + trace.block), mech.subarray(from, from + trace.block), trace.block);
}
const ms = performance.now() - t0;
writeFileSync(outPath, Buffer.from(out.buffer));
if (mechPath) writeFileSync(mechPath, Buffer.from(mech.buffer));
console.log(`${(n / trace.sr).toFixed(1)}s of audio in ${ms.toFixed(0)}ms: ${(100 * ms / (1000 * n / trace.sr)).toFixed(2)}% of one core per voice`);
