import * as THREE from 'three';
import { CREW_REST } from './CrewBody';

/**
 * Where a working crew member's joints are, worked out from what they touch.
 *
 * `CrewFigure` poses people by angles, which is right for somebody who stands
 * about. Somebody with a gun on a wheel nut is the other way round: the hands
 * are where the gun is, the boots are on the ground, and everything between has
 * to follow. So this takes hips, boots and hands and finds the knees, the
 * elbows and the turn of every bone.
 */

export const RIGHT = 0;
export const LEFT = 1;
export type Side = typeof RIGHT | typeof LEFT;

/** The fifteen bones, in the order `tools/people/crew.py` numbers them. */
export const CREW_BONES = 15;
const THIGH = 0, SHIN = 2, TRUNK = 4, HEAD = 5, UPPER = 6, FORE = 8, HAND = 10, FOOT = 12, HIPS = 14;

/** Where the hips and boots are, and how the back is bent. */
export interface Stance {
  /** Middle of the hips. The height is an upper limit: legs only reach so far. */
  x: number; y: number; z: number;
  /** Which way the hips face, 0 along +z. */
  yaw: number;
  /** Forward lean of the chest from upright, its turn against the hips, and its lean to the left. */
  lean: number; twist: number; tilt: number;
  /** Per side: the ball of the foot, the way it points, how far the heel is up (radians), and its height. */
  fx: [number, number]; fy: [number, number]; fz: [number, number];
  fyaw: [number, number]; heel: [number, number];
  /** How far each knee points outward from the way the foot points. */
  open: [number, number];
}

export const makeStance = (): Stance => ({
  x: 0, y: 1, z: 0, yaw: 0, lean: 0, twist: 0, tilt: 0,
  fx: [0, 0], fy: [0, 0], fz: [0, 0], fyaw: [0, 0], heel: [0, 0], open: [0.15, 0.15],
});

/** Something for one hand to be on. */
export interface Grip {
  /** The middle of the palm, or of the bar it is shut round. */
  at: THREE.Vector3;
  /** Where the fingers point. Only a hint when it is a bar: the hand turns about that until the wrist is comfortable. */
  fingers: THREE.Vector3;
  /** Where the palm faces. For a bar, the way the thumb lies along it. */
  palm: THREE.Vector3;
  /** 0 open, 1 shut. */
  shut: number;
  bar: boolean;
}
export const makeGrip = (): Grip => ({
  at: new THREE.Vector3(), fingers: new THREE.Vector3(0, 0, 1), palm: new THREE.Vector3(0, -1, 0), shut: 0, bar: false,
});

/** One hand on its way from one thing to the next. */
export interface Hand { from: Grip; to: Grip; k: number; /** Height of the arc between them. */ arc: number }
export const makeHand = (): Hand => ({ from: makeGrip(), to: makeGrip(), k: 0, arc: 0 });

/** One person's size, off the stock figure. */
export interface Size { height: number; girth: number }

// --- The figure as it was built --------------------------------------------

const R = CREW_REST;
const len = (a: THREE.Vector3, b: THREE.Vector3): number => a.distanceTo(b);
export const THIGH_M = len(R.leg[LEFT], R.knee[LEFT]);
export const SHIN_M = len(R.knee[LEFT], R.ankle[LEFT]);
export const ARM_M = len(R.shoulder[LEFT], R.elbow[LEFT]);
export const FOREARM_M = len(R.elbow[LEFT], R.hand[LEFT]);
/** From the wrist to the middle of the palm, along the hand and out of it; and to the middle of a bar in the fist. */
const PALM_ALONG = 0.085, PALM_OUT = 0.022, BAR_ALONG = 0.100, BAR_OUT = 0.042;
/** A kneeling knee, its pad and its cloth. */
export const KNEE_M = 0.066;

const v = (): THREE.Vector3 => new THREE.Vector3();
const Z = new THREE.Vector3(0, 0, 1);

/** An orientation from a main direction and a second one that need not be square to it. Columns: across, along, second. */
function frame(along: THREE.Vector3, second: THREE.Vector3, out: THREE.Quaternion): THREE.Quaternion {
  _fy.copy(along).normalize();
  _fz.copy(second).addScaledVector(_fy, -second.dot(_fy));
  if (_fz.lengthSq() < 1e-8) _fz.set(_fy.y, -_fy.x, 0.001).addScaledVector(_fy, 0);
  _fz.normalize();
  _fx.crossVectors(_fy, _fz);
  return out.setFromRotationMatrix(_basis.makeBasis(_fx, _fy, _fz));
}
const _fx = v(), _fy = v(), _fz = v(), _basis = new THREE.Matrix4();

