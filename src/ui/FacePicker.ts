import type { HelmetDesign } from '../career/Identity';
import { DRIVER_FACES, DRIVER_HAIR, DRIVER_LOOKS, facePicture, HAIR_COLOURS, type DriverFace } from '../story/people/driver';
import { driverPortraitSvg } from './DriverPortrait';
import { el } from './frontendKit';

/**
 * Who is under the helmet. Eight people, their hair and its colour, or nobody:
 * a driver who keeps the helmet on is one of the choices, not the lack of one.
 */

const HAIR_NAMES: Record<string, string> = { crop: 'Short', messy: 'Messy', tied: 'Tied back', curls: 'Curls' };
/** What a colour looks like on a head, for the button that picks it. */
const DYES: Record<string, [name: string, css: string]> = {
  black: ['Black', '#1d1a1a'], darkbrown: ['Dark brown', '#3f2d22'], brown: ['Brown', '#6f4c33'],
  copper: ['Copper', '#b0622f'], blond: ['Blond', '#d3b27a'], grey: ['Grey', '#b9bac0'],
};

export interface FacePickerHandle { repaint(face: DriverFace | null, helmet: HelmetDesign): void }

/** Somebody to start from, with the hair they wear in their picture. */
export function anyFace(): DriverFace {
  const id = DRIVER_FACES[Math.floor(Math.random() * DRIVER_FACES.length)];
  return { id, ...DRIVER_LOOKS[id] };
}

export function buildFacePicker(root: HTMLElement, pick: (face: DriverFace | null) => void): FacePickerHandle {
  let now: DriverFace | null = null;
  const base = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
  const button = (cls: string, parent: HTMLElement, label: string, does: () => void): HTMLButtonElement => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.setAttribute('aria-label', label);
    b.title = label;
    b.addEventListener('click', does);
    parent.appendChild(b);
    return b;
  };

  const faces = el('div', 'fp-faces', root);
  faces.setAttribute('role', 'group');
  faces.setAttribute('aria-label', 'Face');
  const tiles = new Map<string, HTMLButtonElement>();
  DRIVER_FACES.forEach((id, i) => {
    // Another face keeps the hair the player has already chosen for themselves.
    const b = button('fp-face', faces, `Face ${i + 1}`, () => pick({ id, ...(chosenHair && now ? { hair: now.hair, hairColour: now.hairColour } : DRIVER_LOOKS[id]) }));
    const img = document.createElement('img');
    img.src = base + facePicture(id);
    img.alt = '';
    img.width = img.height = 256;
    img.loading = 'lazy';
    b.appendChild(img);
    tiles.set(id, b);
  });
  const lid = button('fp-face fp-lid', faces, 'Keep the helmet on', () => pick(null));
  const lidArt = el('span', 'fp-lidart', lid);
  el('span', 'fp-lidname', lid, 'Helmet on');

  let chosenHair = false;
  const hair = el('div', 'fp-hair', root);
  const row = (name: string, cls: string): HTMLElement => {
    const r = el('div', 'sg-paintrow', hair);
    el('div', 'sg-paintlabel', r, name);
    const strip = el('div', cls, r);
    strip.setAttribute('role', 'group');
    strip.setAttribute('aria-label', name);
    return strip;
  };
  const cuts = new Map<string, HTMLButtonElement>(), dyes = new Map<string, HTMLButtonElement>();
  const cutRow = row('Hair', 'fp-cuts');
  for (const id of DRIVER_HAIR) {
    const b = button('fp-cut', cutRow, HAIR_NAMES[id] ?? id, () => { if (now) { chosenHair = true; pick({ ...now, hair: id }); } });
    b.textContent = HAIR_NAMES[id] ?? id;
    cuts.set(id, b);
  }
  const dyeRow = row('Colour', 'sg-pigments');
  for (const id of HAIR_COLOURS) {
    const [name, css] = DYES[id] ?? [id, '#777'];
    const b = button('sg-pigment', dyeRow, name + ' hair', () => { if (now) { chosenHair = true; pick({ ...now, hairColour: id }); } });
    b.style.setProperty('--pig', css);
    dyes.set(id, b);
  }

  const press = (b: HTMLElement, on: boolean): void => { b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); };
  return {
    repaint(face, helmet) {
      now = face;
      for (const [id, b] of tiles) press(b, face?.id === id);
      press(lid, !face);
      lidArt.replaceChildren(driverPortraitSvg({ ...helmet }, { bust: false, uid: 'fp-lid' }));
      hair.hidden = !face;
      for (const [id, b] of cuts) press(b, face?.hair === id);
      for (const [id, b] of dyes) press(b, face?.hairColour === id);
    },
  };
}

/**
 * The driver as they are now: a living person when there is a face, the helmet
 * drawing when there is not. The graphics context is only made for a face.
 */
export function buildDriverView(host: HTMLElement, helmetPicture: () => HTMLElement): {
  show(face: DriverFace | null, look: { colour: number; accent: number; name: string; number: number }, helmet: HelmetDesign): void;
} {
  const drawn = el('div', 'fv-drawn', host), canvas = document.createElement('canvas'), small = el('div', 'fv-lid', host);
  canvas.className = 'fv-live';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Your driver');
  host.insertBefore(canvas, small);
  let live: Promise<import('./people/FaceStudio').LiveFace> | null = null, seen = '';
  return {
    show(face, look, helmet) {
      host.classList.toggle('has-face', !!face);
      if (!face) { drawn.replaceChildren(helmetPicture()); seen = ''; return; }
      small.replaceChildren(driverPortraitSvg({ ...helmet }, { bust: false, uid: 'fv-lid' }));
      const key = [face.id, face.hair, face.hairColour, look.colour, look.accent, look.number].join(':');
      if (key === seen) return;
      seen = key;
      live ??= import('./people/FaceStudio').then((m) => new m.LiveFace(canvas));
      live.then((l) => l.show(face, look)).catch((err) => {
        console.warn('The driver cannot be drawn', err);
        host.classList.remove('has-face');
        drawn.replaceChildren(helmetPicture());
      });
    },
  };
}
