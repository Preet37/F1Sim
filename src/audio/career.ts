import { HEADS, HEAD_IDS, SAYS, TEO_SAYS, lineOf, type Topic } from '../career/Heads';
import { SCENES } from '../career/story/index';
import type { CareerEvent, SpeakerId } from '../career/story/types';
import { MANNER, SAME } from '../story/careerLines';
import { spokenBy } from '../story/spokenLines';
import { THURSDAY } from '../career/MediaDay';
import { PRESS_BACK, PRESS_SILENT } from '../career/PressBack';
import { PRESS_QUESTIONS } from '../career/PressRoom';
import type { Tone } from '../career/Said';
import type { Mood } from '../story/types';
import { clipOf } from './phrases';
import { saidAloud } from './spoken';

/**
 * The conversations of a career, for the recording tool, and where each one is kept.
 *
 * There are hours of them, so they are in many small files: a scene is in one file, and a
 * conversation fetches only that one. A scene is spoken from beginning to end or not at
 * all. Nobody goes silent in the middle of a sentence because a name was not recorded.
 */
export interface TalkLine {
  pack: string;
  /** A voice in `cast.ts`. */
  voice: string;
  style: Mood;
  text: string;
  clip: string;
}

/** Whose voice it is, by who is on the screen. Team principals are men and women. */
export const VOICES: Readonly<Record<string, string>> = {
  engineer: 'owen', walt: 'walt', dominic: 'dominic', hanne: 'hanne',
  standin: 'joss', mechanic: 'nuno', designer: 'teo', backer: 'marguerite',
  producer: 'priya', tabloid: 'gordon', cub: 'tomasz',
  clerk: 'neil', nurse: 'carol', chauffeur: 'jet', simulator: 'nell', sparring: 'mara',
  mclaren: 'boss-m', 'red-bull': 'boss-m', 'aston-martin': 'boss-m', 'racing-bulls': 'boss-m', alpine: 'boss-m', haas: 'boss-m',
  ferrari: 'boss-f', mercedes: 'boss-f', williams: 'boss-f', audi: 'boss-f', cadillac: 'boss-f',
};
/** How many files each voice is in, one unless it says so here. Changing one moves its scenes about, and they have to be packed again. */
const FILES: Readonly<Record<string, number>> = {
  owen: 8, walt: 7, dominic: 6, hanne: 5, nuno: 4, neil: 4, jet: 4, nell: 4, mara: 3, 'boss-m': 2, 'boss-f': 2, mine: 7,
};

function packOf(voice: string, scene: string): string {
  let h = 0;
  for (let i = 0; i < scene.length; i++) h = (Math.imul(h, 31) + scene.charCodeAt(i)) >>> 0;
  return `talk-${voice}-${1 + (h % (FILES[voice] ?? 1))}`;
}

/** What one voice says in a scene, or null when it cannot be said out loud from end to end. */
function linesFor(ev: CareerEvent, who: SpeakerId, voice: string): TalkLine[] | null {
  const style = MANNER[who] ?? 'plain', pack = packOf(voice, ev.id);
  return spokenBy(ev, who)?.map(({ text, mood = style }) => ({ pack, voice, style: mood, text, clip: talkClip(voice, mood, text) })) ?? null;
}

export const talkClip = (voice: string, style: Mood, text: string): string => clipOf('talk-' + voice, style, text);

/** The teams of Formula 2 and 3 are run by people with a picture and no actor. */
function juniorBoss(who: SpeakerId, picture: string): string | undefined {
  return who === 'principal' && /^[mf]\d/.test(picture) ? 'boss-' + picture[0] : undefined;
}

/** One scene as one person tells it, for the game. */
export function talkIn(scene: string, who: SpeakerId, actor: string): TalkLine[] | null {
  if (scene === AT_THE_FACTORY) return headLines().filter((l) => l.voice === actor);
  const ev = SCENES.find((e) => e.id === scene), voice = VOICES[actor] ?? juniorBoss(who, actor);
  return ev && voice ? linesFor(ev, who, voice) : null;
}