const dir = (a: THREE.Vector3, b: THREE.Vector3): THREE.Vector3 => b.clone().sub(a).normalize();
const restFrames = [RIGHT, LEFT].map((s) => {
  const upper = dir(R.shoulder[s], R.elbow[s]), fore = dir(R.elbow[s], R.hand[s]);
  const fingers = dir(R.hand[s], R.middle[s]);
  const back = dir(R.hand[s], R.index[s]).cross(dir(R.hand[s], R.little[s])).normalize().multiplyScalar(s === LEFT ? 1 : -1);
  const palm = back.negate();
  return {
    thigh: frame(dir(R.leg[s], R.knee[s]), Z, new THREE.Quaternion()).invert(),
    shin: frame(dir(R.knee[s], R.ankle[s]), Z, new THREE.Quaternion()).invert(),
    upper: frame(upper, fore, new THREE.Quaternion()).invert(),
    fore: frame(fore, upper.clone().negate(), new THREE.Quaternion()).invert(),
    hand: frame(fingers, palm, new THREE.Quaternion()).invert(),
  };
});
const toFoot = [RIGHT, LEFT].map((s) => R.ankle[s].clone().sub(v().set(R.toe[s].x, 0, R.toe[s].z)));

// --- Solving ----------------------------------------------------------------

const _hip = v(), _waist = v(), _neck = v(), _q = new THREE.Quaternion(), _qp = new THREE.Quaternion(), _qc = new THREE.Quaternion();
const _a = v(), _b = v(), _c = v(), _d = v(), _pole = v(), _knee = v(), _ankle = v(), _leg = v();
const _shoulder = v(), _elbow = v(), _wrist = v(), _fingers = v(), _palm = v(), _want = v();
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _qh = new THREE.Quaternion(), _qf = new THREE.Quaternion();
const _e = new THREE.Euler(0, 0, 0, 'YXZ'), _s = v(), _m = new THREE.Matrix4(), _t = v();
const _handQ = [new THREE.Quaternion(), new THREE.Quaternion()];

/** The bend of a two-bone limb: `out` is the joint between `from` and `to`, pushed towards `pole`. */
function bend(from: THREE.Vector3, to: THREE.Vector3, l1: number, l2: number, pole: THREE.Vector3, out: THREE.Vector3): void {
  _d.subVectors(to, from);
  let d = _d.length();
  const far = (l1 + l2) * 0.9995, near = Math.abs(l1 - l2) + 0.02;
  if (d < 1e-6) { _d.set(0, -1, 0); d = 1e-6; } else _d.divideScalar(d);
  if (d > far) { to.copy(from).addScaledVector(_d, far); d = far; }
  if (d < near) { to.copy(from).addScaledVector(_d, near); d = near; }
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const off = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  _c.copy(pole).addScaledVector(_d, -pole.dot(_d));
  if (_c.lengthSq() < 1e-8) _c.set(0, 0, 1).addScaledVector(_d, -_d.z);
  out.copy(from).addScaledVector(_d, along).addScaledVector(_c.normalize(), off);
}

/** Swings a knee outwards round the line from hip to ankle, no further than it must, until it is this high. */
function offGround(from: THREE.Vector3, to: THREE.Vector3, least: number, outX: number, outZ: number, knee: THREE.Vector3): void {
  if (knee.y >= least) return;
  _d.subVectors(to, from).normalize();
  _a.subVectors(knee, from);
  _b.copy(from).addScaledVector(_d, _a.dot(_d));       // the middle of the circle it can go round
  _a.subVectors(knee, _b);
  const r = _a.length();
  _c.set(0, 1, 0).addScaledVector(_d, -_d.y);          // the top of that circle
  const steep = _c.length();
  if (r < 1e-4 || steep < 1e-3) return;
  _c.divideScalar(steep);
  const cos = clampN((least - _b.y) / (r * steep), -1, 1);
  _t.crossVectors(_d, _c);
  const side = _t.x * outX + _t.z * outZ < 0 ? -1 : 1;
  knee.copy(_b).addScaledVector(_c, r * cos).addScaledVector(_t, side * r * Math.sqrt(1 - cos * cos));
}

