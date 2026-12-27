/**
 * House fronts -> <work>/<set>-{colour,pack}.rgb, one bay under another: see facades.page.js.
 *   node tools/world/facades.mjs <downloads> <work> [set...]
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { serve } from './server.mjs';

const [downloads, work, ...only] = process.argv.slice(2);
const SIZE = 512, PORT = Number(process.env.PORT ?? 5464);
mkdirSync(work, { recursive: true });
const server = await serve(PORT, downloads), browser = await chromium.launch();
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('page error', e.message));
page.on('console', (m) => { if (m.type() === 'error') console.log(m.text().slice(0, 600)); });
await page.goto(`http://127.0.0.1:${PORT}/tools/facades.html`);
await page.waitForFunction(() => window.ready);
const sets = await page.evaluate(() => window.sets);
for (const [set, bays] of Object.entries(sets)) {
  if (only.length && !only.includes(set)) continue;
  const all = { colour: [], pack: [] };
  for (const bay of bays) {
    const r = await page.evaluate(([s, b, n]) => window.bake(s, b, n), [set, bay, SIZE]);
    for (const k of Object.keys(all)) all[k].push(Buffer.from(r[k], 'base64'));
  }
  for (const [k, v] of Object.entries(all)) writeFileSync(`${work}/${set}-${k}.rgb`, Buffer.concat(v));
  writeFileSync(`${work}/${set}.json`, JSON.stringify({ size: SIZE, bays }));
  console.log(set, bays.length, 'bays');
}
await browser.close(); server.close();
