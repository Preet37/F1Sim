import * as THREE from 'three';
import type { Actor, Seat } from '../contracts';
import type { Mood } from '../types';
import { loadActor } from './index';
import { seeded } from './motion';

/**
 * Everybody else who is there: they write it down, take the pictures, wait for
 * somebody, and say nothing that can be heard.
 *
 * They are people like the ones who do speak, with the same faces that move and
 * the same hands, because a camera that goes round a room sees all of them. No
 * two in one place are the same person, as long as there are no more than PRESS.
 */

export const PRESS = ['press-c', 'press-h', 'press-e', 'press-f', 'press-a', 'press-l', 'press-g', 'press-d', 'press-i', 'press-b', 'press-k', 'press-j'] as const;

export type Doing = 'write' | 'listen' | 'photo' | 'phone' | 'talk' | 'cup' | 'walk';
export interface Guest {
  at: [x: number, z: number];
  /** Which way they face, in radians: 0 is +z, as for everybody else. */
  turn: number;
  /** `write` is at a desk with a laptop, `talk` to whoever is nearest, `walk` from `at` to `to`, out of sight for a while, and back. */
  does: Doing;
  to?: [x: number, z: number];
  seat?: Seat;
}

/** What is usual in the face of each of them. A room full of people is not in one mood. */
const USUAL: readonly Mood[] = ['plain', 'warm', 'dry', 'quiet', 'amused', 'plain', 'tired', 'warm', 'proud', 'plain', 'dry', 'worried'];
/** What it does to those who listen, how somebody says a thing. Not to all of them. */
const CAUGHT: Partial<Record<Mood, readonly Mood[]>> = {
  amused: ['amused', 'laugh', 'warm'], laugh: ['laugh', 'amused', 'laugh'], dry: ['amused', 'dry', 'warm'], warm: ['warm', 'amused'], proud: ['warm', 'amused', 'dry'],
  hard: ['worried', 'dry', 'hard'], sad: ['quiet', 'worried'], worried: ['worried', 'quiet'], tired: ['quiet', 'plain'], shout: ['worried', 'amused'],
};

interface One { guest: Guest; actor: Actor; r: () => number; usual: Mood; at: THREE.Vector3; next: number; back: number; owes: number; heads: 'down' | 'up'; mate: One | null; leg: number }

export interface Company {
  object: THREE.Object3D;
  /** Nobody is to be seen before this. */
  ready: Promise<void>;
  /** Somebody speaks: where their eyes are, in the world, and how it is meant. */
  hear(at: THREE.Vector3, mood: Mood): void;
  update(dt: number): void;
  dispose(): void;
}

