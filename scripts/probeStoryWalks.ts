import * as THREE from 'three';
import { ON_STAGE } from '../src/career/Reporters';
import type { RailQuestion } from '../src/career/AtTheRail';
import type { StoryMoment } from '../src/career/Events';
import { CHAPTERS } from '../src/story';
import { scenesOf } from '../src/story/types';
import { BUILT } from '../src/story/people';
import { pressRail } from '../src/story/pressRail';
import { pressScene } from '../src/story/pressScene';
import type { Flag, Only, Scene } from '../src/story/types';
import { apart, shapeOf, type Limb, type Part } from './lib/bodyShape';
import { inPicture, openStage, playThrough, type Picture, type Way } from './lib/sceneBench';
import { RoomSolids } from './lib/roomSolids';

/**
 * Nobody walks through anything.
 *
 * Every scene of the story, everybody the career talks to where they are talked
 * to, and the questions over the rail are played by the real player, without a
 * screen. In every picture it asks how deep anybody is in the furniture, in the
 * car, or in somebody else.
 *
 *   npm run probe:storywalks              all of it
 *   npm run probe:storywalks five-a       one scene, and where it is worst
 */

/** Metres. Clothes give a little, and so does a seat. */
const DEEP = 0.03;
/** Metres from the middle of one person to the middle of another. */
const PASS = 0.65;

const only = process.argv.slice(2).filter((a) => !a.startsWith('-')), wordy = process.argv.includes('--where');
let failures = 0, checks = 0;
function ok(condition: boolean, what: string, detail = ''): void {
  checks += 1;
  if (condition) return;
  failures += 1;
  console.error('  FAIL  ' + what + (detail ? ': ' + detail : ''));
}

interface Worst { deep: number; what: string; t: number }
const none = (): Worst => ({ deep: 0, what: '', t: 0 });
interface Found { body: Worst; hands: Worst; people: Worst; pops: Worst; seat: Worst; /** The least between two centres while one of them walks. */ near: number; walked: number; secs: number }

const rooms = new Map<string, RoomSolids>();
let latest: { place: Picture['place']; room: RoomSolids } | null = null;
/** Everything in the room but the people. The same room is only looked at once, unless a chair has been moved. */
function solidsOf(p: Picture): RoomSolids {
  if (latest?.place === p.place) return latest.room;
  const mine = new Set(p.people), meshes: THREE.Mesh[] = [];
  const look = (o: THREE.Object3D): void => { if (!o.visible || mine.has(o)) return; if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); for (const c of o.children) look(c); };
  look(p.scene);
  const sum = meshes.reduce((s, q) => { const a = q.geometry.getAttribute('position').array; for (let i = 0; i < a.length; i++) s += a[i]; return s; }, 0), key = `${p.place.id} ${meshes.length} ${sum.toFixed(3)}`, had = rooms.get(key);
  if (had) return (latest = { place: p.place, room: had }).room;
  const m = [...Object.values(p.place.marks), p.place.third], lo = new THREE.Vector2(Math.min(...m.map((q) => q.x)) - 1.7, Math.min(...m.map((q) => q.z)) - 1.7), hi = new THREE.Vector2(Math.max(...m.map((q) => q.x)) + 1.7, Math.max(...m.map((q) => q.z)) + 1.7);
  const made = new RoomSolids(meshes, lo, hi, new THREE.Vector3(p.place.marks.driver.x, 1.85, p.place.marks.driver.z));
  rooms.set(key, made); latest = { place: p.place, room: made };
  return made;
}

const point = new THREE.Vector3();
const deepest = new THREE.Vector3();
function inRoom(room: RoomSolids, l: Limb): number {
  const n = Math.max(1, Math.ceil(l.a.distanceTo(l.b) / 0.05));
  let most = 0;
  for (let i = 0; i <= n; i++) { const d = room.depth(point.copy(l.a).lerp(l.b, i / n), l.r); if (d > most) { most = d; deepest.copy(point); } }
  return most;
}

/** Hands may meet. Nothing else of one person may be in another. */
const meets = (a: Part, b: Part): boolean => (a === 'hand' || a === 'arm') && (b === 'hand' || b === 'arm');