/** Moves a bone from where it was built to `at`, turned by `q` against the way it was built. */
function place(out: THREE.Matrix4, at: THREE.Vector3, q: THREE.Quaternion, rest: THREE.Vector3, sx: number, sy = sx): void {
  out.compose(at, q, _s.set(sx, sy, sx)).multiply(_m.makeTranslation(-rest.x, -rest.y, -rest.z));
}
/** The same for a limb, whose girth is across the bone and not across the world. */
function placeLimb(out: THREE.Matrix4, at: THREE.Vector3, now: THREE.Quaternion, was: THREE.Quaternion, rest: THREE.Vector3, h: number, g: number): void {
  out.compose(at, now, _s.set(h * g, h, h * g)).multiply(_m.makeRotationFromQuaternion(was)).multiply(_m.makeTranslation(-rest.x, -rest.y, -rest.z));
}

/** What the last figure solved came to, for props that hang off it and for the check. */
export const solved = {
  hip: v(), neck: v(), head: v(), shoulder: [v(), v()], elbow: [v(), v()], wrist: [v(), v()],
  leg: [v(), v()], knee: [v(), v()], ankle: [v(), v()],
  /** How far each hand fell short of what it was asked to hold, metres. */
  short: [0, 0], shut: [0, 0], handQ: _handQ,
};

const clampN = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x);

/** Where on the body a point given beside the chest is: for hands that hold nothing. */
export function solveChest(st: Stance, size: Size): void {
  const h = size.height;
  _qp.setFromEuler(_e.set(clampN(st.lean * 0.42, -0.1, 0.62), st.yaw, st.tilt * 0.3, 'YXZ'));
  _qc.setFromEuler(_e.set(st.lean, st.yaw + st.twist, st.tilt, 'YXZ'));
  _hip.set(st.x, st.y, st.z);
  // No leg is longer than it is: the hips come down until both boots are reached.
  const reach = (THIGH_M + SHIN_M) * h * 0.992;
  for (let s = 0; s < 2; s++) {
    ankleOf(st, s as Side, h, _ankle);
    _leg.copy(R.leg[s]).sub(R.hip).multiplyScalar(h).applyQuaternion(_qp);
    const flat = Math.hypot(_hip.x + _leg.x - _ankle.x, _hip.z + _leg.z - _ankle.z);
    const top = _ankle.y + Math.sqrt(Math.max(0.01, reach * reach - flat * flat)) - _leg.y;
    if (_hip.y > top) _hip.y = top;
  }
  _waist.copy(R.waist).sub(R.hip).multiplyScalar(h).applyQuaternion(_qp).add(_hip);
}

function ankleOf(st: Stance, s: Side, h: number, out: THREE.Vector3): void {
  _qf.setFromEuler(_e.set(st.heel[s], st.fyaw[s], 0, 'YXZ'));
  out.copy(toFoot[s]).setX(0).multiplyScalar(h).applyQuaternion(_qf);
  out.x += st.fx[s]; out.y += st.fy[s]; out.z += st.fz[s];
}

/** A point beside this person's chest, as if they held nothing: x to their left, y up, z ahead, from the neck. */
export function besideChest(st: Stance, size: Size, x: number, y: number, z: number, out: THREE.Vector3): THREE.Vector3 {
  solveChest(st, size);
  return out.set(x, y, z).multiplyScalar(size.height).applyQuaternion(_q.setFromEuler(_e.set(st.lean * 0.6, st.yaw + st.twist * 0.6, 0, 'YXZ')))
    .add(_a.copy(R.neck).sub(R.waist).multiplyScalar(size.height).applyQuaternion(_qc).add(_waist));
}

/**
 * Bends one person. `out` gets a matrix a bone, from the figure as built to
 * where it is now. `look` is what they are looking at.
 */
