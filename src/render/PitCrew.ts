import * as THREE from 'three';
import { CREW_DETAIL_HIGH, CREW_DETAIL_LOW } from './CrewFigure';
import { buildCrewRig, type CrewRig } from './CrewBody';
import { CREW_BONES, LEFT, RIGHT, solveCrew, solved, type Size } from './CrewPose';
import { CrewMoves, ease, type Cue, type JackProp } from './CrewMoves';
import {
  FRONT_JACK, GANTRY_Y, GUN_AIR, HOSE_DROP, HUBS, Hoses, LIGHT_AT, LooseWheels, REAR_JACK,
  bottleGeometry, controlGeometry, driverGeometry, gunGeometry, jackBase, jackLever, type JackPlan,
} from './PitKit';
import type { CarVisual } from './CarMesh';
import { cornerClock, makeCornerClock, PIT_CREW, JACKS_DOWN_S, RELEASE_REACTION_S, type PitStopProgress, type PitStopResult } from '../race/PitStopChoreography';
import { PIT_APRON_HEIGHT_M } from '../track/PitGeometry';
import { Vec2 } from '../core/MathUtils';
import type { CompoundId } from '../data/tires';
import type { RaceEngine } from '../race/RaceEngine';
import type { CarEntry } from '../race/CarEntry';

/**
 * The pit crew, doing a pit stop.
 *
 * Twenty-three people with their guns, wheels, jacks and the light that lets the
 * driver go. All of it follows `RaceEngine.pitStopOf`, the same stop the race is
 * counting down, so a nut turns on the screen when it turns in the timing, and
 * the corner with a crossed nut is the one everybody is waiting for.
 *
 * There are only one or two of these. Between stops a crew is inside its garage,
 * so the paddock draws a few people there and these come out to whichever car is
 * on its way in. `CrewMoves` says who does what and when, `CrewPose` bends the
 * bodies, `CrewBody` draws them in one call and `PitKit` is what they work with.
 */

/** Everything the crew need to know, with no race attached: the garage's study of a stop makes its own. */
export interface CrewFrame {
  /** The car's place in the box: on the ground under its middle, +z along its nose, +x its left. */
  box: THREE.Matrix4;
  /** The painted marks, which is where the gantry and the light are. Left out, the car is on them. */
  marks?: THREE.Matrix4;
  /** Which way local +x runs relative to the garages: +1 or -1. */
  outward: number;
  /** The stop and how far it has got, or null while the crew are only waiting. */
  result: PitStopResult | null;
  progress: PitStopProgress | null;
  /** Seconds since the car came to rest. */
  elapsedS: number;
  /** For everything that moves by itself. */
  wallS: number;
  /** True once the car is stopped in its box. */
  working: boolean;
  /** How far the car still has to come, metres, and how long until it stops at the rate it is braking. */
  toGoM: number;
  toStopS: number;
  /** How far they have come from the marks to the car since it stopped, 0..1. */
  settled: number;
  /** Seconds since the car drove away. Left out while it is still there. */
  goneS?: number;
  /** The car has something right ahead of it and has to turn out hard. */
  sharp?: boolean;
  /** The car itself, for the wheels that come off it and to look at as it goes. */
  visual?: CarVisual;
  /** What is coming off and what is going on. */
  worn: CompoundId;
  fresh: CompoundId;
  teamId: string;
  teamColour: number;
  teamAccent: number;
}

export interface PitCrewScene {
  root: THREE.Group;
  /**
   * Poses the crew for this frame. Costs one branch when nothing is happening.
   * Two crews share the lane: `taken` holds the cars another one already has.
   */
  update(engine: RaceEngine, cars: readonly CarVisual[], eye?: THREE.Vector3, taken?: Set<number>): void;
  /** The same from a stop that no race is running. */
  poseFrom(frame: CrewFrame): void;
  /** Whoever they were watching leave was in another moment. */
  jump(): void;
  dispose(): void;
}

