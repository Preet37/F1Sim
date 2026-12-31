import * as THREE from 'three';
import type { StoryMoment } from '../src/career/Events';
import { CHAPTERS } from '../src/story';
import { Person } from '../src/story/people';
import { PLAIN_LID as helmet } from '../src/story/people/lid';
import type { Flag, Only, Scene } from '../src/story/types';
import { clasped, DIGITS, Inside, outerLid, Shell, Thing, type Points } from './lib/handShape';
import { inSight, openStage, playCeremony, playThrough, type Way } from './lib/sceneBench';

/**
 * Nobody's fingers go through anything, and nothing hangs in the air.
 *
 * Every scene of the story, the career's talks and the podium are played by the
 * real player, without a screen. In every picture it takes the hands as they are
 * drawn, point by point, and asks how deep they are in what they hold, how far
 * off it they are, whether the thing jumped, and whether two hands that shake
 * have met. Three times a second it asks as well whether an arm, or the thing, is
 * in somebody's chest or helmet.
 *
 *   npm run probe:storyhands              all of it
 *   npm run probe:storyhands seven-a      one scene, and where it is worst
 */

/** Metres that a finger may be in a thing, or off it. */
const DEEP = 0.005, OFF = 0.005;
/** Metres a thing may move from one picture to the next, at thirty a second. */
const LEAP = 0.07;
/** Metres an arm may be in the clothes of its owner, which give. */
const CLOTH = 0.015;
/** Metres the padding under a helmet may press on a collar. */
const LID = 0.008;
/** How far a forearm turns round itself from thumb-ahead, and a hand bends on it, in radians. */
const ROLL = 2.0, BEND = 1.45;

const only = process.argv.slice(2).filter((a) => !a.startsWith('-')), wordy = process.argv.includes('--where') || only.length > 0;
let failures = 0, checks = 0;
function ok(condition: boolean, what: string, detail = ''): void {
  checks += 1;
  if (condition) return;
  failures += 1;
  console.error('  FAIL  ' + what + (detail ? ': ' + detail : ''));
}

interface Worst { much: number; what: string; t: number }
const none = (): Worst => ({ much: 0, what: '', t: 0 });
interface Found { things: Set<string>; roll: Worst; bend: Worst; deep: Worst; off: Worst; leap: Worst; pops: Worst; arms: Worst; self: Worst; lid: Worst; shaken: number; met: { deep: Worst; gap: number; t: number } }
const found = (): Found => ({ things: new Set(), roll: none(), bend: none(), deep: none(), off: none(), leap: none(), pops: none(), arms: none(), self: none(), lid: none(), shaken: 0, met: { deep: none(), gap: 9, t: 0 } });

/** What a check may see of somebody that the game has no use for. */
interface Open { body: { wrists: { roll: number; bend: number }[] }; held: { kind: string; model: { object: THREE.Object3D } } | null; doing: { act: string; from: number } | null; t: number; on(): [boolean, boolean] }
const actors = new Map<THREE.Object3D, Open>(), update = Person.prototype.update;
Person.prototype.update = function (this: Person, dt: number): void { actors.set(this.object, this as unknown as Open); update.call(this, dt); };

const shells = new Map<THREE.Object3D, Shell>(), things = new Map<THREE.Object3D, Thing>();
const shellOf = (o: THREE.Object3D): Shell => { let s = shells.get(o); if (!s) shells.set(o, s = new Shell(o)); return s; };
const thingOf = (o: THREE.Object3D, kind: string): Thing => { let s = things.get(o); if (!s) things.set(o, s = new Thing(o, kind)); return s; };

const TRUNK = /^(hips|spine|chest|upper|neck|clavicle[LR])$/, SKULL = /^(neck|head|jaw)$/, LOWER = { L: /^(fore|twist|hand|thumb|index|middle|ring|little).*L$/, R: /^(fore|twist|hand|thumb|index|middle|ring|little).*R$/ };
const mm = (x: number): string => (x * 1000).toFixed(1) + ' mm';
const worse = (w: Worst, much: number, t: number, what: () => string): void => { if (much > w.much) { w.much = much; w.t = t; w.what = what(); } };