async function look(scene: Scene, way: Way): Promise<Found> {
  const f: Found = { body: none(), hands: none(), people: none(), pops: none(), seat: none(), near: 9, walked: 0, secs: 0 };
  const worse = (w: Worst, deep: number, t: number, what: () => string): void => { if (deep > w.deep) { w.deep = deep; w.t = t; w.what = what(); } };
  const was = new Map<THREE.Object3D, THREE.Vector3>(), still = new Map<THREE.Object3D, number>();
  let before = -1;
  f.secs = await playThrough(scene, way, (p) => {
    const room = solidsOf(p), here = p.people.filter((o) => o.visible), shapes = here.map(shapeOf);
    shapes.forEach((s, i) => {
      const o = here[i], where = (): string => `${o.name} at ${o.position.x.toFixed(2)} ${o.position.z.toFixed(2)}`;
      for (const l of s) worse(l.part === 'hand' || l.part === 'arm' ? f.hands : f.body, inRoom(room, l), p.t, () => `${where()}: ${l.name} at ${deepest.toArray().map((x) => x.toFixed(2)).join(' ')}`);
      for (let j = i + 1; j < shapes.length; j++) for (const a of s) for (const b of shapes[j]) if (!meets(a.part, b.part)) worse(f.people, a.r + b.r - apart(a, b), p.t, () => `${where()}: ${a.name} in ${here[j].name}'s ${b.name}`);
      const last = was.get(o), step = last?.distanceTo(o.position) ?? 0, hips = s.find((l) => l.name === 'hips')!.a, sits = s.filter((l) => l.name.endsWith('thigh')).every((l) => l.a.y - l.b.y < 0.6 * l.a.distanceTo(l.b));
      if (step > 0.004 && step < 0.3) for (const q of here) if (q !== o) f.near = Math.min(f.near, q.position.distanceTo(o.position));
      if (sits && Math.abs((still.get(o) ?? 9) - hips.y) < 0.001 && room.depth(hips, 0.2) <= 0) worse(f.seat, 1, p.t, () => `${where()} sits on nothing`);
      still.set(o, hips.y);
      if (step < 0.3) f.walked += step;
      // Whoever presses Skip asks to be somewhere else at once.
      if (p.cut || before < 0 || way.skip) return;
      if (!last && inPicture(p.shot, o)) worse(f.pops, 1, p.t, () => `${where()} is suddenly there`);
      if (step > 0.15 && inPicture(p.shot, o)) worse(f.pops, 1, p.t, () => `${where()} jumped ${step.toFixed(1)} m`);
    });
    if (!p.cut && before >= 0 && !way.skip) for (const [o] of was) if (!o.visible && inPicture(p.shot, o)) worse(f.pops, 1, p.t, () => `${o.name} at ${o.position.x.toFixed(2)} ${o.position.z.toFixed(2)} is suddenly gone`);
    was.clear(); before = p.t;
    for (const o of here) was.set(o, o.position.clone());
  });
  return f;
}

/** Every flag a scene asks about, and none of them: between the two, everything in it happens. */
function waysOf(scene: Scene): Way[] {
  const list = (o: Only | undefined): Flag[] => [o?.has ?? []].flat(), flags = new Set(scene.beats.flatMap((b) => list(b.only)));
  return [{ flags: [...flags] }, { pick: 1 }, { flags: [...flags], pick: 2, hurry: 0.7 }, { pick: 1, hurry: 2.7 }, { flags: [...flags], skip: true }];
}

const cm = (w: Worst): string => (w.deep * 100).toFixed(1).padStart(8);
async function check(title: string, scene: Scene, ways: Way[]): Promise<void> {
  if (only.length > 0 && !only.some((o) => title.includes(o))) return;
  const all: Found[] = [];
  for (const w of ways) all.push(await look(scene, w));
  const top = (k: 'body' | 'hands' | 'people' | 'pops' | 'seat'): Worst => all.map((f) => f[k]).reduce((a, b) => (b.deep > a.deep ? b : a));
  const body = top('body'), hands = top('hands'), people = top('people'), pops = top('pops'), seat = top('seat'), near = Math.min(...all.map((f) => f.near));
  console.log(`  ${title.padEnd(26)}${cm(body)}${cm(hands)}${cm(people)}${(near < 9 ? near.toFixed(2) : '-').padStart(9)}${(pops.deep > 0 ? 'yes' : '-').padStart(9)}${all[0].walked.toFixed(1).padStart(9)}${all[0].secs.toFixed(1).padStart(9)}`);
  if (wordy || only.length > 0) for (const [k, w] of Object.entries({ body, hands, people, pops, seat })) if (w.deep > DEEP / 2) console.log(`      ${k}: ${w.what}, ${w.t.toFixed(1)} s`);
  ok(body.deep <= DEEP, `${title}: nobody is in the furniture`, `${(body.deep * 100).toFixed(1)} cm, ${body.what}, ${body.t.toFixed(1)} s`);
  ok(hands.deep <= DEEP, `${title}: no hand and no arm is in a table`, `${(hands.deep * 100).toFixed(1)} cm, ${hands.what}, ${hands.t.toFixed(1)} s`);
  ok(seat.deep === 0, `${title}: whoever sits has something to sit on`, `${seat.what}, ${seat.t.toFixed(1)} s`);
  ok(pops.deep === 0, `${title}: nobody comes out of nowhere`, `${pops.what}, ${pops.t.toFixed(1)} s`);
  ok(near > PASS, `${title}: whoever walks past somebody leaves them room`, `${near.toFixed(2)} m between the middles`);
  ok(people.deep <= DEEP, `${title}: nobody is in anybody else`, `${(people.deep * 100).toFixed(1)} cm, ${people.what}, ${people.t.toFixed(1)} s`);
}

