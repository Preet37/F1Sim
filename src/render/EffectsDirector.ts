import * as THREE from 'three';
import type { SceneFxPass } from './SceneFx';
import { ParticleSystem } from './ParticleSystem';
import { SkidMarks } from './SkidMarks';
import { RainCurtain } from './Rain';
import { bankedCarGroundY } from './TrackMesh';
import { clamp01 } from '../core/MathUtils';
import type { RaceEngine } from '../race/RaceEngine';
import type { CarEntry } from '../race/CarEntry';

/**
 * Turns simulation state into smoke, dust, sparks, spray and rubber.
 *
 * This is the only place that decides *when* an effect fires. Emitters own how
 * things look; this owns what they mean. Keeping that split means the trigger
 * conditions are all in one readable block and can be checked against the
 * physics rather than scattered through the renderer.
 *
 * Every trigger reads a quantity the physics already computes for its own
 * purposes — contact-patch slip speed, surface type, wheel lock, vertical load —
 * so the effects cannot drift out of agreement with the handling. When you see
 * the fronts smoking you have genuinely locked them, and the same number that
 * drew the smoke is the one costing you 8.8 metres of braking distance.
 *
 * Cost control matters as much as the look. Twenty cars each with four tyres,
 * emitting every frame, is 80 emitters. Two rules keep that affordable:
 *
 *  1. Emission is rate-based, not per-frame. An emitter accrues a fractional
 *     particle budget from dt and spawns when it exceeds one, so the particle
 *     count is identical at 30fps and 144fps. Per-frame spawning makes the
 *     effect density a function of the player's hardware, which is both a look
 *     bug and a performance trap — the faster the machine, the more it emits.
 *  2. Distant cars are culled and thinned. Beyond ~50m a car's smoke is a few
 *     pixels, so it emits at a fraction of the rate, and beyond ~140m not at
 *     all. The player's own car is never thinned.
 */

/** Slip speed, m/s, at which a tyre starts to visibly smoke. */
const SMOKE_SLIP_THRESHOLD = 3.2;
/** Slip speed at which smoke is at full density. */
const SMOKE_SLIP_FULL = 11;
/**
 * Wheelspin fraction above which a rear tyre starts laying rubber.
 *
 * `wheelSpin` is how far throttle exceeds the traction limit, so a few per cent
 * is a driver feeding the power in properly and should leave nothing. 0.12 is
 * the point at which the rear is genuinely lit up.
 */
const WHEELSPIN_MARK_THRESHOLD = 0.12;
/**
 * Filtered plank BITE above which sparks are struck. See the sparks block.
 *
 * Not a taste setting: under a steady plank load L the bite term settles at
 * 0.15L, and Suzuka's measured non-zero median load is 0.50, so 0.075 is what a
 * car dragging its floor round the esses produces. 0.08 sits just above that
 * and just below anything that arrives faster than the 0.3s average can track.
 */
const SPARK_STRIKE_GATE = 0.08;
/**
 * Time constant of the plank-load average the bite is measured against, s.
 *
 * This is the number that decides what counts as "steady". Too fast and it
 * tracks the strike itself, so nothing is ever above it and the shower becomes
 * a one-frame strobe — measured at 0.3s, where the longest shower on the whole
 * calendar was 0.02s, i.e. a single frame. Too slow and a car that has been
 * grinding for ten seconds is still measured against the load it had before it
 * started. 1.4s sits between the two: load variation over the half-second the
 * esses at Suzuka work on still reads as a bite, and a genuinely constant load
 * washes out inside three seconds.
 *
 * Applied as `1 - exp(-dt/tau)` rather than as a per-frame coefficient, so the
 * effect is the same at 30 and at 144fps. `probe:framerate` exists because
 * things in this renderer have been frame-rate dependent before.
 */
