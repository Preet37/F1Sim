/** Skidpad for the driving aids: how much of the tyre the aided car can use. */
import { VehiclePhysics } from '../src/physics/VehiclePhysics';
import { specForTeam } from '../src/physics/VehicleSpec';
import { applyDriverAids, createAidState, AID_PRESETS } from '../src/physics/DriverAids';
import { TEAMS } from '../src/data/teams';

const env = { trackTempC: 38, airTempC: 24, wetness: 0, surfaceGrip: 1, airDensityRatio: 1, abrasion: 1 };
for (const id of ['rookie', 'racer', 'pro'] as const) {
  for (const kph of [60, 100, 150, 200, 250, 300]) {
    const row: string[] = [];
    for (const [steer, brake] of [[0.25, 0], [0.5, 0], [1, 0], [1, 0.3], [1, 1]] as const) {
      const car = new VehiclePhysics(specForTeam(TEAMS[0].performance), 'medium');
      car.frontTires.fit('medium', 95); car.rearTires.fit('medium', 95); car.fuelL = 20;
      car.placeAt(0, 0, 0, kph / 3.6);
      const st = createAidState(); let sum = 0, n = 0, slide = 0, sumx = 0;
      const T = brake > 0 ? 0.9 : 2.5;
      for (let t = 0; t < T; t += 1 / 120) {
        const c = { throttle: brake ? 0 : Math.max(0, Math.min(1, (kph / 3.6 - car.speedMs) * 0.5)), brake, steer, drsRequested: false,
          ersMode: 'balanced' as const, gearRequest: 0, pitLimiter: false, speedLimitMs: 0, reverse: false };
        applyDriverAids(AID_PRESETS[id].aids, car, c, null, 0, st, 1 / 120);
        car.step(1 / 120, c, env);
        slide = Math.max(slide, Math.abs(Math.atan2(car.localVelY, car.localVelX)) * 57.3);
        if (t > T * 0.5) { sum += Math.abs(car.lateralG); sumx += car.longitudinalG; n++; }
      }
      const v = car.speedMs, m = car.totalMassKg;
      const lim = car.spec.baseMu * car.frontTires.grip * (m * 9.81 + car.spec.clBase * v * v) / m / 9.81;
      row.push(`${(sum / n).toFixed(2)}g/${lim.toFixed(2)} x${(sumx / n).toFixed(1)} b${slide.toFixed(0)}`);
    }
    console.log(id.padEnd(7), String(kph).padStart(3), row.join('  |  '));
  }
}
