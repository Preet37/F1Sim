import * as THREE from 'three';
import type { Actor } from '../contracts';
import type { CastId } from '../types';
import { Body } from './body';
import { Clothes } from './clothes';
import { assembled, dyeOf, settled, type DriverFace } from './driver';
import { lidMaterial, PLAIN_LID } from './lid';
import { loadFigure, loadPicture, type Figure } from './figure';
import { jointed } from './fingers';
import { handsOf } from './grasp';
import { fitted } from './helmet';
import { SHAPES, type Shape } from './moods';
import { fitFrames, nell, NELL_BASE, NIGHT_SHIFT, PHOTO_GRIP } from './nell';
import { Person, type PersonOptions, type Skin } from './person';
import { fitVenn } from './venn';
import { makeProp } from './props';
import { ALBION, KESTREL, teamCloth, type TeamLook } from './team';
import { eyeMaterial, furMaterial, hairMaterial, mouthMaterial, personMaterial } from './skin';

export type { PersonOptions } from './person';
export type { TeamLook } from './team';
export { DRIVER_FACES, DRIVER_HAIR, DRIVER_LOOKS, facePicture, HAIR_COLOURS, type DriverFace } from './driver';
export { Person } from './person';
export { releasePictures } from './figure';

/** Everybody who has been built, by the name of their files. A conversation with anybody else is a page. */
export const BUILT: ReadonlySet<string> = new Set(['you', 'owen', 'ruth', 'ivan', 'hanne', 'rory', 'dominic', 'walt', 'mechanic', 'engineer', 'standin', 'mclaren', 'backer', 'ferrari', 'williams', 'haas', 'designer', 'audi', 'aston-martin', 'alpine', 'cadillac', 'mercedes', 'red-bull', 'racing-bulls', 'producer', 'tabloid', 'cub', 'simulator', 'clerk', 'nurse', 'chauffeur', 'fan', ...'abcdefghijkl'].map((x) => (x.length === 1 ? 'press-' + x : x)));

// Like the player, Mara is assembled from the driver kit, not a separate figure file.
const MARA: DriverFace = { id: 'd', hair: 'curls', hairColour: 'brown' };
const VENN: TeamLook = { colour: 0x1545aa, accent: 0x6cfff2, name: 'VENN' };
export const hasActor = (id: string): boolean => id === 'sparring' || BUILT.has(id);

const figures = new Map<string, Promise<Figure>>();
/** A figure, kept: the same person in the next scene costs nothing. */
export function figureOf(id: string): Promise<Figure> {
  let f = figures.get(id);
  if (!f) { f = id === 'simulator' ? nell() : loadFigure(id); f.catch(() => figures.delete(id)); figures.set(id, f); }
  return f;
}

/** Fetches somebody ahead of the scene they are in. */
export async function preloadActor(id: string, face?: DriverFace): Promise<void> { await dressed(id, face); }

/** Somebody whole, and their pictures. */
async function dressed(id: string, face?: DriverFace): Promise<{ figure: Figure; look: Record<string, THREE.Texture> }> {
  if (id !== 'sparring' && (id !== 'you' || !face)) {
    const figure = fitted(jointed(await figureOf(id))), base = id === 'simulator' ? NELL_BASE : id;
    return { figure, look: await pictures(base, base, figure, id === 'simulator') };
  }
  const f = settled(id === 'sparring' ? MARA : face!), [suit, own, hair] = await Promise.all([figureOf('you-open'), figureOf('you-' + f.id), figureOf('you-hair-' + f.hair)]), dye = dyeOf(f.hairColour, f.hair);
  const figure = jointed(assembled(suit, own, hair, id === 'sparring' ? { ...dye, tone: [0.064, 0.014, 0.012], light: [0.31, 0.064, 0.049] } : dye));
  return { figure, look: await pictures('you-' + f.id, 'you-open', figure) };
}

/** Every picture one of them needs. Somebody in a helmet has no face to fetch. */
async function pictures(id: string, clothes: string, figure: Figure, tintRoots = false): Promise<Record<string, THREE.Texture>> {
  const file = (name: string): [string, boolean, boolean] => [name + '.webp', !/-[nm]$|-tint$|^(pores|weave|fur|hair)$/.test(name), name === 'pores' || name === 'weave'];
  const wanted = { wear: clothes + '-wear', wearN: clothes + '-wear-n', weave: 'weave', ...(figure.header.team ? { wearM: clothes + '-wear-m' } : {}), ...(figure.header.driver || tintRoots ? { tint: 'you-tint' } : {}), ...(figure.parts.has('head') ? { head: id + '-head', headN: id + '-head-n', eye: id + '-eye', pores: 'pores', fur: 'fur', hair: 'hair' } : {}) };
  return Object.fromEntries(await Promise.all(Object.entries(wanted).map(async ([k, name]) => [k, await loadPicture(...file(name))] as const)));
}

/** How much their clothes fall in folds, below the belt and above it. Ruth's coat is cut to hang; Ivan's race suit is off his shoulders, and what he has under it is thin. */
const CLOTH: Record<string, [number, number]> = { ruth: [0.45, 0.35], ivan: [1, 1.25], rory: [1, 0.8], you: [1, 0.8], walt: [1, 0.6], dominic: [0.85, 0.45], hanne: [0.85, 0.45], owen: [1, 0.5] };