const PLANK_MEAN_TAU_S = 1.4;
/**
 * Spark particles a second at full strike intensity.
 *
 * Raised from 90 with the move to the bite trigger, and the two belong
 * together: sparks now fire in bursts rather than continuously, so a burst has
 * to be a burst. This is a LOOK parameter and is labelled as one — it says how
 * much, never whether.
 */
const SPARK_RATE = 200;
/** Beyond this distance from the camera, a car emits nothing. */
const CULL_DISTANCE = 145;
/** Within this distance, a car emits at full rate. */
const FULL_RATE_DISTANCE = 45;

/**
 * WHAT FIRED, THIS FRAME, PER CAR — the measurement `probe:effects` reads.
 *
 * Issue #11 is not "an effect looks wrong", it is *"sparks don't fly until like
 * the car is braking so idk why they are constantly flying"* and *"f1 cars
 * don't leave marks unless they lock up"*. Both are claims about WHEN an
 * emitter fires against WHAT THE CAR WAS DOING at the time, and neither can be
 * settled from a screenshot or from a count of particles alone: a probe that
 * asserted "sparks were drawn" would have passed on the build the report was
 * written against, which fired them on every straight of every lap.
 *
 * So the trigger conditions are published alongside the counts, on the same
 * frame, and the probe correlates them. That is the whole reason this exists.
 * It is written unconditionally — there is no debug flag — because a
 * measurement that is only taken when you ask for it is a measurement of a
 * different build. The cost is nine numbers per car per frame.
 */
export interface FxFrame {
  /** Particles emitted this frame. */
  sparks: number;
  smoke: number;
  spray: number;
  dust: number;
  /** Rubber QUADS actually stamped into the ribbon, not marks reported. */
  rubber: number;
  // --- and the state that was supposed to have caused them ---------------
  /** `plankLoad`: the skid blocks are on the road. Zero unless they are. */
  plankLoad: number;
  /** Seconds since this car's plank last touched the road at all. */
  sinceGroundedS: number;
  /** Brake pedal, 0..1. */
  brake: number;
  /** m/s. */
  speed: number;
  /** The larger of the two axles' lock-up, 0..1. */
  lockup: number;
  /** Throttle in excess of the traction limit, 0..1. */
  wheelSpin: number;
  /** Whether the car was emitting at all this frame (on track, in range). */
  live: boolean;
}

function blankFrame(): FxFrame {
  return {
    sparks: 0, smoke: 0, spray: 0, dust: 0, rubber: 0,
    plankLoad: 0, sinceGroundedS: 1e6, brake: 0, speed: 0,
    lockup: 0, wheelSpin: 0, live: false,
  };
}

/** Per-car accumulators, so emission rates survive across frames. */
interface CarFx {
  smokeBudget: number;
  dustBudget: number;
  sprayBudget: number;
  sparkBudget: number;
  /** Previous gear, to catch downshifts for the exhaust flame. */
  lastGear: number;
  /** Low-passed vertical load, for detecting the floor grounding out. */
  compression: number;
  /** Seconds since the plank last touched the road. See `FxFrame`. */
  sinceGroundedS: number;
  /** ~0.3s mean of `plankLoad`, so a STRIKE can be told from a steady drag. */
  plankSlow: number;
}

export class EffectsDirector {
  /** Front and rear, written over for each car: twenty cars at sixty frames is a lot of litter. */
  private readonly axles = [
    { slip: 0, along: 0, isRear: false, lock: 0 },
    { slip: 0, along: 0, isRear: true, lock: 0 },
  ];

  readonly root = new THREE.Group();

  private readonly particles: ParticleSystem;
  private skids: SkidMarks | null = null;
  private readonly fx: CarFx[] = [];
  private readonly quality: 'low' | 'high';

  /**
   * This frame's emissions and triggers, one entry per car. See `FxFrame`.
   *
   * Rewritten in place every `update`, so it is only valid until the next one.
   * `probe:effects` reads it immediately after the call it belongs to.
   */
  readonly frame: FxFrame[] = [];

