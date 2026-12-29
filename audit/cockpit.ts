import * as THREE from 'three';
import { buildCar, type CarVisual } from '../src/render/CarMesh';
import { DRIVER_EYE_PITCH, DRIVER_EYE_Y, DRIVER_EYE_Z, RACK_RATIO, WHEEL_TILT, WHEEL_Y, WHEEL_Z } from '../src/render/CockpitMesh';
import { EnvProbe, type Ambience } from '../src/render/EnvProbe';
import { newWheelData } from '../src/race/WheelData';

/**
 * The inside of the car, close to: the wheel, the hands and the arms, with no circuit to
 * load. `audit/car.ts` looks at the outside. Same light as that one.
 *
 *   window.__cockpit.build({ tier, ambience }); await window.__cockpit.shoot(view, { steer })
 */

const VIEWS: Record<string, { pos: [number, number, number]; at: [number, number, number]; fov: number }> = {
  // Square on to the wheel's face.
  wheel: { pos: [0, WHEEL_Y + Math.sin(WHEEL_TILT) * 0.62, WHEEL_Z - Math.cos(WHEEL_TILT) * 0.62], at: [0, WHEEL_Y, WHEEL_Z], fov: 21 },
  threeQuarter: { pos: [-0.27, WHEEL_Y + 0.26, WHEEL_Z - 0.42], at: [0, WHEEL_Y, WHEEL_Z], fov: 34 },
  behind: { pos: [0.22, WHEEL_Y + 0.30, WHEEL_Z + 0.40], at: [0, WHEEL_Y, WHEEL_Z], fov: 34 },
  left: { pos: [0.40, WHEEL_Y + 0.16, WHEEL_Z - 0.16], at: [0.10, WHEEL_Y - 0.01, WHEEL_Z - 0.03], fov: 34 },
  driver: { pos: [0, DRIVER_EYE_Y, DRIVER_EYE_Z], at: [0, DRIVER_EYE_Y - Math.tan(DRIVER_EYE_PITCH), DRIVER_EYE_Z + 1], fov: 66 },
  hands: { pos: [0, DRIVER_EYE_Y, DRIVER_EYE_Z], at: [0, WHEEL_Y - 0.03, WHEEL_Z], fov: 36 },
  above: { pos: [0, 1.36, -0.05], at: [0, 0.60, 0.60], fov: 40 },
  front: { pos: [0.55, 1.05, 1.9], at: [0, 0.68, 0.5], fov: 26 },
  side: { pos: [1.7, 0.95, 0.55], at: [0, 0.68, 0.45], fov: 24 },
  back: { pos: [0.7, 1.15, -0.9], at: [0, 0.75, 0.4], fov: 26 },
};

const canvas = document.getElementById('view') as HTMLCanvasElement;
const [W, H] = (new URLSearchParams(location.search).get('size') ?? '1600x900').split('x').map(Number);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, W / H, 0.05, 400);
const probe = new EnvProbe(renderer);
const hemi = new THREE.HemisphereLight(0xcfe0ff, 0x3a3a30, 0.75), sun = new THREE.DirectionalLight(0xfff4e2, 2.6);
const fill = new THREE.DirectionalLight(0xbcd2f2, 0.55);
scene.add(hemi, sun, fill);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.92 }));
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

let car: CarVisual | null = null;

function build(o: { tier?: 'low' | 'medium' | 'high'; ambience?: Ambience; colour?: number; accent?: number } = {}): { meshes: number; triangles: number } {
  if (car) { scene.remove(car.root); car.dispose(); }
  const night = o.ambience === 'night', tier = o.tier ?? 'high';
  hemi.intensity = night ? 1.85 : 0.75; hemi.color.setHex(night ? 0x6d7c96 : 0xcfe0ff);
  sun.intensity = night ? 0.75 : 2.6; sun.position.set(...(night ? [6, 30, 4] : [-11, 20, 9]) as [number, number, number]);
  fill.position.set(9, 7, -12);
  renderer.toneMappingExposure = night ? 1.7 : 1.35;
  probe.apply(scene, o.ambience ?? 'day', 0);
  car = buildCar(o.colour ?? 0x0a9b86, o.accent ?? 0xd8e23a, { quality: tier === 'low' ? 'low' : 'high', cockpitDetail: tier, number: 16, code: 'AUD', compound: 'soft', withCockpit: true });
  scene.add(car.root);
  car.setCockpitVisible(true);
  car.onboardHidden.visible = false;
  let meshes = 0, triangles = 0;
  car.cockpit!.root.traverse((m) => {
    const g = (m as THREE.Mesh).geometry;
    if (g) { meshes++; triangles += (g.index?.count ?? g.attributes.position.count) / 3; }
  });
  return { meshes, triangles };
}

const data = { ...newWheelData(), position: 4, lap: 12, totalLaps: 52, lapDeltaS: -0.214, tyreFrontC: 94, tyreRearC: 101, brakeBias: 0.56, fuelSpareLaps: 0.4, ersMode: 'push' as const };

async function shoot(view: string, o: { steer?: number; fov?: number; outside?: boolean; state?: Record<string, unknown>; settle?: number } = {}): Promise<string> {
  const v = VIEWS[view];
  car!.setCockpitVisible(!o.outside);
  car!.onboardHidden.visible = !!o.outside;
  car!.setSeenFromInside(!o.outside && (view === 'driver' || view === 'hands'));
  const road = (o.steer ?? 0) * Math.PI / 180 / RACK_RATIO;
  car!.frontLeftSteer.rotation.y = car!.frontRightSteer.rotation.y = -road;
  for (let i = 0; i < (o.settle ?? 1); i++) car!.cockpit!.update({ steerRad: road, gearLabel: '7', speedKph: 287, rpmFraction: 0.86, drsOpen: false, ersPercent: 0.64, data, ...o.state });
  camera.position.set(...v.pos); camera.lookAt(...v.at);
  camera.fov = o.fov ?? v.fov; camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  return canvas.toDataURL('image/png');
}

(window as unknown as { __cockpit: unknown }).__cockpit = { build, shoot, views: Object.keys(VIEWS), scene, renderer, camera, car: () => car, THREE };
