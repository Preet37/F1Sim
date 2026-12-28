/**
 * The small pictures a player picks a face from: `public/assets/story/people/you-<id>.webp`.
 * Needs Vite running, as `shoot.cjs` does.
 *
 *   node tools/people/faces.cjs [id,id…]
 */
const { chromium } = require('playwright'), { writeFileSync } = require('fs'), { join } = require('path');
const LOOKS = { a: 'messy copper', b: 'curls black', c: 'tied black', d: 'tied darkbrown', e: 'messy blond', f: 'crop black', g: 'messy black', h: 'crop darkbrown' };       // DRIVER_LOOKS in src/story/people/driver.ts
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 512, height: 512 } }), one = await b.newPage();
  for (const id of (process.argv[2] || Object.keys(LOOKS).join()).split(',')) {
    const [hair, dye] = LOOKS[id].split(' ');
    await p.goto(`http://localhost:${process.env.PORT || 5241}/tools/people/view.html?who=you&f=${id}&hair=${hair}&dye=${dye}&plain=1&shot=close&yaw=16&d=.70&drop=.045&t=1`); await p.waitForFunction(() => document.title === 'ready', { timeout: 180000 });
    const png = (await p.screenshot()).toString('base64');
    const url = await one.evaluate(async (src) => { const im = new Image(); im.src = 'data:image/png;base64,' + src; await im.decode(); const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, 256, 256); return c.toDataURL('image/webp', 0.86); }, png);
    writeFileSync(join(__dirname, '../../public/assets/story/people', `you-${id}.webp`), Buffer.from(url.split(',')[1], 'base64')); console.log(id);
  }
  await b.close();
})();
