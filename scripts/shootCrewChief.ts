import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build, preview, type PreviewServer } from 'vite';
import puppeteer, { type Browser, type Page } from 'puppeteer-core';

/**
 * Contact sheet of the pit stop study screen, at each of its four cameras.
 *
 * The route is walked by CLICKING THE BUTTONS a player would click — Paddock,
 * Into the garage, Watch a pit stop — rather than by a deep link, because the
 * thing most likely to break about this screen is not the screen, it is the way
 * in to it. `GarageScene.ts`, `PressConference.ts` and `Podium.ts` were all
 * fully built, correct, and unreachable for months (issues #13 and #38); a
 * harness that jumps straight to the screen would have been perfectly happy
 * throughout.
 *
 *     npm run shoot:crewchief
 *     CREW_SKIP_BUILD=1 npm run shoot:crewchief
 */

const OUT_DIR = resolve('crew-out');

function chromePath(): string {
  const candidates = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].filter((p): p is string => !!p);
  for (const p of candidates) if (existsSync(p)) return p;
  throw new Error('no Chrome found; set CHROME_PATH');
}

/**
 * Clicks the first clickable whose visible text matches, or throws saying so.
 *
 * Matches on a PREFIX rather than equality, because several controls carry a
 * trailing keyboard hint in their own element — the intro's skip button reads
 * "SkipESC" once the DOM is flattened — and an exact match fails on those in a
 * way that looks like the button is missing rather than differently labelled.
 */
async function clickText(page: Page, text: string): Promise<void> {
  const found = await page.evaluate((want: string) => {
    // The main menu's entries are TILES rather than buttons — see `showMenu`,
    // where each is `{ name, figure, description, onSelect }` — so the search
    // has to cover them, and it has to match on the tile's NAME rather than on
    // the whole tile, whose text also carries the figure and the description.
    const nodes = Array.from(document.querySelectorAll(
      'button, .btn, [role="button"], .nav-item, .tab, .tile, [class*="tile"]'));
    const hit = nodes.find((n) => {
      const t = (n.textContent ?? '').trim();
      if (t === want || t.startsWith(want)) return true;
      // A tile: match its heading, whatever the heading element is called.
      const head = n.querySelector('h1, h2, h3, h4, [class*="name"], [class*="title"]');
      return !!head && (head.textContent ?? '').trim() === want;
    }) as HTMLElement | undefined;
    if (!hit) {
      return { ok: false, saw: nodes.map((n) => (n.textContent ?? '').trim()).slice(0, 40) };
    }
    hit.click();
    return { ok: true, saw: [] as string[] };
  }, text);
  if (!found.ok) {
    throw new Error(`no button "${text}". The screen offered: ${found.saw.join(' | ')}`);
  }
  await new Promise((r) => setTimeout(r, 700));
}

async function main(): Promise<void> {
  await mkdir(OUT_DIR, { recursive: true });
  if (process.env.CREW_SKIP_BUILD !== '1') {
    console.log('building...');
    await build({ logLevel: 'warn' });
  }
  const server: PreviewServer = await preview({
    preview: { port: 0, host: '127.0.0.1' }, logLevel: 'warn',
  });
  const addr = server.httpServer.address();
  if (!addr || typeof addr === 'string') throw new Error('vite gave no port');

  const browser: Browser = await puppeteer.launch({
    executablePath: chromePath(),
    headless: false,
    protocolTimeout: 10 * 60_000,
    defaultViewport: null,
    args: ['--window-size=1440,1000', '--window-position=0,0', '--hide-scrollbars'],
  });
  const page: Page = await browser.newPage();
  page.setDefaultTimeout(120_000);
  await page.setViewport({ width: 1400, height: 940, deviceScaleFactor: 2 });
  await page.bringToFront();

  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('requestfailed', () => { /* optional assets 404 by design */ });
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const t = m.text();
    // `public/brand/` is gitignored and empty by design — every branded slot
    // is a file that is ALLOWED not to be there, and the loader treats a 404 as
    // the normal case (issue #36). Failing a shoot on them would mean the
    // harness only passes on a machine carrying third-party artwork.
    if (t.includes('404') || t.includes('/brand/')) return;
    errors.push(t);
  });

  await page.goto(`http://127.0.0.1:${addr.port}/`, { waitUntil: 'load' });
  await page.waitForFunction('!!window.__game', { timeout: 60_000 });
  await new Promise((r) => setTimeout(r, 1500));

  // The opening titles are in front of the menu on a cold load. They have a
  // skip from the first frame by design; press it rather than waiting it out.
  // Escape, not a click: `IntroSequence` binds the skip to a keydown on
  // `window` as well as to the button, and the keyboard path is the one that
  // does not depend on where the button happens to be in the layout.
  await page.keyboard.press('Escape');
  await new Promise((r) => setTimeout(r, 1500));
  // `textContent`, not `innerText`: the latter is layout-dependent and returns
  // empty for a screen mid-transition, which reads as "the button is not there"
  // when it is simply not laid out yet.

  // FIRST RUN. A clean browser profile has no saved identity, so the game opens
  // on the helmet designer rather than on the menu (issue #20). Every automated
  // walk of this game from a fresh profile has to get past it first, and it is
  // one button.
  const firstRun = await page.evaluate(
    `(document.body.textContent || '').includes('Start driving')`) as boolean;
  if (firstRun) {
    console.log('  first run: taking the default helmet');
    await clickText(page, 'Start driving');
    await new Promise((r) => setTimeout(r, 1500));
  }

  console.log('walking: Paddock > Into the garage > Watch a pit stop');
  console.log('  menu offers: ' + await page.evaluate(`(() => Array.from(
    document.querySelectorAll('button, .btn, .nav-item, .tab'))
    .map(n => n.textContent.trim()).filter(Boolean).slice(0, 30).join(' | '))()`));
  await clickText(page, 'Paddock');
  await clickText(page, 'Into the garage');
  await clickText(page, 'Watch a pit stop');

  const screen = await page.evaluate('window.__game.screen');
  if (screen !== 'crew-chief') {
    throw new Error(`the route did not land on crew-chief; screen is "${screen}"`);
  }
  console.log('  landed on crew-chief');

  // Let the stop run so the bars have something in them, then park it.
  await new Promise((r) => setTimeout(r, 3500));

  const cameras = ['Three-quarter', 'Overhead', 'Driver’s view', 'Left front'];
  for (const cam of cameras) {
    await clickText(page, cam);
    // Replay from the top at quarter speed and catch it mid-stop, which is the
    // only moment worth photographing: at rest everybody is standing still.
    await clickText(page, 'Replay');
    await new Promise((r) => setTimeout(r, 900));
    const file = cam.toLowerCase().replace(/[^a-z]+/g, '-') + '.png';
    await page.screenshot({ path: resolve(OUT_DIR, file) as `${string}.png` });
    console.log(`  shot ${file}`);
  }

  await browser.close();
  await server.close();

  if (errors.length) {
    console.error('\nconsole errors during the walk:');
    for (const e of errors.slice(0, 10)) console.error('  ' + e);
    process.exitCode = 1;
  } else {
    console.log(`\nok — ${cameras.length} shots in crew-out/`);
  }
}

void main();
