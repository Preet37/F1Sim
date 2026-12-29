import * as THREE from 'three';
import { loadActor, type DriverFace, type Person } from '../../src/story/people';
import type { Framing } from '../../src/story/scene/Shots';
import { Stage } from '../../src/story/scene/Stage';
import { loadPlace } from '../../src/story/sets';
import type { Light, Mood, SetId } from '../../src/story/types';

/**
 * Somebody as a scene draws them: the same room, lamps, lens and tier. Not part of the game.
 *
 *   ?set=paddock&light=day&low=1     `view.shoot({ who, shot, yaw, mood, sit })` puts one of them there and draws them
 *
 * Shots: chest, face, full, hair, cloth. `yaw` is how far round the camera stands, in degrees.
 * `view.time(n)` draws the picture n times and says how many milliseconds one takes.
 */
const q = new URLSearchParams(location.search), canvas = document.querySelector('canvas')!, low = q.has('low');
const stage = new Stage(canvas, low), set = (q.get('set') ?? 'paddock') as SetId;
interface Ask { who: string; shot?: string; yaw?: number; mood?: Mood; sit?: boolean; sling?: boolean; face?: DriverFace; at?: number; act?: string; look?: number }
const SHOTS: Record<string, [far: number, up: number, drop: number, fov: number, stop: number]> = { chest: [1.72, -0.02, 0.17, 23, 2.4], face: [1.12, 0.02, 0.03, 18.5, 2], hair: [0.95, 0.10, -0.03, 14, 4], full: [4.3, -0.35, 0.78, 25, 4], cloth: [1.15, -0.2, 0.36, 21, 4] };
let now: Person | null = null, key = '', time = 0;

async function shoot(a: Ask): Promise<void> {
  const place = await room, m = place.marks.a, k = JSON.stringify([a.who, a.face, a.sit, a.sling]);
  if (k !== key) {
    now?.dispose(); key = k; now = await loadActor(a.who, { sling: a.sling, face: a.face, seed: 'look' }) as Person; const p = now;
    p.object.position.set(m.x, 0, m.z); p.object.rotation.y = m.facing; stage.scene.add(p.object); stage.ground(p.object); if (a.sit) p.act('sit');
    for (let i = 0; i < 80; i++) p.update(0.05);
  }
  const p = now!, eye = p.eyes(new THREE.Vector3()), turn = m.facing + (a.yaw ?? 22) * Math.PI / 180, [far, up, drop, fov, stop] = SHOTS[a.shot ?? 'chest'], ahead = new THREE.Vector3(Math.sin(turn), 0, Math.cos(turn));
  const facing = m.facing + (a.look ?? 0) * Math.PI / 180, to = new THREE.Vector3(eye.x + Math.sin(facing) * 2, 1.6, eye.z + Math.cos(facing) * 2);
  p.feel(a.mood ?? 'plain'); p.look(to); for (let i = 0; i < 40; i++) p.update(0.05); p.eyes(eye);
  const f: Framing = { eye: eye.clone().addScaledVector(ahead, far).add(new THREE.Vector3(0, up, 0)), aim: eye.clone().add(new THREE.Vector3(0, -drop, 0)), fov, focus: eye.clone(), stop, creep: 0 };
  stage.resize(); stage.cut(f, null, to, a.shot === 'full'); await stage.warm(); stage.render(0.001);
}
const room = loadPlace(set, (q.get('light') ?? 'day') as Light, stage.renderer);
(async () => {
  const place = await room; stage.dress(place, (q.get('light') ?? 'day') as Light); stage.fade = 1;
  const gl = stage.renderer.getContext() as WebGL2RenderingContext, px = new Uint8Array(4), done = (): void => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  Object.assign(window, { view: { shoot, stage, samples: [...gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES) as Int32Array], get person() { return now; },
    time(n: number) { stage.render(0.001); done(); const t = performance.now(); for (let i = 0; i < n; i++) { time++; stage.render(0.0001); done(); } return (performance.now() - t) / n; } } });
  document.title = 'ready';
})();
