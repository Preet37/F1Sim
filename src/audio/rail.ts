import { asks, HANNE_LEADS, LAST_WORDS, PIKE_LEADS, WREN_LEADS } from '../career/AtTheRail';
import { PRESS_QUESTIONS } from '../career/PressRoom';
import { ON_STAGE, type ReporterId } from '../career/Reporters';
import type { Line, Mood } from '../story/types';
import { talkClip, VOICES, type TalkLine } from './career';

/**
 * The three at the rail after a race, for the recording tool and for the scene.
 *
 * What they say of their own is heard: something before the question, and the last word. So
 * is a question with no name and no number in it, from the one it belongs to. The others
 * are read. All three are there every time, so they are in one file.
 */
export const RAIL_PACK = 'talk-rail';

/** Tomasz stops being frightened here, about where `pressScene.ts` has him look it. */
const STEADY = 7;

function line(by: ReporterId, style: Mood, text: string): TalkLine {
  const voice = VOICES[ON_STAGE[by]];
  return { pack: RAIL_PACK, voice, style, text, clip: talkClip(voice, style, text) };
}

export function railLines(): TalkLine[] {
  const ends = Object.values(LAST_WORDS).flat();
  return [
    ...WREN_LEADS.map((l, i) => line('wren', i < STEADY ? 'worried' : 'plain', l.text)),
    ...PIKE_LEADS.map((l) => line('pike', 'amused', l.text)),
    ...HANNE_LEADS.map((l) => line('hanne', 'dry', l.text)),
    ...ends.map((l) => line(l.by, l.by === 'pike' ? 'amused' : l.by === 'wren' ? 'worried' : 'dry', l.text)),
    ...PRESS_QUESTIONS.filter((q) => !q.text.includes('{')).map((q) => {
      const by = asks(q.id);
      return line(by, by === 'pike' ? 'amused' : by === 'wren' ? 'plain' : 'dry', q.text);
    }),
  ];
}

let index: Map<string, TalkLine> | null = null;

/** What can be heard of a line, in order: what they say first, and then the question, when it was recorded. */
export function railIn(l: Line): TalkLine[] {
  index ??= new Map(railLines().map((x) => [x.voice + '|' + x.text, x]));
  const out: TalkLine[] = [];
  for (const text of l.lead ? [l.lead, l.text] : [l.text]) {
    const found = index.get(VOICES[l.who] + '|' + text);
    if (!found) break;
    out.push(found);
  }
  return out;
}
