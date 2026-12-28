/**
 * Every team's car, on the grid, in the real renderer.
 *
 *   node scripts/shootTeams.mjs --out DIR [--url http://127.0.0.1:5190] [--circuit silverstone]
 */
import puppeteer from 'puppeteer-core';
import { existsSync, mkdirSync } from 'node:fs';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const out = arg('out', 'teams-out');
mkdirSync(out, { recursive: true });
const executablePath = process.env.CHROME_PATH
  ?? ['/opt/pw-browsers/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find((p) => existsSync(p));
const browser = await puppeteer.launch({ executablePath, headless: true, protocolTimeout: 600_000,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'],
  defaultViewport: { width: 960, height: 540 } });
const page = await browser.newPage();
await page.goto(`${arg('url', 'http://127.0.0.1:5190')}/?circuit=${arg('circuit', 'silverstone')}&session=race&laps=3&quality=high`);
await page.waitForFunction(() => window.__game?.screen === 'racing', { timeout: 180_000 });
const teams = await page.evaluate(() => {
  const g = window.__game;
  window.requestAnimationFrame = () => 0;                      // the race stops here
  document.querySelectorAll('#hud, .hud, #ui').forEach((e) => { e.style.display = 'none'; });
  const seen = new Set();
  return g.engine.cars.filter((c) => !seen.has(c.team.id) && seen.add(c.team.id)).map((c) => ({ i: c.index, id: c.team.id }));
});
for (const { i, id } of teams) {
  await page.evaluate((idx) => {
    const g = window.__game;
    const car = g.engine.cars[idx];
    const d = g.renderer.director;
    const update = d.update.bind(d);
    d.update = (...a) => {
      update(...a);
      const h = car.renderHeading ?? car.physics.heading;
      const f = [Math.sin(h), Math.cos(h)];
      const y = g.engine.track.elevationAt(car.renderS);
      d.camera.position.set(car.renderX + f[0] * 4.6 - f[1] * 3.6, y + 1.7, car.renderZ + f[1] * 4.6 + f[0] * 3.6);
      d.camera.lookAt(car.renderX, y + 0.45, car.renderZ);
      d.camera.updateMatrixWorld();
    };
    for (let k = 0; k < 2; k++) g.renderer.render(1 / 60, 1, g.engine, car);
    d.update = update;
  }, i);
  await page.screenshot({ path: `${out}/${id}.png` });
  console.log(id);
}
await browser.close();
