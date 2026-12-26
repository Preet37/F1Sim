/** Runs an AI race and prints the last seconds of every car that crashes out. */
import { RaceEngine } from '../src/race/RaceEngine';
import { getCircuit } from '../src/data/tracks/circuits';
const arg = (k: string, d: string): string => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const e = new RaceEngine(getCircuit(arg('circuit', 'monza')), { kind: 'race', name: 'r', durationS: 0, laps: Number(arg('laps', '5')), playerIndex: -1, standingStart: true, pitLaneStart: false, seed: Number(arg('seed', '7')) } as never);
const wet = Number(arg('wet', '0')); if (wet > 0) e.weather.forceRain(wet, true), e.fitStartingTyres();
const back = Number(arg('back', '4')), max = Number(arg('max', '3')), every = Number(arg('every', '0.25')), until = Number(arg('until', '600'));
const logs = e.cars.map(() => [] as string[]); const seen = new Set<number>(); let last = 0;
const f = (x: number, n = 1): string => x.toFixed(n).padStart(6);
while (!e.over && e.time < until && seen.size < max) {
  e.step();
  if (e.time - last < every) continue; last = e.time;
  for (const c of e.cars) {
    const p = c.physics; const ai = c.ai as unknown as Record<string, number | string> | null; const i = e.track.indexAt(c.s);
    const pr = c.perception as unknown as { blockage: { lateral: number; distanceM?: number } | null; ahead: { index: number; gapS: number; lateral: number } | null };
    logs[c.index].push(`t${f(e.time)} s${f(c.s, 0)} v${f(p.speedKph, 0)} lat${f(c.lateral)} line${f(e.track.lineOffset[i])} hw${f(e.track.halfWidthAt(c.s))} tgt${f(Number(ai?.targetLateral ?? 0))} bias${f(Number(ai?.pathBias ?? 0))} kl${f(1000*Number((ai as any)?.pathCurvLeft?.(c.s+3) ?? 0), 0)}/${f(-1000*Number((ai as any)?.lineCurvAt?.(c.s+3) ?? 0), 0)} pin ${(ai as any)?.pinned?1:0} vt${f(3.6*Number((ai as any)?.lastTargetSpeedMs ?? 0), 0)} rate${f(Number((ai as any)?.biasRate??0),1)} thr${f(Number((ai as any)?.controls?.throttle ?? 0), 2)} brk${f(Number((ai as any)?.controls?.brake ?? 0), 2)} grip${f(p.frontTires.grip, 2)}/${f(p.rearTires.grip, 2)} wing${f(c.damage.health.frontWingL, 2)} slipF${f(p.slipSteerRad, 2)} yaw${f(p.yawRate, 2)} ${String(ai?.state)} blk${pr.blockage ? f(pr.blockage.lateral) : '  -'} ahead ${pr.ahead ? e.cars[pr.ahead.index].driver.code + f(pr.ahead.gapS, 2) + f(pr.ahead.lateral) : '-'} ${e.raceControl.neutralisation}`);
    if (logs[c.index].length > back / every) logs[c.index].shift();
    if (c.retired && !seen.has(c.index)) { seen.add(c.index); console.log(`\n== ${c.driver.code} ${c.retirementReason} lap ${c.lap}`); console.log(logs[c.index].join('\n')); }
  }
}