/** The cast of the story by their `CastId`, and the career's own people. */
export async function loadActor(id: string, options: PersonOptions = {}): Promise<Actor> {
  const { figure, look: { head, headN, eye, wear: plain, wearM, wearN, pores, weave, fur, hair, tint } } = await dressed(id, options.face), own = figure.header.driver, look = id === 'simulator' ? NIGHT_SHIFT : id === 'sparring' ? VENN : options.team ?? (id === 'rory' ? ALBION : KESTREL);
  const wear = figure.header.team ? await teamCloth(own ? 'you-open' : id, plain, wearM, figure.header.team, look) : plain;
  const body = new Body(figure.header.bones), object = new THREE.Group(); object.name = id; object.add(body.bones[0]);
  body.clothes = Clothes.of(figure.parts.get('wear')!.geometry, figure.header.bones);
  const eyes = figure.header.eyes, balls = { value: ['eyeL', 'eyeR'].map((n) => { const p = body.standing(n); return new THREE.Vector4(p.x, p.y, p.z, eyes.r + 0.0003); }) };
  const gaze = [new THREE.Vector2(), new THREE.Vector2()], lidsAtRest = eyes.lids.map(([u, l]) => new THREE.Vector2(u, l)), lids = lidsAtRest.map((l) => l.clone()), shut = new THREE.Vector2();
  const dye = figure.header.hair ?? { tone: [0.03, 0.02, 0.02], light: [0.3, 0.3, 0.3], gloss: 1 };
  const make: Record<string, () => THREE.Material> = {
    head: () => { const m = personMaterial({ map: head, relief: headN, fine: pores }, { fineScale: 13, fineAmount: 0.26, skin: true, ...(tint ? { dye: { map: tint, tone: dye.tone, stubble: own?.stubble ?? 0 } } : {}) }); m.userData.uniforms = { eyeballs: balls, shut: { value: shut }, lips: { value: figure.lips } }; return m; },
    eyes: () => eyeMaterial(eye, { balls, gaze: { value: gaze }, lids: { value: lids } }), mouth: () => mouthMaterial(), fur: () => furMaterial(fur), edge: () => furMaterial(fur), hair: () => hairMaterial(hair, dye),
    lid: () => lidMaterial(options.helmet ?? PLAIN_LID, look.number),
    wear: () => personMaterial({ map: wear, relief: wearN, fine: weave }, { fineScale: 26, fineAmount: 0.10, skin: false, folds: { at: [body.hipHeight, body.standing('shinL').y, body.standing('foreL').y], by: CLOTH[id] ?? [1, 0.6] }, ...(own ? { tone: own.skin } : {}) }),
  };
  const morphs: Skin['morphs'] = [], lap: Skin['lap'] = [], materials: THREE.Material[] = [];
  for (const [name, part] of figure.parts) {
    const m = make[name](), s = new THREE.SkinnedMesh(part.geometry, m); materials.push(m); s.name = name;
    s.bind(body.skeleton, new THREE.Matrix4()); s.frustumCulled = false; s.castShadow = name === 'head' || name === 'hair' || name === 'wear' || name === 'lid'; s.receiveShadow = name !== 'fur' && name !== 'edge' && name !== 'mouth'; if (name === 'fur' || name === 'edge') s.renderOrder = 1;
    if (part.shapes.length > 0) { s.morphTargetInfluences = part.shapes.map(() => 0); if (part.shapes.includes('seat')) lap.push({ influences: s.morphTargetInfluences, at: part.shapes.indexOf('seat') }); else morphs.push({ influences: s.morphTargetInfluences, at: Object.fromEntries(part.shapes.flatMap((n, i) => (SHAPES as readonly string[]).includes(n) ? [[n as Shape, i]] : [])) }); }
    object.add(s);
    if (name === 'hair') { const over = new THREE.SkinnedMesh(part.geometry, hairMaterial(hair, dye, true)); materials.push(over.material); over.name = 'hair-ends'; over.bind(body.skeleton, new THREE.Matrix4()); over.frustumCulled = false; over.receiveShadow = true; over.renderOrder = 1; object.add(over); }
  }
  const removeKit = id === 'sparring' ? fitVenn(body, !!options.intercom) : undefined;
  const removeFrames = id === 'simulator' ? fitFrames(body) : undefined;
  return new Person(id as CastId, figure, {
    object, morphs, lap, gaze, lids, lidsAtRest, shut,
    props: (p) => {
      const prop = makeProp(p, { number: look.number, ...options.papers });
      if (id === 'simulator' && p === 'phone') prop.holds = [null, PHOTO_GRIP];
      // Her little finger reaches the edge of the screen. Fit all four fingers
      // to the back instead of leaving the last two in Owen's resting pose.
      if (id === 'sparring' && p === 'phone') delete prop.holds[1].idle;
      return prop;
    },
    hands: handsOf(figure.parts.get('wear')!.geometry, figure.header.bones),
    // The shapes are kept for the next scene, and what this scene's renderer made of them is not.
    dispose: () => { removeFrames?.(); removeKit?.(); body.skeleton.dispose(); for (const m of materials) m.dispose(); for (const p of figure.parts.values()) p.geometry.dispose(); },
  }, body, options);
}
