import * as THREE from 'three';
import { PitStopStage } from '../../src/render/PitStopStage';

/**
 * One stop on its own, held at any moment and seen from anywhere, without
 * starting a race. `shoot.cjs` takes strips of it.
 */
const q = new URLSearchParams(location.search);
const stage = new PitStopStage({
  colour: Number(q.get('colour') ?? 0x009282), accent: Number(q.get('accent') ?? 0xcee03c), number: 11, crewTimeS: Number(q.get('crew') ?? 2.3),
  teamId: 'meridian', quality: q.get('quality') === 'low' ? 'low' : 'high',
});
stage.pause();
stage.mount(document.getElementById('host')!);
const inner = stage as unknown as { camera: THREE.PerspectiveCamera; scene: THREE.Scene; renderer: THREE.WebGLRenderer; pose(): void; t: number; result: { stationaryS: number }; raf: number };
cancelAnimationFrame(inner.raf);
Object.assign(window, {
  stage,
  /** Seconds since the car stopped; past the end of the stop, since it left. */
  shot(t: number, eye: number[], at: number[], fov = 38): number {
    cancelAnimationFrame(inner.raf);
    inner.t = t + 1.6;
    inner.camera.position.fromArray(eye); inner.camera.fov = fov; inner.camera.near = 0.05;
    inner.camera.lookAt(new THREE.Vector3().fromArray(at)); inner.camera.updateProjectionMatrix();
    inner.pose();
    inner.renderer.render(inner.scene, inner.camera);
    return inner.result.stationaryS;
  },
});
