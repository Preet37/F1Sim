import * as THREE from 'three';
import {
  CREW_DETAIL_HIGH, CREW_DETAIL_LOW, CREW_INSTANCES_PER_FIGURE,
  POSTURES, blendPosture, crewBuild, crewToolGeometries, makeCrewJoints,
  makePosture, poseCrew, writeCrewMatrices,
  type CrewBuild, type CrewJoints, type Posture,
} from './CrewFigure';
import { buildCrewRig } from './CrewBody';
import {
  PIT_CREW, WHEEL_CORNERS,
  type CornerResult, type CrewStation, type PitStopProgress,
} from '../race/PitStopChoreography';
import { PIT_APRON_DEPTH_M, PIT_APRON_HEIGHT_M } from '../track/PitGeometry';
import type { RaceEngine } from '../race/RaceEngine';
import type { CarEntry } from '../race/CarEntry';

/**
 * The pit crew, doing a pit stop.
 *
 * Twenty-one people in the right places doing the right jobs at the right
 * moments, plus their guns, their wheels, their jacks and the light that
 * releases the driver. Driven entirely from `RaceEngine.pitStopOf` — the same
 * resolved stop the simulation is counting down — so what the player watches
 * and what the clock says are the same event. A wheel is fitted on screen at
 * the instant the model says that corner fitted it, and a corner that has a
 * cross-threaded nut is visibly the one everybody is waiting for.
 *
 * ===========================================================================
 * WHY THERE IS ONLY ONE OF THESE
 * ===========================================================================
 *
 * "insane amount of pit crews". There were a hundred and ten figures standing
 * in the pit lane — eleven at each of ten garages, in fixed poses, permanently,
 * whether or not anything was happening. That is not what a pit lane looks
 * like. Between stops a crew is INSIDE the garage; they come over the wall when
 * their car is on its way in and they go back afterwards. Nineteen boxes with a
 * full crew standing to attention in them is the loudest wrong note in the
 * scene, and it is also the expensive way to be wrong.
 *
 * So the paddock keeps a handful of people at each garage — the ones who really
 * are always there — and this module owns exactly ONE crew: the one working on
 * the car in front of you. It follows whichever car is being serviced, it is
 * hidden when none is, and while it is hidden it costs one visibility test.
 *
 * ===========================================================================
 * WHAT IT COSTS
 * ===========================================================================
 *
 * Six instanced meshes for the people — thigh, shin, torso, head, upper arm,
 * forearm; see `CrewFigure` for why those six — and three more for the guns,
 * the wheels and the jacks. Nine draw calls for the entire working crew, one
 * material for the lot, and 210 matrices written per frame only while a car is
 * actually in its box.
 *
 * TWENTY-ONE DIFFERENT PEOPLE COST THE SAME AS TWENTY-ONE IDENTICAL ONES, which
 * is the only reason #24's "the people are like legos" could be answered at all
 * at this budget. Stature and girth ride in the per-part instance MATRIX, which
 * was already being written every frame; kit rides in the per-part instance
 * COLOUR, which was already being written once per team; and the kneeling side
 * is one number in the pose. No extra geometry, no extra material, no extra
 * draw call — the sixth mesh is the helmet coming out of the torso so that a
 * heavier person does not also get a bigger head.
 */

/**
 * Everything the crew need to be posed, with no engine attached.
 *
 * ===========================================================================
 * WHY THIS TYPE EXISTS
 * ===========================================================================
 *
 * The crew were only ever reachable from a live `RaceEngine`: the update took
 * one, found the car, asked it for the resolved stop, and read the track spline
 * for the box's world transform. Twenty-one people doing the most legible
 * two seconds in the sport, and the only way to see them was to drive into the
 * pit lane at the right moment and hope the camera was pointing the right way.
 *
 * The engine is doing three separable jobs in that call — deciding WHICH car,
 * deciding WHERE its box is in the world, and supplying the resolved stop — and
 * only the third is really about a pit stop. `PitStopChoreography` is already
 * free of Three.js and of the engine for exactly this reason and says so at the
 * top of the file: *"there is exactly one description of a pit stop in this
 * project and this is it."* The renderer had not kept its half of that bargain.
 *
 * So the engine lookup is now a thin function that produces one of these, and
 * `poseFrom` — which is the whole 250 lines of animation — takes this and
 * nothing else. The race passes a frame built from the car; the garage screen
 * passes a frame built from a flat pad and a stop it resolved itself. Both get
 * the same twenty-one people, because there is only one of them.
 */
