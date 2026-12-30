import { ON_STAGE, type ReporterId } from '../career/Reporters';
import type { RailQuestion } from '../career/AtTheRail';
import { askedAloud, pressAnswer } from '../audio/spoken';
import { WELCOME } from '../career/MediaDay';
import type { CastId, Light, Mood, Scene, Shot } from './types';

/**
 * The questions, in one of two places.
 *
 * After a race: over a rail in the paddock, out of the car ten minutes ago, with
 * a camera a metre away and the next driver already waiting. On the Thursday
 * before one: in a room, behind a table, with a glass of water and all the time
 * in the world. It is the same job and it feels like two.
 *
 * The same questions, answers and effects as the page has, and as many presses:
 * one for each answer. `src/ui/PressConference.ts` is still there for a device
 * that cannot draw this.
 */

/** Gordon enjoys himself. Tomasz is worried until he has asked a few. */
export const MANNER: Record<ReporterId, Mood> = { hanne: 'dry', pike: 'amused', wren: 'worried' };
/** Leads that Tomasz says once he has got the hang of it. */
const STEADY = 7;

export const actorAt = (by: ReporterId): CastId => ON_STAGE[by] as CastId;

function moodOf(q: RailQuestion, asked: number): Mood {
  return q.by === 'wren' && asked >= STEADY ? 'plain' : MANNER[q.by];
}

export interface PressTalk {
  questions: readonly RailQuestion[];
  /** Where and when, for the first moments. */
  where: string;
  light: Light;
  /** The room on a Thursday, and not the rail after a race. */
  room?: true;
  /** How many questions Tomasz has asked this season, today's included. */
  askedByWren: number;
  /** Takes an answer, says what it did, and after the last one who has the last word. */
  answer: (question: number, answer: number) => { notes: { label: string; good: boolean }[]; last: { by: ReporterId; text: string } | null };
}

/** What is read back to the player, when a question does that. It is on the screen; nobody has recorded everything anybody could have said. */
const quoted = (q: RailQuestion): string | undefined => (q.id.startsWith('back-') ? /"([^"]+)"/.exec(q.text)?.[1] : undefined);

export function pressScene(talk: PressTalk): Scene {
  const shots: Shot[] = ['two', 'over', 'close'];
  return {
    id: talk.room ? 'press-room' : 'press', set: talk.room ? 'conference' : 'paddock', light: talk.light, caption: talk.where, brisk: true,
    // Hanne in the middle, Tomasz on one side of her and Gordon on the other.
    there: [actorAt('hanne'), actorAt('wren'), actorAt('pike')],
    beats: [...(talk.room ? [{ who: 'hanne' as CastId, off: 'Press officer', text: WELCOME.open, shot: 'wide' as Shot }] : []), ...talk.questions.flatMap((q, i) => [
      { who: actorAt(q.by), text: askedAloud(q.id, q.text), ...(quoted(q) ? { quote: quoted(q) } : {}), ...(q.lead ? { lead: q.lead } : {}), shot: shots[(i + 1) % shots.length], mood: moodOf(q, talk.askedByWren) },
      { ask: q.answers.map((a) => ({ say: a.text, hint: hintOf(a.effects), aloud: { written: pressAnswer(a.id) ?? a.text, tone: a.tone }, then: [] })) },
    ])],
  };
}

/** What an answer does, in the words that the page uses. */
export function effectNotes(effects: readonly { label: string; value?: number }[]): { label: string; good: boolean }[] {
  return effects.map(({ label, value = 0 }) => ({
    label: (label === 'Fan rating' ? 'Fans' : label) + (value >= 0 ? ' up' : ' down') + (Math.abs(value) >= 6 ? ' a lot' : ''),
    good: (value >= 0) === (label !== 'Pressure'),
  }));
}
const hintOf = (effects: readonly { label: string; value?: number }[]): string => effectNotes(effects).map((n) => n.label).join(', ');
