import * as THREE from 'three';
import type { Mark, Seat, StorySet } from '../contracts';
import { loadCompany, type Company, type Guest } from '../people/company';
import { isRoadside, roadside, type Roadside } from './roadside';
import type { Light, SetId } from '../types';
import { glowMaterial, flatMaterial, propMaterial, signMaterial, tileMaterial, type Lit } from './surfaces';

/**
 * The places of the story, as `tools/story/` writes them.
 *
 * The light in a room is worked out beforehand, bounces and all, and carried on
 * its surfaces: a picture for the floor and the walls, a colour on the vertex for
 * everything else. So a room costs a dozen draws and no lights. The people in it
 * are lit by the few lamps that reach them, and by the room seen from where they
 * stand.
 */

interface Group {
  kind: 'tile' | 'flat' | 'prop' | 'sign' | 'glow'; on: string; count: number;
  lo: number[]; span: number[]; u0: number[]; us: number[]; wide: boolean;
  position: Slice; normal: Slice; uv: Slice; index: Slice; look?: Slice; lm?: Slice;
  tile?: { tex: string; tint: number[]; rough: number; metal: number | null };
}
type Slice = [at: number, count: number];
/** A lamp or a sun, in the set's own units: x right, y away, z up; watts, or watts a square metre. */
export interface Lamp { at?: number[]; to?: number[]; sun?: number[]; power: number; c: number[]; size?: number }
/** `boards` are the places in the printed picture that carry the team's name. */
interface Head { boards?: number[][]; groups: Group[]; marks: Record<string, number[]>; lights: Partial<Record<Light, Lamp[]>>; dims?: Partial<Record<Light, number[]>> }

/** Where a camera can see the whole room from: eye, aim, lens in millimetres. */
export interface View { at: THREE.Vector3; to: THREE.Vector3; lens: number }

/** Whose room it is. Built as Kestrel's. */
export interface TeamLook { colour: number; accent: number; name: string; /** What is on the card in front of them. */ driver?: string }

export interface Place extends StorySet {
  /** The room as the paint and the skin see it, filtered. For `scene.environment`. */
  readonly around: THREE.Texture | null;
  readonly sky: THREE.Texture | null;
  readonly lamps: readonly Lamp[];
  /** Everything a camera or a sunbeam can run into. */
  readonly solid: readonly THREE.Mesh[];
  readonly third: Mark;
  /** Everybody else who is there, who have to be fetched, and who hear what is said. */
  company?: Company[];
  /** Where the whole of it is seen from, when something was added to it. As in `Shots`. */
  wide?: [eye: number[], aim: number[], lens: number];
  /** Somebody who stands here is going to sit down: brings what there is to sit on. Null when there is nothing. */
  chair(behind: Mark): Seat | null;
}

const RANGE = 8;
const base = (): string => ((import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/') + 'assets/story/sets/';

async function bytes(url: string): Promise<ArrayBuffer> {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`${url}: ${res.status}`);
      const raw = await res.arrayBuffer();
      const b = new Uint8Array(raw, 0, 2);
      // Some servers unpack a gzipped file on the way; most hand it over as it is.
      return b[0] === 0x1f && b[1] === 0x8b
        ? await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : raw;
    } catch (err) {
      if (attempt === 2) throw err;
      await new Promise((r) => setTimeout(r, 400 * 2 ** attempt));
    }
  }
}

