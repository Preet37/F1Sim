import type { Career } from './Career';
import type { PressQuestionText } from './PressRoom';
import { REPORTERS, type ReporterId } from './Reporters';
import { airedThisSeason, type Tone } from './Said';

/**
 * Who asks what, and how.
 *
 * The questions are `PressRoom.ts`'s. Here each of them gets somebody to ask
 * it, and that person gets a sentence of their own first: Hanne who waits,
 * Gordon who has the headline already, and Tomasz, who is on his first trip and
 * cannot work his own microphone, and by the last race can.
 *
 * Every sentence in this file is said out loud and has no {word} in it, so it
 * can be recorded once. Each is heard once in a season at most.
 */

export interface RailQuestion extends PressQuestionText {
  by: ReporterId;
  /** What they say before they ask. */
  lead?: string;
}

/** What a question is like decides whose it is. Everything not here is Hanne's. */
const PIKE = ['pts-over', 'pts-under', 'mate-behind', 'mate-ahead', 'riv-ahead', 'riv-behind', 'riv-behind-next', 'riv-quote', 'riv-title', 'out-again', 'trust', 'seat',
  'owner-money', 'won-upset', 'pod-close', 'pod-upset', 'lead', 'midfield', 'step-f1', 'fastest', 'back-easy', 'back-same', 'back-mock', 'back-mate', 'back-machine', 'back-blame', 'back-next', 'back-dayoff'];
const WREN = ['story-club', 'story-ada', 'story-long', 'heat', 'advice', 'track', 'next', 'fans', 'last-few', 'owner-why', 'pts-none', 'won-again', 'pts-first', 'pts-wet', 'rules', 'dsq',
  'riv-ahead-count', 'riv-behind-mirror', 'back-tired', 'back-flat', 'back-last', 'back-sunday', 'back-number', 'back-head', 'back-tyre'];

export const asks = (id: string): ReporterId => (PIKE.includes(id) ? 'pike' : WREN.includes(id) ? 'wren' : 'hanne');

interface Lead { id: string; text: string; after?: ReporterId; season?: 'first' | 'later' }

/** In the order in which he says them. The first is from somebody who is frightened of a switch, and the last is not. */
export const WREN_LEADS: readonly Lead[] = [
  { id: 'wren-1', season: 'first', text: 'Hello. Tomasz Wren, Sector Three. It is my first time. I have a question, and this is it.' },
  { id: 'wren-back', season: 'later', text: 'Tomasz Wren, Sector Three. They sent me back. I have a card with my name on it now. It is spelled with a V, but it is a card.' },
  { id: 'wren-2', season: 'first', text: 'Tomasz Wren again. Last time I forgot to switch it on. It is on now. I think.' },
  { id: 'wren-3', text: 'I wrote this one on my hand, and then I shook hands with somebody. This is what is left of it.' },
  { id: 'wren-4', text: 'I had four questions. My editor says one. So this is the best one, or the shortest one.' },
  { id: 'wren-5', text: 'I practised this one on the train. The man opposite did not want to answer it.' },
  { id: 'wren-6', text: 'Nobody ever asks this. I asked them why, and nobody knew.' },
  { id: 'wren-7', after: 'pike', text: 'Sorry, Gordon. I think that it is my turn.' },
  { id: 'wren-8', text: 'I am not reading this one out. Look. No paper.' },
  { id: 'wren-9', text: 'They told me that you would not answer this. I would like to find out.' },
  { id: 'wren-10', text: 'There are three ways to ask this. The other two are rude.' },
  { id: 'wren-11', text: 'I have waited all week to ask you this, and I am not going to rush it.' },
  // How it ends: at the last race of the year, however many of the others he got to.
  { id: 'wren-12', text: 'Hello. One question.' },
];
export const PIKE_LEADS: readonly Lead[] = [
  { id: 'pike-1', text: 'Gordon Pike, Full Course. Short answers are good. Rude ones are better.' },
  { id: 'pike-2', text: 'My page closes in nine minutes. Help me.' },
  { id: 'pike-3', text: 'I have the headline already. I only need somebody to say it.' },
  { id: 'pike-4', after: 'wren', text: 'Very sweet, Tomasz. Now a real one.' },
  { id: 'pike-5', text: 'I am going to ask you this slowly, so that you can get angry in the middle.' },
  { id: 'pike-6', text: 'You can say no comment. I can spell it.' },
  { id: 'pike-7', text: 'My editor loves you. That is not a good sign for either of us.' },
  { id: 'pike-8', text: 'I have a space on my page. It is between a boat for sale and a man who was bitten by a swan.' },
  { id: 'pike-9', text: 'Last one from me. I say that every week.' },
];
export const HANNE_LEADS: readonly Lead[] = [
  { id: 'hanne-1', text: 'Take your time. I have a whole page, and nobody is waiting for it.' },
  { id: 'hanne-2', text: 'I have crossed out the first three ways of asking you this.' },
  { id: 'hanne-3', after: 'pike', text: 'Gordon has had his turn. You can breathe out.' },
  { id: 'hanne-4', text: 'You can think first. I like it when people think first.' },
  { id: 'hanne-5', text: 'This is not the question that I came with. Then I watched you walk over here.' },
  { id: 'hanne-6', text: 'There are two answers to this. I am hoping for the second one.' },
  { id: 'hanne-7', text: 'I will write down whatever you say. So say it the way that you would like to read it.' },
];
const LEADS: Record<ReporterId, readonly Lead[]> = { wren: WREN_LEADS, pike: PIKE_LEADS, hanne: HANNE_LEADS };

