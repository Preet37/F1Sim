// node tools/pit/shoot.cjs out-dir [port] < shots.json
// shots.json: { w, h, query, shots: [{ name, t, eye: [x,y,z], at: [x,y,z], fov }] }
const { chromium } = require('playwright');
const fs = require('fs');
const out = process.argv[2], port = process.argv[3] || 5173, plan = JSON.parse(fs.readFileSync(0, 'utf8'));
(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try {
    const p = await b.newPage({ viewport: { width: plan.w || 1600, height: plan.h || 900 } });
    p.setDefaultTimeout(110000);
    p.on('pageerror', (e) => console.log('ERR', e.message));
    p.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text().slice(0, 400)); });
    await p.goto(`http://127.0.0.1:${port}/tools/pit/view.html?${plan.query || ''}`);
    await p.waitForFunction(() => window.shot);
    await p.evaluate(() => new Promise((r) => setTimeout(r, 2500)));
    fs.mkdirSync(out, { recursive: true });
    for (const s of plan.shots) {
      const url = await p.evaluate((s) => { const st = window.shot(s.t, s.eye, s.at, s.fov); window.__st = st; return window.stage.canvas.toDataURL('image/png'); }, s);
      fs.writeFileSync(`${out}/${s.name}.png`, Buffer.from(url.split(',')[1], 'base64'));
    }
    console.log('stop', await p.evaluate(() => window.__st));
  } finally { await b.close(); }
})();