async function picture(name: string, colour: boolean, repeat = false): Promise<THREE.Texture> {
  const t = await new THREE.TextureLoader().loadAsync(base() + name);
  t.flipY = false;
  t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** A panorama whose numbers are the fourth root of the light over 64, as light. `shift` is a share of a turn. */
async function panorama(name: string, shift: number): Promise<THREE.DataTexture> {
  const res = await fetch(base() + name);
  if (!res.ok) throw new Error(`${name}: ${res.status}`);
  const image = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none' });
  const { width: w, height: h } = image;
  const c = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true })!;
  c.drawImage(image, 0, 0);
  const px = c.getImageData(0, 0, w, h).data, out = new Uint16Array(w * h * 4), table = new Uint16Array(256);
  for (let i = 0; i < 256; i++) table[i] = THREE.DataUtils.toHalfFloat((i / 255) ** 4 * 64);
  const by = Math.round(shift * w);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // The first row of a data texture is the bottom one.
      const from = (y * w + ((x + by) % w)) * 4, to = ((h - 1 - y) * w + x) * 4;
      out[to] = table[px[from]]; out[to + 1] = table[px[from + 1]]; out[to + 2] = table[px[from + 2]]; out[to + 3] = 15360;
    }
  }
  const t = new THREE.DataTexture(out, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

/** The team's name, over Kestrel's. */
async function repaint(sheet: THREE.Texture, boards: readonly number[][], team: TeamLook): Promise<THREE.Texture> {
  const im = sheet.image as HTMLImageElement, c = document.createElement('canvas');
  c.width = im.width; c.height = im.height;
  await document.fonts.load("700 80px 'Titillium Web'").catch(() => {});
  const g = c.getContext('2d')!;
  g.drawImage(im, 0, 0);
  const css = (n: number): string => '#' + n.toString(16).padStart(6, '0');
  for (const [x, y, w, h] of boards) {
    const px = x * c.width, py = y * c.height, wide = w * c.width, high = h * c.height;
    g.fillStyle = css(team.colour);
    g.fillRect(px - 2, py - 2, wide + 4, high + 4);
    g.fillStyle = readable(team.colour, team.accent) ? css(team.accent) : '#ffffff';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    let size = high * 0.62;
    do g.font = `700 ${size}px 'Titillium Web', sans-serif`; while (g.measureText(team.name.toUpperCase()).width > wide * 0.9 && (size *= 0.94) > 8);
    g.fillText(team.name.toUpperCase(), px + wide / 2, py + high * 0.53);
  }
  const t = new THREE.CanvasTexture(c);
  t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  sheet.dispose();
  return t;
}
const lightOf = (n: number): number => { const c = new THREE.Color(n); return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; };
const readable = (a: number, b: number): boolean => { const x = lightOf(a) + 0.05, y = lightOf(b) + 0.05; return Math.max(x, y) / Math.min(x, y) > 3; };

/** The steps they stand on: the winner's, the second one's and the third one's. */
const STEPS = (x: number): number => Math.abs(x) < 0.8 ? 0.765 : x < 0 ? 0.545 : 0.385;
const markOf = (m: number[], sit?: Seat): Mark => ({ x: m[0], z: -m[1], facing: Math.PI - (m[2] * Math.PI) / 180, ...(sit && { sit }) });

/** What there is to sit on where somebody sits: in the office a dining chair and a deep armchair, in the medical centre the bed. */
const SEATS: Partial<Record<SetId, Partial<Record<'driver' | 'a', Seat>>>> = {
  office: { driver: { high: 0.46, back: 0.30 }, a: { high: 0.45, back: 0.42 } },
  medical: { a: { high: 0.69, back: 0.50, feet: { ahead: 0.45, up: 0.24 } } },
};
/** Marks that turned out to be in the desk, in the bed or with their back to the driver. `tools/story/sets.py` says the same. */
const MARKS: Partial<Record<SetId, Record<string, number[]>>> = {
  office: { a: [0, 1.83, 180], b: [1.35, 0.15, 231] },
  medical: { a: [-1.75, 0.80, 175], b: [-0.15, 0.55, 230] },
};

/** Things that are not where the file has them: from this corner to that one, how far they go, and how much lower they are. */
interface Loose { lo: [x: number, y: number, z: number]; hi: [x: number, y: number, z: number]; by: [x: number, z: number]; low?: number }
/** Pushed back from the desk, so that somebody can sit down in it and get up again, and as low as their knees. */
const ARMCHAIR: Loose = { lo: [-0.42, -0.01, -2.2], hi: [0.42, 1.0, -1.18], by: [0, -0.33], low: 0.853 };
const STOOL = { x: -3.1, z: -1.2, r: 0.2, top: 0.90, bar: 0.27 };

function shift(meshes: readonly { mesh: THREE.Mesh; group: Group }[], { lo, hi, by, low = 1 }: Loose): void {
  for (const { mesh, group } of meshes) {
    if (group.kind !== 'prop') continue;
    const at = mesh.geometry.getAttribute('position'), p = at.array as Float32Array;
    for (let i = 0; i < p.length; i += 3) if (p[i] > lo[0] && p[i] < hi[0] && p[i + 1] > lo[1] && p[i + 1] < hi[1] && p[i + 2] > lo[2] && p[i + 2] < hi[2]) { p[i] += by[0]; p[i + 1] *= low; p[i + 2] += by[1]; }
    at.needsUpdate = true;
  }
}

/** The people the file of the paddock has in it: seven of them in one row down the middle, arms down, and one with their back to whoever talks. They are taken out, and others with something to do come in. */
const ROW: readonly (readonly [x: number, z: number])[] = [[-0.69, -15.0], [-0.75, -17.1], [-0.69, -19.2], [-0.27, -21.3], [0.24, -23.4], [0.80, -25.5], [0.76, -27.6], [3.40, -10.0], [-3.40, -12.2], [3.40, -14.4]];
function without(meshes: readonly { mesh: THREE.Mesh; group: Group }[], them: typeof ROW): void {
  for (const { mesh, group } of meshes) {
    if (group.kind !== 'flat' || group.lm) continue;
    const p = mesh.geometry.getAttribute('position').array, index = mesh.geometry.index!, i = index.array as Uint16Array | Uint32Array, far = new Uint8Array(p.length / 3).fill(255);
    for (let v = 0; v < far.length; v++) { const n = them.findIndex(([x, z]) => Math.abs(p[v * 3] - x) < 0.33 && Math.abs(p[v * 3 + 2] - z) < 0.31 && p[v * 3 + 1] < 1.80); if (n >= 0) far[v] = n; }
    const left = i.slice(); let to = 0; for (let t = 0; t < i.length; t += 3) { const a = far[i[t]]; if (a !== 255 && a === far[i[t + 1]] && a === far[i[t + 2]]) continue; left[to] = i[t]; left[to + 1] = i[t + 1]; left[to + 2] = i[t + 2]; to += 3; }
    mesh.geometry.setIndex(new THREE.BufferAttribute(left.slice(0, to), 1));
  }
}

/** Who else is about in the paddock. Nobody stands where the cast comes in, and those who cross go from behind one motorhome to behind another. */
const ABOUT: readonly Guest[] = [
  { at: [2.60, -9.05], turn: -Math.PI / 2 + 0.25, does: 'cup' }, { at: [1.60, -9.30], turn: Math.PI / 2 - 0.10, does: 'talk' },
  { at: [-2.55, -12.3], turn: 2.25, does: 'talk' }, { at: [-1.75, -13.0], turn: -0.85, does: 'talk' }, { at: [-4.20, -11.3], turn: Math.PI / 2 + 0.2, does: 'phone' },
  { at: [-8.5, -16.4], to: [8.5, -16.5], turn: 0, does: 'walk' }, { at: [8.5, -22.6], to: [-8.5, -22.4], turn: 0, does: 'walk' },
];
/** At one in the morning most of them have gone home. */
const LATE = [4, 5];

/** Somebody else who has to fit in, for the one scene with three people in it. */
const THIRD: Record<SetId, number[]> = {
  garage: [-2.85, 0.15, 150], office: [-1.4, 0.3, 131], paddock: [-1.25, 0.5, 150], medical: [0.35, 0.3, 235], shed: [-2.0, 0.0, 135], podium: [1.62, 0.45, 180], conference: [0, 0, 0], van: [-0.36, 1.32, 180], stop: [1.5, 0.6, 270], carpark: [1.2, -0.2, 270],
};

function build(head: Head, blob: ArrayBuffer): { meshes: { mesh: THREE.Mesh; group: Group }[] } {
  const start = 4 + new DataView(blob).getUint32(0, true);
  const meshes = head.groups.map((group) => {
    const geo = new THREE.BufferGeometry();
    const n = group.position[1] / 4;
    const p = new Uint16Array(blob, start + group.position[0], n * 4), position = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) position[i * 3 + k] = group.lo[k] + (p[i * 4 + k] / 65535) * group.span[k];
    const u = new Uint16Array(blob, start + group.uv[0], n * 2), uv = new Float32Array(n * 2);
    for (let i = 0; i < n * 2; i++) uv[i] = group.u0[i % 2] + (u[i] / 65535) * group.us[i % 2];
    geo.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(blob, start + group.normal[0], n * 4), 4, true));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(new THREE.BufferAttribute(group.wide
      ? new Uint32Array(blob, start + group.index[0], group.index[1]) : new Uint16Array(blob, start + group.index[0], group.index[1]), 1));
    if (group.look) geo.setAttribute('look', new THREE.BufferAttribute(new Uint8Array(blob, start + group.look[0], n * 4), 4, true));
    if (group.lm) geo.setAttribute('lm', new THREE.BufferAttribute(new Uint16Array(blob, start + group.lm[0], n * 2), 2, true));
    const mesh = new THREE.Mesh(geo);
    mesh.name = `${group.on}-${group.kind}`;
    mesh.matrixAutoUpdate = false;
    return { mesh, group };
  });
  return { meshes };
}

