import * as THREE from 'three';
import type { GhostPose } from '../race/GhostLap';
import type { TrackSpline } from '../track/TrackSpline';
import { Vec2 } from '../core/MathUtils';
import { newSurfacePose } from './CarAttitude';
import { carSilhouette } from './CarMesh';
import { bankedCarGroundY, roadPoseUnderCar } from './TrackMesh';

/**
 * Your best lap, driving along with you: glass, brightest round the edges, and
 * gone when you are inside it. Drawn twice, once for its depth alone, so that
 * only the outside of it is seen and not everything there is in a car.
 */
export class GhostCar {
  readonly root = new THREE.Group();
  private readonly geometry: THREE.BufferGeometry;
  private readonly glass: THREE.ShaderMaterial;
  private readonly solid = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, side: THREE.DoubleSide });
  private readonly pose = newSurfacePose();
  private readonly at = new Vec2();
  private shown = 0;

  constructor(low: boolean, bright: number) {
    this.geometry = carSilhouette(low ? 'l2' : 'l1');
    this.geometry.computeVertexNormals();
    this.glass = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uShown: { value: 0 }, uBright: { value: bright } },
      vertexShader: 'varying vec3 vN; varying vec3 vE; void main() { vec4 m = modelViewMatrix * vec4( position, 1.0 ); vN = normalMatrix * normal; vE = -m.xyz; gl_Position = projectionMatrix * m; }',
      fragmentShader: `varying vec3 vN; varying vec3 vE; uniform float uShown, uBright;
        void main() {
          float edge = pow( 1.0 - abs( dot( normalize( vN ), normalize( vE ) ) ), 2.2 );
          gl_FragColor = vec4( mix( vec3( 0.16, 0.52, 0.95 ), vec3( 0.75, 0.94, 1.0 ), edge ) * uBright, ( 0.20 + 0.62 * edge ) * uShown );
        }`,
    });
    const deep = new THREE.Mesh(this.geometry, this.solid), skin = new THREE.Mesh(this.geometry, this.glass);
    deep.renderOrder = 6; skin.renderOrder = 7;
    this.root.add(deep, skin);
    this.root.visible = false;
    this.root.name = 'ghost';
  }

  /** `near` is how far it is from the car the camera is with. */
  update(track: TrackSpline, p: GhostPose | null, near: { x: number; z: number }, dt: number): void {
    if (!p) { this.shown = 0; this.root.visible = false; return; }
    const s = ((p.s % track.length) + track.length) % track.length, o = this.root, heading = track.headingAt(s) + p.slip;
    track.toWorld(s, p.lateral, this.at);
    const surf = roadPoseUnderCar(track, s, p.lateral, heading, this.pose);
    o.position.set(this.at.x, bankedCarGroundY(track, s, p.lateral) + surf.lift, this.at.y);
    o.rotation.set(surf.pitch, heading, surf.roll, 'YXZ');
    const far = Math.hypot(near.x - o.position.x, near.z - o.position.z), want = Math.min(1, Math.max(0, (far - 3.2) / 7));
    this.shown += (want - this.shown) * Math.min(1, dt * 6);
    (this.glass.uniforms.uShown as { value: number }).value = this.shown;
    o.visible = this.shown > 0.02;
  }

  dispose(): void { this.root.removeFromParent(); this.geometry.dispose(); this.glass.dispose(); this.solid.dispose(); }
}
