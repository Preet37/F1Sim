/**
 * Records the engine out of the real game, in a real browser, both ways it can
 * run: on the audio thread, and on the main thread where there is no worklet.
 *
 *   npx vite preview --port 4173 &   (or the dev server)
 *   node scripts/probeAudio.mjs --url http://localhost:4173 [--out dir]
 *
 * Fails if either backend is silent, clips, or logs an error.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const url = arg('url', 'http://localhost:4173');
const out = arg('out', '');
if (out) mkdirSync(out, { recursive: true });
const chrome = process.env.CHROME_PATH
  ?? ['/opt/pw-browsers/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find((p) => existsSync(p));
let bad = 0;
const check = (ok, what) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };

async function run(backend) {
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true,
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
    defaultViewport: { width: 640, height: 360 } });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) errors.push(m.text()); });
  await page.evaluateOnNewDocument((main) => {
    if (main) Object.defineProperty(BaseAudioContext.prototype, 'audioWorklet', { value: undefined });
    // Whatever is sent to the speakers is also kept.
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (to, ...rest) {
      if (to === this.context.destination && !this.__tap) {
        const tap = this.context.createScriptProcessor(4096, 1, 1);
        this.__tap = tap; window.__heard = []; window.__rate = this.context.sampleRate;
        tap.onaudioprocess = (e) => { if (window.__rec) window.__heard.push(...e.inputBuffer.getChannelData(0)); };
        connect.call(this, tap); connect.call(tap, to);
      }
      return connect.call(this, to, ...rest);
    };
  }, backend === 'main-thread');
  await page.goto(`${url}/?circuit=monza&session=race&laps=2&seed=7&quality=low`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__game?.screen === 'racing', { timeout: 120_000 });
  await page.keyboard.down('ArrowUp');
  await page.waitForFunction(() => window.__game.audio.engines?.backend !== 'none', { timeout: 20_000 });
  const got = await page.evaluate(() => window.__game.audio.engines.backend);
  await page.waitForFunction(() => window.__game.engine.started && window.__game.engine.playerCar.physics.speedKph > 90, { timeout: 120_000 });
  await page.evaluate(() => { window.__rec = true; });
  await new Promise((r) => setTimeout(r, 6000));
  const { heard, rate } = await page.evaluate(() => ({ heard: window.__heard, rate: window.__rate }));
  await browser.close();
  const rms = Math.sqrt(heard.reduce((a, x) => a + x * x, 0) / heard.length);
  const peak = heard.reduce((a, x) => Math.max(a, Math.abs(x)), 0);
  console.log(`${backend}: ${(heard.length / rate).toFixed(1)}s at ${rate} Hz, rms ${rms.toFixed(3)}, peak ${peak.toFixed(2)}`);
  check(got === backend, `backend is ${got}`);
  check(rms > 0.02, 'it can be heard');
  check(peak < 1, 'it does not clip');
  check(errors.length === 0, 'no errors' + (errors.length ? ': ' + errors[0] : ''));
  if (out) {
    const pcm = Buffer.alloc(44 + heard.length * 2);
    pcm.write('RIFF', 0); pcm.writeUInt32LE(36 + heard.length * 2, 4); pcm.write('WAVEfmt ', 8);
    pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(1, 22); pcm.writeUInt32LE(rate, 24);
    pcm.writeUInt32LE(rate * 2, 28); pcm.writeUInt16LE(2, 32); pcm.writeUInt16LE(16, 34); pcm.write('data', 36);
    pcm.writeUInt32LE(heard.length * 2, 40);
    heard.forEach((x, i) => pcm.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x)) * 32767), 44 + i * 2));
    writeFileSync(`${out}/game-${backend}.wav`, pcm);
  }
}
for (const b of ['worklet', 'main-thread']) await run(b);
if (bad) { console.log(`${bad} failed`); process.exit(1); }
