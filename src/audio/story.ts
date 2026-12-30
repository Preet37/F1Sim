import { CHAPTERS } from '../story/index';
import { scenesOf, type Beat, type CastId, type Line, type Mood } from '../story/types';
import { clipOf } from './phrases';

/**
 * Every spoken line of the story, for the recording tool, and where each one is kept.
 *
 * A recording is found from who says it, how, and the words, so a line that is moved to
 * another scene keeps its recording and a line that is rewritten loses it.
 */
export interface StoryLine {
  pack: string;
  /** A voice in `cast.ts`. */
  voice: string;
  style: Mood;
  text: string;
  clip: string;
  /** Only ever said over the radio in the car. */
  headset: boolean;
}

/** Owen is the race engineer's own voice. The driver is recorded as a man and as a woman. */
const VOICES: Readonly<Record<CastId, readonly string[]>> = {
  you: ['you-m', 'you-f'], owen: ['owen'], ruth: ['ruth'], ivan: ['ivan'], rory: ['rory'], walt: ['walt'],
  hanne: ['hanne'], dominic: ['dominic'],
};

export const storyClip = (who: CastId, mood: Mood | undefined, text: string): string => clipOf('story-' + who, mood ?? 'plain', text);

/** The file one chapter's lines are in. The driver's half is a file of its own for each voice. */
export const storyPack = (chapter: string, who: CastId, you: 'm' | 'f'): string => 'story-' + chapter + (who === 'you' ? '-' + you : '');

/** The chapter each line is in. The first one, for a line that is said twice. */
export function storyIndex(): Map<string, string> {
  const out = new Map<string, string>();
  for (const c of CHAPTERS) {
    for (const l of linesOf([...scenesOf(c).flatMap((s) => s.beats), ...c.moment.radio.flatMap((r) => r.lines)])) {
      const id = storyClip(l.who, l.mood, l.text);
      if (!out.has(id)) out.set(id, c.id);
    }
  }
  return out;
}

export function storyLines(): StoryLine[] {
  const out: StoryLine[] = [];
  const seen = new Set<string>();
  const inRoom = new Set(CHAPTERS.flatMap((c) => linesOf(scenesOf(c).flatMap((s) => s.beats)))
    .map((l) => storyClip(l.who, l.mood, l.text)));
  for (const c of CHAPTERS) {
    for (const l of linesOf([...scenesOf(c).flatMap((s) => s.beats), ...c.moment.radio.flatMap((r) => r.lines)])) {
      const clip = storyClip(l.who, l.mood, l.text);
      if (seen.has(clip)) continue;
      seen.add(clip);
      for (const voice of VOICES[l.who]) {
        out.push({
          pack: storyPack(c.id, l.who, voice.endsWith('-f') ? 'f' : 'm'),
          voice, style: l.mood ?? 'plain', text: l.text, clip, headset: !inRoom.has(clip),
        });
      }
    }
  }
  return out;
}

/** The lines in some beats, with what the driver says when an answer is picked. */
function linesOf(beats: readonly Beat[]): Pick<Line, 'who' | 'mood' | 'text'>[] {
  return beats.flatMap((b) => ('ask' in b ? b.ask.flatMap((a) => [{ who: 'you' as const, text: a.say }, ...a.then.flatMap((t) => ('text' in t ? [t] : []))])
    : 'text' in b ? [b] : []));
}
