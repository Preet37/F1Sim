/**
 * Plays the game the way a person does: real page, real key / gamepad / touch
 * events, real HUD, on a virtual clock.
 *
 * WHY. Every other harness here drives the engine or a copy of the input path.
 * This one opens the shipped page, presses keys, and writes down what happened
 * to the player: lap times, spins, trips off the road, contacts, what the race
 * did at the flag. Screenshots are taken along the way.
 *
 * The clock is virtual so a machine with no GPU measures the GAME rather than
 * its own rasteriser: each animation frame advances exactly 1/FPS seconds, and
 * frames nobody photographs are simulated but not drawn.
 *
 *   node scripts/play.mjs --url http://localhost:5190 --circuit monza --laps 3
 *     --driver clumsy|novice|steady|sharp|idle   --input keyboard|gamepad|touch
 *     --wet 0.8  --seed 7  --fps 60  --shots 20  --out look-out/run  --assists default|off|on
 *     --max 900 (sim seconds)  --session race|practice|qualifying  --query "quality=high"
 */
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const arg = (k, d) => {
  const i = process.argv.indexOf('--' + k);
  return i < 0 ? d : process.argv[i + 1];
};
const URL_ = arg('url', 'http://localhost:5190');
const circuit = arg('circuit', 'monza');
const laps = Number(arg('laps', 2));
const session = arg('session', 'race');
const driver = arg('driver', 'steady');
const input = arg('input', 'keyboard');
const wet = arg('wet', '');
const seed = arg('seed', '7');
const fps = Number(arg('fps', 60));
const shots = Number(arg('shots', 0));
const maxS = Number(arg('max', 1200));
const out = arg('out', '');
const extra = arg('query', '');
const settings = arg('settings', '');
const trace = Number(arg('trace', 0));
const chrome = process.env.CHROME_PATH
  ?? ['/opt/pw-browsers/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome']
    .find((p) => existsSync(p));
