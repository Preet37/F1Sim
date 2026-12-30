import { asks, HANNE_LEADS, LAST_WORDS, PIKE_LEADS, WREN_LEADS } from '../career/AtTheRail';
import { THURSDAY, WELCOME } from '../career/MediaDay';
import { PRESS_BACK, PRESS_SILENT } from '../career/PressBack';
import { PRESS_QUESTIONS } from '../career/PressRoom';
import { ON_STAGE, type ReporterId } from '../career/Reporters';
import type { Line, Mood } from '../story/types';
import { askedAloud } from './spoken';
import { talkClip, VOICES, type TalkLine } from './career';

/**
 * The three at the rail after a race, for the recording tool and for the scene.
 *
 * Everything is heard: something of their own before the question, the question itself, from
 * the one it belongs to, and the last word. A question with a name in it is asked without it
 * (see spoken.ts). All three are there every time, so they are in one file, and what is only
 * asked on a Thursday is in another.
 */
export const RAIL_PACK = 'talk-rail', ROOM_PACK = 'talk-room';

/** Tomasz stops being frightened here, about where `pressScene.ts` has him look it. */
const STEADY = 7;

function line(by: ReporterId, style: Mood, text: string, pack = RAIL_PACK): TalkLine {
  const voice = VOICES[ON_STAGE[by]];
  return { pack, voice, style, text, clip: talkClip(voice, style, text) };
}
const askedIn = (by: ReporterId): Mood => (by === 'pike' ? 'amused' : by === 'wren' ? 'plain' : 'dry');
const host = (text: string): TalkLine => ({ pack: ROOM_PACK, voice: 'host', style: 'plain', text, clip: talkClip('host', 'plain', text) });

export function railLines(): TalkLine[] {
  const ends = Object.values(LAST_WORDS).flat();
  return [
    ...WREN_LEADS.map((l, i) => line('wren', i < STEADY ? 'worried' : 'plain', l.text)),
    ...PIKE_LEADS.map((l) => line('pike', 'amused', l.text)),
    ...HANNE_LEADS.map((l) => line('hanne', 'dry', l.text)),
    ...ends.map((l) => line(l.by, l.by === 'pike' ? 'amused' : l.by === 'wren' ? 'worried' : 'dry', l.text)),
    ...[...PRESS_QUESTIONS, ...PRESS_BACK, PRESS_SILENT].map((q) => line(asks(q.id), askedIn(asks(q.id)), askedAloud(q.id, q.text))),
    host(WELCOME.open), host(WELCOME.close),
    ...THURSDAY.map((q) => line(q.by, askedIn(q.by), q.text, ROOM_PACK)),
  ];
}

/** Whoever runs the room. */
export const hostIn = (text: string): TalkLine[] => [host(text)];

let index: Map<string, TalkLine> | null = null;

/** What can be heard of a line, in order: what they say first, and then the question, when it was recorded. */
export function railIn(l: Line): TalkLine[] {
  index ??= new Map(railLines().map((x) => [x.voice + '|' + x.text, x]));
  const heard = (text: string): TalkLine | undefined => index!.get((VOICES[l.who] ?? l.who) + '|' + text), lead = l.lead ? heard(l.lead) : undefined, question = heard(l.text);
  // Never the opening alone: a voice that stops before the question sounds broken.
  return question ? lead ? [lead, question] : [question] : [];
}