/** One picture, of a scene or of the podium. `apart` keeps the same thing in two people's hands as two things. */
function measure(f: Found, was: Map<string, THREE.Vector3>, n: number, p: { people: readonly THREE.Object3D[]; shot: Parameters<typeof inSight>[0]; cut: boolean; t: number; place?: { object: THREE.Object3D } }, apart: boolean, skipped: boolean): void {
  const here = p.people.filter((o) => o.visible && actors.has(o)), hands = new Map<string, Points>(), hand = (o: THREE.Object3D, i: 0 | 1): Points => { const k = o.id + ' ' + i; let h = hands.get(k); if (!h) hands.set(k, h = shellOf(o).hand(i)); return h; };
  p.place?.object.updateMatrixWorld(true); for (const o of here) o.updateMatrixWorld(true);
  const close = n % 2 === 0;
  const now = new Map<string, THREE.Vector3>();
  for (const o of here) actors.get(o)!.body.wrists.forEach((w, i) => { const who = (): string => `${o.name}'s ${i ? 'right' : 'left'} ${actors.get(o)!.doing?.act ?? 'at rest'}`; worse(f.roll, Math.abs(w.roll), p.t, () => who() + (w.roll > 0 ? ' +' : ' -')); worse(f.bend, w.bend, p.t, who); });
  for (const o of here) {
    const a = actors.get(o)!, held = a.held; if (!held?.model.object.visible) continue;
    held.model.object.updateMatrixWorld(true); const thing = thingOf(held.model.object, held.kind), on = a.on(); f.things.add(held.kind);
    now.set(held.kind + (apart ? o.id : ''), held.model.object.getWorldPosition(new THREE.Vector3()));
    if (close) for (const i of [0, 1] as const) {
      const side = i ? 'right' : 'left', t = thing.touch(hand(o, i), o.name + i);
      worse(f.deep, t.deep, p.t, () => `${o.name}'s ${side} ${t.where} in the ${held.kind}`);
      if (on[i]) worse(f.off, Math.max(t.gap.thumb, Math.min(t.gap.index, t.gap.middle, t.gap.ring)), p.t, () => `${o.name}'s ${side} hand and the ${held.kind}: ${DIGITS.map((d) => `${d} ${(t.gap[d] * 1000).toFixed(0)}`).join(', ')}`);
    }
  }
  if (!p.cut && !skipped && was.has('any')) {
    const seen = (at: THREE.Vector3): boolean => inSight(p.shot, at, p.place?.object ?? null);
    // Handed over, it is in somebody else's name from one picture to the next, and in the same place.
    const kind = (k: string): string => k.replace(/\d+$/, ''), moved = (k: string, at: THREE.Vector3, there: Map<string, THREE.Vector3>, here_: Map<string, THREE.Vector3>): boolean => apart && [...there].some(([o, p_]) => kind(o) === kind(k) && !here_.has(o) && p_.distanceTo(at) < 0.05);
    for (const [k, at] of now) { const last = was.get(k); if (!last && moved(k, at, was, now)) continue; if (!last) { if (seen(at)) worse(f.pops, 1, p.t, () => `the ${k} is suddenly there`); } else if (seen(at)) worse(f.leap, last.distanceTo(at), p.t, () => `the ${k.replace(/\d+$/, "")}`); }
    for (const [k, at] of was) if (k !== 'any' && !now.has(k) && !moved(k, at, now, was) && seen(at)) worse(f.pops, 1, p.t, () => `the ${k} is suddenly gone`);
  }
  was.clear(); was.set('any', new THREE.Vector3()); for (const [k, at] of now) was.set(k, at);

  const shaking = here.filter((o) => actors.get(o)!.doing?.act === 'handshake');
  if (close && shaking.length === 2) { f.shaken += 1; const c = clasped(hand(shaking[0], 1), hand(shaking[1], 1)); worse(f.met.deep, c.deep, p.t, () => `${shaking[0].name} and ${shaking[1].name}`); if (c.gap < f.met.gap) { f.met.gap = c.gap; f.met.t = p.t; } }

  if (n % 10 !== 0) return;
  const bodies = here.map((o) => { const s = shellOf(o); return { o, s, trunk: new Inside(s.part(TRUNK, ['wear', 'lid', 'head'])), skull: new Inside(s.part(SKULL, ['head', 'lid'])) }; });
  for (const { o, s, trunk, skull } of bodies) {
    const lid = outerLid(s); if (lid.length > 0) worse(f.lid, new Inside(s.part(TRUNK, ['wear'])).worst(lid), p.t, () => `${o.name}'s helmet in their collar or shoulders`);
    for (const side of ['L', 'R'] as const) {
      const arm = s.part(LOWER[side], ['wear']).p, name = side === 'L' ? 'left' : 'right';
      worse(f.arms, trunk.worst(arm), p.t, () => `${o.name}'s ${name} arm in their own clothes`); worse(f.arms, skull.worst(arm), p.t, () => `${o.name}'s ${name} arm in their own head`);
      for (const q of bodies) if (q.o !== o && q.o.position.distanceTo(o.position) < 2.4) worse(f.arms, Math.max(q.trunk.worst(arm), q.skull.worst(arm)), p.t, () => `${o.name}'s ${name} arm in ${q.o.name}`);
    }
    const held = actors.get(o)!.held; if (!held?.model.object.visible) continue;
    const pts = thingOf(held.model.object, held.kind).points.map((v) => v.clone().applyMatrix4(held.model.object.matrixWorld)), flat = Float32Array.from(pts.flatMap((v) => v.toArray()));
    worse(f.self, trunk.worst(flat), p.t, () => `the ${held.kind} in ${o.name}'s clothes`); worse(f.self, skull.worst(flat), p.t, () => `the ${held.kind} in ${o.name}'s head`);
    for (const q of bodies) if (q.o !== o && q.o.position.distanceTo(o.position) < 2.4) worse(f.self, Math.max(q.trunk.worst(flat), q.skull.worst(flat)), p.t, () => `the ${held.kind} of ${o.name} in ${q.o.name}`);
  }
}

