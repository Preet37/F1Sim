/**
 * Pictures of the people, from the viewer. Needs Vite running.
 *
 *   node tools/people/shoot.cjs <out.png> "<query>" [from:step:count]      one still, or a strip of frames
 *
 * `PORT` (5241), `W` and `H` (1280x720), `COLS` for the strip.
 */
const { chromium } = require('playwright');
(async () => {
  const [out, query, strip] = process.argv.slice(2), W = +(process.env.W || 1280), H = +(process.env.H || 720), b = await chromium.launch(), p = await b.newPage({ viewport: { width: W, height: H } });
  p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GL Driver|GPU stall/.test(m.text())) console.log(m.text().slice(0, 700)); });
  const [from, step, count] = strip ? strip.split(':').map(Number) : [0, 0, 1];
  await p.goto(`http://localhost:${process.env.PORT || 5241}/tools/people/view.html?${query}${/(^|&)t=/.test(query) ? '' : '&t=' + from}`); await p.waitForFunction(() => document.title === 'ready', { timeout: 180000 });
  if (!strip) { await p.screenshot({ path: out }); await b.close(); return; }
  const shots = []; for (let i = 0; i < count; i++) { await p.evaluate((t) => window.view.to(t), from + i * step); shots.push((await p.screenshot({ type: 'jpeg', quality: 92 })).toString('base64')); }
  const cols = +(process.env.COLS || Math.min(count, 6)), s = await b.newPage({ viewport: { width: cols * W, height: Math.ceil(count / cols) * H } });
  await s.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(${cols},${W}px)">${shots.map((x) => `<img style="display:block" src="data:image/jpeg;base64,${x}">`).join('')}`); await s.screenshot({ path: out }); await b.close();
})();
