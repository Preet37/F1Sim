/**
 * A pit crew at work, measured: hands on what they hold, knees and boots on the
 * ground and not under it, the gun on the nut while the nut turns, and nobody
 * anywhere they were not a moment ago.
 *
 * It runs the same `CrewMoves` and `solveCrew` the game draws, sixty times a
 * second from before the car arrives until the crew have finished with it.
 */
import * as THREE from 'three';
import { CrewMoves, type Cue } from '../../src/render/CrewMoves';
import { solveCrew, solved } from '../../src/render/CrewPose';
import { HUBS } from '../../src/render/PitKit';
import {
  JACKS_DOWN_S, PIT_CREW, RELEASE_REACTION_S, WHEEL_CORNERS, cornerClock, makeCornerClock, makePitStopProgress,
  pitStopProgress, resolvePitStop,
} from '../../src/race/PitStopChoreography';
import { Rng } from '../../src/core/MathUtils';

const FPS = 60;
/** Metres a body may go in one frame, and a boot, which goes twice as fast as the body over it. */
export const BODY_STEP_M = 0.12, BOOT_STEP_M = 0.18;
/** Metres a palm may be short of what it holds. */
export const REACH_M = 0.03;

export interface CrewWork {
  bodyStepM: number; bootStepM: number; shortM: number; underM: number; offNutM: number; closestM: number;
  /** How far a body is into the pillar between two garages. */
  pillarM: number;
  /** Who and when, for each of them. */
  at: Record<string, string>;
}

/** The pillar: how far from the middle of a box its face is, and how far ahead or behind it starts. */
const PILLAR_OUT_M = 1.6, PILLAR_ALONG_M = 4.4, BODY_M = 0.17;

export function crewAtWork(seed: number, outward: 1 | -1, sharp: boolean, noseChange = false): CrewWork {
  const r = resolvePitStop({ crewTimeS: 2.3, extraWorkS: noseChange ? 7 : 0, penaltyS: 0, holdBeforeWorkS: 0, noseChange, trafficRisk: 0 }, new Rng(seed));
  const clocks = [0, 1, 2, 3].map((c) => cornerClock(r, c, makeCornerClock()));
  const progress = makePitStopProgress();
  const moves = new CrewMoves(PIT_CREW, PIT_CREW.map((_, i) => ({ height: 0.955 + 0.085 * ((i * 0.618 + 0.13) % 1), girth: 1 })));
  const bones = Array.from({ length: 15 }, () => new THREE.Matrix4());
  const out: CrewWork = { bodyStepM: 0, bootStepM: 0, shortM: 0, underM: 0, offNutM: 0, pillarM: 0, closestM: Infinity, at: {} };
  const worst = (key: 'bodyStepM' | 'bootStepM' | 'shortM' | 'underM' | 'offNutM' | 'pillarM', v: number, who: string): void => {
    if (!Number.isFinite(v)) v = 99;
    if (v > out[key]) { out[key] = v; out.at[key] = who; }
  };
  const dropTo = r.stationaryS - r.heldS - RELEASE_REACTION_S;
  let last: THREE.Vector3[][] = [];
  for (let f = 0; f < FPS * (r.stationaryS + 5.5); f++) {
    const t = f / FPS - 1.5, on = t >= 0, gone = Math.max(0, t - r.stationaryS);
    pitStopProgress(r, Math.max(0, Math.min(t, r.stationaryS)), progress);
    const cue: Cue = {
      t: on ? t : -1, wall: t + 10, clocks: on ? clocks : null, dropFrom: on ? dropTo - JACKS_DOWN_S : Infinity, dropTo: on ? dropTo : Infinity,
      jackFront: gone ? 0 : progress.jackFront, jackRear: gone ? 0 : progress.jackRear, nose: 0, noseChange,
      toGo: on ? 0 : 3.2 * t * t, frontIn: on ? 1 : Math.max(0, 1 + t / 0.55), rearIn: on ? 1 : Math.max(0, 1 + t),
      offX: 0, offZ: 0.5, settle: on ? Math.min(1, t / 0.35) : 0, spin: [0, 0, 0, 0], gone, car: new THREE.Vector3(0, 0, 3.4 * gone * gone), sharp, outward,
    };
    moves.update(cue);
    const now: THREE.Vector3[][] = [];
    PIT_CREW.forEach((c, i) => {
      const p = moves.people[i], who = `${c.role} ${c.corner ?? ''} at ${t.toFixed(2)}s`;
      solveCrew(p.stance, p.hands, p.look, p.size, bones);
      for (let s = 0; s < 2; s++) {
        worst('shortM', solved.short[s], who);
        worst('underM', Math.max(0.06 - solved.knee[s].y, 0.07 - solved.ankle[s].y), who);
      }
      const { hip } = solved;
      worst('pillarM', Math.min(hip.x * outward + BODY_M - PILLAR_OUT_M, Math.abs(hip.z) + BODY_M - PILLAR_ALONG_M), who);
      now[i] = [solved.hip, solved.head, ...solved.ankle].map((v) => v.clone());
      if (last[i]) now[i].forEach((v, k) => worst(k < 2 ? 'bodyStepM' : 'bootStepM', v.distanceTo(last[i][k]), who));
    });
    last = now;
    for (let i = 0; i < now.length; i++) for (let j = i + 1; j < now.length; j++) {
      const d = Math.hypot(now[i][0].x - now[j][0].x, now[i][0].z - now[j][0].z);
      if (d < out.closestM) { out.closestM = d; out.at.closestM = `${PIT_CREW[i].role} ${PIT_CREW[i].corner ?? ''} and ${PIT_CREW[j].role} ${PIT_CREW[j].corner ?? ''} at ${t.toFixed(2)}s`; }
    }
    clocks.forEach((k, c) => {
      const turning = (t > k.start + 0.03 && t < k.loosened - 0.03) || (t > k.tightFrom + 0.03 && t < k.done - 0.03);
      if (!turning || k.problem) return;
      const g = moves.guns[c], h = HUBS[c];
      // The mouth of the gun is its own origin: on the axle, and as far out along it as the nut is.
      const wheel = moves.wheels[t < k.loosened ? c : 4 + c];
      worst('offNutM', Math.hypot(Math.abs(g.at.x) - Math.abs(h.x) - h.nut, g.at.y - wheel.at.y, g.at.z - wheel.at.z), `${WHEEL_CORNERS[c]} gun at ${t.toFixed(2)}s`);
    });
  }
  return out;
}