if (out) mkdirSync(out, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: chrome, headless: true,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist', '--mute-audio', input === 'touch' ? '--touch-events=enabled' : '--mute-audio'],
  defaultViewport: { width: 1280, height: 720, hasTouch: input === 'touch', isMobile: false },
  protocolTimeout: 3_600_000,
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('uncaught: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

await page.evaluateOnNewDocument((s) => {
  // Virtual clock.
  let t = 0; let q = []; let id = 0; let on = false;
  const rNow = performance.now.bind(performance);
  const rRaf = window.requestAnimationFrame.bind(window);
  performance.now = () => (on ? t : rNow());
  window.requestAnimationFrame = (f) => {
    if (!on) return rRaf(f);
    q.push(f); return ++id;
  };
  window.__vclock = {
    start() { t = rNow(); on = true; },
    now: () => t,
    frame(ms) { t += ms; const c = q; q = []; for (const f of c) f(t); },
  };
  if (s) {
    const cur = JSON.parse(localStorage.getItem('f1sim.settings') ?? '{}');
    localStorage.setItem('f1sim.settings', JSON.stringify({ ...cur, ...JSON.parse(s) }));
  }
}, settings);

const qs = new URLSearchParams({ circuit, session, laps: String(laps), seed, quality: 'low' });
if (wet) qs.set('wet', wet);
for (const [k, v] of new URLSearchParams(extra)) qs.set(k, v);
await page.goto(`${URL_}/?${qs}`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__game?.screen === 'racing', { timeout: 180_000 });

await page.evaluate(({ driver, input, fps, trace }) => {
  const g = window.__game;
  const vc = window.__vclock;
  const realRender = g.renderer.render.bind(g.renderer);
  let draw = false;
  g.renderer.render = (dt, alpha, e, f) => {
    if (draw) return realRender(dt, alpha, e, f);
    g.renderer.updateRenderPoses(e, alpha);
    // The camera has springs in it: left alone between photographs it would be
    // caught half way through a move no player ever sees.
    g.renderer.director.update(dt, f, e.track, e.world);
  };
  if (g.audio?.update) g.audio.update = () => {};
  vc.start();
  // The loop is currently parked on a REAL frame; it re-queues on ours.
  const SKILL = {
    // reaction s, fraction of the car's cornering speed they dare use,
    // how early they brake (m margin), steering deadband (m at the aim point)
    novice: { react: 0.28, pace: 0.80, margin: 25, dead: 0.95, noise: 0.5 },
    steady: { react: 0.22, pace: 0.90, margin: 12, dead: 0.65, noise: 0.25 },
    // Never driven it before: late on everything, steers at where the line is
    // rather than where the car is going, and brakes only when it goes red.
    clumsy: { react: 0.32, pace: 1.0, margin: -4, dead: 1.1, noise: 0.8, ahead: 0.35 },
    sharp: { react: 0.17, pace: 0.97, margin: 4, dead: 0.45, noise: 0.1 },
  }[driver];
  const down = new Set();
  const key = (k, want) => {
    if (want === down.has(k)) return;
    if (want) down.add(k); else down.delete(k);
    const ev = new KeyboardEvent(want ? 'keydown' : 'keyup', { key: k, bubbles: true, cancelable: true });
    Object.defineProperty(ev, 'timeStamp', { value: vc.now() });
    window.dispatchEvent(ev);
    if (want) st.presses[k] = (st.presses[k] ?? 0) + 1;
  };
  const pad = { axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
    connected: true, id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', index: 0, mapping: 'standard', timestamp: 0 };
  if (input === 'gamepad') navigator.getGamepads = () => [pad, null, null, null];
  const canvas = document.getElementById('view');
  const fingers = new Map();
  const touch = (type, id, x, y) => {
    const T = new Touch({ identifier: id, target: canvas, clientX: x, clientY: y });
    if (type === 'touchend') fingers.delete(id); else fingers.set(id, T);
    canvas.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true,
      touches: [...fingers.values()], targetTouches: [...fingers.values()], changedTouches: [T] }));
  };
  const tState = { steer: false, thr: false, brk: false };
  const st = { presses: {}, spins: 0, off: 0, offS: 0, wall: 0, rev: 0, trace: [], events: [], stoppedS: 0, crossMax: 0 };
  const delay = [];
  let lastSpin = -99, wasOff = false, lastSteerSign = 0, noise = 0;
  window.__st = st;
  const V = { x: 0, y: 0, set(a, b) { this.x = a; this.y = b; return this; } };
  const drive = () => {
    const e = g.engine; const car = e?.playerCar;
    if (!car || car.retired || driver === 'idle') return;
    const tr = e.track; const p = car.physics; const v = p.speedMs;
    noise = noise * 0.98 + (Math.random() - 0.5) * 0.12 * SKILL.noise;
    // Where the driver is aiming: a point on the coloured line ahead.
    const look = 6 + v * 0.56;
    tr.racingLineAt(car.s + look, V);
    const dx = V.x - p.position.x, dz = V.y - p.position.y;
    const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
    // Lateral miss at the aim point if the car keeps turning as it is now.
    const yaw = -(p.yawRate ?? 0); // +z ahead, +x is LEFT in this world
    const across = -(dx * fz - dz * fx);
    const along = dx * fx + dz * fz;
    const predicted = 0.5 * yaw * (along / Math.max(v, 4)) ** 2 * v;
    const err = across - predicted * (SKILL.ahead ?? 1) + noise * Math.min(1, v / 40);
    // Fastest speed from which every corner in view is still makeable.
    // Read off the car itself, as a player reads the colour of the line.
    const cap = { mu: 0.87 * p.spec.baseMu * Math.min(p.frontTires.grip, p.rearTires.grip) * (p.surfaceGripNow ?? 1),
      cl: p.spec.clBase, cd: p.spec.cdBase, massKg: p.totalMassKg, maxBrakeForceN: p.spec.maxBrakeForceN, maxSpeedMs: 96 };
    let vmax = 200;
    for (let d = 0; d < 320; d += 5) {
      const vt = tr.corneringSpeedForCar(tr.indexAt(car.s + d), cap) * SKILL.pace;
      const a = tr.brakingDecelForCar((v + vt) * 0.5, cap) * 0.75;
      vmax = Math.min(vmax, Math.sqrt(vt * vt + 2 * a * Math.max(0, d - SKILL.margin)));
    }
    delay.push({ t: vc.now(), err, over: v - vmax, across, along, v });
    let o = null;
    while (delay.length && delay[0].t <= vc.now() - SKILL.react * 1000) o = delay.shift();
    if (!o) return;
    const lapHeld = e.started;
    const wantBrake = o.over > 2;
    const wantThr = lapHeld ? o.over < 0 : false;
    st.cmd = o;
    if (input === 'keyboard') {
      const db = SKILL.dead * (0.6 + v / 90);
      key('ArrowRight', o.err > db);
      key('ArrowLeft', o.err < -db);
      key('ArrowUp', wantThr);
      key('ArrowDown', wantBrake && v > 3);
    } else {
      // An analogue hand: proportional to the angle, quantised by nothing.
      const cur = 2 * o.across / Math.max(o.across ** 2 + o.along ** 2, 1);
      // What full stick is worth here, and the stick's own curve undone.
      const maxK = Math.min(0.13, 0.9 * cap.mu * (9.81 + cap.cl * v * v / cap.massKg) / Math.max(v * v, 1));
      const need = Math.min(1, Math.abs(cur) / maxK);
      const stick = Math.max(-1, Math.min(1, Math.sign(cur) * need ** 0.75 + noise * 0.05));
      if (input === 'gamepad') {
        pad.axes[0] = stick; pad.timestamp = vc.now();
        const T = pad.buttons[7], B = pad.buttons[6];
        T.value = wantThr ? 1 : 0; T.pressed = wantThr; B.value = wantBrake ? Math.min(1, o.over / 6) : 0; B.pressed = wantBrake;
      } else {
        const R = g.input.joystickOffset.radius, cx = 200, cy = 560;
        if (!tState.steer) { touch('touchstart', 1, cx, cy); tState.steer = true; }
        touch('touchmove', 1, cx + stick * R, cy);
        if (wantThr !== tState.thr) { touch(wantThr ? 'touchstart' : 'touchend', 2, 1150, 600); tState.thr = wantThr; }
        if (wantBrake !== tState.brk) { touch(wantBrake ? 'touchstart' : 'touchend', 3, 770, 600); tState.brk = wantBrake; }
      }
    }
  };
  const observe = () => {
    const e = g.engine; const car = e?.playerCar; if (!car || !e.started) return;
    const p = car.physics; const dt = 1 / fps; const tr = e.track;
    const slip = Math.abs(Math.atan2(p.localVelY ?? 0, Math.max(1, p.localVelX ?? 1)));
    if (p.speedMs > 8 && slip > 0.6 && e.time - lastSpin > 5) { st.spins++; lastSpin = e.time; st.events.push([+e.time.toFixed(1), 'SPIN', Math.round(car.s), Math.round(p.speedKph)]); }
    const half = tr.halfWidthAt(car.s);
    const off = Math.abs(car.lateral) > half + 1.5 && !car.inPitLane;
    if (off) st.offS += dt;
    if (off && !wasOff) { st.off++; st.events.push([+e.time.toFixed(1), 'OFF', Math.round(car.s), Math.round(p.speedKph)]); }
    wasOff = off;
    if (p.speedMs < 2 && !car.retired) st.stoppedS += dt;
    if (trace && e.time - (st.lastT ?? -1) >= trace) { st.lastT = e.time; const k = e.playerControls; st.trace.push([+e.time.toFixed(2), Math.round(car.s), +car.lateral.toFixed(1), Math.round(p.speedKph), +k.throttle.toFixed(2), +k.brake.toFixed(2), +k.steer.toFixed(2), p.gear, +(slip * 57.3).toFixed(0), +(p.wheelSpin ?? 0).toFixed(2), +(st.cmd?.err ?? 0).toFixed(1), +car.damage.overall?.toFixed?.(2)]); }
    const s = Math.sign(p.steerAngle ?? 0); if (s && s !== lastSteerSign) { st.rev++; lastSteerSign = s; }
  };
  window.__play = {
    run(simS) {
      const n = Math.round(simS * fps);
      for (let i = 0; i < n; i++) {
        drive(); vc.frame(1000 / fps); observe();
        if (g.screen !== 'racing') return false;
      }
      return true;
    },
    frame() { draw = true; for (let i = 0; i < 3; i++) { drive(); vc.frame(1000 / fps); observe(); } draw = false; },
    status() {
      const e = g.engine; const c = e?.playerCar;
      if (!e || !c) return { screen: g.screen };
      const act = e.cars.filter((x) => !x.retired);
      return { screen: g.screen, t: +e.time.toFixed(1), lap: c.lap, s: Math.round(c.s), kph: Math.round(c.physics.speedKph),
        pos: c.position, retired: c.retired, why: c.retirementReason, laps: c.lapHistory.map((x) => +x.toFixed(2)),
        finished: e.cars.filter((x) => x.finished).length, out: e.cars.filter((x) => x.retired).length,
        field: act.length, over: e.over, flag: e.raceControl.sessionFlag, neutral: e.raceControl.neutralisation,
        pit: c.inPitLane, spins: st.spins, off: st.off, offS: +st.offS.toFixed(1), damage: +(c.damage?.overall ?? 0).toFixed?.(2),
        penalties: c.penalties.length, wet: +e.weather.wetness.toFixed(2), leaderLap: Math.max(...e.cars.map((x) => x.lap)) };
    },
    detail() {
      const e = g.engine; if (!e) return null;
      return { events: st.events, presses: st.presses, reversals: st.rev, stoppedS: +st.stoppedS.toFixed(1),
        retirements: e.cars.filter((x) => x.retired).map((x) => [x.driver.code ?? x.driver.id, x.retirementReason, x.lap, Math.round(x.s)]),
        order: e.standings.map((x) => [x.driver.code ?? x.driver.id, x.lap, x.finished ? 'F' : '', x.retired ? 'R' : '', x.isPlayer ? 'YOU' : '', +(x.bestLapTime || 0).toFixed(2)].join(' ').trim()),
        log: e.raceControl.messages?.slice(-60).map((m) => (m.time ?? 0).toFixed(0) + ' ' + m.text) };
    },
  };
}, { driver, input, fps, trace });
// Kick the parked real frame so the loop moves onto the virtual clock.
await new Promise((r) => setTimeout(r, 400));

