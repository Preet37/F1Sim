/** One AI car on an empty track: does it stay on the road, and how close to its line? */
import { RaceEngine } from '../src/race/RaceEngine';
import { CIRCUITS, getCircuit } from '../src/data/tracks/circuits';
const arg = (k: string, d: string): string => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const ids = arg('circuits', 'all') === 'all' ? CIRCUITS.map((c) => c.id) : arg('circuits', '').split(',');
const wet = Number(arg('wet', '0')); const laps = Number(arg('laps', '3')); const drv = Number(arg('driver', '10'));
const from = Number(arg('from', '-1')), to = Number(arg('to', '-1'));
for (const id of ids) {
  const cfg = { kind: 'race', name: 'r', durationS: 0, laps, playerIndex: -1, standingStart: true, pitLaneStart: false, seed: 5 } as never;
  const all = new RaceEngine(getCircuit(id), cfg);
  const e = new RaceEngine(getCircuit(id), cfg, [all.cars[drv].driver]);
  if (wet) { e.weather.forceRain(wet, true); e.fitStartingTyres(); }
  const c = e.cars[0]; let off = false; const offs: string[] = []; let worst = 0, sum = 0, n = 0, step = 0, max = 0, ws = 0;
  while (!e.over && e.time < laps * 200 + 60 && !c.retired) {
    e.step(); step++;
    if (!e.started || c.inPitLane) continue;
    const dl = c.lateral - e.track.lineOffset[e.track.indexAt(c.s)];
    if (c.physics.speedMs > 20) { sum += Math.abs(dl); n++; if (Math.abs(dl) > worst) { worst = Math.abs(dl); ws = c.s; } }
    max = Math.max(max, c.physics.speedKph);
    const o = Math.abs(c.lateral) > e.track.halfWidthAt(c.s) + 0.6;
    if (o && !off) offs.push(`${Math.round(c.s)}@${Math.round(c.physics.speedKph)}`);
    off = o;
    if (from >= 0 && c.lap === 1 && c.s >= from && c.s < to && step % 12 === 0) {
      const p = c.physics;
      console.log([c.s.toFixed(0), 'lat', c.lateral.toFixed(1), 'dl', dl.toFixed(1), 'v', p.speedKph.toFixed(0), 'vt', (c.ai!.lastTargetSpeedMs * 3.6).toFixed(0), 'thr', p === p ? c.appliedControls.throttle.toFixed(2) : '', 'brk', c.appliedControls.brake.toFixed(2), 'slipF', (p.frontTires.slipAngle * 57.3).toFixed(1), 'slipR', (p.rearTires.slipAngle * 57.3).toFixed(1), 'R', (1 / Math.max(1e-6, Math.abs(e.track.lineCurvature[e.track.indexAt(c.s)]))).toFixed(0), 'g', p.lateralG.toFixed(1), 'bal', p.balance.toFixed(2), c.ai!.state].join(' '));
    }
  }
  console.log(id.padEnd(12), 'laps', c.lapHistory.map((x) => x.toFixed(1)).join('/') || '-', 'mean|dl|', (sum / Math.max(n, 1)).toFixed(2), 'worst', worst.toFixed(1), '@', Math.round(ws), 'top', max.toFixed(0), c.retired ? 'RETIRED ' + c.retirementReason : '', 'off', offs.length, offs.slice(0, 12).join(' '));
}