export function solveCrew(st: Stance, hands: readonly [Hand, Hand], look: THREE.Vector3, size: Size, out: THREE.Matrix4[]): void {
  const h = size.height, g = size.girth;

  // Lean in for whatever the arms are short of, and again, because leaning turns the shoulders.
  const armM = (ARM_M + FOREARM_M) * h * 0.985;
  let lean = st.lean, px = st.x, py = st.y, pz = st.z;
  // Somebody on a knee can only bend: their hips are held up by the thigh under them.
  const kneels = clampN((Math.max(st.heel[0], st.heel[1]) - 0.5) * 2, 0, 1), s0 = _tmp;
  for (let pass = 0; pass < 9; pass++) {
    Object.assign(s0, st); s0.lean = lean; s0.x = px; s0.y = py; s0.z = pz;
    solveChest(s0, size);
    let worst = 0;
    for (let s = 0; s < 2; s++) {
      shoulderOf(s as Side, h, g, _shoulder);
      handFrame(s as Side, hands[s], _shoulder, h);
      _a.subVectors(_wrist, _shoulder);
      const over = _a.length() - armM;
      if (over > worst) { worst = over; _b.copy(_a).normalize(); }
    }
    if (worst <= 0.001) break;
    const give = Math.min(worst, 0.12);
    px += _b.x * give * 0.6 * (1 - 0.7 * kneels); pz += _b.z * give * 0.6 * (1 - 0.7 * kneels); py += Math.min(0, _b.y * give * 0.8) * (1 - kneels);
    if (lean < 1.35) lean += give * (0.5 + 0.9 * kneels);
  }
  solved.hip.copy(_hip);

  // --- Hips, trunk, head
  place(out[HIPS], _hip, _qp, R.hip, h * g, h);
  place(out[TRUNK], _waist, _qc, R.waist, h * g, h);
  _neck.copy(R.neck).sub(R.waist).multiplyScalar(h).applyQuaternion(_qc).add(_waist);
  solved.neck.copy(_neck);
  _a.copy(look).sub(_neck); _a.y -= 0.14 * h;
  const flat = Math.hypot(_a.x, _a.z);
  const facing = st.yaw + st.twist;
  let turn = Math.atan2(_a.x, _a.z) - facing;
  turn = clampN(Math.atan2(Math.sin(turn), Math.cos(turn)), -1.15, 1.15);
  // The neck does not bend further than a neck does, whatever the back is at.
  const nod = clampN(Math.atan2(-_a.y, Math.max(flat, 0.05)), st.lean - 1.0, st.lean + 0.55);
  _q.setFromEuler(_e.set(clampN(nod, -0.6, 1.0), facing + turn, st.tilt * 0.4, 'YXZ'));
  place(out[HEAD], _neck, _q, R.neck, h);
  solved.head.copy(R.head).sub(R.neck).multiplyScalar(h).applyQuaternion(_q).add(_neck);

  // --- Legs
  for (let s = 0; s < 2; s++) {
    ankleOf(st, s as Side, h, _ankle);
    _leg.copy(R.leg[s]).sub(R.hip).multiplyScalar(h).applyQuaternion(_qp).add(_hip);
    const out_ = st.fyaw[s] + (s === LEFT ? 1 : -1) * st.open[s];
    _pole.set(Math.sin(out_), 0.05, Math.cos(out_));
    _want.copy(_ankle);
    bend(_leg, _want, THIGH_M * h, SHIN_M * h, _pole, _knee);
    const away = s === LEFT ? 1 : -1;
    offGround(_leg, _want, KNEE_M * h, Math.cos(st.fyaw[s]) * away, -Math.sin(st.fyaw[s]) * away, _knee);
    _ankle.copy(_want);
    _pole.subVectors(_knee, _leg).add(_a.subVectors(_knee, _ankle));
    if (_pole.lengthSq() < 1e-5) _pole.set(Math.sin(out_), 0, Math.cos(out_));
    frame(_a.subVectors(_knee, _leg), _pole, _qa);
    placeLimb(out[THIGH + s], _leg, _qa, restFrames[s].thigh, R.leg[s], h, g);
    frame(_a.subVectors(_ankle, _knee), _pole, _qa);
    placeLimb(out[SHIN + s], _knee, _qa, restFrames[s].shin, R.knee[s], h, g);
    _qf.setFromEuler(_e.set(st.heel[s], st.fyaw[s], 0, 'YXZ'));
    place(out[FOOT + s], _ankle, _qf, R.ankle[s], h);
    solved.leg[s].copy(_leg); solved.knee[s].copy(_knee); solved.ankle[s].copy(_ankle);
  }

  // --- Arms
  for (let s = 0; s < 2; s++) {
    const side = s === LEFT ? 1 : -1;
    shoulderOf(s as Side, h, g, _shoulder);
    // The collar bone gives a little towards a long reach.
    handFrame(s as Side, hands[s], _shoulder, h);
    _a.subVectors(_wrist, _shoulder);
    const stretch = clampN((_a.length() / armM - 0.86) / 0.14, 0, 1) * 0.035 * h;
    _shoulder.addScaledVector(_a.normalize(), stretch);
    // Elbows hang down and out, and never through the ribs.
    _pole.set(side * 0.75, -0.80, -0.25).applyQuaternion(_q.setFromEuler(_e.set(st.lean * 0.55, st.yaw + st.twist, 0, 'YXZ')));
    _want.copy(_wrist);
    bend(_shoulder, _wrist, ARM_M * h, FOREARM_M * h, _pole, _elbow);
    solved.short[s] = _want.distanceTo(_wrist);

    const upper = _a.subVectors(_elbow, _shoulder).normalize();
    const fore = _b.subVectors(_wrist, _elbow).normalize();
    // The hinge: straight arms have none, so it eases into the way the elbow points.
    _t.copy(fore).addScaledVector(_pole, -0.04);
    frame(upper, _t, _qa);
    placeLimb(out[UPPER + s], _shoulder, _qa, restFrames[s].upper, R.shoulder[s], h, g);
    _t.copy(upper).negate().addScaledVector(_pole, 0.04);
    frame(fore, _t, _qb);
    // Half of the hand's turn is the forearm's, as it is in life.
    _qh.copy(_handQ[s]).multiply(restFrames[s].hand);           // how far the hand has turned since it was built
    _qf.copy(_qb).multiply(restFrames[s].fore);                 // and the forearm
    _q.copy(_qf).invert().premultiply(_qh);                     // what is left between them, in the world
    const about = _q.x * fore.x + _q.y * fore.y + _q.z * fore.z;
    let roll = 2 * Math.atan2(about, _q.w);
    if (roll > Math.PI) roll -= 2 * Math.PI; else if (roll < -Math.PI) roll += 2 * Math.PI;
    _qb.premultiply(_q.setFromAxisAngle(fore, clampN(roll, -2.2, 2.2) * 0.55));
    placeLimb(out[FORE + s], _elbow, _qb, restFrames[s].fore, R.elbow[s], h, 1 + (g - 1) * 0.6);
    place(out[HAND + s], _wrist, _qh, R.hand[s], h);
    solved.shoulder[s].copy(_shoulder); solved.elbow[s].copy(_elbow); solved.wrist[s].copy(_wrist);
    solved.shut[s] = hands[s].from.shut + (hands[s].to.shut - hands[s].from.shut) * hands[s].k;
  }
}
const _tmp = makeStance();

