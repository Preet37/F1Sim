/**
 * The flat portraits of the menus, `public/assets/people/<id>.webp`, taken of the people themselves: for those who
 * were never in `portrait_cast.py`. Clothes in a team's colours are taken three times, in black, with the first
 * colour white and with the second, and `<id>-team.webp` is what each of the two adds (`src/ui/people/Portrait.ts`).
 * Needs Vite running, as `shoot.cjs` does.
 * `AT` is the moment it is taken, in seconds (1.2), for somebody who blinks just then.
 *
 *   node tools/people/flat.cjs <id,id…>
 */
const { chromium } = require('playwright'), { writeFileSync } = require('fs'), { join } = require('path');
const W = 576, H = 648, TEAM = new Set(['engineer']), LEFT = new Set(['engineer', 'tabloid']);
(async () => {
  const b = await chromium.launch(), one = await b.newPage();
  for (const id of process.argv[2].split(',')) {
    const take = async (team) => {
      const p = await b.newPage({ viewport: { width: W, height: H } });
      await p.goto(`http://localhost:${process.env.PORT || 5241}/tools/people/view.html?who=${id}&flat=1&plain=1&turned=${LEFT.has(id) ? -22 : 22}&stand=hang&look=none&t=${process.env.AT || 1.2}${team ? '&team=' + team : ''}`); await p.waitForFunction(() => document.title === 'ready', { timeout: 180000 });
      const png = await p.evaluate(() => document.querySelector('canvas').toDataURL('image/png')); await p.close(); return png;
    };
    const shots = TEAM.has(id) ? [await take('000000:000000::'), await take('ffffff:000000::'), await take('000000:ffffff::')] : [await take('')];
    const urls = await one.evaluate(async ([shots, W, H]) => {
      const sheet = (w) => { const c = document.createElement('canvas'); c.width = w; c.height = H; return c; }, light = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }, byte = (v) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
      const small = []; for (const src of shots) { const im = new Image(); im.src = src; await im.decode(); const c = sheet(W), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, W, H); small.push(c); }
      const out = [small[0].toDataURL('image/webp', 0.76)]; if (small.length === 1) return out;
      const [none, first, second] = small.map((c) => c.getContext('2d').getImageData(0, 0, W, H).data), c = sheet(W * 2), g = c.getContext('2d'), page = g.createImageData(W * 2, H);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; [first, second].forEach((d, k) => { const j = (y * W * 2 + x + k * W) * 4; for (let n = 0; n < 3; n++) page.data[j + n] = none[i + 3] < 8 ? 0 : byte(Math.max(0, light(d[i + n]) - light(none[i + n]))); page.data[j + 3] = 255; }); }
      g.putImageData(page, 0, 0); out.push(c.toDataURL('image/webp', 0.80)); return out;
    }, [shots, W, H]);
    urls.forEach((u, k) => { const data = Buffer.from(u.split(',')[1], 'base64'); writeFileSync(join(__dirname, '../../public/assets/people', id + (k ? '-team' : '') + '.webp'), data); console.log(id + (k ? '-team' : ''), data.length); });
  }
  await b.close();
})();