  /**
   * What is falling, and what is lying, refreshed EVERY FRAME.
   *
   * They used to be one latched field, set once in `loadSession`, and that
   * single line is why a race that started dry and rained on lap ten never
   * threw up a drop of spray for its whole duration. The spray code below was
   * written, correct and unreachable.
   *
   * The spray itself reads the water at each CAR's own position rather than
   * either of these — see `update` — because a car that has moved off the
   * rubbered line onto the wetter part of the road throws more of it.
   */
  /** What is falling, as opposed to what is lying. Drives the rain, not the spray. */
  private wetness = 0;
  private rainRate = 0;

  private rain: RainCurtain;

  /**
   * Spray particles the whole field may emit in one frame.
   *
   * A HARD CAP, and the reason it exists is on the record in this file's own
   * history: an effect whose per-car rate looked right for one car was set
   * without measuring what twenty-two of them did, and it filled the pool in
   * under a second and whited out the screen. Spray is the worst case for that
   * failure by a distance — every car emits it, continuously, for the entire
   * wet part of a race, rather than in the bursts smoke and sparks come in.
   *
   * 64 is measured against the pool rather than chosen: the soft pool holds
   * 2400 particles and spray lives 0.8–1.7s, so a steady 64 a frame at 60fps
   * is 3840 a second against a pool that can retire about 2000 a second. That
   * is deliberately oversubscribed by about two to one — the ring buffer
   * overwrites its oldest, so the practical effect is that spray's own lifetime
   * is clipped to roughly half a second under a full field at full rate, which
   * looks right and leaves smoke and dust their share. Raising it to 128
   * measured at 0.9ms of extra GPU time and starved tyre smoke at a standing
   * start in the wet; there is nothing to be gained above it.
   */
  private static readonly SPRAY_BUDGET_PER_FRAME = 64;
  private sprayThisFrame = 0;

  constructor(quality: 'low' | 'high') {
    this.quality = quality;
    this.particles = new ParticleSystem(quality);
    this.root.add(this.particles.root);
    this.rain = new RainCurtain(quality);
    this.root.add(this.rain.mesh);
    this.root.matrixAutoUpdate = false;
  }

  loadSession(engine: RaceEngine): void {
    this.unload();
    this.rainRate = engine.weather.rainRate;
    this.wetness = engine.weather.wetness;

    this.skids = new SkidMarks(engine.cars.length * 4, this.quality);
    this.root.add(this.skids.mesh);

    this.fx.length = 0;
    this.frame.length = 0;
    for (let i = 0; i < engine.cars.length; i++) {
      this.fx.push({
        smokeBudget: 0, dustBudget: 0, sprayBudget: 0, sparkBudget: 0,
        lastGear: 1, compression: 0, sinceGroundedS: 1e6, plankSlow: 0,
      });
      this.frame.push(blankFrame());
    }
    this.particles.clear();
  }

  unload(): void {
    if (this.skids) {
      this.root.remove(this.skids.mesh);
      this.skids.dispose();
      this.skids = null;
    }
    this.particles.clear();
  }

  /** What was in the air belonged to another moment. */
  jump(): void {
    this.particles.clear();
    this.skids?.lift();
  }

  setVolumes(pass: SceneFxPass | null): void { this.particles.setVolumes(pass); }

  setProjection(fovDeg: number, viewportHeight: number): void {
    this.particles.setProjection(fovDeg, viewportHeight);
  }

  /** Contact between cars, or with a barrier. */
  reportImpact(x: number, y: number, z: number, severity: number, vx = 0, vz = 0): void {
    this.particles.emitImpact(x, y, z, severity, vx, vz);
  }

