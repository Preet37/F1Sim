import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build, preview, type PreviewServer } from 'vite';
import puppeteer, { type Browser, type Page } from 'puppeteer-core';

/**
 * THE CAPTURED MATERIALS ARE ACTUALLY BEING SAMPLED, AND SWITCHING THEM OFF
 * PUTS THE RENDERER BACK EXACTLY WHERE IT WAS.
 *
 * ===========================================================================
 * WHAT WENT WRONG, AND WHY A PROBE IS THE ONLY ANSWER TO IT
 * ===========================================================================
 *
 * `scripts/fetchAssets.ts` downloaded five ambientCG CC0 material sets. It
 * recorded them in `public/assets/LICENSES.md`. PROJECT.md listed them as part
 * of the surface work. Every one of those statements was true and the game
 * never sampled a single texel of them, for months, because the one link in
 * the middle — something that tells a browser what filenames arrived — was
 * never written.
 *
 * NOTHING IN THE SUITE COULD HAVE CAUGHT THAT. `probe:grain` measures the road
 * and would have passed either way; the numbers it asserts are about sampling
 * limits, not about which texture is bound. `probe:assets` measures the badge
 * slots. `npm run build` succeeds whether or not a fetch 404s, by design. A
 * feature can be fully written, fully documented and completely inert, and the
 * only thing that finds it is a test that looks at the pixels twice.
 *
 * So this probe shoots ONE frame TWICE and compares the two:
 *
 *   ARM A  `?photo=off` — the load is skipped. `SurfaceDetail` compiles the
 *          program it compiled before captured materials existed.
 *   ARM B  the same URL without it.
 *
 * and asserts two things that are opposites, which is what makes it a test
 * rather than a reporter:
 *
 *   1. THE ROAD MUST DIFFER. If A and B are identical on the asphalt, the
 *      textures are not reaching the shader — which is precisely the failure
 *      that went unnoticed for months. A tiny difference is not enough either:
 *      the threshold is set well above the renderer's own frame-to-frame
 *      noise, measured below.
 *
 *   2. THE SKY MUST NOT. The captured sets are ground materials. If the sky
 *      changes between arms, something global moved — exposure, the
 *      environment probe, the tone curve — and the "improvement" on the road is
 *      partly or wholly a brightness shift, which is the classic way a texture
 *      change flatters itself.
 *
 * ===========================================================================
 * WHY IT COMPARES A THIRD FRAME AGAINST ITSELF FIRST
 * ===========================================================================
 *
 * A difference between two page loads is only evidence if two page loads of
 * the SAME configuration agree. The resolution scaler settles where it settles,
 * the auto-tier policy can promote, weather is seeded but the frame the shot
 * lands on is not perfectly determined. So arm A is shot twice and the
 * A-against-A difference is the NOISE FLOOR; the A-against-B difference has to
 * beat it by a wide margin or the probe fails with the floor printed, rather
 * than passing on a difference that is really just two different frames.
 *
 * Run:
 *     npm run probe:materials
 *     MATERIALS_SKIP_BUILD=1 npm run probe:materials   # iterate faster
 */

const OUT_DIR = resolve('materials-out');

/**
 * Where the shot is taken, and why it is a PRACTICE session rather than a race.
 *
 * The first version of this probe shot a rolling race start and measured a
 * noise floor of 8.7 display levels between two loads of the identical URL —
 * larger than any texture change could ever be, and for an obvious reason once
 * seen: a race is running, so the car is at a different point on the circuit in
 * every shot, and the probe was measuring how far it had driven.
 *
 * A practice session starts with the car STATIONARY IN THE GARAGE. The camera
 * is parked, the car is parked, and the clock is paused below before anything
 * is read back, so two loads of the same URL produce very nearly the same
 * pixels and the floor collapses to the renderer's own scatter — which is what
 * a floor has to be for the signal above it to mean anything.
 *
 * It also happens to be the right shot on its own merits: the pit apron is
 * concrete, the lane is asphalt and the verge beyond it is grass, so three of
 * the five captured sets are on screen at once and close to the camera.
 */
const CIRCUIT = 'bahrain';
const SEED = 7;

/**
 * How much brighter than the noise floor the road difference has to be.
 *
 * Not a tuned number. Three times the floor is the standard "this is signal,
 * not scatter" bar, and the measured margin is far larger than that — see the
 * table the probe prints. If this ever has to be LOWERED to make the probe
 * pass, the correct conclusion is that the textures stopped being sampled, not
 * that the bar was too high.
 */