export interface CrewFrame {
  /**
   * The box, as a world transform: origin on the ground at the car's contact
   * point, local +z along its nose, local +x its left.
   */
  box: THREE.Matrix4;
  /** The same rotation as `box`, as a heading in radians, for the gantry. */
  heading: number;
  /**
   * Which way local +x runs relative to the garages: +1 or -1.
   *
   * Measured rather than assumed at the call site, because it depends on the
   * circuit's normal convention and on which side the pit lane is. Getting it
   * backwards puts every crew member on the garage side out in the fast lane.
   */
  outward: number;
  /** Lateral distance from the centreline to the garage frontage, metres. */
  apronFrom: number;
  /** Lateral distance from the centreline to the car, metres. */
  carMag: number;
  /** The resolved stop's progress, or null while the crew are only waiting. */
  progress: PitStopProgress | null;
  /** The resolved corners, or null for the same reason. */
  corners: readonly CornerResult[] | null;
  /** Seconds since the car came to rest. */
  elapsedS: number;
  /**
   * True when the front wing assembly is being changed.
   *
   * Separate from `progress.nose`, which is how far through that work the crew
   * are: the pair at the nose are down on it properly only during a real change
   * and merely steadying it otherwise, so the animation needs to know which of
   * those two things a zero means.
   */
  noseChange: boolean;
  /** True once the car is stopped in its box. False while it is arriving. */
  working: boolean;
  /** How far they have come from the marks to the car since it stopped, 0..1. Left out, they are there. */
  settled?: number;
  /** Whose crew this is. Used to decide when the kit colours need rewriting. */
  teamId: string;
  teamColour: number;
  /** Seconds since the car drove away. Left out while it is still there. */
  goneS?: number;
}

export interface PitCrewScene {
  root: THREE.Group;
  /**
   * Poses the crew for this frame. Costs one branch when nothing is happening.
   * Two crews share the lane: `taken` holds the cars another one already has.
   */
  update(engine: RaceEngine, eye?: THREE.Vector3, taken?: Set<number>): void;
  /**
   * Poses the crew from a frame that no engine produced.
   *
   * This is what `update` calls once it has finished asking the engine
   * questions, and it is public so that a screen with no race running — the
   * garage's pit-stop study — can drive the same crew through the same
   * animation from a stop it resolved itself. There is one implementation of a
   * pit stop being performed and this is the way in to it.
   */
  poseFrom(frame: CrewFrame): void;
  /** Whoever they were watching leave was in another moment. */
  jump(): void;
  dispose(): void;
}

/**
 * How far up the lane the crew come over the wall, metres.
 *
 * A real crew is out and set well before the car arrives — the reference
 * photographs are all of a crew already kneeling in position with the box
 * empty. At the 80 km/h limit this is about six seconds, which is enough for
 * the player to see them waiting and know which box is theirs.
 */
const CREW_OUT_LEAD_M = 140;
/** How long they take to step from the marks to where the car really stopped. */
const CREW_SETTLE_S = 0.35;

/** How long they stand and watch after the car has gone, seconds. */
const CREW_WATCH_S = 5;

/**
 * How far the jacks lift the car, metres.
 *
 * Enough to get the wheels clear of the ground and no more — a Formula 1 jack
 * raises the car about eight centimetres, which is all the tyre needs to come
 * off the hub. It lives here rather than in the renderer because the crew's
 * hands and the car's floor have to agree about it.
 */
export const PIT_JACK_LIFT_M = 0.08;

/** Height of the release light above the ground, metres. */
const LIGHT_H = 2.4;