/** A place's own file, opened: its shape, and where people stand in it. All that a check needs, and it needs no screen. */
export function openPlace(id: SetId, raw: ArrayBuffer): Pick<Place, 'solid' | 'marks' | 'third' | 'chair'> & { head: Head; meshes: ReturnType<typeof build>['meshes'] } {
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, new DataView(raw).getUint32(0, true)))) as Head;
  const { meshes } = build(head, raw), m = { ...head.marks, ...MARKS[id] }, seat = SEATS[id];
  if (id === 'office') shift(meshes, ARMCHAIR);
  if (id === 'paddock') without(meshes, ROW);
  const on = (mark: Mark): Mark => id === 'podium' ? { ...mark, up: STEPS(mark.x) } : mark;
  return {
    head, meshes,
    solid: meshes.filter((q) => q.group.kind !== 'glow').map((q) => q.mesh),
    marks: { driver: on(markOf(m.driver, seat?.driver)), a: on(markOf(m.a, seat?.a)), b: on(markOf(m.b)), door: markOf(m.door) },
    third: on(markOf(THIRD[id])),
    chair: ({ x, z, facing }) => {
      if (id !== 'garage') return null;
      const { r, top, bar } = STOOL, back = 0.32;
      shift(meshes, { lo: [STOOL.x - r, -0.01, STOOL.z - r], hi: [STOOL.x + r, 1, STOOL.z + r], by: [x - Math.sin(facing) * back - STOOL.x, z - Math.cos(facing) * back - STOOL.z] });
      return { high: top, back, feet: { ahead: 0.20, up: bar } };
    },
  };
}