const head = (): void => console.log('\n                                      in a     off a    leaps  appears    arm in  thing in   a shaken hand:\n  scene, and what is in it            thing     thing  a frame  or goes  somebody  somebody   deepest   closest\n                                         mm        mm       cm                 cm        cm        mm        mm');
const cell = (x: string): string => x.padStart(10);
function report(title: string, f: Found): void {
  const any = f.things.size > 0;
  console.log(`  ${(title + (any ? ': ' + [...f.things].join(', ') : '')).padEnd(32)}${cell(any ? (f.deep.much * 1000).toFixed(1) : '-')}${cell(any ? (f.off.much * 1000).toFixed(1) : '-')}${(any ? (f.leap.much * 100).toFixed(1) : '-').padStart(9)}${(f.pops.much > 0 ? 'yes' : '-').padStart(9)}${cell((f.arms.much * 100).toFixed(1))}${cell(any ? (f.self.much * 100).toFixed(1) : '-')}${cell(f.shaken ? (f.met.deep.much * 1000).toFixed(1) : '-')}${cell(f.shaken ? (f.met.gap * 1000).toFixed(1) : '-')}`);
  if (wordy) for (const [k, w] of Object.entries({ 'in a thing': f.deep, 'off a thing': f.off, leap: f.leap, pop: f.pops, arm: f.arms, thing: f.self, helmet: f.lid, shake: f.met.deep })) if (w.much > 0.001) console.log(`      ${k}: ${w.what}, ${w.t.toFixed(1)} s`);
  const say = (w: Worst): string => `${mm(w.much)}, ${w.what}, ${w.t.toFixed(1)} s`;
  if (any) {
    ok(f.deep.much <= DEEP, `${title}: no finger is in what the hand holds`, say(f.deep));
    ok(f.off.much <= OFF, `${title}: every hand touches what it holds`, say(f.off));
    ok(f.leap.much <= LEAP, `${title}: no thing jumps`, say(f.leap));
    ok(f.pops.much === 0, `${title}: no thing comes out of the air, or goes into it`, `${f.pops.what}, ${f.pops.t.toFixed(1)} s`);
    ok(f.self.much <= DEEP, `${title}: no thing is in anybody`, say(f.self));
  }
  ok(f.lid.much <= LID, `${title}: the helmet is clear of the shoulders`, say(f.lid));
  const degrees = (w: Worst): string => `${(w.much * 57.3).toFixed(0)} degrees, ${w.what}, ${w.t.toFixed(1)} s`; if (wordy) console.log(`      forearm turned: ${degrees(f.roll)}\n      wrist bent: ${degrees(f.bend)}`);
  ok(f.roll.much <= ROLL, `${title}: no hand is on back to front`, degrees(f.roll)); ok(f.bend.much <= BEND, `${title}: no wrist bends further than one does`, degrees(f.bend));
  ok(f.arms.much <= CLOTH, `${title}: no arm is in a chest or a head`, say(f.arms));
  if (f.shaken) { ok(f.met.gap <= 0.001, `${title}: two hands that shake have met`, mm(f.met.gap)); ok(f.met.deep.much <= DEEP, `${title}: and are not in each other`, say(f.met.deep)); }
}

