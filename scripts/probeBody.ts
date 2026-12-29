/**
 * What the road does to the car, set beside its own engine at the levels the game
 * plays them, and what is left of it on a laptop that has no bass.
 *
 *   npx tsx scripts/probeBody.ts [--out dir]     writes a .wav of each as well
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { BodyVoice } from '../src/audio/BodyVoice';
import { EngineVoice } from '../src/audio/EngineVoice';

const SR = 48_000, BLOCK = 128, LOW_HZ = 200;
/** On board: the exhaust and the noise inside the car, and the body, from `EngineSound`. */
const EXHAUST = 0.36 * 0.8, INSIDE = 1.5, BODY = 0.5;
const at = process.argv.indexOf('--out'), out = at > 0 ? process.argv[at + 1] : '';
if (out) mkdirSync(out, { recursive: true });
let bad = 0;
const check = (ok: boolean, what: string): void => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };

/** Level of what is between two frequencies in dB, from one-pole-pair filters run twice. */
function band(x: Float32Array, lo: number, hi: number): number {
  const w = 2 * Math.PI * Math.sqrt(lo * hi) / SR, q = Math.sqrt(lo * hi) / (hi - lo), a = Math.sin(w) / (2 * q), n = 1 + a;
  let y = Array.from(x);
  for (let pass = 0; pass < 2; pass++) {
    let z1 = 0, z2 = 0;
    y = y.map((v) => {
      const o = a / n * v + z1;
      z1 = 2 * Math.cos(w) / n * o + z2;
      z2 = -a / n * v - (1 - a) / n * o;
      return o;
    });
  }
  return 10 * Math.log10(y.slice(SR / 2).reduce((s, v) => s + v * v, 0) / (y.length - SR / 2) + 1e-14);
}

function engine(rpm: number, load: number): Float32Array {
  const v = new EngineVoice(SR), n = SR * 2, e = new Float32Array(n), m = new Float32Array(n);
  v.rpm = rpm; v.load = load;
  for (let i = 0; i + BLOCK <= n; i += BLOCK) v.render(e.subarray(i, i + BLOCK), m.subarray(i, i + BLOCK), BLOCK);
  let z = 0;
  return e.map((x, i) => { z += 0.466 * (x - z); return EXHAUST * z + INSIDE * m[i]; });
}

function body(set: (b: BodyVoice) => void): { l: Float32Array; r: Float32Array } {
  const b = new BodyVoice(SR), n = SR * 2, l = new Float32Array(n), r = new Float32Array(n);
  set(b);
  for (let i = 0; i + BLOCK <= n; i += BLOCK) b.render(l.subarray(i, i + BLOCK), r.subarray(i, i + BLOCK), BLOCK);
  return { l: l.map((x) => x * BODY), r: r.map((x) => x * BODY) };
}

function wav(name: string, l: Float32Array, r: Float32Array): void {
  if (!out) return;
  const h = Buffer.alloc(44 + l.length * 4);
  h.write('RIFF', 0); h.writeUInt32LE(36 + l.length * 4, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(SR, 24); h.writeUInt32LE(SR * 4, 28);
  h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(l.length * 4, 40);
  l.forEach((x, i) => { h.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x)) * 32767), 44 + i * 4); h.writeInt16LE(Math.round(Math.max(-1, Math.min(1, r[i])) * 32767), 46 + i * 4); });
  writeFileSync(`${out}/${name.replace(/\W+/g, '-')}.wav`, h);
}

const BANDS = Array.from({ length: 15 }, (_, i) => LOW_HZ * 2 ** (i / 3)).map((f) => [f, f * 1.26]);
const flatOut = engine(11_000, 1), half = engine(8500, 0.5), lifted = engine(9500, 0);
const cases: [string, Float32Array, number, (b: BodyVoice) => void][] = [
  ['kerb at 215 km/h, flat out', flatOut, 1, (b) => { b.speed = 60; b.kerb[0] = b.kerb[2] = 1; }],
  ['kerb at 110 km/h', half, 1, (b) => { b.speed = 30; b.kerb[0] = b.kerb[2] = 1; }],
  ['floor on the road, flat out', flatOut, 1, (b) => { b.speed = 80; b.scrape = 0.6; }],
  ['front wheels locked at 180 km/h', lifted, 6, (b) => { b.speed = 50; b.lock[0] = 0.7; }],
  ['stones under the floor', half, 3, (b) => { b.speed = 35; b.gravel[0] = b.gravel[2] = 1; }],
  ['deep flat spot at 180 km/h', half, -8, (b) => { b.speed = 50; b.flat[0] = 0.8; }],
  ['puncture at 80 km/h', half, 0, (b) => { b.speed = 22; b.soft[2] = 1; }],
];
for (const [name, under, need, set] of cases) {
  const b = body(set);
  let best = -99, hz = 0;
  for (const [lo, hi] of BANDS) { const d = band(b.l, lo, hi) - band(under, lo, hi); if (d > best) { best = d; hz = lo; } }
  const peak = Math.max(...b.l.map((x, i) => Math.abs(x + under[i])));
  check(best > need && peak < 1.2, `${name}: ${best.toFixed(1)} dB over the engine at ${hz.toFixed(0)} Hz (needs ${need}), peak ${peak.toFixed(2)}`);
  wav(name, b.l.map((x, i) => x + under[i]), b.r.map((x, i) => x + under[i]));
}
const calm = body((b) => { b.speed = 80; });
check(calm.l.every((x) => x === 0), 'nothing on a clean road');
const side = body((b) => { b.speed = 35; b.gravel[1] = b.gravel[3] = 1; });
check(band(side.r, 1000, 4000) > band(side.l, 1000, 4000) + 6, 'stones are heard on the side they are on');
const turns = body((b) => { b.speed = 22.6; b.soft[0] = 1; });
let hits = 0, wait = 0;
const loud = Math.max(...turns.l.map(Math.abs)) * 0.45;
for (const x of turns.l) { if (wait > 0) wait--; else if (Math.abs(x) > loud) { hits++; wait = SR * 0.05; } }
check(Math.abs(hits - 20) <= 2, `a flat tyre slaps once a turn: ${hits} in the 20 turns of two seconds`);
const t = performance.now();
for (let i = 0; i < 5; i++) body((b) => { b.speed = 60; b.kerb.fill(1); b.gravel.fill(1); b.flat.fill(1); b.soft.fill(1); b.lock.fill(1); b.scrape = 1; });
check((performance.now() - t) / 100 < 15, `all of it at once costs ${((performance.now() - t) / 100).toFixed(1)}% of one core`);
if (bad) { console.log(`${bad} failed`); process.exit(1); }