/** The van's sky is the one over the old kart track: a road between two fields. */
const VAN_SKY: Partial<Record<Light, string>> = { day: 'shed-day-sky', grey: 'podium-grey-sky', dusk: 'shed-dusk-sky' };
async function byTheRoad(id: 'van' | Roadside, light: Light, renderer: THREE.WebGLRenderer): Promise<Place> {
  const [{ vanPlace }, sky, sheets] = await Promise.all([import('./van'), panorama((VAN_SKY[light] ?? 'shed-day-sky') + '.webp', 0), import('./countryside').then((m) => m.countrySheets(renderer.capabilities.getMaxAnisotropy()))]);
  const pmrem = new THREE.PMREMGenerator(renderer), around = pmrem.fromEquirectangular(sky); pmrem.dispose();
  const done = (): void => { around.dispose(); sky.dispose(); };
  return id === 'van' ? vanPlace(light, around.texture, sky, sheets, done) : roadside(id, light, around.texture, sky, sheets, done);
}

/** Fetches a place and one of its lights. The other lights are fetched when they are asked for. */
export async function loadPlace(id: SetId, light: Light, renderer: THREE.WebGLRenderer, team?: TeamLook): Promise<Place> {
  if (id === 'conference') { await document.fonts.load("700 80px 'Titillium Web'").catch(() => {}); return (await import('./conference')).loadConference(renderer, team); }
  if (id === 'van' || isRoadside(id)) return byTheRoad(id, light, renderer);
  const raw = await bytes(`${base()}${id}.bin`);
  const { head, meshes, solid, marks, third, chair } = openPlace(id, raw);
  const lamps = head.lights[light];
  if (!lamps) throw new Error(`${id} has no ${light}`);
  const has = (k: Group['kind']): boolean => meshes.some((m) => m.group.kind === k);
  const tiles = [...new Set(meshes.flatMap((m) => (m.group.tile ? [m.group.tile.tex] : [])))];
  const outside = id === 'garage' || id === 'paddock' || id === 'shed' || id === 'office' || id === 'podium';

  const [lm, small, aroundRaw, sky, propD, propN, propA, printed, ...tileMaps] = await Promise.all([
    picture(`${id}-${light}.webp`, false), bytes(`${base()}${id}-${light}.bin`), panorama(`${id}-${light}-around.webp`, 0.25),
    // There is no picture of a night sky. It is black.
    outside && light !== 'night' ? panorama(`${id}-${light}-sky.webp`, 0).catch(() => null) : null,
    has('prop') ? picture(`${id}-prop-d.webp`, true) : null, has('prop') ? picture(`${id}-prop-n.webp`, false) : null, has('prop') ? picture(`${id}-prop-a.webp`, false) : null,
    has('sign') ? picture(`${id}-sign.webp`, true) : null,
    ...tiles.flatMap((t) => [picture(`tile-${t}-d.webp`, true, true), picture(`tile-${t}-n.webp`, false, true)]),
  ]);
  const sign = printed && team && head.boards?.length ? await repaint(printed, head.boards, team) : printed;
  lm.generateMipmaps = false; lm.minFilter = THREE.LinearFilter;

  const pmrem = new THREE.PMREMGenerator(renderer);
  const around = pmrem.fromEquirectangular(aroundRaw);
  pmrem.dispose(); aroundRaw.dispose();

  const lit: Lit = { range: RANGE, lightMap: lm, around: around.texture, team: new THREE.Color(team?.colour ?? 0), accent: new THREE.Color(team?.accent ?? 0), repaint: !!team, dim: head.dims?.[light] };
  const root = new THREE.Group();
  root.name = id;
  const lights = new Uint8Array(small);
  let at = 0;
  const materials: THREE.Material[] = [];
  for (const { mesh, group } of meshes) {
    if (!group.lm && group.kind !== 'glow') {
      mesh.geometry.setAttribute('lit', new THREE.BufferAttribute(lights.subarray(at, at + group.count * 3), 3, true));
      at += group.count * 3;
    }
    const t = group.tile;
    const i = t ? tiles.indexOf(t.tex) * 2 : 0;
    const m = group.kind === 'tile' ? tileMaterial(lit, tileMaps[i]!, tileMaps[i + 1]!, t!)
      : group.kind === 'prop' ? propMaterial(lit, propD!, propN!, propA!)
        : group.kind === 'sign' ? signMaterial(lit, sign!)
          : group.kind === 'glow' ? glowMaterial(lit) : flatMaterial(lit, !!group.lm);
    mesh.material = m;
    materials.push(m);
    root.add(mesh);
  }
  if (at !== lights.length) console.warn(`${id}: ${lights.length} bytes of light for ${at}`);

  const about = id === 'paddock' ? loadCompany(light === 'night' ? LATE.map((n) => ABOUT[n]) : ABOUT) : null; if (about) root.add(about.object);
  const textures = [lm, sky, propD, propN, propA, sign, ...tileMaps];
  return {
    id, object: root, sky, lamps, around: around.texture, solid, marks, third, chair, company: about ? [about] : [],
    light: () => {}, update: (dt) => about?.update(dt),
    dispose: () => {
      about?.dispose();
      for (const q of meshes) q.mesh.geometry.dispose();
      for (const q of materials) q.dispose();
      for (const t of textures) t?.dispose();
      around.dispose();
    },
  };
}