/** `met` when nobody pressed on: a handshake that is cut short need not have got there. */
function add(all: Found, f: Found, met: boolean): void {
  for (const t of f.things) all.things.add(t);
  for (const k of ['roll', 'bend', 'deep', 'off', 'leap', 'pops', 'arms', 'self', 'lid'] as const) if (f[k].much > all[k].much) all[k] = f[k];
  if (f.met.deep.much > all.met.deep.much) all.met.deep = f.met.deep; if (met && f.shaken) { all.met.gap = all.shaken ? Math.max(all.met.gap, f.met.gap) : f.met.gap; all.shaken += f.shaken; }
}
const clean = (): void => { shells.clear(); things.clear(); actors.clear(); };

async function check(title: string, scene: Scene, ways: Way[]): Promise<void> {
  if (only.length > 0 && !only.some((o) => title.includes(o))) return;
  const all = found();
  for (const w of ways) { const f = found(), was = new Map<string, THREE.Vector3>(); let n = 0; await playThrough(scene, w, (p) => measure(f, was, n++, p, false, !!w.skip)); add(all, f, !w.hurry); clean(); }
  report(title, all);
}

/** Every flag a scene asks about, and none of them; and somebody who does not wait. */
function waysOf(scene: Scene): Way[] {
  const list = (o: Only | undefined): Flag[] => [o?.has ?? []].flat(), flags = new Set(scene.beats.flatMap((b) => list(b.only))), used = JSON.stringify(scene.beats).match(/"prop"|handshake/);
  return used ? [{ flags: [...flags] }, { pick: 1 }, { flags: [...flags], pick: 1, hurry: 1.1 }, { flags: [...flags], hurry: 0.45 }] : [{ flags: [...flags] }];
}

await openStage();
const { linesAfter, sceneOf } = await import('../src/story/careerTalk');
head();
for (const c of CHAPTERS) for (const which of ['before', 'after'] as const) await check(c[which].id, c[which], waysOf(c[which]));

