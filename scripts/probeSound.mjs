/**
 * Plays the weather and the crowd in the real game and reads what was asked of
 * each layer, then records a few seconds of it both dry and wet.
 *
 *   node scripts/probeSound.mjs --url http://localhost:5173 [--out dir]
 *
 * Fails if rain is silent, a wet road squeals like a dry one, a camera beside
 * the track hears the driver's wind, the crowd is as loud in the country as
 * beside a stand, or any of it goes on after the circuit has been left.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const url = arg('url', 'http://localhost:5173');
const out = arg('out', '');
if (out) mkdirSync(out, { recursive: true });
const chrome = process.env.CHROME_PATH
  ?? ['/opt/pw-browsers/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find((p) => existsSync(p));
let bad = 0;
const check = (ok, what) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };

const browser = await puppeteer.launch({ executablePath: chrome, headless: true,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
  defaultViewport: { width: 480, height: 270 }, protocolTimeout: 240_000 });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.evaluateOnNewDocument(() => {
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (to, ...rest) {
    if (to === this.context.destination && this.context instanceof AudioContext && !this.context.__tap) {
      const tap = this.context.createScriptProcessor(4096, 2, 2);
      this.context.__tap = tap; window.__heard = [[], []]; window.__rate = this.context.sampleRate;
      tap.onaudioprocess = (e) => { if (window.__rec) for (const c of [0, 1]) window.__heard[c].push(...e.inputBuffer.getChannelData(c)); };
      connect.call(this, tap); connect.call(tap, to);
    }
    return connect.call(this, to, ...rest);
  };
});
await page.goto(`${url}/?circuit=${arg('circuit', 'silverstone')}&session=race&laps=3&seed=7&quality=low`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__game?.screen === 'racing', { timeout: 120_000 });
await page.keyboard.press('ArrowUp');
await page.waitForFunction(() => window.__game.audio.running && window.__game.audio.surround, { timeout: 20_000 });
await new Promise((r) => setTimeout(r, 3500));

/** Holds the car and the camera somewhere, in some weather, and lets the mix settle. */
const hear = async (what) => {
  const r = await page.evaluate(async (w) => {
    const g = window.__game, e = g.engine, a = g.audio, car = e.playerCar, t = e.track;
    window.__frame ??= window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = () => 1;
    const weather = e.weather, surface = weather.surface;
    Object.defineProperty(weather, 'rainRate', { get: () => w.wet, set() {}, configurable: true });
    surface.waterAt = () => w.wet;
    const i = t.indexAt(w.s);
    car.s = w.s; car.lateral = 0;
    const p = car.physics;
    p.position.x = t.px[i]; p.position.y = t.pz[i];
    for (const k of ['speedMs', 'frontSlipSpeed', 'rearSlipSpeed']) Object.defineProperty(p, k, { get: () => w[k] ?? 0, set() {}, configurable: true });
    const yaw = Math.atan2(-t.tx[i], -t.tz[i]);
    const ear = { x: t.px[i] + t.nx[i] * (w.away ?? 0), y: t.elevation[i] + 2, z: t.pz[i] + t.nz[i] * (w.away ?? 0), yaw, onboard: !w.away };
    if (w.ahead) {
      const other = e.cars.find((c) => c !== car), k = t.indexAt(w.s + w.ahead);
      other.physics.position.x = t.px[k]; other.physics.position.y = t.pz[k]; other.inPitLane = false;
      Object.defineProperty(other.physics, 'speedMs', { get: () => 70, set() {}, configurable: true });
    }
    window.__heard = [[], []]; window.__rec = false;
    const until = performance.now() + (w.for ?? 1500);
    while (performance.now() < until) { a.update(1 / 30, e, car, ear); await new Promise((r) => setTimeout(r, 33)); if (performance.now() > until - (w.for ?? 1500) + 900) window.__rec = true; }
    window.__rec = false;
    const x = window.__heard[0];
    return { rms: Math.sqrt(x.reduce((q, v) => q + v * v, 0) / Math.max(1, x.length)), peak: x.reduce((q, v) => Math.max(q, Math.abs(v)), 0),
      squeal: a.squealGain.gain.value, wind: a.windGain.gain.value, ...a.surround.state, heard: window.__heard, rate: window.__rate };
  }, what);
  const { heard, rate, ...rest } = r;
  console.log(what.name.padEnd(22), Object.entries(rest).map(([k, v]) => `${k} ${v.toFixed(3)}`).join('  '));
  if (out) {
    const n = heard[0].length, pcm = Buffer.alloc(44 + n * 4);
    pcm.write('RIFF', 0); pcm.writeUInt32LE(36 + n * 4, 4); pcm.write('WAVEfmt ', 8);
    pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(2, 22); pcm.writeUInt32LE(rate, 24);
    pcm.writeUInt32LE(rate * 4, 28); pcm.writeUInt16LE(4, 32); pcm.writeUInt16LE(16, 34); pcm.write('data', 36); pcm.writeUInt32LE(n * 4, 40);
    for (let i = 0; i < n; i++) for (const c of [0, 1]) pcm.writeInt16LE(Math.round(Math.max(-1, Math.min(1, heard[c][i])) * 32767), 44 + i * 4 + c * 2);
    writeFileSync(`${out}/${what.name.replace(/\W+/g, '-')}.wav`, pcm);
  }
  return rest;
};
/** The places on this circuit with the most and the fewest people beside them. */
const [full, empty] = await page.evaluate(() => {
  const e = window.__game.engine, t = e.track, stands = e.world.scenery.filter((i) => /stand/.test(i.kind));
  let best = [0, -1], worst = [0, 1e9];
  for (let s = 0; s < t.length; s += 40) {
    const i = t.indexAt(s);
    const n = stands.reduce((q, m) => q + (42 / (42 + Math.hypot(m.x - t.px[i], m.z - t.pz[i]))) ** 2, 0);
    if (n > best[1]) best = [s, n];
    if (n < worst[1]) worst = [s, n];
  }
  return [best[0], worst[0]];
});
const slide = { speedMs: 60, frontSlipSpeed: 6, rearSlipSpeed: 6 };
const dry = await hear({ name: 'dry on board', s: empty, wet: 0, ...slide });
const wet = await hear({ name: 'wet on board', s: empty, wet: 0.9, ...slide });
const plume = await hear({ name: 'wet behind a car', s: empty, wet: 0.9, ahead: 22, ...slide });
const side = await hear({ name: 'dry beside the track', s: empty, wet: 0, away: 45, ...slide });
const stand = await hear({ name: 'dry beside a stand', s: full, wet: 0, away: 6, speedMs: 0 });
const roar = await (async () => { await page.evaluate(() => window.__game.audio.cheer(1)); return hear({ name: 'a pass at a stand', s: full, wet: 0, away: 6, speedMs: 0 }); })();
const field = await hear({ name: 'dry in the country', s: empty, wet: 0, away: 6, speedMs: 0 });
check(dry.rain === 0 && wet.rain > 0.02, 'rain is heard, and only when it rains');
check(wet.hiss > 0.05 && dry.hiss === 0, 'tyres hiss through standing water');
check(wet.squeal < dry.squeal * 0.5, 'a wet road squeals less than half as loud');
check(plume.spray > 0.05 && wet.spray < plume.spray, 'the car ahead roars in the wet');
check(side.wind < dry.wind * 0.05, 'nobody beside the track hears the wind of the car');
check(stand.crowd > field.crowd * 2.5, `the crowd is where the stands are (${(stand.crowd / Math.max(field.crowd, 1e-6)).toFixed(1)} times)`);
check(roar.cheer > stand.crowd, 'a pass lifts them');
const quiet = await page.evaluate(async () => {
  const a = window.__game.audio;
  a.silenceCar();
  await new Promise((r) => setTimeout(r, 1300));
  const s = a.surround;
  return Math.max(...['rainGain', 'patterGain', 'hissGain', 'sprayGain', 'murmurGain', 'cheerGain'].map((k) => s[k].gain.value));
});
check(quiet < 0.002, 'all of it stops when the circuit is left');
const worst = [dry, wet, plume, side, stand, roar].reduce((m, r) => Math.max(m, r.peak), 0);
check(worst < 1, `nothing clips (peak ${worst.toFixed(2)})`);
check(errors.length === 0, 'no errors' + (errors.length ? ': ' + errors[0] : ''));
await browser.close();
if (bad) { console.log(`${bad} failed`); process.exit(1); }