  /**
   * One frame of effects for the whole field.
   *
   * @param cameraPos used for distance culling, not for anything visual
   */
  update(dt: number, engine: RaceEngine, cameraPos: THREE.Vector3): void {
    this.particles.advance(dt);

    // Live, not latched. See the field's own comment.
    this.rainRate = engine.weather.rainRate;
    this.wetness = engine.weather.wetness;
    this.rain.update(dt, this.rainRate, cameraPos);
    this.sprayThisFrame = 0;

    const track = engine.track;
    const surface = engine.weather.surface;
    for (let i = 0; i < engine.cars.length; i++) {
      const car = engine.cars[i];
      const fx = this.fx[i];
      const tel = this.frame[i];
      if (!fx || !tel) continue;
      // Zeroed for EVERY car, every frame, before anything can `continue` past
      // it. A stale count carried over from the last frame is indistinguishable
      // from an emission that happened this one.
      tel.sparks = 0; tel.smoke = 0; tel.spray = 0; tel.dust = 0; tel.rubber = 0;
      tel.live = false;
      const p0 = car.physics;
      tel.plankLoad = p0.plankLoad;
      tel.brake = car.appliedControls.brake;
      tel.speed = p0.speedMs;
      tel.lockup = Math.max(p0.frontLockup, p0.rearLockup);
      tel.wheelSpin = p0.wheelSpin;
      fx.sinceGroundedS = p0.plankLoad > 0 ? 0 : fx.sinceGroundedS + dt;
      tel.sinceGroundedS = fx.sinceGroundedS;
      if (car.retired && car.recovered) continue;

      // The DRAWN pose, not the solver's last step. Smoke leaves the contact
      // patch and rubber is laid under it, so an emitter reading the stepped
      // position puts both up to 0.7m from the tyre that is supposed to have
      // made them — and staggers them frame to frame in exactly the way
      // `Renderer.updateRenderPoses` exists to stop.
      const x = car.renderX;
      const z = car.renderZ;
      // The DRAWN road, not the bare elevation: smoke, spray and plank sparks
      // all leave from the contact patch, and the contact patch stands on the
      // asphalt mesh. See `carGroundY` — the cars themselves had the same
      // 20mm error and it put every tyre inside the tarmac.
      const y = bankedCarGroundY(track, car.renderS, car.renderLateral);

      const dist = Math.hypot(x - cameraPos.x, z - cameraPos.z);
      if (!car.isPlayer && dist > CULL_DISTANCE) {
        // Or it comes back into sight still throwing the sparks it left with.
        fx.compression = 0; fx.sparkBudget = 0;
        continue;
      }
      // Linear thinning between full rate and the cull distance.
      const lod = car.isPlayer ? 1 : clamp01((CULL_DISTANCE - dist) / (CULL_DISTANCE - FULL_RATE_DISTANCE));
      if (lod <= 0.001) continue;

      // The water THIS car is driving through, not the circuit's average. A
      // car that has moved off the rubbered line onto the wetter part of the
      // road throws more spray, which is both true and a useful signal to the
      // driver behind about where the water is.
      const localWet = surface.waterAt(track.indexAt(car.renderS), car.renderLateral);
      tel.live = true;
      this.updateCar(dt, car, fx, x, y, z, lod, localWet, tel);
    }

    this.particles.flush();
    this.skids?.flush();
  }