const TALK = 'Come in and have a seat. I wanted to see you before the weekend starts. There is something that we have to talk about! It will not take long. The numbers from the last race are not what we hoped for.';
const talk = (who: string, place: NonNullable<StoryMoment['place']>): Scene => sceneOf({ event: { id: `${who} ${place}` }, phase: 'pre', title: 'A word', text: TALK, choices: [{ text: 'Yes. All of it.' }, { text: 'Not today.' }], slips: [], speaker: { id: who, portrait: who, name: who } } as unknown as StoryMoment, place, 'Somewhere');
for (const [who, place] of [['engineer', 'garage'], ['mechanic', 'garage'], ['designer', 'office'], ['backer', 'paddock'], ['producer', 'paddock'], ['cub', 'press'], ['tabloid', 'press'], ['mclaren', 'office'], ['ferrari', 'paddock'], ['standin', 'garage']] as const) await check(`${who}, ${place}`, talk(who, place), [{ options: { name: () => who, answered: () => ({ lines: [], notes: [] }) } }]);

/** The people from outside, in the places where they really talk, with what they really carry: every answer, and the first thing that each could remember. */
const { SCENES } = await import('../src/career/story');
const PEOPLE: Partial<Record<string, string>> = { letters: 'clerk', jet: 'chauffeur', night: 'simulator', clicks: 'sparring' };
for (const ev of SCENES) {
  const who = ev.speaker, guest = ev.arc && PEOPLE[ev.arc]; if (!guest) continue;
  const text = [ev.recall?.[0]?.text, ev.text].filter(Boolean).join(' ').replace(/\{\w+\}/g, 'Bell'), moment = { event: ev, phase: ev.phase, title: ev.title, text, choices: ev.choices, slips: [], arc: { id: ev.arc, scene: 1 }, speaker: { id: who, portrait: who, name: who } } as unknown as StoryMoment;
  await check(ev.id, sceneOf(moment, ev.place ?? 'garage', 'Somewhere'), ev.choices.map((c, pick) => ({ pick, options: { name: () => who, answered: (i: number) => ({ lines: linesAfter(moment, i, c.reply.replace(/\{\w+\}/g, 'Bell')), notes: [] }) } })));
}

/** Every step has somebody else on it each time, and once the player has taken the helmet off. */
for (const [me, face] of [[0, null], [1, { id: 'a', hair: 'messy', hairColour: 'copper' }], [2, { id: 'f', hair: 'crop', hairColour: 'black' }]] as const) {
  const title = `podium, player ${['first', 'second', 'third'][me]}${face ? ', bare head' : ''}`;
  if (only.length > 0 && !only.some((o) => title.includes(o))) continue;
  const f = found(), was = new Map<string, THREE.Vector3>(); let n = 0;
  await playCeremony({ top: [0, 1, 2].map((i) => ({ first: 'A', last: 'Driver' + i, team: 'Team', colour: 0x12395a, accent: 0x8fd6ff, number: 7 + i, helmet, me: i === me, face: i === me ? face : null })), place: 'Here', sub: 'Podium', light: 'day', low: true }, (p) => measure(f, was, n++, p, true, false));
  report(title, f); clean();
}

/** Those who say nothing: each of them with everything that one of them does, for long enough to change their mind. */
const { loadCompany, PRESS } = await import('../src/story/people/company');
for (const does of ['photo', 'phone', 'cup', 'write', 'listen'] as const) for (const [n, who] of PRESS.entries()) {
  const title = `${who}, ${does}`; if (only.length > 0 && !only.some((o) => title.includes(o))) continue;
  const c = loadCompany([{ at: [0, 0], turn: 0, does, ...(does === 'write' ? { seat: { high: 0.46, back: 0.29 } } : {}) }], n), f = found(), was = new Map<string, THREE.Vector3>(); await c.ready;
  for (let i = 0; i < 360; i++) { if (i === 150) c.hear(new THREE.Vector3(1, 1.6, 3), 'laugh'); c.update(1 / 30); measure(f, was, i, { people: c.object.children, shot: { eye: new THREE.Vector3(0, 1.4, 3), aim: new THREE.Vector3(0, 1.2, 0), fov: 40 } as Parameters<typeof inSight>[0], cut: i === 0, t: i / 30 }, false, false); }
  report(title, f); c.dispose(); clean();
}

console.log(`\n  ${checks - failures} of ${checks} checks passed.`);
if (failures > 0) process.exitCode = 1;
