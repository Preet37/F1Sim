import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { BUILT, DRIVER_FACES, DRIVER_HAIR, DRIVER_LOOKS, facePicture, figureOf, HAIR_COLOURS, hasActor, loadActor, type DriverFace, type Person } from '../src/story/people';
import { CHAPTERS } from '../src/story';
import { allowed } from '../src/story/only';
import { writable, YOURS } from '../src/story/people/letter';
import { pageOf } from '../src/story/people/papers';
import { SHAPES } from '../src/story/people/moods';
import { LIMITS } from '../src/story/people/person';
import { blinking, eyeOf } from './lib/eyelids';
import { drawLine, lipLines, lipScore, type LipScore } from './lib/lips';
import { scenesOf, type Act, type CastId, type Flag, type Mood, type Prop } from '../src/story/types';

/**
 * The people of the story and of the career: that everybody is there, that they
 * are small enough to fetch, and that a minute of standing, sitting, talking and
 * walking about leaves them whole, with their feet on the floor.
 *
 *   npm run probe:storypeople
 */

const FILES = join(process.cwd(), 'public', 'assets', 'story', 'people');
const CAST: readonly CastId[] = ['you', 'owen', 'ruth', 'ivan', 'rory', 'walt', 'hanne', 'dominic'];
const BONES = ['hips', 'spine', 'chest', 'upper', 'neck', 'head', 'jaw', 'eyeL', 'eyeR', ...['arm', 'fore', 'hand', 'thumb', 'index', 'middle', 'ring', 'thigh', 'shin', 'foot', 'toe'].flatMap((b) => [b + 'L', b + 'R'])];
const MOODS: readonly Mood[] = ['plain', 'dry', 'warm', 'amused', 'laugh', 'proud', 'worried', 'sad', 'tired', 'hard', 'quiet', 'urgent', 'shout'];
const PROPS: readonly Prop[] = ['letter', 'post', 'card', 'tin', 'mug', 'phone', 'trophy', 'box', 'pen'];
/** Triangles and kilobytes for one person, in the story and in the career, and for the cast of the story together. */
const MOST = { story: { tris: 33_000, kb: 700 }, career: { tris: 24_000, kb: 400 }, near: { tris: 33_000, kb: 550 }, cast: 6 * 1024, faces: 2.5 * 1024 };
/** The career's people who are looked at closely and often: a face as good as the story's. */
const NEAR: readonly string[] = ['engineer', 'producer'];
/** Who has a flat portrait taken of the figure (`tools/people/flat.cjs`), and whether it takes a team's colours. */
const FLAT: Readonly<Record<string, boolean>> = { engineer: true, producer: false, tabloid: false, cub: false };
const FLOOR = 0.02, SLIDE = 0.012;

let failures = 0, checks = 0;
function ok(condition: boolean, what: string, detail = ''): void {
  checks += 1;
  if (condition) return;
  failures += 1;
  console.error('  FAIL  ' + what + (detail ? ': ' + detail : ''));
}
function section(title: string): void { console.log('\n' + title + '\n' + '-'.repeat(title.length)); }

const sizeOf = (id: string): number => readdirSync(FILES).filter((f) => f === id + '.bin' || (f.startsWith(id + '-') && /-(eye|head|head-n|wear|wear-n|wear-m)\.webp$/.test(f) && f.replace(/-(eye|head|head-n|wear|wear-n|wear-m)\.webp$/, '') === id)).reduce((a, f) => a + statSync(join(FILES, f)).size, 0) / 1024;

