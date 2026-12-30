import type { StoryMoment } from '../career/Events';
import type { CareerEvent, SpeakerId } from '../career/story/types';
import { phrases } from './careerLines';
import { stageClicks } from './clicksScene';
import { nightReply, nightScene } from './nightDirection';
import { onRoad, onTheRoad } from './roadTalk';
import type { CastId, Mood, Scene } from './types';

/** One breath of a conversation, and how it is said, where the scene knows. */
export interface Spoken { text: string; mood?: Mood }

/** Some conversations are cut by whoever directs them. The words are recorded in the same pieces. */
function directed(ev: CareerEvent, who: CastId): { told: (text: string) => Spoken[]; reply: (n: number) => Spoken[] } | null {
  if (onTheRoad(ev.id)) return { told: (text) => onRoad(ev.id, text), reply: (n) => onRoad(ev.id, ev.choices[n].reply) };
  const beats = (b: Scene['beats']): Spoken[] => b.flatMap((x) => ('text' in x && x.text ? [x] : []));
  const plain = (n: number): Spoken[] => phrases(ev.id, ev.choices[n].reply).map((p) => ({ text: p.text, mood: ev.choices[n].replyMood }));
  if (ev.arc === 'night') return { told: (text) => beats(nightScene({ event: ev, text }, who)?.beats ?? []), reply: (n) => nightReply(ev.id, who, ev.choices[n].reply, n) ?? plain(n) };
  if (ev.arc === 'clicks') return { told: (text) => beats(stageClicks({ id: ev.id, set: 'garage', light: 'day', caption: '', there: [who], beats: [{ ask: [] }] }, { event: ev, text } as StoryMoment).beats), reply: plain };
  if (ev.arc === 'letters') { const cut = (text: string): Spoken[] => phrases(ev.id, text).map((p) => ({ text: p.text, mood: p.cue?.mood })); return { told: cut, reply: (n) => cut(ev.choices[n].reply) }; }
  return null;
}

/**
 * Everything one person can say in a scene, whichever way it goes: every opening
 * `Events.ts` can put in front of it, and the reply to every answer. Null when somebody
 * else has this scene, or when a name or a number has to be filled in first.
 */
export function spokenBy(ev: CareerEvent, who: SpeakerId): Spoken[] | null {
  const told: string[] = [];
  if (who === ev.speaker) told.push(ev.text);
  if (ev.asOwner && who === (ev.asOwner.speaker ?? ev.speaker)) told.push(ev.asOwner.text ?? ev.text);
  if (told.length === 0) return null;
  const openings = [...told, ...told.flatMap((t) => (ev.recall ?? []).map((r) => r.text + ' ' + t))], replies = ev.choices.map((c) => c.reply);
  if ([...openings, ...replies].some((p) => p.includes('{'))) return null;
  const by = directed(ev, who as CastId), cut = (p: string): Spoken[] => phrases(ev.id, p).map((q) => ({ text: q.text }));
  const all = [...openings.flatMap(by?.told ?? cut), ...replies.flatMap((r, n) => (r ? by?.reply(n) ?? cut(r) : []))];
  // The same words are said once, the way they came first.
  return [...new Map(all.reverse().map((s) => [s.text, s])).values()].reverse();
}