/**
 * Every scene that can be spoken, the ones a new career comes to first at the front: the
 * first winter and the way to the first races, then what is said after them, then the rest.
 */
export function talkLines(): TalkLine[] {
  const scenes = SCENES.map((ev, at) => ({ ev, at, order: soon(ev) })).sort((a, b) => a.order - b.order || a.at - b.at);
  return scenes.flatMap(({ ev }) => {
    const who = [...new Set([ev.speaker, ev.asOwner?.speaker ?? ev.speaker])];
    return who.flatMap((w) => voicesOf(w).flatMap((v) => linesFor(ev, w, v) ?? []));
  });
}

/**
 * The heads of the departments of your own team, and the chief designer about them. Each
 * is in a file of their own, so that a visit to one of them fetches a hundred kilobytes.
 */
export const AT_THE_FACTORY = 'factory';

export function headLines(): TalkLine[] {
  const line = (voice: string, style: Mood, text: string): TalkLine =>
    ({ pack: 'talk-heads-' + voice, voice, style, text, clip: talkClip(voice, style, text) });
  return [
    ...HEAD_IDS.flatMap((id) => (Object.keys(SAYS[id]) as Topic[]).flatMap((topic) =>
      SAYS[id][topic]!.map((_, i) => { const l = lineOf(id, topic, i)!; return line(HEADS[id].voice, l.mood, l.text); }))),
    ...Object.values(TEO_SAYS).map(([mood, text]) => line('teo', mood, text)),
  ];
}

const voicesOf = (who: SpeakerId): string[] =>
  (who === 'principal' || who === 'f1principal' ? ['boss-m', 'boss-f'] : [VOICES[SAME[who] ?? who]].filter(Boolean));

function soon({ when: w, phase, speaker }: CareerEvent): number {
  const early = phase === 'opening' || phase === 'pre';
  // Only a Formula 1 team has a principal who can be seen, and nobody starts in Formula 1.
  const first = w.mode !== 'myteam' && (w.minSeason ?? 1) <= 1 && !w.after && !w.laterSeason && !w.lastYear
    && (!w.tiers || w.tiers.includes('F3')) && speaker !== 'principal' && !w.newTeam && !w.mateGone && !w.flag;
  return first ? (early ? 0 : 1) : early ? 2 : 3;
}

/** How the player says something in front of a microphone. */
const TONE: Record<Tone, Mood> = { warm: 'warm', cool: 'plain', sharp: 'dry', hot: 'hard' };
export type You = 'm' | 'f';

function mine(you: You, pack: string, style: Mood, written: string): TalkLine {
  const voice = 'you-' + you, text = saidAloud(written);
  return { pack: `talk-${voice}-${pack}`, voice, style, text, clip: talkClip(voice, style, text) };
}
const partOf = (scene: string): string => packOf('mine', scene).slice('talk-mine-'.length);

/** What the player says in a conversation, by how the answer was written. */
export const answerIn = (you: You, scene: string, written: string): TalkLine => mine(you, partOf(scene), 'plain', written);
/** And to somebody with a microphone. */
export const answerPress = (you: You, tone: Tone, written: string): TalkLine => mine(you, 'press', TONE[tone], written);
export const minePack = (you: You, scene: string | null): string => `talk-you-${you}-${scene === null ? 'press' : partOf(scene)}`;

export function answerLines(): TalkLine[] {
  return (['m', 'f'] as const).flatMap((you) => [
    ...[...PRESS_QUESTIONS, ...PRESS_BACK, PRESS_SILENT, ...THURSDAY].flatMap((q) => q.answers.map(([tone, text]) => answerPress(you, tone, text))),
    ...SCENES.flatMap((ev) => ev.choices.map((c) => answerIn(you, ev.id, c.text))),
  ]);
}
