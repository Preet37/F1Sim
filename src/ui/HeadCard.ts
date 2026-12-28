import { btn, el } from './teamKit';
import { personPicture } from './people/Portrait';
import type { FactoryVoices } from '../audio/heads';
import type { Career } from '../career/Career';
import { HEADS, HEAD_IDS, TEO_SAYS, headToday, lineOf, teoIsHere, type HeadId } from '../career/Heads';
import { STORY_CAST } from '../career/story/people';

/** Somebody from the factory: their picture, their name, and what they say. */

export interface Talker { name: string; role: string; portrait: string; voice: string }

export const TEO: Talker = { ...STORY_CAST.designer, role: 'Chief designer', voice: 'teo' };

const WAVES = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/></svg>';

/** Nobody says the same thing twice because a page was painted again. */
const heard = new Set<string>();

export function sayOnce(career: Career, voices: FactoryVoices, who: Talker, text: string): void {
  const key = [career.state.seed, career.season.year, career.round, text].join();
  if (heard.has(key)) return;
  heard.add(key);
  voices.say(who.voice, text);
}

export function facePicture(parent: HTMLElement, career: Career, who: Talker): void {
  const t = career.myTeam!, box = el('span', 'tm-head-face', parent);
  box.appendChild(personPicture(who.portrait, { suit: t.colour, accent: t.accent, crop: 'face' }));
}

/** The picture on the left and the words on the right. The button says it again. */
export function talker(parent: HTMLElement, career: Career, voices: FactoryVoices, who: Talker, text: string, aloud = true): HTMLElement {
  const root = el('div', 'tm-head', parent);
  facePicture(root, career, who);
  const words = el('div', 'tm-head-words', root), top = el('div', 'tm-head-who', words);
  el('b', '', top, who.name);
  el('span', '', top, who.role);
  el('p', 'tm-head-says', words, text);
  const again = btn(root, '', 'tm-head-again', () => voices.say(who.voice, text), 'Hear ' + who.name + ' again');
  again.innerHTML = WAVES;
  if (aloud) sayOnce(career, voices, who, text);
  return root;
}

/** The head of a department on its own page. The first time, they introduce themselves. */
export function headOf(parent: HTMLElement, career: Career, voices: FactoryVoices, id: HeadId): void {
  const today = headToday(career, id);
  if (!today) return;
  talker(parent, career, voices, HEADS[id], today.text);
  if (today.topic === 'hello') career.metHead(id);
}

/** Everybody in charge, the chief designer first. Pressing one lets them say who they are. */
export function peopleInCharge(parent: HTMLElement, career: Career, voices: FactoryVoices): void {
  const row = (who: Talker, text: string, id?: HeadId): void => {
    const b = btn(parent, '', 'tm-head tm-head-row', () => {
      says.hidden = false;
      voices.say(who.voice, text);
      if (id) career.metHead(id);
    });
    facePicture(b, career, who);
    const words = el('span', 'tm-head-words', b), top = el('span', 'tm-head-who', words);
    el('b', '', top, who.name);
    el('span', '', top, who.role);
    const says = el('span', 'tm-head-says', words, text);
    says.hidden = true;
  };
  if (teoIsHere(career)) row(TEO, TEO_SAYS.over[1]);
  for (const id of HEAD_IDS) row(HEADS[id], lineOf(id, 'hello')!.text, id);
}