const t0 = Date.now();
let simmed = 0; let n = 0; let alive = true; let prev = '';
const chunk = shots > 0 ? shots : 15;
const lines = [];
while (alive && simmed < maxS) {
  alive = await page.evaluate((c) => window.__play.run(c), chunk);
  simmed += chunk;
  const st = await page.evaluate(() => window.__play.status());
  const line = JSON.stringify(st);
  if (line !== prev) { console.log(line); lines.push(line); prev = line; }
  if (shots > 0 && out && alive) {
    await page.evaluate(() => window.__play.frame());
    await page.screenshot({ path: `${out}/${String(n).padStart(3, '0')}.png` });
  }
  n++;
}
const detail = await page.evaluate(() => window.__play.detail());
if (out) {
  await page.screenshot({ path: `${out}/end.png` }).catch(() => {});
  writeFileSync(`${out}/run.json`, JSON.stringify({ lines, detail, errors }, null, 1));
}
if (trace) { console.log('t s lat kph thr brk steer gear slip spin err dmg'); for (const r of await page.evaluate(() => window.__st.trace)) console.log(r.join('\t')); }
console.log(JSON.stringify(detail, null, 0));
console.log(`errors: ${errors.length}`, errors.slice(0, 5));
console.log(`sim ${simmed}s in ${((Date.now() - t0) / 1000).toFixed(0)}s wall`);
await browser.close();
