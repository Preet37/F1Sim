import * as THREE from 'three';
import { rolled } from './collar';
import type { Figure } from './figure';
import type { HairLook } from './skin';

/**
 * The player's driver without a helmet. A face, a head of hair and the suit
 * are files of their own and fit each other whichever are picked; the colour
 * of the hair is in none of them. Built by `tools/people/driver.py`.
 */

/** Which of the faces, which hair, and what colour it is. */
export interface DriverFace { id: string; hair: string; hairColour: string }

/** Eight people who do not exist. Four women, then four men. */
export const DRIVER_FACES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
export const DRIVER_HAIR = ['crop', 'messy', 'tied', 'curls'] as const;

/** From the dark of a colour to the light of it. `brow` is how much darker the eyebrows are. */
interface Dye extends HairLook { brow: number }
const DYES: Record<string, Dye> = {
  black: { tone: [0.013, 0.011, 0.011], light: [0.060, 0.054, 0.054], gloss: 1.4, brow: 1 },
  darkbrown: { tone: [0.027, 0.018, 0.013], light: [0.085, 0.055, 0.037], gloss: 1.4, brow: 0.9 },
  brown: { tone: [0.060, 0.036, 0.021], light: [0.180, 0.112, 0.066], gloss: 1.3, brow: 0.72 },
  copper: { tone: [0.170, 0.058, 0.022], light: [0.380, 0.165, 0.070], gloss: 1.3, brow: 0.55 },
  blond: { tone: [0.265, 0.180, 0.092], light: [0.560, 0.425, 0.250], gloss: 1.4, brow: 0.55 },
  grey: { tone: [0.270, 0.270, 0.285], light: [0.620, 0.625, 0.650], gloss: 1.6, brow: 0.28 },
};
export const HAIR_COLOURS: readonly string[] = Object.keys(DYES);
/** Curls turn away from the light again and again, so they have none of the long shine. */
export function dyeOf(colour: string, hair?: string): Dye { const d = DYES[colour] ?? DYES.darkbrown; return hair === 'curls' ? { ...d, gloss: d.gloss * 0.25 } : d; }

/** The hair each of them has in their picture: a good place to start. */
export const DRIVER_LOOKS: Record<string, Omit<DriverFace, 'id'>> = {
  a: { hair: 'messy', hairColour: 'copper' }, b: { hair: 'curls', hairColour: 'black' }, c: { hair: 'tied', hairColour: 'black' }, d: { hair: 'tied', hairColour: 'darkbrown' },
  e: { hair: 'messy', hairColour: 'brown' }, f: { hair: 'crop', hairColour: 'black' }, g: { hair: 'messy', hairColour: 'black' }, h: { hair: 'crop', hairColour: 'darkbrown' },
};

/** A small picture of a face, for choosing one, 256 by 256. */
export const facePicture = (id: string): string => `assets/story/people/you-${id}.webp`;

/** Whatever is asked for, something there is a file for. */
export function settled(f: DriverFace): DriverFace {
  const of = (all: readonly string[], x: string): string => all.includes(x) ? x : all[0];
  return { id: of(DRIVER_FACES, f.id), hair: of(DRIVER_HAIR, f.hair), hairColour: HAIR_COLOURS.includes(f.hairColour) ? f.hairColour : 'darkbrown' };
}

/** Fine hairs say which end of the colour they have, and how bright: they are marked by the blue no real hair has. */
function dyed(g: THREE.BufferGeometry, dye: Dye, brows: boolean): THREE.BufferGeometry {
  const was = g.getAttribute('extra'), out = new Uint8Array(was.count * 4), byte = (x: number): number => Math.round(Math.min(1, Math.max(0, x)) * 255);
  for (let i = 0; i < was.count; i++) {
    const k = was.getZ(i), rgb = [was.getX(i), was.getY(i), k];
    if (k > 0.3) { const share = rgb[0] / k, bright = rgb[1] * (brows && share < 0.02 ? dye.brow : 1); for (let c = 0; c < 3; c++) rgb[c] = (dye.tone[c] + (dye.light[c] - dye.tone[c]) * share) * bright; }
    out.set([byte(rgb[0]), byte(rgb[1]), byte(rgb[2]), byte(was.getW(i))], i * 4);
  }
  const own = g.clone(); own.setAttribute('extra', new THREE.BufferAttribute(out, 4, true)); return own;
}

/** One person out of three files. */
export function assembled(suit: Figure, face: Figure, hair: Figure, dye: Dye): Figure {
  const parts: Figure['parts'] = new Map(face.parts); const fur = face.parts.get('fur')!, edge = hair.parts.get('edge')!;
  parts.set('fur', { ...fur, geometry: dyed(fur.geometry, dye, true) }); parts.set('edge', { ...edge, geometry: dyed(edge.geometry, dye, false) });
  parts.set('hair', hair.parts.get('hair')!); { const wear = suit.parts.get('wear')!; parts.set('wear', { ...wear, geometry: rolled(wear.geometry, face.parts.get('head')!.geometry, face.header.bones.find((b) => b[0] === 'neck')![3]) }); }
  return { header: { ...face.header, team: suit.header.team, hair: dye }, parts, lips: face.lips, bytes: suit.bytes + face.bytes + hair.bytes };
}