await openStage();
// It brings the player's style sheet with it, so it comes after the stage is open.
const { sceneOf } = await import('../src/story/careerTalk');
console.log('\n  deepest, in cm                in the    hands  in each  closest  appears   metres  seconds\n                           furniture and arms    other  passing in sight   walked');
for (const c of CHAPTERS) for (const s of scenesOf(c)) await check(s.id, s, waysOf(s));

/** Where the career talks to whom. */
const CAREER: Record<string, StoryMoment['place'][]> = {
  engineer: ['garage', 'pitwall', 'office'], mechanic: ['garage'], designer: ['garage', 'office'], standin: ['garage', 'paddock'], backer: ['office', 'paddock'], producer: ['paddock', 'garage'],
  tabloid: ['press'], cub: ['press', 'paddock'], walt: ['kart', 'garage', 'paddock'], dominic: ['paddock', 'office'], hanne: ['press', 'garage'], ruth: ['office'], owen: ['office'],
};
const TALK = 'Come in and have a seat. I wanted to see you before the weekend starts. There is something that we have to talk about! It will not take long. The numbers from the last race are not what we hoped for. Nobody blames you. Do you want to hear the rest of it?';
const talk = (who: string, place: NonNullable<StoryMoment['place']>, phase: StoryMoment['phase']): Scene => sceneOf({
  event: { id: `${who} ${place}` }, phase, title: 'A word', text: TALK, choices: [{ text: 'Yes. All of it.' }, { text: 'Not today.' }], slips: [], speaker: { id: who, portrait: who, name: who },
} as unknown as StoryMoment, place, 'Somewhere');
const answered = (): ReturnType<NonNullable<NonNullable<Way['options']>['answered']>> => ({ lines: [{ who: 'owen', text: 'Then sit down again. This is the part that I like least.', shot: 'close' }], notes: [{ label: 'Trust up', good: true }] });
for (const who of BUILT) {
  if (who === 'you' || who === 'rory' || who === 'ivan' || who.startsWith('press-')) continue;
  for (const place of CAREER[who] ?? ['office', 'paddock']) {
    const scene = talk(who, place!, 'pre'), back = answered(), options: Way['options'] = { name: () => who, answered: () => back }; back.lines[0].who = scene.there[0];
    await check(`${who}, ${place}`, scene, [{ options }, { pick: 1, options }]);
  }
}

const questions: RailQuestion[] = (['hanne', 'wren', 'pike', 'hanne', 'pike', 'wren'] as const).map((by, i) => ({ id: 'q' + i, by, lead: i % 2 ? 'Sorry, one more.' : undefined, text: TALK.slice(0, 150), answers: [{ id: `q${i}-0`, tone: 'warm', text: 'I would do it again.', effects: [] }, { id: `q${i}-1`, tone: 'cool', text: 'No comment.', effects: [] }] }) as unknown as RailQuestion);
const rail = pressScene({ questions, where: 'The rail', light: 'day', askedByWren: 1, answer: () => ({ notes: [], last: null }) });
await check(`the rail (${Object.values(ON_STAGE).join(', ')})`, rail, [0, 1].map((pick) => ({ pick, options: { arrange: pressRail, name: () => 'Somebody', answered: () => ({ lines: [], notes: [{ label: 'Fans up', good: true }] }) } })));

console.log(`\n${checks - failures} of ${checks} checks passed`);
if (failures > 0) process.exit(1);
