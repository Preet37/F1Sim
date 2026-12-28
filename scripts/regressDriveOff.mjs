/**
 * Hold the throttle and the car goes. In a real page, in real time, with real key presses.
 *
 * "The car doesn't move" was reported while every physics probe passed, because
 * none of them came in through the keyboard. Each case here is one way that
 * happened: a device the browser lists as a gamepad and nobody is holding, and
 * a barrier in front of the nose.
 *
 *   npm run regress:driveoff
 */
import { createRequire } from 'node:module';
import process from 'node:process';
import { createServer } from 'vite';

let chromium;
try {
  // `require` also finds a copy installed for the whole machine.
  ({ chromium } = createRequire(import.meta.url)('playwright'));
} catch {
  console.log('SKIP — playwright is not installed.');
  process.exit(0);
}

const server = await createServer({ server: { port: 0, host: '127.0.0.1', hmr: false, watch: null }, logLevel: 'warn' });
await server.listen();
const { port } = server.httpServer.address();
const args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'];
const browser = await chromium.launch({ channel: 'chrome', args }).catch(() => chromium.launch({ args }));

/** A pad on the desk: everything at rest, as the browser would list it. */
const pad = (id, mapping, axes) => `
  const pad = { id: ${JSON.stringify(id)}, index: 0, connected: true, mapping: ${JSON.stringify(mapping)}, timestamp: 1,
    axes: ${JSON.stringify(axes)}, buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  navigator.getGamepads = () => [pad, null, null, null];`;

const CASES = [
  { name: 'keyboard alone' },
  { name: 'an unknown device in the gamepad list', init: pad('Generic HID (Vendor: 1234 Product: 5678)', '', [0, 0, 0, 0, 0, 0, 0, 0]) },
  { name: 'an Xbox pad nobody is holding', init: pad('Xbox 360 Controller (XInput STANDARD GAMEPAD)', 'standard', [0, 0, 0, 0]) },
  { name: 'nose against the barrier', wall: true },
];
const failures = [];

async function run(c) {
  const page = await browser.newPage({ viewport: { width: 320, height: 200 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  if (c.init) await page.addInitScript(c.init);
  await page.goto(`http://127.0.0.1:${port}/?circuit=monza&session=race&laps=3&quality=low`, { timeout: 180000 });
  await page.waitForFunction(() => window.__game?.engine?.started, null, { timeout: 180000 });
  const state = () => page.evaluate(() => {
    const e = window.__game.engine, p = e.playerCar.physics;
    return { t: e.time, v: p.speedMs, x: p.position.x, z: p.position.y };
  });
  if (c.wall) {
    // Square into the wall on the outside, stopped.
    await page.evaluate(() => {
      const e = window.__game.engine, car = e.playerCar, s = car.s;
      car.placeOnTrack(e.track, s, e.track.halfWidthAt(s), 0);
      car.physics.heading += Math.PI / 2;
    });
  }
  const a = await state();
  await page.keyboard.down('ArrowUp');
  let top = 0, b = a;
  // Twelve seconds of the race's own clock, which a loaded machine may take longer over.
  const until = Date.now() + 200000;
  while (b.t < a.t + 12 && Date.now() < until) {
    await page.waitForTimeout(250);
    b = await state();
    top = Math.max(top, b.v);
  }
  const went = Math.hypot(b.x - a.x, b.z - a.z);
  const ok = top > 15 && went > 60 && !errors.length;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${c.name}: ${went.toFixed(0)} m in ${(b.t - a.t).toFixed(1)} s, top speed ${(top * 3.6).toFixed(0)} km/h ${errors.join(' | ')}`);
  if (!ok) failures.push(c.name);
  await page.close();
}

console.log('Hold the throttle: does the car go?');
// Two at a time: four games drawn by one processor never get to the lights.
for (let i = 0; i < CASES.length; i += 2) await Promise.all(CASES.slice(i, i + 2).map(run));
await browser.close();
await server.close();
console.log(failures.length ? `\n${failures.length} FAILED` : '\nall of them drove away');
process.exit(failures.length ? 1 : 0);
