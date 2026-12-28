/**
 * Takes the graphics card away in the middle of a race and gives it back.
 *
 *   node scripts/probeContextLoss.mjs --url http://localhost:5190 [--out dir]
 *
 * Fails if the race runs on without a picture, if nothing says what happened,
 * or if the picture that returns is not the one that went.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const url = arg('url', 'http://localhost:5190'), out = arg('out', ''), quality = arg('quality', 'low');
if (out) mkdirSync(out, { recursive: true });
const chrome = process.env.CHROME_PATH
  ?? ['/opt/pw-browsers/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find((p) => existsSync(p));
let bad = 0;
const check = (ok, what) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
const browser = await puppeteer.launch({ executablePath: chrome, headless: true,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'],
  defaultViewport: { width: 640, height: 360 }, protocolTimeout: 240_000 });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/404|CONTEXT_LOST/i.test(m.text())) errors.push(m.text().slice(0, 200)); });
await page.goto(`${url}/?circuit=${arg('circuit', 'zandvoort')}&session=practice&laps=2&seed=7&quality=${quality}`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__game?.screen === 'racing' && !/generated|overcast/.test(window.__game.renderer.environmentSource), { timeout: 150_000 });
await new Promise((r) => setTimeout(r, 1500));

/** Draws the world as it stands and reads it back: mean and spread of a coarse grid. */
const look = () => page.evaluate(() => {
  const g = window.__game, r = g.renderer;
  r.render(1 / 60, 1, g.engine, g.engine.playerCar);
  const c = document.createElement('canvas'); c.width = 64; c.height = 36;
  const x = c.getContext('2d'); x.drawImage(r.canvas, 0, 0, 64, 36);
  const f = document.createElement('canvas'); f.width = 640; f.height = 360;
  f.getContext('2d').drawImage(r.canvas, 0, 0, 640, 360); window.__full = f.toDataURL('image/png');
  return [...x.getImageData(0, 0, 64, 36).data].filter((_, i) => i % 4 !== 3);
});
const mean = (a) => a.reduce((q, v) => q + v, 0) / a.length;
const shot = async (name) => { if (out) writeFileSync(`${out}/${name}.png`, await page.screenshot()); };

const before = await look();
const full = async (name) => { if (out) writeFileSync(`${out}/${name}.png`, Buffer.from((await page.evaluate(() => window.__full)).split(',')[1], 'base64')); };
await full('canvas-before');
await shot('1-before');
const t0 = await page.evaluate(() => {
  window.__ext = window.__game.renderer.renderer.getContext().getExtension('WEBGL_lose_context');
  window.__ext.loseContext();
  return window.__game.engine.time ?? window.__game.engine.sessionTime ?? 0;
});
await new Promise((r) => setTimeout(r, 1200));
const lost = await page.evaluate(() => ({
  lost: window.__game.renderer.contextLost, paused: window.__game.clock.paused,
  said: document.querySelector('.render-tier-notice')?.textContent ?? '',
  time: window.__game.engine.time ?? window.__game.engine.sessionTime ?? 0,
}));
await shot('2-lost');
check(lost.lost, 'the loss is noticed');
check(lost.paused, 'the race waits');
check(/restoring/i.test(lost.said), `the player is told: "${lost.said}"`);
check(Math.abs(lost.time - t0) < 0.6, 'and no time passes without a picture');
await page.evaluate(() => window.__ext.restoreContext());
await page.waitForFunction(() => !window.__game.renderer.contextLost, { timeout: 30_000 });
await page.waitForFunction(() => !/generated|overcast/.test(window.__game.renderer.environmentSource), { timeout: 60_000 }).catch(() => {});
await new Promise((r) => setTimeout(r, 1500));
const after = await look();
await full('canvas-after');
const back = await page.evaluate(() => ({ env: window.__game.renderer.environmentSource, said: document.querySelector('.render-tier-notice')?.textContent ?? '', menu: window.__game.pauseMenu.visible }));
await shot('3-restored');
const off = mean(before.map((v, i) => Math.abs(v - after[i])));
check(back.env !== 'generated', `the sky is back (${back.env})`);
check(/restored/i.test(back.said) && back.menu, 'and the pause menu is there to carry on from');
check(mean(after) > 20 && off < 12, `the picture is the same one (${off.toFixed(1)} levels apart, mean ${mean(before).toFixed(0)} then ${mean(after).toFixed(0)})`);
check(errors.length === 0, 'no errors' + (errors.length ? ': ' + errors[0] : ''));
await browser.close();
if (bad) { console.log(`${bad} failed`); process.exit(1); }