const ROAD_MARGIN = 3.0;

/**
 * How much the sky is allowed to move between arms, in display levels.
 *
 * Not zero: the two arms are separate page loads with separate GL contexts and
 * the tone-mapped sky is not bit-identical across them. It is small, because
 * anything larger means a global change is being mistaken for a surface one.
 */
const SKY_TOLERANCE = 1.2;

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

interface Shot {
  /** Raw RGBA of the canvas, at its own pixels. */
  data: number[];
  width: number;
  height: number;
  /** How many captured sets the loader resolved. */
  sets: number;
}

/**
 * Mean absolute luma difference over a horizontal band, in display levels.
 *
 * Bands rather than the whole frame because the road and the sky are in known
 * places and mixing them produces a number that describes neither.
 */
function bandDiff(a: Shot, b: Shot, fromY: number, toY: number): number {
  const w = a.width;
  let sum = 0;
  let n = 0;
  const y0 = Math.floor(a.height * fromY);
  const y1 = Math.floor(a.height * toY);
  for (let y = y0; y < y1; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const la = 0.2126 * a.data[i] + 0.7152 * a.data[i + 1] + 0.0722 * a.data[i + 2];
      const lb = 0.2126 * b.data[i] + 0.7152 * b.data[i + 1] + 0.0722 * b.data[i + 2];
      sum += Math.abs(la - lb);
      n++;
    }
  }
  return n ? sum / n : 0;
}

/**
 * Saves the frame as a PNG next to the numbers.
 *
 * PROJECT.md §2: the user tests by looking. A probe that prints 46.7x and no
 * picture has proved that SOMETHING changed on the road, which is not the same
 * claim as "the road looks like a road" — and the second one is the reason any
 * of this was done. The two shots are named so they sort next to each other.
 */
async function savePng(page: Page, name: string): Promise<void> {
  const box = await page.evaluate(`(() => {
    const r = document.querySelector('canvas').getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  })()`) as { x: number; y: number; width: number; height: number };
  const png = await page.screenshot({ clip: box, type: 'png' });
  await writeFile(resolve(OUT_DIR, name), png);
}

async function shoot(page: Page, url: string, tag: string): Promise<Shot> {
  await page.goto(url, { waitUntil: 'load', timeout: 180_000 });
  await page.waitForFunction(
    "!!window.__game && window.__game.screen === 'racing'",
    { timeout: 300_000, polling: 250 },
  );
  // Let the resolution scaler and the auto-tier policy settle. Both move for
  // the first second or so of a session and both change the image.
  await new Promise((r) => setTimeout(r, 4000));

  // Then STOP TIME. Everything that still moves in a parked scene — the crowd,
  // the flags, the marshals, the sky's drift — moves on the sim clock, and all
  // of it lands in the difference between two arms as noise that has nothing to
  // do with what is being measured.
  await page.evaluate(() => {
    const g = (window as unknown as { __game?: { clock?: { paused: boolean } } }).__game;
    if (g?.clock) g.clock.paused = true;
  });
  await new Promise((r) => setTimeout(r, 800));

  // Read back INSIDE the animation frame that drew it: the context has no
  // `preserveDrawingBuffer`, so a read on the next task gets an empty canvas.
  // This is the same constraint `probe:grain` documents.
  return page.evaluate(() => new Promise<Shot>((resolve) => {
    requestAnimationFrame(() => {
      const canvas = document.getElementById('view') as HTMLCanvasElement;
      const scratch = document.createElement('canvas');
      scratch.width = canvas.width;
      scratch.height = canvas.height;
      const ctx = scratch.getContext('2d')!;
      ctx.drawImage(canvas, 0, 0);
      const px = ctx.getImageData(0, 0, scratch.width, scratch.height).data;
      resolve({
        data: Array.from(px),
        width: scratch.width,
        height: scratch.height,
        sets: (window as unknown as { __photoSets?: number }).__photoSets ?? 0,
      });
    });
  })).then((s) => {
    console.log(`  shot ${tag.padEnd(12)} ${s.width}x${s.height}, ${s.sets} captured set(s)`);
    return s;
  });
}