function shoulderOf(s: Side, h: number, g: number, out: THREE.Vector3): void {
  out.copy(R.shoulder[s]).sub(R.waist).multiplyScalar(h);
  out.x *= g;
  out.applyQuaternion(_qc).add(_waist);
}

/** Turns what a hand is on into a wrist: `_wrist`, and the hand's turn in `_handQ`. */
function handFrame(s: Side, hand: Hand, shoulder: THREE.Vector3, h: number): void {
  if (hand.k <= 0) { gripFrame(s, hand.from, shoulder, h, _wrist, _handQ[s]); return; }
  gripFrame(s, hand.to, shoulder, h, _wrist, _handQ[s]);
  if (hand.k >= 1) return;
  gripFrame(s, hand.from, shoulder, h, _was, _wasQ);
  _wrist.lerpVectors(_was, _wrist, hand.k);
  _wrist.y += hand.arc * 4 * hand.k * (1 - hand.k);
  _handQ[s].copy(_wasQ.slerp(_handQ[s], hand.k));
}
const _was = v(), _wasQ = new THREE.Quaternion();

function gripFrame(s: Side, g: Grip, shoulder: THREE.Vector3, h: number, wrist: THREE.Vector3, turn: THREE.Quaternion): void {
  const side = s === LEFT ? 1 : -1;
  if (g.bar) {
    // Fingers go round the bar from the side the arm comes from.
    const thumb = g.palm;
    _fingers.subVectors(g.at, shoulder); _fingers.y -= 0.12;
    _fingers.addScaledVector(thumb, -_fingers.dot(thumb)).normalize();
    _fingers.addScaledVector(g.fingers, 0.7).addScaledVector(thumb, -g.fingers.dot(thumb) * 0.7).normalize();
    _palm.crossVectors(_fingers, thumb).multiplyScalar(side);
  } else {
    _palm.copy(g.palm).normalize();
    _fingers.copy(g.fingers).addScaledVector(_palm, -g.fingers.dot(_palm)).normalize();
    // A wrist bends about this far and then the hand comes round with the arm.
    _t.subVectors(g.at, shoulder).normalize();
    _t.addScaledVector(_palm, -_t.dot(_palm));
    if (_t.lengthSq() > 0.02) {
      const c = _fingers.dot(_t.normalize());
      if (c < 0.35) _fingers.addScaledVector(_t, 0.35 - c + 0.15).normalize();
    }
  }
  frame(_fingers, _palm, turn);
  const along = g.bar ? BAR_ALONG : PALM_ALONG, away = g.bar ? BAR_OUT : PALM_OUT;
  wrist.copy(g.at).addScaledVector(_fingers, -along * h).addScaledVector(_palm, -away * h);
}