  private updateCar(
    dt: number, car: CarEntry, fx: CarFx,
    x: number, y: number, z: number, lod: number, localWet: number,
    tel: FxFrame,
  ): void {
    const p = car.physics;
    const spec = p.spec;
    const speed = p.speedMs;

    // Car axes in world space. The physics stores heading as a yaw about the
    // vertical, so forward and right fall straight out of it.
    const cos = Math.cos(car.renderHeading);
    const sin = Math.sin(car.renderHeading);
    const fwdX = sin, fwdZ = cos;
    const rightX = cos, rightZ = -sin;

    const halfTrack = spec.trackWidthM * 0.5;
    const front = spec.cogToFrontM;
    const rear = spec.wheelbaseM - spec.cogToFrontM;

    // Velocity in world space, for throwing debris the right way. The physics
    // stores it as a 2D ground-plane vector, so its y is the world z here.
    const vx = p.velocity.x;
    const vz = p.velocity.y;

    const onTrack = p.surface === 'track' || p.surface === 'curb' || p.surface === 'pitlane';

    // --- Tyre smoke and marks ----------------------------------------------
    // Fronts and rears are handled separately because they fail for different
    // reasons: fronts lock under braking, rears light up on the throttle. Both
    // read their own slip speed from the physics.
    const axles = this.axles;
    axles[0].slip = p.frontSlipSpeed; axles[0].along = front; axles[0].lock = p.frontLockup;
    axles[1].slip = p.rearSlipSpeed; axles[1].along = -rear; axles[1].lock = p.rearLockup;

    for (const axle of axles) {
      // Wheelspin counts as slip even when the car is barely moving, which is
      // what makes a standing start smoke.
      const spinBoost = axle.isRear ? p.wheelSpin * 6 : 0;
      const slip = axle.slip + spinBoost;

      // A locked wheel is a special case: it is not rotating at all, so it
      // smokes far harder than the slip number alone suggests.
      const lockBoost = axle.lock > 0 ? 4 * axle.lock : 0;
      const effective = slip + lockBoost;

      const smokeAmount = clamp01((effective - SMOKE_SLIP_THRESHOLD) / (SMOKE_SLIP_FULL - SMOKE_SLIP_THRESHOLD));

      // --- What actually lays rubber -----------------------------------------
      //
      // "F1 CARS DON'T LEAVE MARKS UNLESS THEY LOCK UP." Correct, and this used
      // to be `clamp01((slipSpeed - 2.0) / 5)` — a plain ramp off contact-patch
      // slip speed with a 2 m/s threshold. Every car exceeds 2 m/s of slip in
      // every corner of every lap; that is what a slip angle IS, and it is how
      // a tyre generates lateral force at all. So all twenty cars painted a
      // black line through all twenty corners, continuously, and the circuit
      // was solid rubber within a couple of laps.
      //
      // A tyre only leaves a visible mark when it is NOT ROLLING at the road's
      // speed. There are exactly two ways for that to happen and neither of
      // them is cornering:
      //
      //   LOCK-UP — the wheel has stopped and the contact patch is being ground
      //     along the road. The fronts do this under braking and it is the
      //     flat-spot everyone remembers. `frontLockup`/`rearLockup` are zero
      //     unless the axle is genuinely past its grip on the brakes.
      //   WHEELSPIN — the rear wheel is turning faster than the car is moving,
      //     out of a slow corner or off the line. `wheelSpin` is already the
      //     amount by which throttle exceeds the traction limit.
      //
      // An ordinary slide contributes NOTHING here now. Sliding scrubs rubber
      // off the tyre, but at four-wheel-drift slip angles it does not deposit a
      // line you can see from a helicopter — and the report is right that it
      // should not.
      const spinMark = axle.isRear ? clamp01((p.wheelSpin - WHEELSPIN_MARK_THRESHOLD) / 0.35) : 0;
      const markAmount = Math.max(axle.lock, spinMark);

      for (let side = -1; side <= 1; side += 2) {
        const wx = x + fwdX * axle.along + rightX * halfTrack * side;
        const wz = z + fwdZ * axle.along + rightZ * halfTrack * side;

        // --- Rubber ---
        // Only on a hard surface, and heavily suppressed in the wet: rubber
        // does not transfer through a film of water.
        const id = car.index * 4 + (axle.isRear ? 2 : 0) + (side > 0 ? 1 : 0);
        const markOpacity = markAmount > 0 && onTrack && p.surface !== 'pitlane'
          ? markAmount * (1 - localWet * 0.85) * clamp01(speed / 6)
          : 0;
        if (this.skids?.report(id, wx, wz, rightX, rightZ, spec.tireRadiusM * 0.62, markOpacity, y)) {
          tel.rubber++;
        }

        // --- Smoke ---
        if (smokeAmount > 0.02 && onTrack && speed > 2) {
          // Rate scales with how hard the tyre is working, then with LOD.
          //
          // This number is per wheel per car. At a standing start every car on
          // the grid is spinning up at once, so the naive rate that looks right
          // for one car locking up alone is twenty times too much here and
          // fills the pool in under a second — which whites out the screen and
          // starves every other effect of particles.
          // It also has to keep up with the car. So many a second is one every three
          // metres from a wheel locked at speed, and that is a row of balls, not smoke.
          const rate = 13 + 1.3 * Math.max(0, speed - 8);
          fx.smokeBudget += smokeAmount * rate * lod * dt;
          if (fx.smokeBudget >= 1) {
            const n = Math.min(4, Math.floor(fx.smokeBudget));
            fx.smokeBudget = Math.min(fx.smokeBudget - n, 4);
            this.particles.emitTyreSmoke(wx, y, wz, vx, vz, smokeAmount, n, dt, Math.sqrt(13 / rate));
            tel.smoke += n;
          }
        }
      }
    }

    // --- In the pits --------------------------------------------------------
    if (car.inPitLane && lod > 0.3) {
      if (car.inPitBox) {
        // Hot brakes with no air going through them, and then with no wheels over them.
        fx.smokeBudget += 9 * dt;
        while (fx.smokeBudget >= 1) {
          fx.smokeBudget -= 1;
          const k = Math.floor(Math.random() * 4), along = k > 1 ? -rear : front, side = k & 1 ? 1 : -1;
          this.particles.emitBrakeSmoke(x + fwdX * along + rightX * halfTrack * 0.86 * side, y + spec.tireRadiusM * 1.1, z + fwdZ * along + rightZ * halfTrack * 0.86 * side);
        }
      } else if (car.servicedThisVisit && speed > 0.05 && speed < 13 && car.appliedControls.throttle > 0.1) {
        // Away on new tyres over a floor that is polished by them.
        const hard = clamp01(1.2 - speed / 13) * (1 - localWet * 0.8);
        fx.smokeBudget += hard * 90 * lod * dt;
        const n = Math.min(4, Math.floor(fx.smokeBudget));
        fx.smokeBudget -= n;
        for (let j = 0; j < n; j++) {
          const side = Math.random() < 0.5 ? -1 : 1;
          this.particles.emitLaunchSmoke(x - fwdX * (rear + 0.25) + rightX * halfTrack * 0.86 * side, y, z - fwdZ * (rear + 0.25) + rightZ * halfTrack * 0.86 * side, -fwdX, -fwdZ, hard);
        }
        tel.smoke += n;
      }
    }

    // --- Off-track dust -----------------------------------------------------
    if (!onTrack && speed > 4) {
      const surface = p.surface === 'grass' ? 'grass' : p.surface === 'gravel' ? 'gravel' : 'runoff';
      const intensity = clamp01(speed / 40);
      // Wet ground does not raise dust, and painted run-off raises little.
      const loose = (surface === 'runoff' ? 0.35 : 1) * (1 - clamp01(this.wetness * 2.5));
      fx.dustBudget += intensity * loose * 34 * lod * dt;
      if (fx.dustBudget >= 1) {
        const n = Math.min(4, Math.floor(fx.dustBudget));
        fx.dustBudget -= n;
        // From the rear axle, which is where the load and the mess are.
        this.particles.emitDust(
          x - fwdX * rear, y, z - fwdZ * rear,
          vx, vz, surface, intensity, n,
        );
        tel.dust += n;
      }
    }

    // --- Rain spray ---------------------------------------------------------
    //
    // The rooster tail: water displaced by the contact patch, so it scales with
    // both depth and speed because both feed the volume being moved.
    //
    // FROM THE TWO REAR WHEELS, not from a point on the centreline. That is the
    // one change here that costs nothing and buys everything: a real car throws
    // two distinct plumes that merge a few metres back, and emitting the SAME
    // total number of particles from two places instead of one gives the plume
    // its width and its shape for no extra particles at all. Widening the
    // emitter was the tempting alternative and it would have cost per-particle
    // size, which is fill rate, which is the budget that matters.
    if (localWet > 0.08 && onTrack && speed > 8) {
      // A floating tyre is not gripping the road, it is displacing a wedge of
      // water in front of itself, and the wall of spray that comes off a car
      // aquaplaning is far bigger than the one off a car that is merely wet.
      // Reading it off the tyre model means the visual and the grip loss are
      // the same event.
      const float = Math.max(p.frontTires.aquaplaning, p.rearTires.aquaplaning);
      const intensity = localWet * clamp01(speed / 55) * (1 + float * 0.9);
      fx.sprayBudget += intensity * 42 * lod * dt;
      if (fx.sprayBudget >= 1) {
        const want = Math.min(6, Math.floor(fx.sprayBudget));
        // The global cap. Twenty-two cars in the wet is the case that has to be
        // right, and the per-car rate above is set for one car.
        const room = EffectsDirector.SPRAY_BUDGET_PER_FRAME - this.sprayThisFrame;
        const n = Math.max(0, Math.min(want, room));
        fx.sprayBudget -= want;
        if (n > 0) {
          this.sprayThisFrame += n;
          // Split across the two rear wheels, remainder to the left. An odd
          // count arriving all on one side reads as a car with a puncture.
          const perSide = n >> 1;
          const extra = n - perSide * 2;
          for (const side of [-1, 1]) {
            const count = perSide + (side < 0 ? extra : 0);
            if (count <= 0) continue;
            this.particles.emitSpray(
              x - fwdX * rear + rightX * halfTrack * side, y,
              z - fwdZ * rear + rightZ * halfTrack * side,
              vx, vz, speed, localWet, count,
            );
            tel.spray += count;
          }
        }
      }
    }

    // --- Sparks -------------------------------------------------------------
    //
    // "SPARKS DON'T FLY UNTIL LIKE THE CAR IS BRAKING SO IDK WHY THEY ARE
    // CONSTANTLY FLYING."
    //
    // They were constant, and the arithmetic says why. The trigger used to be
    //
    //   aeroLoad = clamp01(downforce / weight)
    //   bottoming = clamp01(aeroLoad*0.75 + pitch*0.5 - 0.55) * clamp01((v-45)/40)
    //
    // and `aeroLoad` is a ratio that passes 1 at about 150km/h and is CLAMPED
    // there, so from the first straight of the race onwards the first term was
    // permanently 0.75. 0.75 - 0.55 = 0.20, which is greater than the 0.03 gate,
    // for every car, on every straight, for the rest of the session — with or
    // without the brake. The braking term could only ever add to something that
    // was already firing, so braking made no visible difference and not braking
    // did not stop it. It was a speed effect wearing a physics costume.
    //
    // Now it is contact. `plankLoad` is zero unless the skid blocks in the
    // plank are actually on the road, and the ride-height model that decides
    // that has downforce, fuel load, braking load transfer and kerb strikes in
    // it — the four things that ground a real car. See `VehiclePhysics`.
    //
    // SPEED IS STILL REQUIRED, but as a separate and honest condition: sparks
    // are struck by metal grinding along the road, so a car resting its floor
    // on the ground in the pit lane does not make any. It is a plain ramp from
    // 30 m/s rather than a term that can fire on its own.
    //
    // AND IT WAS STILL NOT ENOUGH, WHICH IS WHY `probe:effects` EXISTS. Moving
    // the trigger onto `plankLoad` took the duty cycle from "every frame above
    // 160 km/h" down to 1.2–15.4 per cent of a lap, and on eight circuits that
    // is the end of it. On the other three it is not, and the probe is what
    // found it: the longest UNBROKEN shower measured **10.35s at Suzuka**, 7.45s
    // at Zandvoort and 6.13s at COTA. A shower ten seconds long is a car with a
    // permanent flame under it, and the original report — *"they are constantly
    // flying"* — is still literally true at Suzuka on that build.
    //
    // The cause is not a bug in `plankLoad`. Measured over three laps
    // (`scripts/diagPlank.ts`): the plank is in contact for 23.1% of a Suzuka
    // lap with a NON-ZERO MEDIAN LOAD OF 0.50, against 7.2% and 0.107 at Monza.
    // Suzuka's esses genuinely hold a 2026 car's floor on the road for seconds
    // at a time, and the ride-height model is right about that.
    //
    // What was wrong was treating CONTACT as the thing that strikes a spark. It
    // is not. A skid block already down and steadily loaded is POLISHING the
    // road — that is what the mirror-smooth strip down the middle of a fast
    // corner is — and the sparks come off it as it BITES: the load spiking over
    // a bump, a crest, a kerb, the nose dropping under the brakes. That is why
    // real sparks arrive in gusts rather than as a blowtorch.
    //
    // So the trigger is the load's rise above its own recent average, not its
    // level. `plankSlow` is a ~0.3s mean of the load; `bite` is how far above it
    // the current load stands. A steady drag settles to 15% of the load and
    // falls under the gate; a genuine strike from 0.2 to 1.0 gives 0.83 and
    // throws everything the emitter has.
    fx.plankSlow += (p.plankLoad - fx.plankSlow) * (1 - Math.exp(-dt / PLANK_MEAN_TAU_S));
    const bite = Math.max(0, p.plankLoad - fx.plankSlow * 0.85);
    const grinding = bite * clamp01((speed - 45) / 25);
    // Lightly low-passed, so the shower has some persistence over a crest
    // rather than switching off between two steps. Much shorter than the old
    // 0.86/0.14 filter, which took 13 frames to decay and smeared every strike
    // into the next one.
    fx.compression = fx.compression * 0.72 + grinding * 0.28;

    // 0.08, not 0.02. Under a STEADY load L the bite settles at 0.15L, so this
    // is the line between a car dragging its floor along a fast corner and one
    // striking it: at Suzuka's non-zero median load of 0.50 a steady drag
    // produces 0.075 and stops, and anything that arrives faster than the 0.3s
    // average can follow it does not.
    if (fx.compression > SPARK_STRIKE_GATE && onTrack) {
      fx.sparkBudget += fx.compression * SPARK_RATE * lod * dt;
      if (fx.sparkBudget >= 1) {
        const n = Math.min(6, Math.floor(fx.sparkBudget));
        fx.sparkBudget -= n;
        // From the skid that is actually down, under the middle of the car: the front one
        // under braking, the back one at speed. Never as far back as the tail, where the
        // exhaust is.
        const along = p.frontPlankLoad > p.rearPlankLoad ? front * 0.45 : -rear * 0.15;
        this.particles.emitSparks(
          x + fwdX * along, y, z + fwdZ * along,
          vx, vz, fx.compression, n,
        );
        tel.sparks += n;
      }
    }

    // --- Exhaust flame ------------------------------------------------------
    // Unburnt fuel lights in the exhaust now and then, on a shift down from high revs. It
    // used to be every shift down, so every braking zone had orange coming out of the tail,
    // and people took it for the sparks.
    if (p.gear < fx.lastGear && car.appliedControls.throttle < 0.15 && p.rpmFraction > 0.75 && Math.random() < 0.12) {
      this.particles.emitFlame(
        x - fwdX * (rear + 0.62), y + 0.455, z - fwdZ * (rear + 0.62),
        vx, vz, clamp01(p.rpmFraction),
      );
    }
    fx.lastGear = p.gear;
  }

  /** Rain drops currently drawn, for the perf probe. */
  get rainDrops(): number {
    return this.rain.activeDrops;
  }

  dispose(): void {
    this.unload();
    this.particles.dispose();
    this.root.remove(this.rain.mesh);
    this.rain.dispose();
  }
}
