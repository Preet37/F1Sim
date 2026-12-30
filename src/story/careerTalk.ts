import type { EffectNote, StoryMoment } from '../career/Events';
import { talkAnswer } from '../audio/spoken';
import type { Place } from '../career/story/types';
import { portraitFile } from '../ui/people/Portrait';
import { MANNER, SAME, phrases } from './careerLines';
import { STAGED } from './careerStaging';
import { onTheRoad, roadReply, roadScene } from './roadTalk';
import { nightReply, nightScene } from './nightDirection';
import { stageClicks } from './clicksScene';
import { playStaged, type SceneOptions } from './ScenePlayer';
import type { Act, CastId, Light, Line, Mood, Scene, SetId, Shot } from './types';

/**
 * A conversation from the career, played as a scene.
 *
 * The career writes a conversation as one paragraph, some answers and a reply.
 * Here the paragraph becomes lines somebody says, in the place where it
 * happens, and the reply is what they say back.
 */

const SET: Record<Place, SetId> = { garage: 'garage', pitwall: 'garage', paddock: 'paddock', press: 'paddock', office: 'office', kart: 'shed', road: 'van', stop: 'stop', carpark: 'carpark' };

function lightFor(set: SetId, phase: StoryMoment['phase']): Light {
  const late = phase === 'post' || phase === 'closing';
  if (set === 'office') return 'dusk';
  if (set === 'garage') return late ? 'night' : 'day';
  return late ? 'dusk' : 'day';
}

/** Who is on screen: the actor's id. */
export function actorOf(moment: StoryMoment): string {
  const { id, portrait } = moment.speaker;
  // Whoever runs a team is kept by the team, and drawn from a file with a name of its own.
  return SAME[id] ?? (id === 'principal' || id === 'f1principal' ? portraitFile(portrait) : id);
}

/** The first line says where we are; after that it closes in, and looks away now and then. */
const OPENING: readonly Shot[] = ['wide', 'over', 'close', 'close', 'two', 'close', 'over', 'close'];

function said(id: string, who: CastId, text: string, shots: readonly Shot[], mood: Mood | undefined): (Line | Act)[] {
  return phrases(id, text).flatMap(({ text: t, cue, first }, i): (Line | Act)[] => {
    const feels = cue?.mood ?? mood, shot = (first && cue?.shot) || shots[Math.min(i, shots.length - 1)];
    return [
      ...(first && cue?.first ? [{ ...cue.first, who }] : []),
      { who, text: t, shot, ...(feels && { mood: feels }), ...(first && cue?.prop && { prop: cue.prop }), ...(first && cue?.wait && { wait: cue.wait }), ...(cue?.car && { car: cue.car }) },
    ];
  });
}

/** What they do about an answer: what they say, and whether they go. */
function reply(moment: StoryMoment, who: CastId, text: string, index: number): (Line | Act)[] {
  const { id } = moment.event;
  return [
    ...(text ? said(id, who, text, ['close', 'over', 'close'], moment.event.choices[index].replyMood ?? MANNER[moment.speaker.id]) : []),
    ...(STAGED[id]?.goes?.includes(index) ? [{ act: 'leave', who, shot: 'wide' } as const] : []),
  ];
}

export function sceneOf(moment: StoryMoment, place: Place, where: string): Scene {
  const who = actorOf(moment) as CastId, set = SET[place], mood = moment.event.mood ?? MANNER[moment.speaker.id], { id } = moment.event, staged = STAGED[id];
  const caption = moment.said ? `${where}. ${moment.said}` : moment.recap ? `${where}. Before: ${moment.recap}` : `${where}. ${moment.title}`;
  if (onTheRoad(id)) return roadScene(moment, caption);
  const night = nightScene(moment, who);
  const scene: Scene = {
    id, set, light: staged?.light ?? night?.light ?? lightFor(set, moment.phase), caption,
    there: staged?.enters ? [] : [who],
    slips: moment.slips,
    ...(staged && { papers: staged.papers }),
    beats: [
      ...(staged?.enters ? [{ act: 'enter', who, ...staged.enters } as const] : []),
      ...(night?.beats ?? said(id, who, moment.text, OPENING, mood)),
      // What they say to an answer is known, so that whatever they need for it is there.
      { ask: moment.choices.map((c, i) => ({ say: c.text, aloud: { written: talkAnswer(id, i) ?? c.text }, ...(c.hint && { hint: c.hint }), then: staged ? reply(moment, who, moment.event.choices[i].reply, i) : [] })) },
    ],
  };
  return moment.event.arc === 'clicks' ? stageClicks(scene, moment) : scene;
}

/** What happens once they have been given an answer. */
export function linesAfter(moment: StoryMoment, index: number, text: string): (Line | Act)[] {
  const { id } = moment.event, who = actorOf(moment) as CastId;
  return onTheRoad(id) ? roadReply(id, index, text) : (text && nightReply(id, who, text, index)) || reply(moment, who, text, index);
}

export function playCareerTalk(
  app: HTMLElement, moment: StoryMoment, place: Place, where: string,
  answer: (index: number) => { reply: string; notes: EffectNote[] }, options: SceneOptions,
): Promise<unknown> {
  const who = actorOf(moment) as CastId, first = moment.speaker.name.split(' ')[0];
  return playStaged(app, sceneOf(moment, place, where), [], {
    ...options,
    name: (id) => (id === who ? first : undefined),
    answered: (i) => { const { reply: text, notes } = answer(i); return { lines: linesAfter(moment, i, text), notes }; },
  });
}
