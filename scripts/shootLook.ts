import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build, preview, type PreviewServer } from 'vite';
import puppeteer, { type Browser, type Page } from 'puppeteer-core';

/**
 * The look, from the places the user photographs it from.
 *
 * Not a probe — it asserts nothing. It is a contact sheet, because the standing
 * instruction on this project is that reference images are the specification and
 * the user tests by looking. Every graphics change gets shot through this before
 * it is claimed to have improved anything.
 *
 *     npm run shoot:look
 *     LOOK_SKIP_BUILD=1 npm run shoot:look
 */

const OUT_DIR = resolve('look-out');

/** The shots. Named for what they are FOR, not for where the camera is. */
const SHOTS = [
  // Seeds and waits chosen so the car is DRIVING when the shutter falls. The
  // first version caught a virtual safety car and a crashed car in the gravel,
  // which are interesting frames and useless ones for judging paint.
  { id: 'chase', q: 'circuit=monza&session=race&rolling=1&laps=5&seed=21', cam: 'chase', wait: 16000 },
  { id: 'tv', q: 'circuit=silverstone&session=race&rolling=1&laps=5&seed=5', cam: 'tv', wait: 18000 },
  { id: 'pitlane', q: 'circuit=bahrain&session=qualifying&seed=7', cam: 'trackside', wait: 6000 },
  // Onboard and bumper: the two framings where the car's OWN surface fills the
  // frame, which is where missing panel detail is most obvious and where a
  // track shot cannot tell you anything.
  { id: 'bumper', q: 'circuit=monza&session=race&rolling=1&laps=5&seed=21', cam: 'bumper', wait: 16000 },
  { id: 'cockpit', q: 'circuit=monza&session=race&rolling=1&laps=5&seed=21', cam: 'onboard-t', wait: 16000 },
];

function chromePath(): string {
  const c = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter((p): p is string => !!p);
  for (const p of c) if (existsSync(p)) return p;
  throw new Error('no Chrome found; set CHROME_PATH');
}

async function main(): Promise<void> {
  await mkdir(OUT_DIR, { recursive: true });
  if (process.env.LOOK_SKIP_BUILD !== '1') {
    console.log('building...');
    await build({ logLevel: 'warn' });
  }
  const server: PreviewServer = await preview({
    preview: { port: 0, host: '127.0.0.1' }, logLevel: 'warn',
  });
  const addr = server.httpServer.address();
  if (!addr || typeof addr === 'string') throw new Error('vite gave no port');

  const browser: Browser = await puppeteer.launch({
    executablePath: chromePath(), headless: false, defaultViewport: null,
    protocolTimeout: 15 * 60_000,
    args: ['--window-size=1700,1060', '--window-position=0,0', '--hide-scrollbars',
      '--autoplay-policy=no-user-gesture-required'],
  });
  const page: Page = await browser.newPage();
  page.setDefaultTimeout(300_000);
  // DPR 2, because that is what the reporting machine renders at and a shot at
  // DPR 1 hides exactly the aliasing the reports are about.
  await page.setViewport({ width: 1680, height: 1000, deviceScaleFactor: 2 });
  await page.bringToFront();

  for (const shot of SHOTS) {
    // `quality=high` is FORCED. The adaptive tier exists to protect the frame
    // rate on the machine it is running on, and it is doing its job — but a
    // contact sheet of the LOOK has to photograph the look, not whatever the
    // policy settled on while a screenshot harness was also running.
    await page.goto(`http://127.0.0.1:${addr.port}/?${shot.q}&quality=high`,
      { waitUntil: 'load', timeout: 180_000 });
    await page.waitForFunction(
      "!!window.__game && window.__game.screen === 'racing'",
      { timeout: 300_000, polling: 250 });
    await new Promise((r) => setTimeout(r, shot.wait));
    await page.evaluate(`(() => {
      const g = window.__game;
      if (g.renderer && g.renderer.director) g.renderer.director.setMode('${shot.cam}');
    })()`);
    await new Promise((r) => setTimeout(r, 2500));
    await page.evaluate('window.__game.clock.paused = true');
    await new Promise((r) => setTimeout(r, 600));

    const sky = await page.evaluate('window.__game.renderer.environmentSource');
    await page.screenshot({ path: resolve(OUT_DIR, `${shot.id}.png`) as `${string}.png` });
    console.log(`  shot ${shot.id.padEnd(14)} sky=${sky}`);
  }

  await browser.close();
  await server.close();
  console.log(`\nok — ${SHOTS.length} shots in look-out/`);
}

void main();
