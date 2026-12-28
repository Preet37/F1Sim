import type { EffectNote, StoryMoment } from '../career/Events';
import type { Place } from '../career/story/types';
import { playStaged, type SceneOptions } from './ScenePlayer';
import type { CastId, Light, Line, Mood, Scene, SetId, Shot } from './types';

/**
 * A conversation from the career, played as a scene.
 *
 * The career writes a conversation as one paragraph, some answers and a reply.
 * Here the paragraph becomes lines somebody says, in the place where it
 * happens, and the reply is what they say back.
 */

const SET: Record<Place, SetId> = { garage: 'garage', pitwall: 'garage', paddock: 'paddock', press: 'paddock', office: 'office', kart: 'shed' };

function lightFor(set: SetId, phase: StoryMoment['phase']): Light {
  const late = phase === 'post' || phase === 'closing';
  if (set === 'office') return 'dusk';
  if (set === 'garage') return late ? 'night' : 'day';
  return late ? 'dusk' : 'day';
}

/** The people who are in the story mode too. The rest go by the career's names for them. */
const SAME: Partial<Record<string, CastId>> = { mentor: 'walt', manager: 'dominic', journalist: 'hanne' };
/** How somebody talks when nothing says otherwise. */
const MANNER: Partial<Record<string, Mood>> = { mentor: 'dry', backer: 'warm', mechanic: 'warm', manager: 'amused' };

/** Who is on screen: the actor's id. */
export function actorOf(moment: StoryMoment): string {
  const { id, portrait } = moment.speaker;
  return SAME[id] ?? (id === 'principal' || id === 'f1principal' ? portrait : id);
}

/** As much as somebody says in one breath, and as fits under a picture. */
export function breaths(text: string, most = 118): string[] {
  const out: string[] = [];
  for (const s of text.split(/(?<=[.!?…]["”']?)\s+(?=["“']?[A-ZÀ-Þ0-9$])/)) {
    const last = out[out.length - 1];
    if (last !== undefined && last.length + s.length < most) out[out.length - 1] = last + ' ' + s;
    else out.push(s);
  }
  return out;
}

/** The first line says where we are; after that it closes in, and looks away now and then. */
const OPENING: readonly Shot[] = ['wide', 'over', 'close', 'close', 'two', 'close', 'over', 'close'];

function said(who: CastId, text: string, shots: readonly Shot[], mood: Mood | undefined): Line[] {
  return breaths(text).map((t, i) => ({ who, text: t, shot: shots[Math.min(i, shots.length - 1)], ...(mood && { mood }) }));
}

export function sceneOf(moment: StoryMoment, place: Place, where: string): Scene {
  const who = actorOf(moment) as CastId, set = SET[place], mood = MANNER[moment.speaker.id];
  return {
    id: moment.event.id, set, light: lightFor(set, moment.phase),
    caption: moment.said ? `${where}. ${moment.said}` : moment.recap ? `${where}. Before: ${moment.recap}` : `${where}. ${moment.title}`,
    there: [who],
    beats: [
      ...said(who, moment.text, OPENING, mood),
      { ask: moment.choices.map((c) => ({ say: c.text, ...(c.hint && { hint: c.hint }), then: [] })) },
    ],
  };
}

export function playCareerTalk(
  app: HTMLElement, moment: StoryMoment, place: Place, where: string,
  answer: (index: number) => { reply: string; notes: EffectNote[] }, options: SceneOptions,
): Promise<unknown> {
  const who = actorOf(moment) as CastId, first = moment.speaker.name.split(' ')[0];
  return playStaged(app, sceneOf(moment, place, where), [], {
    ...options,
    name: (id) => (id === who ? first : undefined),
    answered: (i) => {
      const { reply, notes } = answer(i);
      return { lines: reply ? said(who, reply, ['close', 'over', 'close'], MANNER[moment.speaker.id]) : [], notes };
    },
  });
}