/** What somebody at the rail says when it is over, by the loudest thing that was said. */
export const LAST_WORDS: Record<Tone, readonly { id: string; by: ReporterId; text: string }[]> = {
  hot: [
    { id: 'end-hot-1', by: 'pike', text: 'That is my front page. Thank you. I can go home early.' },
    { id: 'end-hot-2', by: 'wren', text: 'Are you allowed to say that? I mean, thank you. I mean, are you?' },
    { id: 'end-hot-3', by: 'pike', text: 'Could you say that again? I have it. I would only like to hear it again.' },
    { id: 'end-hot-4', by: 'hanne', text: 'I am going to give you ten seconds to take that back. No? Then thank you.' },
    { id: 'end-hot-5', by: 'pike', text: 'My editor is going to ring me about this, and for once I am going to pick up.' },
  ],
  sharp: [
    { id: 'end-sharp-1', by: 'hanne', text: 'I will print that exactly as you said it. It is the worst thing that I can do to anybody.' },
    { id: 'end-sharp-2', by: 'pike', text: 'That is good. It is not a headline. It goes under a headline.' },
    { id: 'end-sharp-3', by: 'hanne', text: 'Thank you. That was very nearly polite, and I will say so.' },
    { id: 'end-sharp-4', by: 'wren', text: 'I have written that down, and I have underlined it. I hope that this is all right.' },
  ],
  warm: [
    { id: 'end-warm-1', by: 'wren', text: 'Can I print all of that? There is room. Gordon only ever uses one word of his.' },
    { id: 'end-warm-2', by: 'pike', text: 'That was lovely. What am I supposed to do with lovely?' },
    { id: 'end-warm-3', by: 'hanne', text: 'Three people heard you say that, and one of them was Gordon. You cannot take it back now.' },
    { id: 'end-warm-4', by: 'wren', text: 'Thank you. I am going to call my mother about this one.' },
  ],
  cool: [
    { id: 'end-cool-1', by: 'pike', text: 'There is nothing in that for me. Nothing at all. Well done.' },
    { id: 'end-cool-2', by: 'hanne', text: 'You have been practising. It was very tidy. Thank you.' },
    { id: 'end-cool-3', by: 'wren', text: 'I wrote down everything that you said. It is quite short.' },
    { id: 'end-cool-4', by: 'pike', text: 'Very careful. Now I have to write about the weather.' },
  ],
};

/** From here on he has stopped being nervous, and it does not matter which of them comes first. */
const CALM = WREN_LEADS.findIndex((l) => l.id === 'wren-7'), LAST = WREN_LEADS[WREN_LEADS.length - 1];

/** The next thing somebody says before a question. */
function next(open: readonly Lead[], lastRace: boolean, rng: { pick<T>(from: readonly T[]): T }): Lead | undefined {
  // The other two in any order, or the last of theirs is heard once in thirty careers.
  if (!WREN_LEADS.includes(open[0])) return open.length > 0 ? rng.pick(open) : undefined;
  // Unless nobody has seen him this year. He says who he is before he says anything else.
  if (lastRace && open.includes(LAST) && !open.some((l) => l.id === 'wren-1' || l.id === 'wren-back')) return LAST;
  const calm = open.filter((l) => l !== LAST);
  return WREN_LEADS.indexOf(calm[0]) >= CALM ? rng.pick(calm) : calm[0];
}

/** Gives every question to whoever it belongs to: only they have been recorded asking it. Two from one person come one after the other, the way it goes at a rail. */
export function atTheRail(career: Career, questions: readonly PressQuestionText[]): RailQuestion[] {
  const used = airedThisSeason(career.state), rng = career.chance('rail'), later = career.state.history.length > 0;
  const had: ReporterId[] = [];
  return questions.map((q) => {
    const by = asks(q.id);
    const before = had[had.length - 1];
    had.push(by);
    const open = LEADS[by].filter((l) => !used.includes(l.id) && (!l.after || l.after === before) && (!l.season || (l.season === 'later') === later));
    // Tomasz always has something to say first. The other two have done this for years.
    const lead = (by === 'wren' && before !== 'wren') || (before !== by && rng.chance(0.65)) ? next(open, career.seasonComplete, rng) : undefined;
    if (lead) used.push(lead.id);
    return { ...q, by, ...(lead ? { lead: lead.text } : {}) };
  });
}

/** Somebody has the last word. Null when they have all been used this season, or nothing was said. */
export function lastWord(career: Career, tones: readonly Tone[]): { by: ReporterId; text: string } | null {
  const loudest = (['hot', 'sharp', 'warm', 'cool'] as const).find((t) => tones.includes(t));
  if (!loudest) return null;
  const used = airedThisSeason(career.state), open = LAST_WORDS[loudest].filter((l) => !used.includes(l.id));
  if (open.length === 0) return null;
  used.push(open[0].id);
  return open[0];
}

/** Name, paper and picture, for the page. */
export const askedBy = (by: ReporterId): { name: string; outlet: string; portrait: string } => {
  const { name, outlet, portrait } = REPORTERS[by];
  return { name, outlet, portrait };
};
