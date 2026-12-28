import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Actor } from '../../src/story/contracts';
import type { Act, CastId, Mood, Prop } from '../../src/story/types';
import { loadActor, type Person } from '../../src/story/people';
import type { Shape } from '../../src/story/people/moods';

/**
 * For looking at the people of the story. Not part of the game.
 *
 *   ?who=owen,ruth  shot=close|medium|wide|full  mood=dry  talk=1  t=1.2  yaw=20
 *   who=you&f=a&hair=messy&dye=copper  the player's driver without the helmet
 *   act=give&prop=letter  hold=mug  walk=1  sling=1  look=away  env=dark  say=open:.6,wide:.4  set=blinkL:1,blinkR:1
 *
 * team=1f6f43:ffd24a:NORDWIND:44 dresses them for somebody else.
 * flat=1 is the light and the framing of the menus' portraits, on nothing (`flat.cjs`).
 * Without `t` it runs. With it, it stops there, and `view.to(seconds)` goes on.
 */
const q = new URLSearchParams(location.search), num = (k: string, d: number): number => q.has(k) ? Number(q.get(k)) : d;
const flat = q.has('flat'), r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: flat });
r.setPixelRatio(q.has('t') ? 1 : Math.min(2, devicePixelRatio)); r.setSize(innerWidth, innerHeight); r.toneMapping = THREE.AgXToneMapping; r.toneMappingExposure = num('exposure', 1.15); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
document.body.append(r.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x32373f); scene.fog = new THREE.Fog(0x32373f, 6, 16);
scene.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = q.get('env') === 'flat' ? 0.42 : q.get('env') === 'dark' ? 0.12 : 0.22;
const key = new THREE.DirectionalLight(0xffd3a4, 3.1); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -1.8, right: 1.8, top: 1.6, bottom: -1.6, near: 0.5, far: 8 }); key.shadow.bias = -0.0003; key.shadow.normalBias = 0.006; key.shadow.radius = 4;
key.target.position.set(0, 1, 0); scene.add(key, key.target);
const rim = new THREE.DirectionalLight(0x8fbcff, 3.4); rim.position.set(1.9, 2.3, -1.9); scene.add(rim);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshStandardMaterial({ color: 0x4a4e55, roughness: 0.9 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const lines = new THREE.GridHelper(30, 60, 0x5d626a, 0x555a62); lines.position.y = 0.001; scene.add(lines); if (new URLSearchParams(location.search).has('plain')) { floor.visible = lines.visible = false; }
if (flat) {
  scene.background = scene.fog = null; r.setPixelRatio(2); r.toneMapping = THREE.LinearToneMapping; r.toneMappingExposure = num('exposure', 1.4); scene.environmentIntensity = 0.16; key.color.set(0xffeedd); key.intensity = 2.4; key.shadow.camera.left = key.shadow.camera.bottom = -1; key.shadow.camera.right = key.shadow.camera.top = 1; rim.color.set(0xe6f0ff); rim.intensity = 2.0;
  const fill = new THREE.DirectionalLight(0xdcecff, 0.42), back = new THREE.DirectionalLight(0xfff4e8, 0.55); fill.position.set(1.5, 1.6, 1.0); back.position.set(-1.2, 1.9, -1.0); scene.add(fill, back);
}

const cam = new THREE.PerspectiveCamera(num('fov', 26), innerWidth / innerHeight, 0.05, 40), at = new THREE.Vector3(), eye = new THREE.Vector3();
const who = (q.get('who') ?? 'owen').split(',') as CastId[], people: Actor[] = [];
let time = 0, walkStart = 0;
const pairs = (k: string): [string, number][] => (q.get(k) ?? '').split(',').filter(Boolean).map((x) => { const [n, v] = x.split(':'); return [n, Number(v)]; });

function frame(): void {
  const p = people[Math.min(people.length - 1, num('at', 0))], yaw = num('yaw', 18) * Math.PI / 180, shot = q.get('shot') ?? 'close';
  const [far, up, drop] = { close: [0.98, 0.0, 0.035], tight: [0.6, 0, 0.02], medium: [2.1, 0.02, 0.24], wide: [4.6, 0.1, 0.72], full: [4.2, 0, 0.75] }[shot] ?? [1, 0, 0];
  if (!q.has('fixed') || time < 0.02) { p.eyes(eye); at.copy(eye); if (shot !== 'close' && shot !== 'tight') at.y = 1.62; at.y -= num('drop', drop); if (q.has('walk') && !q.has('follow')) at.set(0, 0.9, 0); }
  const d = num('d', far); cam.position.set(at.x + Math.sin(yaw) * d, at.y + num('up', up), at.z + Math.cos(yaw) * d); cam.lookAt(at);
  key.target.position.set(at.x, 1, at.z); key.position.set(at.x - 2.3, 2.75, at.z + 2.1);
  if (flat) { p.eyes(eye); cam.fov = 14.03; cam.position.set(eye.x * 0.5, eye.y - 0.12, eye.z + 2.6); cam.lookAt(eye.x * 0.5, eye.y - 0.15, eye.z); cam.updateProjectionMatrix(); key.target.position.set(eye.x, eye.y - 0.12, eye.z); key.position.set(eye.x - 2.1, eye.y + 1.5, eye.z + 2.7); rim.position.set(eye.x + 1.0, eye.y + 0.75, eye.z - 1.15); }
  r.render(scene, cam);
}
function step(dt: number): void {
  time += dt;
  if (q.has('walk') && time > 0.4 && walkStart === 0) walkStart = time + people[0].walkTo(new THREE.Vector3(num('wx', 1.6), 0, num('wz', 0)), num('face', 0));
  for (const p of people) { if (q.has('say')) p.mouth(Object.fromEntries(pairs('say'))); p.update(dt); }
  const other = q.get('look');
  people.forEach((p, i) => { const next = people[(i + 1) % people.length]; if (other === 'none') p.look(null); else if (other === 'front') p.look(eye.set(p.object.position.x, 1.62, 4)); else if (other === 'away') p.look(eye.set(3, 1.4, 1)); else if (people.length > 1 && q.has('each')) p.look(next.eyes(eye)); else p.look(eye.copy(cam.position)); });
}
(async () => {
  for (const [i, id] of who.entries()) {
    const p = await loadActor(id, { ...(q.has('team') ? { team: { colour: parseInt(q.get('team')!.split(':')[0], 16), accent: parseInt(q.get('team')!.split(':')[1], 16), name: q.get('team')!.split(':')[2], number: q.get('team')!.split(':')[3] } } : {}), sling: q.has('sling'), ...(q.has('f') ? { face: { id: q.get('f')!, hair: q.get('hair') ?? 'crop', hairColour: q.get('dye') ?? 'darkbrown' } } : {}), seat: num('seat', 0.46) }); people.push(p); scene.add(p.object);
    if (who.length > 1) p.object.position.x = (i - (who.length - 1) / 2) * num('gap', 0.75); if (q.has('walk')) p.object.position.set(num('sx', -1.6), 0, num('sz', 0));
    if (q.has('turned')) p.object.rotation.y = num('turned', 0) * Math.PI / 180;
    if (q.has('mood')) p.feel(q.get('mood') as Mood); if (q.has('set')) { const f = (p as Person).face, was = f.update.bind(f); f.update = (dt, on, down) => { was(dt, on, down); for (const [n, v] of pairs('set')) f.now[n as Shape] = v; }; } if (q.has('hold')) p.hold(q.get('hold') as Prop); p.update(0);
  }
  if (q.has('extras')) scene.add((await import('../../src/story/people/extras')).loadExtras([{ at: [-1.1, -1.6], turn: 0.7, does: 'wait' }, { at: [-0.2, -2.2], turn: -0.6 }, { at: [1.1, -1.4], turn: -0.25, does: 'camera' }]).object), await new Promise((done) => setTimeout(done, 4000));
  frame(); for (let i = 0; i < 90; i++) step(1 / 60); time = 0;
  if (q.has('talk')) for (const p of people.slice(0, num('talk', 1))) p.talking(true);
  if (q.has('stand')) Object.assign(people[0], { stand: q.get('stand'), standAt: 99 });
  if (q.has('act')) people[0].act(q.get('act') as Act['act'], (q.get('prop') ?? undefined) as Prop | undefined);
  (window as unknown as { view: unknown }).view = { to(t: number) { while (time < t - 1e-6) step(1 / 60); frame(); return r.info.render.calls; }, people,
    /** Another angle or shape, at the same moment. */
    put(o: Record<string, string>) { for (const [k, v] of Object.entries(o)) q.set(k, v); for (const p of people) p.update(0); frame(); } };
  if (q.has('t')) { while (time < num('t', 0) - 1e-6) step(1 / 60); frame(); document.title = 'ready'; return; }
  document.title = 'ready'; let last = performance.now(); r.setAnimationLoop((now) => { step(Math.min(0.05, (now - last) / 1000)); last = now; frame(); });
})();