async function main(): Promise<void> {
  await mkdir(OUT_DIR, { recursive: true });
  if (process.env.MATERIALS_SKIP_BUILD !== '1') {
    console.log('building...');
    await build({ logLevel: 'warn' });
  }
  const server: PreviewServer = await preview({
    preview: { port: 0, host: '127.0.0.1' }, logLevel: 'warn',
  });
  const addr = server.httpServer.address();
  if (!addr || typeof addr === 'string') throw new Error('vite gave no port');
  const base = `http://127.0.0.1:${addr.port}/`;

  const browser: Browser = await puppeteer.launch({
    executablePath: chromePath(),
    headless: false,
    protocolTimeout: 20 * 60_000,
    defaultViewport: null,
    args: [
      '--window-size=1280,800', '--window-position=0,0', '--hide-scrollbars',
      '--autoplay-policy=no-user-gesture-required',
      '--disable-backgrounding-occluded-windows',
      '--disable-renderer-backgrounding',
      '--disable-background-timer-throttling',
    ],
  });
  const page: Page = await browser.newPage();
  page.setDefaultTimeout(300_000);
  await page.bringToFront();

  const q = `circuit=${CIRCUIT}&session=practice&duration=600&seed=${SEED}&quality=high`;
  const withPhoto = `${base}?${q}`;
  const without = `${base}?${q}&photo=off`;

  // Order matters only in that the two OFF arms are not adjacent, so a slow
  // warm-up on the very first load cannot masquerade as the noise floor.
  const offA = await shoot(page, without, 'photo=off A');
  await savePng(page, 'a-procedural-only.png');
  const on = await shoot(page, withPhoto, 'photo=on');
  await savePng(page, 'b-captured-materials.png');
  const offB = await shoot(page, without, 'photo=off B');

  await browser.close();
  await server.close();

  if (offA.width !== on.width || offA.height !== on.height
    || offB.width !== on.width || offB.height !== on.height) {
    console.error('FAIL  the three shots are different sizes; the resolution '
      + 'scaler settled differently and nothing below can be compared.');
    process.exitCode = 1;
    return;
  }

  // The ground is the bottom third of the frame and the sky the top fifth.
  // Crude, and deliberately so: this probe is asking whether a texture is bound
  // at all, not measuring it, and an occlusion-correct road mask (which
  // `probe:grain` does build) would be answering a different question.
  const roadFloor = bandDiff(offA, offB, 0.66, 1.0);
  const roadSignal = bandDiff(offA, on, 0.66, 1.0);
  const skyFloor = bandDiff(offA, offB, 0.0, 0.2);
  const skySignal = bandDiff(offA, on, 0.0, 0.2);

  const rows = [
    ['band', 'off vs off (floor)', 'off vs on (signal)', 'ratio'],
    ['road', roadFloor.toFixed(3), roadSignal.toFixed(3),
      roadFloor > 0 ? (roadSignal / roadFloor).toFixed(1) + 'x' : 'inf'],
    ['sky', skyFloor.toFixed(3), skySignal.toFixed(3),
      skyFloor > 0 ? (skySignal / skyFloor).toFixed(1) + 'x' : 'inf'],
  ];
  console.log('');
  for (const r of rows) console.log('  ' + r.map((c) => c.padEnd(20)).join(''));
  console.log('');

  const failures: string[] = [];

  if (on.sets === 0) {
    failures.push(
      'no captured sets resolved. Either public/assets/materials/ is absent — '
      + 'run `npx tsx scripts/fetchAssets.ts` — or manifest.json was never '
      + 'written, which is the exact failure this probe exists for: run '
      + '`npx tsx scripts/writeMaterialManifest.ts`.');
  }
  if (roadSignal < roadFloor * ROAD_MARGIN) {
    failures.push(
      `the road is the SAME with and without the captured materials: signal `
      + `${roadSignal.toFixed(3)} against a floor of ${roadFloor.toFixed(3)} `
      + `(needs ${ROAD_MARGIN}x). The textures are loaded and not sampled.`);
  }
  if (skySignal > SKY_TOLERANCE) {
    failures.push(
      `the SKY moved by ${skySignal.toFixed(3)} display levels between arms. `
      + `The captured sets are ground materials and cannot legitimately change `
      + `the sky, so some of the road difference above is a global exposure or `
      + `tone-curve shift rather than a surface one.`);
  }

  await writeFile(resolve(OUT_DIR, 'result.json'), JSON.stringify(
    { roadFloor, roadSignal, skyFloor, skySignal, sets: on.sets, failures }, null, 2));

  if (failures.length) {
    console.error('FAILED');
    for (const f of failures) console.error('  - ' + f);
    process.exitCode = 1;
  } else {
    console.log(`ok — captured materials are being sampled (${on.sets} sets, `
      + `road ${(roadSignal / (roadFloor || 1e-6)).toFixed(0)}x the noise floor) `
      + `and switching them off changes nothing else.`);
  }
}

void main();