/** Radius of a wheel at its centre height, metres. */
const WHEEL_RADIUS_M = 0.36;

const _m = new THREE.Matrix4();
const _fig = new THREE.Matrix4();
const _tool = new THREE.Matrix4();
const _pos = new THREE.Vector3();
/**
 * The frame `update` hands to `poseFrom`, reused.
 *
 * This module allocates nothing per frame — that is the whole reason twenty-one
 * animated people cost nine draw calls — and building a fresh object and a
 * fresh `Matrix4` sixty times a second to hand across a function boundary
 * inside the same closure would be a silly place to start. `box` aliases the
 * scratch matrix the caller has just written, and `poseFrom` notices.
 */
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

const smooth = (t: number): number => {
  const c = t < 0 ? 0 : t > 1 ? 1 : t;
  return c * c * (3 - 2 * c);
};
/** Smooth ramp from 0 to 1 across [a, b]. */
const ramp = (t: number, a: number, b: number): number => smooth((t - a) / (b - a || 1e-6));

/**
 * One crew member's live state.
 *
 * Position and posture are both animated, because half of what a stop looks
 * like is people MOVING between two places — the wheel-off man walking the used
 * tyre backwards out of the way, the wheel-on man stepping in with the new one.
 * A crew that changes pose without changing position reads as animatronics.
 */
interface Member {
  station: CrewStation;
  /** Index into `WHEEL_CORNERS` for the twelve on the wheels, or -1. */
  corner: number;
  joints: CrewJoints;
  mats: THREE.Matrix4[];
  /** Per-figure phase, so nobody breathes in time with anybody else. */
  phase: number;
  /**
   * WHO THIS PERSON IS: their stature, their girth, which knee they go down on,
   * how their arms hang, and what their kit is made of.
   *
   * Seeded off the station index and nothing else, so the twenty-one people at
   * a garage are the same twenty-one people on every stop of the weekend —
   * which is what makes them people rather than a randomiser. Every team's crew
   * is built the same way and coloured differently, which is what a crew is.
   */
  build: CrewBuild;
}