/** How far up the lane the crew are out before their car, metres: about six seconds of it. */
const CREW_OUT_LEAD_M = 140;
/** How long they take to step from the marks to where the car really stopped, when that is close. */
const CREW_SETTLE_S = 0.35;
/** The same when it is not: they run, and the guns wait for them. */
export const crewSettleS = (shuffleS: number): number => Math.max(CREW_SETTLE_S, shuffleS + 0.42);
/** How long they stand and watch after the car has gone, seconds. */
const CREW_WATCH_S = 5;

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _m = new THREE.Matrix4(), _inv = new THREE.Matrix4();
const _at = new Vec2();
const ONE = new THREE.Vector3(1, 1, 1), DOWN = new THREE.Vector3(0, -0.8, -0.6);

export function buildPitCrew(quality: 'low' | 'high', spare = false): PitCrewScene {
  const root = new THREE.Group();
  root.name = 'pit-crew';
  root.visible = false;
  // Each crew's own, because it is still standing there when the next car comes in.
  const box = new THREE.Matrix4(), marks = new THREE.Matrix4();
  const mine: CrewFrame = {
    box, marks, outward: 1, result: null, progress: null, elapsedS: 0, wallS: 0, working: false, toGoM: 99, toStopS: 99, settled: 0,
    worn: 'medium', fresh: 'medium', teamId: '', teamColour: 0xffffff, teamAccent: 0xffffff,
  };

  const fine = quality !== 'low', full = fine && !spare;
  const n = PIT_CREW.length;
  const sizes: Size[] = PIT_CREW.map((_, i) => ({ height: 0.955 + 0.085 * ((i * 0.618 + 0.13) % 1), girth: 0.95 + 0.13 * ((i * 0.382 + 0.41) % 1) }));
  const moves = new CrewMoves(PIT_CREW, sizes);
  const bones = Array.from({ length: CREW_BONES }, () => new THREE.Matrix4());
  const disposables: { dispose(): void }[] = [];
  // Everything below is in the box's own frame, and this puts it in the world.
  const stage = new THREE.Group();
  stage.matrixAutoUpdate = false;
  root.add(stage);

  const crew: CrewRig = buildCrewRig(n, full ? CREW_DETAIL_HIGH : CREW_DETAIL_LOW);
  stage.add(crew.mesh);
  disposables.push(crew);

  // --- What they work with
  const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.55 });
  const hose = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.62 });
  disposables.push(metal, hose);
  const instanced = (geo: THREE.BufferGeometry, count: number): THREE.InstancedMesh => {
    const mesh = new THREE.InstancedMesh(geo, metal, count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false; mesh.castShadow = true;
    stage.add(mesh); disposables.push(geo, mesh);
    return mesh;
  };
  const guns = instanced(gunGeometry(full), 4), drivers = instanced(driverGeometry(full), 2), control = instanced(controlGeometry(), 1), bottles = instanced(bottleGeometry(full), 2);
  const levers = [instanced(jackLever(FRONT_JACK, full), 2), instanced(jackLever(REAR_JACK, full), 2)];
  const bases = [instanced(jackBase(FRONT_JACK, full), 2), instanced(jackBase(REAR_JACK, full), 2)];
  const hoses = new Hoses(4, full ? 22 : 10, full ? 8 : 5, hose);
  stage.add(hoses.mesh); disposables.push(hoses);
  const wheels = new LooseWheels(quality);
  stage.add(wheels.root); disposables.push(wheels);

  // A soft dark patch under each of them. Without one they hang over the road on
  // every machine that casts no shadows, and most machines cast none.
  const patch = footShadow();
  const patches = new THREE.InstancedMesh(patch.geo, patch.mat, n);
  patches.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  patches.frustumCulled = false;
  patches.renderOrder = 1;
  stage.add(patches);
  disposables.push(patch.geo, patch.mat, patches);

  // --- The light the driver is looking at: red until all four guns have reported.
  const lens = new THREE.CircleGeometry(0.092, fine ? 24 : 12);
  const red = new THREE.MeshBasicMaterial({ toneMapped: false }), green = new THREE.MeshBasicMaterial({ toneMapped: false });
  const lamp = new THREE.Group();
  lamp.matrixAutoUpdate = false;
  for (const [mat, x] of [[red, -0.14], [green, 0.14]] as const) {
    for (const side of [-1, 1]) {
      const m = new THREE.Mesh(lens, mat);
      m.position.set(x, 0, side * 0.062);
      if (side < 0) m.rotation.y = Math.PI;
      lamp.add(m);
    }
  }
  root.add(lamp);
  disposables.push(lens, red, green);

  const clocks = [0, 1, 2, 3].map(makeCornerClock);
  const spin = [0, 0, 0, 0];
  const cue: Cue = {
    t: -1, wall: 0, clocks: null, dropFrom: Infinity, dropTo: Infinity, jackFront: 0, jackRear: 0, nose: 0, noseChange: false,
    toGo: 99, frontIn: 0, rearIn: 0, offX: 0, offZ: 0, settle: 1, spin, gone: 0, car: new THREE.Vector3(), sharp: false, outward: 1,
  };
  /** The two wings of a wing change, as copies of the car's own. */
  const wings = [new THREE.Group(), new THREE.Group()];
  let wingsOf: CarVisual | null = null;
  stage.add(...wings);
  let dressed = '';
  /** The car whose own wheels are out of sight because the crew have them. */
  let stripped: CarVisual | null = null;
  const spins = (v: CarVisual): THREE.Object3D[] => [v.frontLeftSpin, v.frontRightSpin, v.rearLeftSpin, v.rearRightSpin];
  /** The mesh's "left" wheels are on its -x side, and the crew count from +x. */
  const wheelOf = (v: CarVisual, c: number): THREE.Object3D => spins(v)[c ^ 1];
  function dressCar(v: CarVisual | null): void {
    if (stripped && stripped !== v) {
      for (const w of spins(stripped)) w.visible = true;
      showWing(stripped, true);
    }
    stripped = v;
  }
  function showWing(v: CarVisual, on: boolean): void {
    const w = v.bodyParts.frontWing;
    w.mesh.visible = v.frontFlaps.visible = on && w.attached;
  }
  /** The old one is missing when it is already on the grass somewhere. */
  function takeWings(v: CarVisual | null): void {
    if (wingsOf === v) return;
    wingsOf = v;
    for (const g of wings) g.clear();
    if (!v) return;
    const had = v.bodyParts.frontWing.attached;
    for (const g of had ? wings : [wings[1]]) for (const part of [v.bodyParts.frontWing.mesh, v.frontFlaps]) { const c = part.clone(); c.visible = true; g.add(c); }
  }

  /**
   * The car whose stop is worth drawing: the player's whenever they are in the
   * lane and still owe one, then any car in a box, then one on its way to its own.
   */
  function focusCar(engine: RaceEngine, eye?: THREE.Vector3, taken?: Set<number>): CarEntry | null {
    const player = engine.playerCar;
    if (player && !player.retired && player.inPitLane && !player.pitTransitOnly &&
        (player.inPitBox || !player.servicedThisVisit) && !taken?.has(player.index)) {
      return player;
    }
    let best: CarEntry | null = null;
    let near = Infinity;
    for (const car of engine.cars) {
      if (taken?.has(car.index)) continue;
      const ahead = car.perception.pitBoxAheadM;
      const coming = car.inPitLane && !car.retired && !car.pitTransitOnly && !car.servicedThisVisit
        && ahead >= 0 && ahead < CREW_OUT_LEAD_M;
      if (!car.inPitBox && !coming) continue;
      // Nobody is taken away from a car that is being worked on.
      const d = (eye ? (car.renderX - eye.x) ** 2 + (car.renderZ - eye.z) ** 2 : 0) + (car.inPitBox ? 0 : 1e9);
      if (d < near) { near = d; best = car; }
    }
    return best;
  }

  /** The car they last worked on, and when it left. */
  let worked: CarEntry | null = null;
  let workedAt = 0;
  /** The car in the box, and when it stopped there. */
  let stopped: CarEntry | null = null;
  let stoppedAt = 0;
  let seenAt = -1;

  /** Still in the box, watching it go down the lane. */
  function watchItGo(engine: RaceEngine, cars: readonly CarVisual[]): boolean {
    const goneS = engine.time - workedAt;
    if (!worked || goneS < 0 || goneS > CREW_WATCH_S) { worked = null; dressCar(null); return false; }
    mine.goneS = Math.max(goneS, 0.001);
    mine.wallS = engine.time;
    mine.visual = cars[worked.index];
    return true;
  }

  return {
    root,

    jump(): void { worked = null; workedAt = -Infinity; stopped = null; dressCar(null); },

    update(engine: RaceEngine, cars: readonly CarVisual[], eye?: THREE.Vector3, taken?: Set<number>): void {
      let car = focusCar(engine, eye, taken);
      // Let the other crew have it while these still have a car to watch.
      if (car && car !== worked && car !== engine.playerCar && taken && worked && engine.time - workedAt < 2.5) car = null;
      if (car) taken?.add(car.index);
      mine.goneS = undefined;
      const working = !!car?.inPitBox, ahead = car?.perception.pitBoxAheadM ?? -1;
      if (!car || (!working && !(ahead >= 0 && ahead < CREW_OUT_LEAD_M))) {
        root.visible = watchItGo(engine, cars);
        if (root.visible) this.poseFrom(mine);
        return;
      }
      const view = engine.pitStopOf(car);
      worked = working && view.result ? car : null;
      workedAt = engine.time;

      // The box is taken from the car and not from the paint: they work on it
      // where it stopped, which is why stopping off the marks costs time. Until
      // it has stopped they stand at the marks.
      const { track, pitGeom: g } = engine, mark = track.indexAt(car.pitBoxS);
      const lat = g.sign * (g.divider + g.garageFace) * 0.5;
      // Between the nodes of the track, which are three metres apart.
      const { x: mx, y: mz } = track.toWorld(car.pitBoxS, lat, _at);
      const mh = Math.atan2(track.tx[mark], track.tz[mark]);
      // A car already working when they first see it has been there a while.
      if (!working) { stopped = car; stoppedAt = Infinity; }
      else if (stopped !== car) { stopped = car; stoppedAt = -Infinity; }
      else if (stoppedAt === Infinity) stoppedAt = engine.time;
      const settled = working ? Math.min(1, (engine.time - stoppedAt) / crewSettleS(view.shuffleS)) : 0;
      const k = ease(settled), turn = car.physics.heading - mh;
      const heading = mh + Math.atan2(Math.sin(turn), Math.cos(turn)) * k;
      marks.makeRotationY(mh).setPosition(mx, track.elevationAt(car.pitBoxS) + PIT_APRON_HEIGHT_M, mz);
      box.makeRotationY(heading).setPosition(
        mx + (car.physics.position.x - mx) * k,
        track.elevationAt(working ? car.s : car.pitBoxS) + PIT_APRON_HEIGHT_M,
        mz + (car.physics.position.y - mz) * k,
      );

      // Whether +x is towards the garages depends on the circuit and on which
      // side its pit lane is, so it is measured.
      mine.outward = (Math.cos(heading) * track.nx[mark] - Math.sin(heading) * track.nz[mark]) * g.sign >= 0 ? 1 : -1;
      mine.result = view.result; mine.progress = view.result ? view.progress : null;
      mine.elapsedS = view.elapsedS; mine.wallS = engine.time;
      mine.working = working; mine.settled = settled; mine.toGoM = working ? 0 : Math.max(0.01, ahead);
      // Braking at a pit lane's rate. Only the time runs on once it has stopped, so nobody is thrown at it.
      const toStop = working ? 0 : Math.max(car.physics.speedMs / 6.2, Math.sqrt(Math.max(0, ahead - 0.9) / 3.2));
      const since = engine.time - seenAt;
      mine.toStopS = since > 0 && since < 0.2 ? Math.max(toStop, mine.toStopS - since * 1.5) : toStop;
      seenAt = engine.time;
      mine.visual = cars[car.index];
      mine.worn = car.compound; mine.fresh = view.fitting ?? mine.fresh;
      mine.sharp = view.sharp;
      mine.teamId = car.team.id; mine.teamColour = car.team.colour; mine.teamAccent = car.team.accent;
      this.poseFrom(mine);
    },

    poseFrom(frame: CrewFrame): void {
      root.visible = true;
      const { result: r, progress: prog, working } = frame, gone = frame.goneS ?? 0;
      stage.matrix.copy(frame.box); stage.matrixWorldNeedsUpdate = true;

      // --- What everybody is told
      const hold = r?.holdBeforeWorkS ?? 0, onIt = working || gone > 0;
      cue.t = onIt && r ? frame.elapsedS + gone - hold : -1;
      cue.wall = frame.wallS;
      cue.clocks = onIt && r ? clocks : null;
      if (r) {
        for (let c = 0; c < 4; c++) {
          const k = cornerClock(r, c, clocks[c]);
          k.start -= hold; k.loosened -= hold; k.offFrom -= hold; k.offTo -= hold; k.onFrom -= hold; k.onTo -= hold; k.tightFrom -= hold; k.done -= hold;
        }
        cue.dropTo = r.stationaryS - r.heldS - RELEASE_REACTION_S - hold; cue.dropFrom = cue.dropTo - JACKS_DOWN_S;
      }
      if (!onIt || !r) cue.dropTo = cue.dropFrom = Infinity;
      cue.jackFront = gone > 0 ? 0 : prog?.jackFront ?? 0; cue.jackRear = gone > 0 ? 0 : prog?.jackRear ?? 0;
      cue.nose = prog?.nose ?? 0; cue.noseChange = r?.noseChange ?? false; cue.wingGone = !!wingsOf && !wings[0].children.length;
      cue.toGo = onIt ? 0 : frame.toGoM;
      const near = (from: number): number => (gone > 0 ? 1 : Math.max(0, Math.min(1, 1 - frame.toStopS / from)));
      cue.frontIn = near(0.55); cue.rearIn = near(1.0); cue.gone = gone; cue.sharp = !!frame.sharp; cue.outward = frame.outward;
      cue.settle = gone > 0 ? 1 : frame.settled;
      _inv.copy(frame.box).invert();
      const at = frame.marks ?? frame.box;
      _m.multiplyMatrices(_inv, at);
      cue.offX = cue.settle < 1 ? _m.elements[12] / Math.max(1e-3, 1 - ease(cue.settle)) : 0;
      cue.offZ = cue.settle < 1 ? _m.elements[14] / Math.max(1e-3, 1 - ease(cue.settle)) : 0;
      const v = frame.visual ?? null;
      if (v) {
        cue.car.setFromMatrixPosition(v.root.matrixWorld).applyMatrix4(_inv);
        if (gone <= 0) for (let c = 0; c < 4; c++) if (wheelOf(v, c).visible) spin[c] = wheelOf(v, c).rotation.x;
      } else cue.car.set(-frame.outward * gone, 0, 6 * gone * gone);
      moves.update(cue);

      // --- The people
      for (let i = 0; i < n; i++) {
        const p = moves.people[i];
        solveCrew(p.stance, p.hands, p.look, p.size, bones);
        crew.pose(i, bones, solved.shut[RIGHT], solved.shut[LEFT]);
        const st = p.stance;
        patches.setMatrixAt(i, _m.makeRotationY(st.yaw).setPosition((solved.ankle[0].x + solved.ankle[1].x + solved.hip.x) / 3, 0.012, (solved.ankle[0].z + solved.ankle[1].z + solved.hip.z) / 3));
      }
      crew.done();
      patches.instanceMatrix.needsUpdate = true;
      if (dressed !== frame.teamId) {
        dressed = frame.teamId;
        // The team's colour with dark sleeves. Helmets too, but for the ones a driver looks for: the jacks and the light.
        const main = new THREE.Color(frame.teamColour), trim = new THREE.Color(frame.teamAccent);
        const bright = (c: THREE.Color): number => c.r * 0.3 + c.g * 0.6 + c.b * 0.1;
        // A black car still has a crew that can be seen against it.
        const b = bright(main); if (b < 0.026) main.multiplyScalar(Math.min(2.4, 0.026 / Math.max(b, 1e-3))).lerp(new THREE.Color(0x4a5058), 0.10 + 0.4 * Math.max(0, 1 - b / 0.008));
        const dark = main.clone().multiplyScalar(0.10).lerp(new THREE.Color(0x15171b), 0.4);
        const lid = bright(trim) < 0.03 ? main : trim;
        PIT_CREW.forEach((c, i) => crew.dress(i, main, dark, /jack|spotter/.test(c.role) ? lid : main));
        hose.color.copy(trim).multiplyScalar(0.12).lerp(new THREE.Color(0x101114), 0.6);
      }

      // --- Guns, hoses, drivers
      _m.multiplyMatrices(_inv, at);
      for (let c = 0; c < 4; c++) {
        const g = moves.guns[c], h = HUBS[c];
        guns.setMatrixAt(c, _tool.compose(g.at, g.turn, ONE));
        _v.set(Math.sign(h.x) * HOSE_DROP.x, GANTRY_Y - 0.33, h.z > 0 ? HOSE_DROP.front : HOSE_DROP.rear).applyMatrix4(_m);
        _w.copy(GUN_AIR).applyQuaternion(g.turn).add(g.at);
        hoses.set(c, _v, _w, _air.copy(DOWN).applyQuaternion(g.turn));
      }
      hoses.done();
      moves.drivers.forEach((d, i) => drivers.setMatrixAt(i, _tool.compose(d.at, d.turn, ONE)));
      control.setMatrixAt(0, _tool.compose(moves.control.at, moves.control.turn, ONE)); moves.bottles.forEach((b, i) => bottles.setMatrixAt(i, _tool.compose(b.at, b.turn, ONE)));
      control.instanceMatrix.needsUpdate = bottles.instanceMatrix.needsUpdate = guns.instanceMatrix.needsUpdate = drivers.instanceMatrix.needsUpdate = true;

      // --- Jacks
      const jack = (which: number, i: number, plan: JackPlan, j: JackProp): void => {
        _tool.makeRotationY(j.yaw).setPosition(j.pivot.x, plan.pivotY, j.pivot.z);
        bases[which].setMatrixAt(i, _tool);
        levers[which].setMatrixAt(i, _tool.multiply(_m.makeRotationX(j.angle)));
      };
      jack(0, 0, FRONT_JACK, moves.jacks.front); jack(0, 1, FRONT_JACK, moves.jacks.spareFront);
      jack(1, 0, REAR_JACK, moves.jacks.rear); jack(1, 1, REAR_JACK, moves.jacks.spareRear);
      for (const m of [...levers, ...bases]) m.instanceMatrix.needsUpdate = true;

      // --- Wheels: the car's own are out of sight while the crew have them
      wheels.wear(frame.worn, frame.fresh);
      for (let i = 0; i < 8; i++) {
        const w = moves.wheels[i], g = wheels.wheels[i];
        g.visible = w.shown; g.position.copy(w.at); g.quaternion.copy(w.turn);
      }
      if (v && gone <= 0) {
        dressCar(v);
        for (let c = 0; c < 4; c++) {
          const own = wheelOf(v, c);
          own.visible = !moves.bare[c];
          if (moves.bare[c]) own.rotation.x = 0;
        }
      } else dressCar(null);
      const changing = !!v && cue.noseChange && moves.wings[0].shown;
      if (changing) { if (gone <= 0) { takeWings(v); showWing(v, false); } } else takeWings(null);
      wings.forEach((g, i) => {
        const w = moves.wings[i];
        // The new one is the car's own as soon as it is let go.
        g.visible = changing && !(i === 1 && gone > 0); g.position.copy(w.at); g.quaternion.copy(w.turn);
      });

      // --- The light
      lamp.matrix.copy(at).multiply(_m.makeTranslation(LIGHT_AT.x * frame.outward, LIGHT_AT.y, LIGHT_AT.z)); lamp.matrixWorldNeedsUpdate = true;
      const go = gone > 0 || !!prog?.green;
      if (go || !working) red.color.setRGB(0.09, 0.012, 0.01); else red.color.setRGB(3.2, 0.12, 0.06);
      if (go) green.color.setRGB(0.10, 3.0, 0.42); else green.color.setRGB(0.01, 0.07, 0.02);
    },

    dispose(): void {
      dressCar(null);
      for (const d of disposables) d.dispose();
      root.clear();
    },
  };
}
const _tool = new THREE.Matrix4(), _air = new THREE.Vector3();

function footShadow(): { geo: THREE.BufferGeometry; mat: THREE.Material } {
  const geo = new THREE.RingGeometry(0, 0.5, 20, 4);
  const at = geo.getAttribute('position');
  const colour = new Float32Array(at.count * 4);
  for (let i = 0; i < at.count; i++) {
    const out = Math.min(1, Math.hypot(at.getX(i), at.getY(i)) * 2);
    colour[i * 4 + 3] = 0.75 * (1 - out) ** 1.5;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colour, 4));
  return {
    // Longer than it is wide, and forward of the feet, where a bent back is.
    geo: geo.scale(1.1, 1.5, 1).rotateX(-Math.PI / 2),
    mat: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }),
  };
}
