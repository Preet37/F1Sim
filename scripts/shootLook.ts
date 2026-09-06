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
  // The start lights, from behind pole. Standing start (no rolling=1), caught
  // during the countdown before lights out.
  { id: 'gridstart', q: 'circuit=bahrain&session=race&laps=5&seed=4', cam: 'chase', wait: 900, onGrid: true },
  { id: 'chase', q: 'circuit=monza&session=race&rolling=1&laps=5&seed=21', cam: 'chase', wait: 16000 },
  { id: 'tv', q: 'circuit=silverstone&session=race&rolling=1&laps=5&seed=5', cam: 'tv', wait: 18000 },
  { id: 'pitlane', q: 'circuit=bahrain&session=qualifying&seed=7', cam: 'trackside', wait: 6000 },
  // The Bahrain horizon, from the track, which is the framing the desert
  // skyline exists for and the one the reference frame is shot from.
  { id: 'desert', q: 'circuit=bahrain&session=race&rolling=1&laps=5&seed=13', cam: 'chase', wait: 20000 },
  { id: 'desert-tv', q: 'circuit=bahrain&session=race&rolling=1&laps=5&seed=31', cam: 'tv', wait: 24000 },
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

  /**
   * Is the player still racing, rather than parked in a gravel trap?
   *
   * Six contact sheets in a row came back showing a wrecked car against a
   * barrier under a virtual safety car, because issue #26's attrition rate puts
   * a lap-one retirement well inside the odds and the harness photographed
   * whatever it found. A wreck is a perfectly interesting frame and a useless
   * one for judging how the game LOOKS — the car is stationary, the camera is
   * pointing at a fence, and half the shot is a race-control banner.
   */
  const stillRacing = async (): Promise<boolean> => page.evaluate(`(() => {
    const e = window.__game && window.__game.engine;
    if (!e) return false;
    const car = e.playerCar;
    if (!car || car.retired) return false;
    // speedMs, not speed. The first version of this check asked for a property
    // that does not exist, got undefined, compared it against 12 and concluded
    // the player was stationary every single time: four retries per shot, all
    // rejected, and the harness photographed the last one anyway. A predicate
    // that is always false is worse than no predicate.
    // (No backticks in this comment. It lives inside a template literal.)
    return !!car.physics && car.physics.speedMs > 12;
  })()`) as Promise<boolean>;

  for (const shot of SHOTS) {
    // `quality=high` is FORCED. The adaptive tier exists to protect the frame
    // rate on the machine it is running on, and it is doing its job — but a
    // contact sheet of the LOOK has to photograph the look, not whatever the
    // policy settled on while a screenshot harness was also running.
    // Up to four seeds before giving up and shooting whatever there is. The
    // seed is appended rather than replacing the one in `q`, and the LAST
    // occurrence of a query key wins, so this needs no string surgery.
    let attempt = 0;
    for (; attempt < 4; attempt++) {
      const seed = attempt === 0 ? '' : `&seed=${101 + attempt * 37}`;
      await page.goto(`http://127.0.0.1:${addr.port}/?${shot.q}&quality=high${seed}`,
        { waitUntil: 'load', timeout: 180_000 });
      await page.waitForFunction(
        "!!window.__game && window.__game.screen === 'racing'",
        { timeout: 300_000, polling: 250 });
      await new Promise((r) => setTimeout(r, shot.wait));
      if ((shot as { onGrid?: boolean }).onGrid || await stillRacing()) break;

      /**
       * THE PLAYER'S CAR CRASHES BECAUSE NOBODY IS DRIVING IT.
       *
       * This is not issue #26 and it is not a bug: `probe:attrition` measures
       * Bahrain at 20.0/20 cars surviving, so the FIELD is fine. What happens
       * here is that `rolling=1` releases the player's car at racing speed with
       * no human at the controls, so it travels in a straight line until the
       * first corner and then into a barrier. Six contact sheets in a row were
       * photographs of that.
       *
       * The game already has the answer built in — the retirement sheet offers
       * "Watch the race", which hands the camera to a car that IS being driven.
       * Pressing it is exactly what a player would do, and it is the only way
       * this harness gets to photograph a moving car.
       */
      const spectated = await page.evaluate(`(() => {
        const nodes = Array.from(document.querySelectorAll('button, .btn'));
        const hit = nodes.find((n) => /watch the race/i.test(n.textContent || ''));
        if (!hit) return false;
        hit.click();
        return true;
      })()`) as boolean;
      if (spectated) {
        await new Promise((r) => setTimeout(r, 3500));
        if ((shot as { onGrid?: boolean }).onGrid || await stillRacing()) break;
      }
      console.log(`  ${shot.id}: player not running, retrying with another seed`);
    }
    await page.evaluate(`(() => {
      const g = window.__game;
      if (g.renderer && g.renderer.director) g.renderer.director.setMode('${shot.cam}');
    })()`);
    if (!(shot as { onGrid?: boolean }).onGrid) {
      await new Promise((r) => setTimeout(r, 2500));
    }
    // Pause FIRST, then settle. The previous order let the car crash during
    // the 2.5s camera settle after a check that had just passed, which is how
    // a shot of a wreck got through a predicate that was working correctly.
    //
    // The grid-start shot is the exception: it has to catch the lights DURING
    // the five-second countdown, so it does not pause (pausing freezes the
    // countdown wherever it happens to be) and it does not wait — the `wait`
    // above already placed it inside the countdown.
    if (!(shot as { onGrid?: boolean }).onGrid) {
      await page.evaluate('window.__game.clock.paused = true');
      await new Promise((r) => setTimeout(r, 1200));
    }

    const sky = await page.evaluate('window.__game.renderer.environmentSource');
    await page.screenshot({ path: resolve(OUT_DIR, `${shot.id}.png`) as `${string}.png` });
    console.log(`  shot ${shot.id.padEnd(14)} sky=${sky}`);
  }

  await browser.close();
  await server.close();
  console.log(`\nok — ${SHOTS.length} shots in look-out/`);
}

void main();