/** `first`: where in PRESS to begin, so that two places do not have the same people in the same order. */
export function loadCompany(guests: readonly Guest[], first = 0): Company {
  const object = new THREE.Group(), all: One[] = []; object.name = 'company';
  let gone = false, t = 0, turn = 0; const said = new THREE.Vector3(), v = new THREE.Vector3(); let speaks = false;

  /** Down to what they do, or up to who speaks. */
  const attend = (o: One): void => {
    const { guest: g, actor: a } = o, near = (x: number, y: number, z: number): THREE.Vector3 => object.localToWorld(v.set(o.at.x + Math.sin(g.turn) * z + Math.cos(g.turn) * x, y, o.at.z + Math.cos(g.turn) * z - Math.sin(g.turn) * x)).clone();
    const ahead = speaks ? said : near(0, 1.55, 4);
    if (g.does === 'write') { a.typing = o.heads === 'down'; a.look(o.heads === 'down' ? near(0, 0.86, 0.18) : ahead); }
    else if (g.does === 'photo') { a.read(o.heads === 'down'); if (o.heads === 'up') a.look(ahead); }
    else if (g.does === 'phone') { const on = o.heads === 'down' || !speaks; a.read(on); a.look(on ? null : ahead); }
    else if (o.mate) { a.look(o.mate.actor.eyes(v).clone()); a.talking(o.heads === 'up'); }
    else if (g.does !== 'walk') a.look(ahead);
  };

  const ready = Promise.all(guests.map(async (guest, n) => {
    const who = PRESS[(first + n) % PRESS.length], actor = await loadActor(who, { seed: `${who} ${first + n}` }).catch(() => null);
    if (!actor) return; // One face fewer at the back is no reason to call the whole thing off.
    if (gone) { actor.dispose(); return; }
    const r = seeded(who + n), o: One = { guest, actor, r, usual: USUAL[(first + n) % USUAL.length], at: new THREE.Vector3(guest.at[0], 0, guest.at[1]), next: 1 + r() * 5, back: 0, owes: 0, heads: r() < 0.5 ? 'up' : 'down', mate: null, leg: 0 };
    actor.object.position.copy(o.at); actor.object.rotation.y = guest.turn; actor.feel(o.usual);
    // Behind the camera they cost nothing.
    actor.object.traverse((m) => { if (m instanceof THREE.SkinnedMesh) { m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.3); m.frustumCulled = true; } });
    if (guest.seat) { actor.seat = guest.seat; actor.act('sit'); }
    const prop = guest.does === 'photo' ? 'camera' : guest.does === 'phone' ? 'phone' : guest.does === 'cup' ? 'mug' : null; if (prop) actor.hold(prop);
    object.add(actor.object); all.push(o);
  })).then(() => {
    if (gone) return;
    object.updateMatrixWorld(true);
    for (const o of all) if (o.guest.does === 'talk' || o.guest.does === 'cup') {
      const by = all.filter((q) => q !== o && q.guest.does !== 'walk' && !q.guest.seat).sort((a, b) => a.at.distanceTo(o.at) - b.at.distanceTo(o.at))[0]; if (by && by.at.distanceTo(o.at) < 1.9) { o.mate = by; o.heads = o.guest.does === 'talk' ? 'up' : 'down'; }
    }
    for (const o of all) { attend(o); for (let i = 0; i < 45; i++) o.actor.update(0.05); }
  });

  const live = (o: One, dt: number): void => {
    const { guest: g, actor: a } = o;
    if (g.does === 'walk' && g.to) {
      if (t > o.next) { const back = o.leg % 2 === 1, [fx, fz] = back ? g.to : g.at, [x, z] = back ? g.at : g.to, way = Math.atan2(x - fx, z - fz); a.object.visible = true; a.object.position.set(fx, 0, fz); a.object.rotation.y = way; a.update(0.001); o.leg += 1; o.back = t + a.walkTo(v.set(x, 0, z), way); o.next = o.back + 4 + o.r() * 6; }
      else if (t > o.back) a.object.visible = false;
      if (!a.object.visible) return;
    } else {
      if (t > o.next) {
        o.heads = o.heads === 'up' ? 'down' : 'up'; o.next = t + (o.mate ? 1.5 + o.r() * 3.5 : g.does === 'photo' ? (o.heads === 'up' ? 5 + o.r() * 7 : 2 + o.r() * 2.5) : 2.5 + o.r() * 6); attend(o);
      }
      if (o.back > 0 && t > o.back) { o.back = 0; a.feel(o.usual); }
      // Too far off to be heard, but not to be seen talking.
      if (o.mate) a.mouth(o.heads === 'up' ? { open: Math.max(0, Math.sin(t * 9.1 + o.next) * Math.sin(t * 3.7)) * 0.5, round: Math.max(0, Math.sin(t * 5.3)) * 0.25 } : {});
    }
    a.update(dt);
  };

  return {
    object, ready,
    hear: (at, mood) => {
      speaks = true; said.copy(at); const how = CAUGHT[mood];
      for (const o of all) {
        if (o.mate || o.guest.does === 'walk') continue;
        // Most look up when somebody else begins, and not all at once.
        if (o.r() < 0.6 && o.heads === 'down') o.next = Math.min(o.next, t + 0.2 + o.r() * 1.4);
        if (o.heads === 'up') attend(o);
        if (how && o.r() < 0.65) { o.actor.feel(how[Math.floor(o.r() * how.length)]); o.back = t + 2.5 + o.r() * 3.5; }
      }
    },
    update: (dt) => {
      t += dt; turn ^= 1;
      // Every other picture each: nobody sees it at that distance, and a room full costs half.
      all.forEach((o, i) => { o.owes += dt; if (o.guest.does !== 'walk' && i % 2 !== turn) return; const by = o.owes; o.owes = 0; live(o, by); });
    },
    dispose: () => { gone = true; for (const o of all) o.actor.dispose(); },
  };
}
