import type { CareerEvent, SpeakerId } from '../career/story/types';
import { STAGED, type Cue } from './careerStaging';
import type { CastId, Mood } from './types';

/**
 * What is said in a conversation from the career, line by line.
 *
 * The scene plays these and the voice tool records them, so both have to cut a paragraph
 * in the same places. That is why it is here and not in either of them.
 */

/** The people who are in the story mode too. The rest go by the career's names for them. */
export const SAME: Partial<Record<string, CastId>> = { mentor: 'walt', manager: 'dominic', journalist: 'hanne' };
/** How somebody talks when nothing says otherwise. */
export const MANNER: Partial<Record<string, Mood>> = { mentor: 'dry', backer: 'warm', mechanic: 'warm', manager: 'amused', tabloid: 'amused' };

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

/** A paragraph of one scene, breath by breath: cut wherever something is to happen, and each with what happens there. `first` is the one that a cue begins at. */
export function phrases(id: string, text: string): { text: string; cue?: Cue; first?: boolean }[] {
  const cues = (STAGED[id]?.cues ?? []).map((cue) => ({ cue, from: text.search(new RegExp('(?:^|(?<=[.!?]["”]? ))' + cue.at.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))) })).filter((c) => c.from >= 0).sort((a, b) => a.from - b.from);
  const out: { text: string; cue?: Cue; first?: boolean }[] = breaths(text.slice(0, cues[0]?.from ?? text.length).trim()).filter(Boolean).map((t) => ({ text: t }));
  cues.forEach(({ cue, from }, i) => breaths(text.slice(from, cues[i + 1]?.from).trim()).forEach((t, k) => out.push({ text: t, cue, first: k === 0 })));
  return out;
}

/**
 * Everything one person can say in a scene, whichever way it goes: every opening
 * `Events.ts` can put in front of it, and the reply to every answer. Null when somebody
 * else has this scene, or when a name or a number has to be filled in first.
 */
export function spokenBy(ev: CareerEvent, who: SpeakerId): string[] | null {
  const told: string[] = [];
  if (who === ev.speaker) told.push(ev.text);
  if (ev.asOwner && who === (ev.asOwner.speaker ?? ev.speaker)) told.push(ev.asOwner.text ?? ev.text);
  if (told.length === 0) return null;
  const paragraphs = [
    ...told, ...told.flatMap((t) => (ev.recall ?? []).map((r) => r.text + ' ' + t)),
    ...ev.choices.map((c) => c.reply).filter(Boolean),
  ];
  if (paragraphs.some((p) => p.includes('{'))) return null;
  return [...new Set(paragraphs.flatMap((p) => phrases(ev.id, p).map((q) => q.text)))];
}