section('Files');
let together = 0;
/** What is seen when somebody opens their mouth: teeth and the dark, not the scrap of an older mouth that every head was made with. */
function mouthIsClean(who: string, figure: Awaited<ReturnType<typeof figureOf>>): void {
  const g = figure.parts.get('head')!.geometry, uv = g.getAttribute('uv'), at = g.getAttribute('position'), eye = figure.header.bones.find((b) => b[0] === 'eyeL')!, under = (eye[3] - figure.lips) * 1000, index = g.index!;
  ok(under > 55 && under < 75, `${who}'s lips are found under the eyes`, `${under.toFixed(1)} mm`);
  let scraps = 0; for (let i = 0; i < index.count; i++) { const v = index.getX(i); if (uv.getX(v) > 0.7 && uv.getX(v) < 0.764 && uv.getY(v) > 0.89 && uv.getY(v) < 0.917 && at.getZ(v) < eye[4]) scraps++; }
  ok(scraps === 0, `${who} has nothing loose in the mouth`, `${scraps} corners of it`);
}

for (const id of CAST) ok(hasActor(id), `${id} is built`);
for (const id of BUILT) {
  const figure = await figureOf(id), most = (CAST as readonly string[]).includes(id) ? MOST.story : NEAR.includes(id) ? MOST.near : MOST.career, kb = sizeOf(id), tris = [...figure.parts.values()].reduce((a, p) => a + p.tris, 0);
  if (most === MOST.story) together += kb;
  console.log(`  ${id.padEnd(14)}${String(tris).padStart(6)} triangles ${kb.toFixed(0).padStart(5)} KB  ${figure.parts.size} pieces`);
  ok(tris <= most.tris, `${id} has few enough triangles`, `${tris} > ${most.tris}`); ok(kb <= most.kb, `${id} is small enough`, `${kb.toFixed(0)} KB > ${most.kb} KB`); ok(figure.parts.size <= 6, `${id} takes six draw calls at most`);
  const names = figure.header.bones.map((b) => b[0]); for (const b of BONES) ok(names.includes(b), `${id} has the bone ${b}`);
  ok(figure.parts.has('wear'), `${id} is dressed`);
  if (id === 'you') ok(!figure.parts.has('head') && figure.parts.has('lid'), 'the player has a helmet and no face');
  else { const head = figure.parts.get('head'); for (const s of SHAPES) if (s !== 'closed') ok(!!head?.shapes.includes(s), `${id} can make the shape ${s}`); mouthIsClean(id, figure); for (const p of ['eyes', 'mouth', 'fur']) ok(figure.parts.has(p), `${id} has ${p}`); }
  for (const [name, part] of figure.parts) {
    const p = part.geometry.getAttribute('position').array as Float32Array, w = part.geometry.getAttribute('skinWeight'), index = part.geometry.index!; let bad = 0, low = Infinity, light = 0, out = 0;
    for (let i = 0; i < p.length; i++) if (!Number.isFinite(p[i])) bad++; for (let i = 1; i < p.length; i += 3) low = Math.min(low, p[i]);
    for (let i = 0; i < w.count; i++) if (Math.abs(w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i) - 1) > 0.02) light++; for (let i = 0; i < index.count; i++) if (index.getX(i) >= w.count) out++;
    ok(bad === 0 && light === 0 && out === 0, `${id}'s ${name} is whole`, `${bad} bad places, ${light} bad weights, ${out} bad corners`); if (name === 'wear') ok(Math.abs(low) < 0.015, `${id} stands on the floor`, `${(low * 100).toFixed(1)} cm`);
  }
}
ok(together <= MOST.cast, 'the cast of the story is small enough together', `${(together / 1024).toFixed(2)} MB`); console.log(`  the story's own cast: ${(together / 1024).toFixed(2)} MB`);

