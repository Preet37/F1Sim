/** Runs whole races with AI cars only and prints what a spectator would complain about. */
import { RaceEngine } from '../src/race/RaceEngine';
import { CIRCUITS, getCircuit } from '../src/data/tracks/circuits';

const arg = (k: string, d: string): string => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const ids = arg('circuits', 'all') === 'all' ? CIRCUITS.map((c) => c.id) : arg('circuits', '').split(',');
const laps = Number(arg('laps', '5')); const wet = Number(arg('wet', '0')); const seeds = arg('seeds', '7').split(',').map(Number);
for (const id of ids) for (const seed of seeds) {
  const t0 = Date.now();
  const e = new RaceEngine(getCircuit(id), { kind: 'race', name: 'r', durationS: 0, laps, playerIndex: -1, standingStart: true, pitLaneStart: false, seed } as never);
  if (wet > 0) e.weather.forceRain(wet, true), e.fitStartingTyres();
  let contacts = 0, off = 0; const was = new Set<number>(); let sc = 0, last = 0;
  const v = arg('verbose', '') !== '';
  let last0 = 0;
  while (!e.over && e.time < laps * 200 + 500) {
    e.step();
    if (e.time - last > 0.25) { last = e.time; if (e.raceControl.neutralisation !== 'none') sc += 0.25;
      for (const c of e.cars) { const o = !c.retired && !c.inPitLane && Math.abs(c.lateral) > e.track.halfWidthAt(c.s) + 1.5; if (o && !was.has(c.index)) { off++; was.add(c.index); if (v) console.log('  off', c.driver.code, 'lap', c.lap, 's', Math.round(c.s), Math.round(c.physics.speedKph)); } if (!o) was.delete(c.index); } }
  }
  const msgs = (e.raceControl as unknown as { messages: { text: string; time: number }[] }).messages ?? [];
  contacts = msgs.filter((m) => /^Contact between/.test(m.text)).length;
  const fin = e.cars.filter((c) => c.finished && !c.retired);
  const best = Math.min(...e.cars.map((c) => c.bestLapTime || 999));
  const bests = e.cars.map((c) => c.bestLapTime || 999).sort((a, b) => a - b);
  const ret = e.cars.filter((c) => c.retired).map((c) => `${c.driver.code}:${c.retirementReason}@L${c.lap}/${Math.round(c.s)}`);
  console.log(`${id.padEnd(12)} s${seed} best ${best.toFixed(1)} median ${bests[10].toFixed(1)} last ${bests[19].toFixed(1)} fin ${fin.length} out ${ret.length} contacts ${contacts} off ${off} sc ${sc.toFixed(0)}s end ${e.time.toFixed(0)}s winner ${e.standings[0].finishTime?.toFixed(0)} pits ${e.cars.filter((c) => c.usedCompounds.length > 1).length} wall ${((Date.now() - t0) / 1000).toFixed(0)}s ${ret.join(' ')}`);
  void last0;
}