export function buildPitCrew(quality: 'low' | 'high'): PitCrewScene {
  const root = new THREE.Group();
  root.name = 'pit-crew';
  root.visible = false;
  // Each crew's own, because it is still standing there when the next car comes in.
  const _box = new THREE.Matrix4();
  const _crewFrame: CrewFrame = {
    box: _box, heading: 0, outward: 1, apronFrom: 0, carMag: 0,
    progress: null, corners: null, elapsedS: 0, noseChange: false,
    working: false, teamId: '', teamColour: 0xffffff,
  };

  const detail = quality === 'low' ? CREW_DETAIL_LOW : CREW_DETAIL_HIGH;
  const tools = crewToolGeometries(detail);

  const disposables: { dispose(): void }[] = [tools.gun, tools.tyre, tools.jack];
  const metal = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.34, metalness: 0.55,
  });
  const rubber = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.88, metalness: 0.0,
  });
  disposables.push(metal, rubber);

  const members: Member[] = PIT_CREW.map((station, i) => ({
    station,
    corner: station.corner ? WHEEL_CORNERS.indexOf(station.corner) : -1,
    joints: makeCrewJoints(),
    mats: Array.from({ length: CREW_INSTANCES_PER_FIGURE }, () => new THREE.Matrix4()),
    phase: (i * 0.6180339) % 1,
    build: crewBuild(i + 1),
  }));
  const n = members.length;

  // --- The people ---------------------------------------------------------
  const crew = buildCrewRig(n, detail);
  root.add(crew.mesh);
  disposables.push(crew);

  // --- What they are holding ----------------------------------------------
  const guns = new THREE.InstancedMesh(tools.gun, metal, 4);
  // Eight wheels: the four coming off and the four going on, corner-indexed —
  // slots 0-3 are the used tyres, 4-7 the new ones.
  const wheels = new THREE.InstancedMesh(tools.tyre, rubber, 8);
  const jacks = new THREE.InstancedMesh(tools.jack, metal, 2);
  for (const mesh of [guns, wheels, jacks]) {
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    root.add(mesh);
  }

  // A soft dark patch under each of them. Without one they hang over the road on
  // every machine that casts no shadows, and most machines cast none.
  const patch = footShadow();
  const patches = new THREE.InstancedMesh(patch.geo, patch.mat, n);
  patches.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  patches.frustumCulled = false;
  patches.renderOrder = 1;
  root.add(patches);
  disposables.push(patch.geo, patch.mat, patches);

  // --- The release light --------------------------------------------------
  //
  // The thing the driver is actually looking at. A modern stop is released by a
  // light: each gun reports when its nut is tight, the system goes green on its
  // own, and the driver leaves on the light rather than on a man with a board.
  // So it is drawn, it is unlit geometry so it carries through the bloom pass,
  // and it is the only thing in the box that changes colour.
  const lampGeo = new THREE.SphereGeometry(0.12, 12, 8);
  const lampMat = new THREE.MeshBasicMaterial({ color: 0x351008, toneMapped: false });
  const mastMat = new THREE.MeshStandardMaterial({ color: 0x24282e, roughness: 0.55 });
  const mastGeo = new THREE.CylinderGeometry(0.036, 0.05, LIGHT_H, 8);
  const headGeo = new THREE.BoxGeometry(0.30, 0.36, 0.16);
  const gantry = new THREE.Group();
  const mast = new THREE.Mesh(mastGeo, mastMat);
  mast.position.y = LIGHT_H * 0.5;
  const head = new THREE.Mesh(headGeo, mastMat);
  head.position.y = LIGHT_H;
  const lamp = new THREE.Mesh(lampGeo, lampMat);
  lamp.position.set(0, LIGHT_H, -0.10);
  gantry.add(mast, head, lamp);
  root.add(gantry);
  disposables.push(lampGeo, lampMat, mastGeo, mastMat, headGeo);

  const blend = makePosture();
  let colouredFor = '';

  /**
   * The car whose stop is worth drawing.
   *
   * The player's, whenever the player is in the lane and still owes a stop or
   * is in the middle of one — that is the stop they are living through, and the
   * crew waiting at their box is half of the answer to "where is my pit".
   * Failing that, any car in a box, and then one that is on its way to its own: an AI stop
   * happening in front of you is worth seeing, and a crew is out before its car arrives.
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

  /** Still in the box, watching it go down the lane. */
  function watchItGo(engine: RaceEngine): boolean {
    const goneS = engine.time - workedAt;
    if (!worked || goneS < 0 || goneS > CREW_WATCH_S) { worked = null; return false; }
    _crewFrame.goneS = Math.max(goneS, 0.001);
    return true;
  }

  return {
    root,

    jump(): void { worked = null; workedAt = -Infinity; stopped = null; },

    update(engine: RaceEngine, eye?: THREE.Vector3, taken?: Set<number>): void {
      let car = focusCar(engine, eye, taken);
      // Let the other crew have it while these still have a car to watch.
      if (car && car !== worked && car !== engine.playerCar && taken && worked && engine.time - workedAt < 2.5) car = null;
      if (car) taken?.add(car.index);
      _crewFrame.goneS = undefined;
      if (!car) {
        root.visible = watchItGo(engine);
        if (root.visible) this.poseFrom(_crewFrame);
        return;
      }

      const view = engine.pitStopOf(car);
      const working = car.inPitBox;
      const boxAhead = car.perception.pitBoxAheadM;
      const approaching = !working && boxAhead >= 0 && boxAhead < CREW_OUT_LEAD_M;
      if (!approaching && !working) {
        root.visible = watchItGo(engine);
        if (root.visible) this.poseFrom(_crewFrame);
        return;
      }
      root.visible = true;
      worked = working && view.result ? car : null;
      workedAt = engine.time;

      // The box's frame, taken from the CAR and not from the painted marks: the
      // crew work on the car where it actually stopped, which is the whole
      // reason stopping off the marks costs time. While the car is still
      // arriving the frame is the marks themselves, so the crew are set up at
      // the box rather than walking down the lane alongside the car.
      const track = engine.track;
      const idx = track.indexAt(working ? car.s : car.pitBoxS);
      const g = engine.pitGeom;
      // A car already working when they first see it has been there a while.
      if (!working) { stopped = car; stoppedAt = Infinity; }
      else if (stopped !== car) { stopped = car; stoppedAt = -Infinity; }
      else if (stoppedAt === Infinity) stoppedAt = engine.time;
      const settled = working ? ramp(engine.time, stoppedAt, stoppedAt + CREW_SETTLE_S) : 0;

      const mark = track.indexAt(car.pitBoxS);
      let carMag = (g.divider + g.garageFace) * 0.5;
      const lat = g.sign * carMag;
      let px = track.px[mark] + track.nx[mark] * lat;
      let pz = track.pz[mark] + track.nz[mark] * lat;
      let heading = Math.atan2(track.tx[mark], track.tz[mark]);
      if (settled > 0) {
        px += (car.physics.position.x - px) * settled;
        pz += (car.physics.position.y - pz) * settled;
        const turn = car.physics.heading - heading;
        heading += Math.atan2(Math.sin(turn), Math.cos(turn)) * settled;
        carMag += (Math.abs(car.lateral) - carMag) * settled;
      }
      const baseY = track.elevation[idx];
      const sinH = Math.sin(heading);
      const cosH = Math.cos(heading);
      _box.set(
        cosH, 0, sinH, px,
        0, 1, 0, baseY,
        -sinH, 0, cosH, pz,
        0, 0, 0, 1,
      );

      // Which way the crew frame's +x runs relative to the garages.
      //
      // Local +x maps to world (cos h, -sin h). Whether that increases or
      // decreases the distance from the centreline depends on the circuit's
      // normal convention and on which side the pit lane is, so it is measured
      // rather than assumed — get it wrong and every crew member on the garage
      // side is standing in the fast lane instead.
      const outward = (cosH * track.nx[idx] - sinH * track.nz[idx]) * g.sign >= 0 ? 1 : -1;
      const apronFrom = g.garageFace - PIT_APRON_DEPTH_M;

      _crewFrame.box = _box;
      _crewFrame.heading = heading;
      _crewFrame.outward = outward;
      _crewFrame.apronFrom = apronFrom;
      _crewFrame.carMag = carMag;
      _crewFrame.progress = view.result ? view.progress : null;
      _crewFrame.corners = view.result ? view.result.corners : null;
      _crewFrame.elapsedS = view.elapsedS;
      _crewFrame.noseChange = view.result?.noseChange ?? false;
      _crewFrame.working = working;
      _crewFrame.settled = settled;
      _crewFrame.teamId = car.team.id;
      _crewFrame.teamColour = car.team.colour;
      this.poseFrom(_crewFrame);
    },

    poseFrom(frame: CrewFrame): void {
      root.visible = true;
      // Aliased when `update` is the caller — it has just written this very
      // matrix — and copied when a screen outside the race supplies its own.
      if (frame.box !== _box) _box.copy(frame.box);
      const { outward, apronFrom, carMag, heading, working } = frame;
      const settled = working ? frame.settled ?? 1 : 0;
      const prog = frame.progress;
      const done = frame.corners;
      const t = frame.elapsedS;

      // SERVING A TIME PENALTY.
      //
      // The car is stationary and the crew may not touch it: "it may not be
      // worked on until the Car has been stationary for the duration of the
      // penalty. In this context, touching the Car or driver by hand or tools
      // or equipment will all constitute working" (Art. B1.9.5c).
      //
      // So for those five or ten seconds everybody stands up and steps back off
      // the car, and nothing else happens — no jacks, no guns, no wheels. It is
      // the one part of a pit stop that is entirely about people NOT doing
      // something, and drawing it is the only way a player ever sees what a
      // five-second penalty actually costs: they watch their own crew stand
      // there, and then the stop still has to happen.
      const standOff = prog !== null && prog.phase === 'penalty-hold' ? 1 : 0;

      const gone = frame.goneS ?? 0;
      const away = gone > 0 ? ramp(gone, 0, 0.6) : 0;
      // The car comes down once the last nut is tight, and the men at each end
      // are out of its way before it is let go.
      const last = done && !standOff ? Math.max(done[0].doneS, done[1].doneS, done[2].doneS, done[3].doneS) : Infinity;
      const clearOff = gone > 0 ? 1 : prog && t > last ? smooth(1 - prog.jack) : 0;

      for (let i = 0; i < n; i++) {
        const m = members[i];
        const st = m.station;
        const ci = m.corner;
        const cp = prog && ci >= 0 ? prog.corners[ci] : null;
        const doneS = done && ci >= 0 ? done[ci].doneS : 0;

        let a: Posture = POSTURES.ready;
        let b: Posture = POSTURES.ready;
        let k = 0;
        let dx = 0;
        let dz = 0;

        switch (st.role) {
          case 'gun': {
            // On the nut from the moment the car is up until this corner's gun
            // reports, then off it and back out of the way.
            const on = cp ? ramp(t, 0.08, 0.28) * (1 - ramp(t, doneS, doneS + 0.22)) : 0;
            a = POSTURES.ready; b = POSTURES.gun; k = on;
            dx = -on * 0.32;
            break;
          }
          case 'wheel-off': {
            // Takes the used wheel and walks it clear.
            const pull = cp ? smooth(cp.removing) : 0;
            const clear = cp ? ramp(t, doneS - 0.8, doneS) : 0;
            a = POSTURES.ready; b = POSTURES.fit;
            k = pull * (1 - clear);
            dx = -pull * 0.28 + clear * 0.60;
            dz = -clear * 0.80;
            break;
          }
          case 'wheel-on': {
            // Holds the new wheel, steps in with it, steps back out.
            const fit = cp ? smooth(cp.fitting) : 0;
            const back = cp ? ramp(t, doneS - 0.4, doneS + 0.15) : 0;
            a = POSTURES.carry; b = POSTURES.fit;
            k = fit * (1 - back);
            dx = -fit * 0.42 + back * 0.66;
            dz = back * 0.60;
            break;
          }
          case 'front-jack':
          case 'rear-jack': {
            // In as the car arrives, lever down to lift it, hold it there, and
            // out as it drops. `jack` is bent over the handle, `jackUp` is the
            // moment of straightening to drive the lever down.
            const lift = prog ? prog.jack : 0;
            a = POSTURES.jack; b = POSTURES.jackUp; k = 1 - lift;
            // Stood off the car's line until it has actually stopped, because
            // the front jack man's own rule is that he steps in front of a car
            // that is no longer moving.
            dz = (1 - settled) * (st.role === 'front-jack' ? 1.1 : -1.1);
            if (st.role === 'front-jack') dx = clearOff * 1.55;
            else dz -= clearOff * 0.7;
            break;
          }
          case 'spare-jack':
            a = POSTURES.stand; b = POSTURES.ready; k = 0.1 + 0.3 * settled;
            break;
          case 'stabiliser':
            // Hands on the sidepod once the car is up and the guns are pulling.
            a = POSTURES.ready; b = POSTURES.jack; k = prog ? prog.jack * 0.5 : 0;
            break;
          case 'front-wing': {
            // Steadying the wing all stop; down on it properly only when it is
            // being changed.
            const nose = prog ? prog.nose : 0;
            a = POSTURES.ready; b = POSTURES.fit;
            k = frame.noseChange ? smooth(Math.sin(nose * Math.PI)) : 0.12;
            break;
          }
          default:
            // The spotter, up on his feet and looking down the lane.
            a = POSTURES.stand; b = POSTURES.ready; k = 0.2;
            break;
        }

        // ...and then, if the car is serving a penalty, none of the above is
        // happening. Everyone straightens up and takes a pace back off the car,
        // whatever their job would otherwise have been.
        if (standOff) {
          a = POSTURES.stand; b = POSTURES.stand; k = 0;
          dx = st.x > 0 ? 0.55 : -0.55;
          dz = 0;
        }

        // The car has gone. Up off the knees, a pace back, and watch it.
        if (away > 0) {
          a = st.role === 'front-jack' || st.role === 'rear-jack' ? POSTURES.jackUp : a;
          b = POSTURES.stand;
          k = away;
          if (st.x > 0) dx += 0.35 * away;
          else if (st.x < 0) {
            // The lane side, which it drives out across: the front of them run
            // back past its tail, the rest step into the empty box behind it.
            const front = st.z > -0.5;
            const go = front ? ramp(gone, 0, 1.15) : ramp(gone, 0.7, 1.5);
            if (front) { dx -= (st.role === 'front-wing' ? 0.6 : 0.1) * go; dz -= (st.z + 2.1 - (st.z - 1.7) * 0.5) * go; }
            else dx += 1.1 * go;
            if (go > 0 && go < 1) { b = POSTURES.ready; k = 1; }
          }
        }

        // A breath of idle motion, so nobody is a statue between tasks. Two
        // centimetres of hip height and a degree of lean — small, and the
        // difference between a crew and a display of mannequins.
        const idle = Math.sin((t + gone + m.phase * 6.2832) * 2.1) * 0.5 + 0.5;
        blendPosture(a, b, k, blend);
        blend.crouch += idle * 0.022;
        blend.spineLean += idle * 0.016;
        poseCrew(blend, m.joints, m.build);
        writeCrewMatrices(m.joints, m.mats, m.build);

        // The stations are authored in the GARAGE FRAME: +x is towards the
        // garages, whichever side of the car that turns out to be. `outward`
        // mirrors the whole plan into the car's own frame, headings included —
        // a reflection of the layout, applied as a rigid transform per figure,
        // so no geometry is drawn inside out. Without it the spare jack men and
        // the spotter stand out in the fast lane on half the calendar, which is
        // the one place in a pit lane where nobody stands.
        const lx = (st.x + dx) * outward;
        const lz = st.z + dz;
        // Feet on the garage apron where the apron is, so the crew on the
        // garage side are not sunk twelve centimetres into a concrete step.
        const mag = carMag + lx * outward;
        const lift = mag > apronFrom ? PIT_APRON_HEIGHT_M : 0;

        _fig.makeRotationY(st.heading * outward);
        _fig.setPosition(lx, lift, lz);
        patches.setMatrixAt(i, _tool.copy(_fig).setPosition(lx, lift + 0.03, lz).premultiply(_box));
        _fig.premultiply(_box);

        for (let q = 0; q < CREW_INSTANCES_PER_FIGURE; q++) m.mats[q].premultiply(_fig);
        crew.pose(i, m.mats);

        // --- Equipment ----------------------------------------------------
        if (standOff && ci >= 0) {
          // Tools down. A gun still on the nut during the hold would be the
          // exact thing the regulation forbids, drawn.
          guns.setMatrixAt(ci, ZERO);
          wheels.setMatrixAt(ci, ZERO);
          wheels.setMatrixAt(4 + ci, ZERO);
        } else if (ci >= 0) {
          const hub = hubOf(ci, outward);
          if (st.role === 'gun') {
            // In the hands, angled down at the nut. The hand joint is in the
            // figure's own frame, so the figure's matrix carries it.
            const hand = m.joints.hand[0];
            _tool.makeRotationX(-0.75);
            _tool.setPosition(hand.x, hand.y, hand.z + 0.06);
            guns.setMatrixAt(ci, _tool.premultiply(_fig));
          } else if (st.role === 'wheel-off') {
            // The used tyre: at the hub while it is being pulled, then in the
            // carrier's hands as he walks it back, then gone.
            const pull = cp ? smooth(cp.removing) : 0;
            if (pull <= 0.02 || (cp && cp.tightening > 0.9)) {
              wheels.setMatrixAt(ci, ZERO);
            } else {
              // Interpolate from the hub out to chest height in the carrier's
              // hands. `dx`/`dz` already carry him backwards.
              carried(_pos, lx, lz, st.heading * outward);
              _pos.set(
                hub.x + (_pos.x - hub.x) * pull,
                WHEEL_RADIUS_M + lift + pull * 0.42,
                hub.z + (_pos.z - hub.z) * pull,
              );
              _tool.identity().setPosition(_pos.x, _pos.y, _pos.z);
              wheels.setMatrixAt(ci, _tool.premultiply(_box));
            }
          } else if (st.role === 'wheel-on') {
            // The new tyre: held at the carrier's chest, then swung onto the
            // hub, then it is the car's and this stops drawing it.
            const fit = cp ? smooth(cp.fitting) : 0;
            const fitted = cp ? cp.tightening > 0.05 : false;
            if (fitted) {
              wheels.setMatrixAt(4 + ci, ZERO);
            } else {
              carried(_pos, st.x * outward, st.z, st.heading * outward);
              _pos.set(
                _pos.x + (hub.x - _pos.x) * fit,
                WHEEL_RADIUS_M + lift + (1 - fit) * 0.40,
                _pos.z + (hub.z - _pos.z) * fit,
              );
              _tool.identity().setPosition(_pos.x, _pos.y, _pos.z);
              wheels.setMatrixAt(4 + ci, _tool.premultiply(_box));
            }
          }
        } else if (standOff && (st.role === 'front-jack' || st.role === 'rear-jack')) {
          jacks.setMatrixAt(st.role === 'front-jack' ? 0 : 1, ZERO);
        } else if (st.role === 'front-jack' || st.role === 'rear-jack') {
          // The jack lies on the ground with its handle running back to the
          // operator's hands; the geometry is modelled that way round, so it
          // simply rides the figure's own transform.
          _tool.identity().setPosition(0, 0.14, 0);
          jacks.setMatrixAt(st.role === 'front-jack' ? 0 : 1, _tool.premultiply(_fig));
        }
      }

      crew.done();
      patches.instanceMatrix.needsUpdate = true;
      guns.instanceMatrix.needsUpdate = true;
      wheels.instanceMatrix.needsUpdate = true;
      jacks.instanceMatrix.needsUpdate = true;

      // Dressed once per team, not once per frame.
      if (colouredFor !== frame.teamId) {
        colouredFor = frame.teamId;
        members.forEach((m, i) => crew.dress(i, frame.teamColour, m.build));
      }

      // --- The light ------------------------------------------------------
      //
      // Four metres ahead of the car and just off its centreline, which is
      // where a driver waiting to be released is already looking: straight down
      // the lane he is about to rejoin, over his own nose. Set out in the fast
      // lane instead it is behind him and to one side, which is the one place
      // it is no use at all.
      _m.identity().setPosition(1.35 * outward, 0, 4.4).premultiply(_box);
      gantry.position.setFromMatrixPosition(_m);
      gantry.rotation.y = heading;
      const colour = gone > 0 || (prog && prog.green) ? 0x22ff44 : working ? 0xff2010 : 0x3a1208;
      if (lampMat.color.getHex() !== colour) lampMat.color.setHex(colour);
    },

    dispose(): void {
      for (const d of disposables) d.dispose();
      root.clear();
    },
  };
}

/** Half-track and axle positions of the car the crew are working on, metres. */
const HUB = [
  { x: 0.86, z: 1.72 },   // FL
  { x: -0.86, z: 1.72 },  // FR
  { x: 0.86, z: -1.68 },  // RL
  { x: -0.86, z: -1.68 }, // RR
];

const _hub = { x: 0, z: 0 };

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
    geo: geo.scale(1.1, 1.5, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.1),
    mat: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }),
  };
}

/** Where a wheel is while somebody holds it: in front of their chest, not through it. */
function carried(out: THREE.Vector3, x: number, z: number, heading: number): void {
  out.set(x + Math.sin(heading) * 0.4, 0, z + Math.cos(heading) * 0.4);
}

function hubOf(corner: number, outward: number): { x: number; z: number } {
  const h = HUB[corner] ?? HUB[0];
  _hub.x = h.x * outward;
  _hub.z = h.z;
  return _hub;
}