section('What is on the paper');
{
  // Whatever is read out is written there, for every way the season may have gone, and no two letters are the same.
  const plainWords = (t: string): string => t.toLowerCase().replace(/[^a-z']+/g, ' ').trim(), seen = new Map<string, string>(); let read = 0;
  for (const c of CHAPTERS) for (const s of scenesOf(c)) for (const f of [[], ['pen'], ['drive-there'], ['pen', 'drive-there'], ['edie-rain'], ['edie-ninth'], ['edie-corner']] as Flag[][]) {
    const flags = new Set(f), lines = s.beats.flatMap((b) => ('text' in b && b.prop && allowed(b.only, flags) ? [{ prop: b.prop, text: b.text }] : [])), page = pageOf(s, flags), post = lines.filter((l) => l.prop === 'post');
    if (post.length === 0) continue;
    ok(!!page, `${s.id}: the letter that is read out has a page`); if (!page) continue; read++;
    const all = plainWords([...page.words, ...(page.foot ?? [])].join(' ')); for (const l of post) ok(all.includes(plainWords(l.text.replace(/^It says, /, ''))), `${s.id}: what is read out is on the page`, l.text);
    ok(writable([...page.words, ...(page.foot ?? [])]) && page.words.length <= 12, `${s.id}: all of it can be written, and fits`); const had = seen.get(all); ok(!had || had === s.id, `${s.id}: it is not the letter of ${had}`); seen.set(all, s.id);
  }
  ok(writable(YOURS.words), 'and so can yours'); ok(new Set(seen.values()).size >= 4, 'there are four of them', [...seen.values()].join(' ')); console.log(`  ${read} pages, ${seen.size} of them different`);
}

section('Eyelids');
/** What may show of an eye that is wrong, in pixels of a quarter of a millimetre: some ball beyond the lid, and share of a shut lid that is lit like something else or is not smooth. */
const LIDS = { through: 4, bent: 0.03, rough: 0.05, least: 1400 };
for (const id of [...[...BUILT].filter((i) => i !== 'you'), ...DRIVER_FACES.map((f) => 'you-' + f)]) {
  const f = await figureOf(id), eyes = [eyeOf(f, 0), eyeOf(f, 1)]; let bad = '';
  for (const mood of ['plain', 'worried', 'hard', 'sad', 'tired', 'laugh'] as const) for (const yaw of [-0.7, 0, 0.7]) eyes.forEach((eye, side) => {
    let last = Infinity;
    for (const shut of [0, 0.25, 0.5, 0.75, 1]) {
      const s = eye(blinking(mood, shut), yaw), wrong: string[] = [];
      if (s.through > LIDS.through) wrong.push(`the eye comes through the lid (${s.through})`); if (s.into > 0) wrong.push(`the lid is ${(s.into * 1e3).toFixed(2)} mm in the eye`); if (s.hole > 0) wrong.push(`there is a hole (${s.hole})`); if (s.ball > last) wrong.push('the eye opens again');
      if (shut === 1) { if (s.ball > 0) wrong.push(`the eye shows (${s.ball})`); if (s.lid < LIDS.least) wrong.push(`there is hardly a lid (${s.lid})`); if (s.bent > LIDS.bent) wrong.push(`the lid is lit from the wrong side (${s.bent.toFixed(3)})`); if (s.rough > LIDS.rough) wrong.push(`the lid is crumpled (${s.rough.toFixed(3)})`); }
      last = s.ball; if (wrong.length > 0 && !bad) bad = `${mood}, ${side ? 'right' : 'left'} eye from ${yaw}, ${shut} shut: ${wrong.join(', ')}`;
    }
  });
  ok(!bad, `${id}'s lids slide over the eye and shut it`, bad);
}

section('Flat portraits');
/** Width and height of a WebP, from its first bytes. */
const measure = (b: Buffer): [number, number] => b.toString('latin1', 12, 16) === 'VP8X' ? [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1] : [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
for (const [id, dyed] of Object.entries(FLAT)) {
  ok(hasActor(id), `${id} is built`);
  for (const [file, wide] of [[id, 576], ...(dyed ? [[id + '-team', 1152]] : [])] as [string, number][]) {
    const path = join(process.cwd(), 'public', 'assets', 'people', file + '.webp'); ok(existsSync(path), `${file}.webp is there`); if (!existsSync(path)) continue;
    const bytes = readFileSync(path), [w, h] = measure(bytes); console.log(`  ${file.padEnd(14)}${w} x ${h} ${(bytes.length / 1024).toFixed(0).padStart(5)} KB`);
    ok(w === wide && h === 648, `${file}.webp is the size of the others`, `${w} x ${h}`); ok(bytes.length < 30 * 1024, `${file}.webp is small enough`, `${bytes.length}`);
  }
}

section('The driver without a helmet');
const shared = readdirSync(FILES).filter((f) => /^you-(open|hair|tint)/.test(f)).reduce((a, f) => a + statSync(join(FILES, f)).size, 0) / 1024; let faces = shared;
for (const id of DRIVER_FACES) {
  const own = readdirSync(FILES).filter((f) => new RegExp(`^you-${id}[-.]`).test(f)).reduce((a, f) => a + statSync(join(FILES, f)).size, 0) / 1024, figure = await figureOf('you-' + id); faces += own;
  const head = figure.parts.get('head'); console.log(`  ${id.padEnd(14)}${String([...figure.parts.values()].reduce((a, p) => a + p.tris, 0)).padStart(6)} triangles ${own.toFixed(0).padStart(5)} KB`);
  for (const s of SHAPES) if (s !== 'closed') ok(!!head?.shapes.includes(s), `face ${id} can make the shape ${s}`); mouthIsClean(`face ${id}`, figure);
  ok(existsSync(join(process.cwd(), 'public', facePicture(id))), `face ${id} has a picture`); ok(!!DRIVER_LOOKS[id], `face ${id} has hair to start with`);
}
ok(faces <= MOST.faces, 'all of it together is small enough', `${(faces / 1024).toFixed(2)} MB`); console.log(`  all of it: ${(faces / 1024).toFixed(2)} MB, of which ${shared.toFixed(0)} KB are the suit, the hair and the tint`);

section('The driver, waiting');
{
  const p = await loadActor('you', {}) as Person, B = p.body, a = new THREE.Vector3(), b = new THREE.Vector3(); let stiff = 0, glances = 0, off = false, left = 0, right = 0; const n = 120 * 60, kinds = new Set<string>();
  p.look(new THREE.Vector3(0, 1.6, 3));
  for (let i = 0; i < n; i++) {
    p.update(1 / 60); p.object.updateMatrixWorld(true);
    const bent = (['L', 'R'] as const).map((s) => B.place('hand' + s, a).distanceTo(B.place('arm' + s, b)) / B.armLength < 0.85); if (!bent[0] && !bent[1]) stiff++; else kinds.add(bent.join());
    const way = a.set(0, 0, 1).applyQuaternion(B.turn('head')), yaw = Math.abs(Math.atan2(way.x, way.z)); if (yaw > 0.35 && !off) { off = true; glances++; } else if (yaw < 0.2) off = false;
    const x = B.place('hips', a).x; left = Math.max(left, x); right = Math.min(right, x);
  }
  console.log(`  both arms down ${(100 * stiff / n).toFixed(0)} % of two minutes, ${glances} looks round, hips ${(100 * (left - right)).toFixed(0)} cm from side to side`);
  ok(stiff / n < 0.15, 'does not stand with both arms straight down', `${(100 * stiff / n).toFixed(0)} %`); ok(kinds.has('true,false') && kinds.has('false,true'), 'changes the hand', [...kinds].join(' | ')); ok(glances >= 4 && glances <= 14, 'looks round now and then', `${glances}`); ok(left - right > 0.08, 'puts the weight on one leg', `${(left - right).toFixed(3)} m`);
}

section('Starting to speak');
for (const id of ['you', 'owen', 'ruth']) {
  // Sixty times on and off, long after the scene began. The head goes on the way it was going: how far it is
  // from there one frame later, in the frame where the talk starts or stops and in all the others.
  const p = await loadActor(id, {}) as Person, was = new THREE.Quaternion(), way = new THREE.Quaternion(), now = new THREE.Quaternion(); let most = 0, else_ = 0;
  p.look(new THREE.Vector3(0, 1.6, 3)); for (let i = 0; i < 40 * 60; i++) p.update(1 / 60);
  for (let i = 0; i < 60 * 40; i++) {
    if (i % 40 === 20) p.talking(i % 80 === 20);
    p.update(1 / 60); p.object.updateMatrixWorld(true); now.copy(p.body.turn('head'));
    if (i > 1) { const off = was.clone().multiply(way).angleTo(now) * 57.3; if (i % 40 === 20) most = Math.max(most, off); else else_ = Math.max(else_, off); }
    way.copy(was).invert().multiply(now); was.copy(now);
  }
  ok(most < 0.3, `${id}: the head does not twitch`, `${most.toFixed(2)} degrees in one frame`); console.log(`  ${id}: ${most.toFixed(2)} degrees where the talk starts or stops, ${else_.toFixed(2)} at most in any other frame`);
}

section('Lips');
{
  // Once every syllable opened the same small bit, exactly on time, and it looked like chewing.
  const lines = lipLines(), all = lipScore(lines, (l) => drawLine(l)), slow = lipScore(lines, (l) => drawLine(l, undefined, 30)), of = (who: string): number => lipScore(lines.filter((l) => l.who === who), (l) => drawLine(l, 'plain')).strong;
  const say = (n: string, s: LipScore): void => console.log(`  ${n.padEnd(12)}a stressed word opens ${s.strong.toFixed(2)}, a weak one ${s.weak.toFixed(2)}; louder is wider ${s.goesWith.toFixed(2)}; lips shut on ${(100 * s.shut).toFixed(0)} % of M, B and P; EE ${s.wide.toFixed(2)}, OO ${s.round.toFixed(2)}; shut ${(1000 * s.after).toFixed(0)} ms after the end`);
  say('all moods', all); say('30 a second', slow);
  ok(all.strong > 0.45 && all.strong < 0.72, 'a stressed word opens the mouth', all.strong.toFixed(2)); ok(all.weak < 0.14, 'a weak one hardly does', all.weak.toFixed(2)); ok(all.goesWith > 0.65, 'a louder syllable is a bigger one', all.goesWith.toFixed(2));
  for (const [n, s] of [['', all], [', at 30 pictures a second', slow]] as const) ok(s.shut >= 0.95, 'lips meet on an M, a B and a P' + n, `${(100 * s.shut).toFixed(0)} %`);
  ok(all.wide > 0.55 && all.round > 0.55, 'an EE and an OO have a shape of their own', `${all.wide.toFixed(2)} ${all.round.toFixed(2)}`); ok(all.after < 0.1, 'the mouth shuts when the words end', `${(1000 * all.after).toFixed(0)} ms`); ok(all.jump < 0.34, 'the jaw does not jump', all.jump.toFixed(2));
  for (const m of MOODS) {
    const s = lipScore(lines, (l) => drawLine(l, m)); if (m === 'quiet' || m === 'shout') say(m, s);
    ok(s.shut >= 0.95, `lips meet whatever they feel: ${m}`, `${(100 * s.shut).toFixed(0)} %`); ok(s.goesWith > 0.6, `and the words can be seen: ${m}`, s.goesWith.toFixed(2)); ok(s.strong > 0.36 && s.strong < 0.92, `no gaping and no mumbling: ${m}`, s.strong.toFixed(2));
  }
  ok(of('ruth') < of('owen') - 0.04 && of('rory') > of('owen') + 0.04, 'Ruth hardly opens her mouth, and Rory does', `${of('ruth').toFixed(2)} ${of('owen').toFixed(2)} ${of('rory').toFixed(2)}`);
}

section('A minute each');
const everybody: [string, string, DriverFace?][] = [...BUILT].map((id) => [id, id]); DRIVER_FACES.forEach((id, i) => everybody.push(['you', 'face ' + id, { id, hair: DRIVER_HAIR[i % DRIVER_HAIR.length], hairColour: HAIR_COLOURS[i % HAIR_COLOURS.length] }]));
const at = new THREE.Vector3(), eye = new THREE.Vector3();
for (const [id, called, face] of everybody) {
  const p = await loadActor(id, id === 'ivan' ? { sling: true } : { face }) as Person, B = p.body, name = `${called}:`; let bad = 0, deep = 0, high = 0, turned = 0, nodded = 0, reach = 0, slid = 0, walked = 0, t = 0;
  const down: ({ x: number; z: number } | null)[] = [null, null];
  const step = (dt: number): void => {
    p.update(dt); t += dt; p.object.updateMatrixWorld(true);
    for (const b of B.bones) { const e = b.matrixWorld.elements; for (let i = 0; i < 16; i++) if (!Number.isFinite(e[i])) bad++; }
    p.object.traverse((o) => { const m = (o as THREE.Mesh).morphTargetInfluences; if (m) for (const v of m) if (!Number.isFinite(v) || Math.abs(v) > 2) bad++; });
    let lowest = Infinity;
    for (const i of [0, 1]) {
      const s = i ? 'R' : 'L', f = B.place('foot' + s, new THREE.Vector3()), ball = B.place('toe' + s, new THREE.Vector3()), q = B.turn('foot' + s), sole = Math.min(...[[0, -B.ankle, -B.heel], [0, -B.ankle, B.ball]].map(([x, y, z]) => f.y + at.set(x, y, z).applyQuaternion(q).y));
      lowest = Math.min(lowest, sole); const flat = Math.abs(sole) < 0.004 && Math.abs(at.set(0, -B.ankle, -B.heel).applyQuaternion(q).y - at.set(0, -B.ankle, B.ball).applyQuaternion(q).y) < 0.006;
      p.object.localToWorld(ball); const was = down[i]; if (!flat) down[i] = null; else if (!was) down[i] = { x: ball.x, z: ball.z }; else slid = Math.max(slid, Math.hypot(ball.x - was.x, ball.z - was.z));
    }
    deep = Math.max(deep, -lowest); high = Math.max(high, lowest);
    const up = B.turn('upper').clone().invert().multiply(B.turn('head')), way = at.set(0, 0, 1).applyQuaternion(up); turned = Math.max(turned, Math.abs(Math.atan2(way.x, way.z))); nodded = Math.max(nodded, Math.abs(Math.asin(THREE.MathUtils.clamp(way.y, -1, 1))));
    for (const s of ['L', 'R']) reach = Math.max(reach, B.place('hand' + s, at).distanceTo(B.place('arm' + s, eye)) / B.armLength);
  };
  const run = (seconds: number, dt = 1 / 60): void => { for (let i = Math.round(seconds / dt); i > 0; i--) step(dt); };
  MOODS.forEach((m, i) => { p.feel(m); p.talking(i % 3 !== 2); p.look(i % 4 === 3 ? null : new THREE.Vector3(Math.sin(i * 2.4) * 4, 1.2 + (i % 3) * 0.6, Math.cos(i * 1.3) * 3)); for (let k = 0; k < 4; k++) { p.mouth({ open: (k % 2) * 0.9, wide: (i % 2) * 0.7, round: k === 2 ? 1 : 0 }); run(0.3); } p.mouth({}); });
  const acts: Act['act'][] = ['give', 'take', 'show', 'point', 'handshake', 'lookaway', 'turn', 'crouch', 'stand', 'sit', 'stand'];
  p.talking(false); acts.forEach((a, i) => { const s = p.act(a, PROPS[i % PROPS.length]); ok(s > 0 && s < 6, `${name} ${a} says how long it takes`, String(s)); if (a === 'sit' || a === 'crouch') { down[0] = down[1] = null; } run(s + 0.1); });
  for (const thing of PROPS) { p.hold(thing); run(0.4); const h = p.thing(at); ok(!!h && h.distanceTo(p.object.position) < 2.2 && h.y > 0.5, `${name} the ${thing} is in their hands`, h ? h.toArray().map((v) => v.toFixed(2)).join(' ') : 'nowhere'); } p.hold(null); ok(p.thing(at) === null, `${name} empty hands are empty`);
  for (const [x, z, facing] of [[2, 2.5, 0], [-1.5, 0.5, 2], [-1.4, 0.7, -1], [0, 4, 3]] as const) {
    p.feel(MOODS[Math.floor(t) % MOODS.length]); const s = p.walkTo(new THREE.Vector3(x, 0, z), facing); walked += s; ok(s > 0.3 && s < 14, `${name} a walk takes a sensible time`, s.toFixed(1)); run(s + 0.4); const o = p.object;
    ok(Math.hypot(o.position.x - x, o.position.z - z) < 0.02 && Math.abs(Math.atan2(Math.sin(o.rotation.y - facing), Math.cos(o.rotation.y - facing))) < 0.03, `${name} arrives, and faces the right way`, `${o.position.x.toFixed(2)} ${o.position.z.toFixed(2)} ${o.rotation.y.toFixed(2)}`);
  }
  // Round a desk and past somebody: the way bends as sharply as `Floor.way` lets it, and the thought of a walk is the walk.
  const from = p.object.position.clone(), round = [...Array(17)].map((_, i) => { const u = i / 16 * Math.PI * 0.9; return { x: from.x + 0.55 * (1 - Math.cos(u)) + i * 0.02, z: from.z - 0.55 * Math.sin(u) - i * 0.05 }; }), end = round[16], to = new THREE.Vector3(end.x, 0, end.z);
  const thought = p.wouldWalk(to, 1, round), took = p.walkTo(to, 1, round); walked += took; let off = 0; for (let i = 0; i < took * 60; i++) { step(1 / 60); const g = thought.at((i + 1) / 60); off = Math.max(off, Math.hypot(g.x - p.object.position.x, g.z - p.object.position.z)); } run(0.4);
  ok(Math.abs(thought.seconds - took) < 1e-6 && off < 0.002, `${name} walks round a corner as they said they would`, `${(off * 100).toFixed(1)} cm off`); ok(p.object.position.distanceTo(to) < 0.02, `${name} and gets there`);
  const smooth = reach; reach = 0; p.talking(true); p.feel('shout'); down[0] = down[1] = null; run(Math.max(4, 62 - t), 0.1);
  ok(t >= 60, `${name} a whole minute`, t.toFixed(0)); ok(bad === 0, `${name} no numbers that are not numbers`, String(bad)); ok(Math.max(smooth, reach) < 1.06, `${name} the arms stay on, at any frame rate`, `${smooth.toFixed(2)} ${reach.toFixed(2)}`);
  ok(deep < FLOOR && high < FLOOR, `${name} a foot is on the floor, and none is in it`, `${(deep * 100).toFixed(1)} cm deep, ${(high * 100).toFixed(1)} cm up`); ok(slid < SLIDE, `${name} a foot that is down stays`, `${(slid * 1000).toFixed(0)} mm`);
  ok(turned < LIMITS.headYaw + 0.12, `${name} the head turns no further than a neck does`, turned.toFixed(2)); ok(nodded < LIMITS.headDown + 0.25, `${name} nor nods`, nodded.toFixed(2)); ok(p.eyes(eye).y > 1.3 && eye.y < 1.95, `${name} the eyes are where eyes are`, eye.y.toFixed(2));
  console.log(`  ${called.padEnd(14)}${t.toFixed(0)} s, ${walked.toFixed(0)} s of it walking; feet within ${(Math.max(deep, high) * 1000).toFixed(0)} mm of the floor, slid ${(slid * 1000).toFixed(1)} mm; head ${(turned * 57.3).toFixed(0)}° round`); p.dispose();
}

console.log(`\n${checks - failures} of ${checks} checks passed`);
if (failures > 0) process.exit(1);
