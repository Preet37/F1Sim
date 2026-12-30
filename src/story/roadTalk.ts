import type { StoryMoment } from '../career/Events';
import { breaths } from './careerLines';
import type { CastId, Light, Line, Mood, Prop, Scene, Shot, VanAngle } from './types';

/**
 * How Jet's five scenes are played: in her van, on the road, and on the pavement next to it.
 *
 * The words are the career's, and are cut where every conversation is cut. Here is only
 * what goes with them, found by the words in it: where the camera is, how she says it,
 * what is in whose hands, and what the van does.
 */

type Van = NonNullable<Line['van']>;
interface Way { shot?: Shot; mood?: Mood; prop?: Prop; from?: VanAngle; wait?: number; van?: Van; on?: CastId }
type Ways = readonly (readonly [words: string, way: Way])[];

const JET = 'chauffeur' as CastId, MAN = 'fan' as CastId;
const OFF: Van = { does: 'drive', seats: { you: 'front', chauffeur: 'wheel' }, hands: { chauffeur: 'wheel' } };
const RUSH: Van = { does: 'hurry', seats: { you: 'beside', chauffeur: 'wheel', fan: 'back' }, hands: { chauffeur: 'wheel' }, feels: { fan: 'shout' }, argues: 'fan' };
const THERE: Van = { does: 'doors' };
const NEXT_TO_IT: Van = { does: 'park', seats: { you: 'kerb', chauffeur: 'door' } };

interface Set { light: Light; there: CastId[]; opens: Van; ways: Ways; /** Something seen after the last word of an answer. */ after?: Readonly<Record<number, readonly Line[]>> }
const seen = (van: Van, hold: number): Line => ({ who: JET, text: '', van: { ...van, hold } });

const SETS: Record<string, Set> = {
  'jet-lift': {
    light: 'day', there: [JET], opens: { ...NEXT_TO_IT, from: 'nose' }, ways: [
      ['You are early', { from: 'nose', mood: 'dry' }],
      ['You say it "yet"', { shot: 'two', mood: 'warm', van: OFF }],
      ['There was a list', { shot: 'close', mood: 'plain' }],
      ['Before every race', { from: 'road', mood: 'plain' }],
      ['There is no brake', { shot: 'over', mood: 'amused' }],
      ['The other one is for', { shot: 'close', mood: 'quiet' }],
      ['They stand like that', { from: 'window', mood: 'warm', van: { does: 'slow', heron: true } }],
      ['No. I have seen what', { shot: 'close', mood: 'amused' }],
      ['I have to actually', { shot: 'two', mood: 'dry' }],
      ['It is all right. I had', { shot: 'close', mood: 'warm' }],
      ['Church. Bigger', { from: 'road', mood: 'amused' }],
    ],
  },
  'jet-book': {
    light: 'day', there: [JET], opens: { ...OFF, from: 'road' }, ways: [
      ['No heron', { from: 'road', mood: 'dry' }], ['No. I can see', { from: 'road', mood: 'amused' }], ['Sheep. Church. Man', { from: 'road', mood: 'amused' }],
      ['You are sitting on my book', { shot: 'you', mood: 'dry', van: { hands: { you: 'book' } } }],
      ['It is one line for', { shot: 'insert', prop: 'book', mood: 'plain', van: { hands: { you: 'book' } } }],
      ['The day, the road', { shot: 'close', mood: 'plain' }],
      ['Boy, nine', { shot: 'two', mood: 'amused' }],
      ['The last column', { shot: 'over', mood: 'quiet' }],
      ['You hand them over', { shot: 'close', mood: 'sad', wait: 0.5 }],
      ['That stays on', { shot: 'insert', prop: 'book', mood: 'hard' }],
      ['The whistle. No', { shot: 'close', mood: 'worried' }], ['I did, four thousand', { shot: 'two', mood: 'quiet' }],
      ['A wet night', { shot: 'close', mood: 'hard' }], ['I have one, on this', { shot: 'two', mood: 'dry' }],
      ['I say that too', { shot: 'close', mood: 'sad', wait: 0.5 }],
    ],
  },
  'jet-hat': {
    light: 'grey', there: [JET, MAN], opens: { does: 'stop', seats: { you: 'step', chauffeur: 'door', fan: 'back' }, hands: { fan: 'hat' }, feels: { fan: 'worried' }, from: 'kerb' }, ways: [
      ['Get in. Not the front', { from: 'kerb', mood: 'urgent' }],
      ['I rang them', { shot: 'close', mood: 'urgent' }],
      ['He has got your number', { shot: 'insert', prop: 'hat', mood: 'quiet' }],
      ['Do not tell him', { shot: 'close', mood: 'quiet' }],
      ['You talk to him', { shot: 'over', mood: 'urgent' }],
      ['So are you coming', { from: 'kerb', mood: 'shout' }],
      ['What does he say', { from: 'aisle', mood: 'shout', van: RUSH }],
      ['Look at his face', { shot: 'react', on: MAN, mood: 'urgent' }],
      ['Nine minutes', { from: 'doors', mood: 'urgent', van: THERE }],
      ['I see it!', { from: 'aisle', mood: 'shout', van: RUSH }],
      ['Thirty-one years, and nobody in', { shot: 'close', mood: 'amused' }],
      ['There are the doors', { from: 'doors', mood: 'urgent', van: THERE }],
      ['All right. That was quick', { from: 'nose', mood: 'hard' }],
      ['You will have to walk', { from: 'kerb', mood: 'urgent' }],
    ],
    after: { 2: [seen({ does: 'away', seats: { chauffeur: 'wheel' }, hands: { chauffeur: 'wheel' }, from: 'left' }, 5.5)] },
  },
  'jet-doors': {
    light: 'grey', there: [JET], opens: { ...NEXT_TO_IT, hands: { chauffeur: 'hat' }, from: 'nose' }, ways: [
      ['I found the boy', { from: 'nose', mood: 'worried' }], ['The clip is still', { from: 'nose', mood: 'dry' }], ['You said that it was better', { from: 'nose', mood: 'tired' }],
      ['This is his hat', { shot: 'insert', prop: 'hat', mood: 'quiet' }],
      ['I handed him over', { shot: 'insert', prop: 'hat', mood: 'quiet' }],
      ['Then they shut', { shot: 'close', mood: 'sad' }],
      ['A hospital has two', { shot: 'two', mood: 'plain' }],
      ['In thirty-one years', { shot: 'close', mood: 'worried', wait: 0.5 }],
      ['Both of us', { shot: 'two', mood: 'worried', van: { hands: { you: 'hat' } } }], ['I am heavier', { shot: 'close', mood: 'dry' }],
      ['It is ringing', { shot: 'close', prop: 'phone', mood: 'worried', van: { hands: { you: 'hat', chauffeur: 'phone' } } }], ['He is there now', { shot: 'two', mood: 'laugh' }], ['I have to write it', { shot: 'close', mood: 'warm', wait: 0.5 }],
      ['Yes. That is how', { shot: 'close', mood: 'quiet' }], ['Then he is at home', { shot: 'two', mood: 'tired' }], ['It can go in the back', { shot: 'insert', prop: 'hat', mood: 'sad' }],
    ],
    after: { 0: [seen({ ...OFF, hands: { you: 'hat', chauffeur: 'wheel' }, from: 'glass' }, 3)], 2: [seen({ ...OFF, hands: { chauffeur: 'wheel' }, from: 'behind', shelf: true }, 4)] },
  },
  'jet-letter': {
    light: 'day', there: [JET], opens: { does: 'park', seats: { you: 'front', chauffeur: 'wheel' }, hands: { chauffeur: 'lady' }, from: 'glass' }, ways: [
      ['There was a letter', { from: 'glass', prop: 'lady', mood: 'plain' }],
      ['He is at home, he has', { shot: 'insert', prop: 'lady', mood: 'amused' }],
      ['Four thousand people', { shot: 'close', mood: 'warm', wait: 0.5 }],
      ['But there is another', { shot: 'over', mood: 'quiet' }],
      ['He thinks that you walked', { shot: 'you', mood: 'plain' }],
      ['That is the trouble', { shot: 'close', mood: 'hard' }],
      ['Then you write it', { shot: 'two', mood: 'dry' }], ['It is a good thing', { shot: 'close', mood: 'warm' }],
      ['I can write that you walked', { shot: 'close', mood: 'tired' }], ['It is only that you know', { shot: 'two', mood: 'quiet', wait: 0.5 }],
      ['To his face', { shot: 'close', mood: 'amused' }], ['I will find him a chair', { shot: 'two', mood: 'laugh' }],
    ],
    after: { 0: [seen({ ...OFF, from: 'road' }, 3)], 1: [seen({ ...OFF, from: 'road' }, 3)], 2: [seen({ ...OFF, from: 'road' }, 3)] },
  },
  'jet-page': {
    light: 'dusk', there: [JET], opens: { ...NEXT_TO_IT, hands: { chauffeur: 'book' }, from: 'nose' }, ways: [
      ['It was only a corridor', { from: 'nose', mood: 'warm' }], ['And he saw the hat', { shot: 'close', mood: 'amused' }], ['I rang the whistle', { from: 'nose', mood: 'laugh' }], ['It says "Went home"', { from: 'nose', mood: 'proud' }], ['He wrote back', { from: 'nose', mood: 'amused' }], ['He came, and you', { from: 'nose', mood: 'amused' }],
      ['So I have taken', { shot: 'insert', prop: 'page', mood: 'quiet', van: { hands: { chauffeur: 'page' } } }],
      ['Page one. Rain', { shot: 'insert', prop: 'page', mood: 'quiet', van: { hands: { chauffeur: 'page' } } }],
      ['One had the map', { shot: 'close', mood: 'amused' }],
      ['My partner was', { shot: 'over', mood: 'dry' }],
      ['You were early', { shot: 'you', mood: 'warm', wait: 0.6 }],
      ['The other road goes', { shot: 'close', mood: 'quiet' }],
      ['On Sundays I wait', { shot: 'two', mood: 'sad' }],
      ['I want to fill in After', { shot: 'insert', prop: 'page', mood: 'worried' }],
      ['What do I put', { shot: 'insert', prop: 'page', mood: 'worried' }],
      ['They all asked me', { shot: 'close', mood: 'amused' }], ['All right. Not yet', { shot: 'two', mood: 'proud' }], ['It is fourteen minutes. That', { from: 'road', mood: 'warm', van: OFF }],
      ['And who is on the road', { shot: 'close', mood: 'worried' }], ['I will need a hand', { shot: 'two', mood: 'warm' }], ['I have had no feeling', { shot: 'close', mood: 'amused' }],
      ['All four thousand', { shot: 'close', mood: 'worried' }], ['You mean it', { shot: 'two', mood: 'proud', van: OFF }], ['Got there', { shot: 'close', mood: 'warm', wait: 0.6 }],
    ],
    after: { 0: [seen({ from: 'road' }, 2.5)], 2: [seen({ from: 'road' }, 2.5)] },
  },
  'jet-key': {
    light: 'grey', there: [JET], opens: { ...OFF, from: 'road' }, ways: [
      ['The hat is still', { from: 'behind', mood: 'tired', van: { shelf: true } }], ['He has written again', { from: 'glass', mood: 'tired' }],
      ['Tomorrow you have', { shot: 'two', mood: 'plain' }],
      ['You can know why', { shot: 'close', mood: 'quiet' }],
      ['The other goes', { from: 'road', mood: 'quiet' }],
      ['I count you round', { shot: 'close', mood: 'worried' }],
      ['I have been frightened', { shot: 'over', mood: 'sad', wait: 0.6 }],
      ['Rain. Four in', { shot: 'insert', prop: 'page', mood: 'quiet', van: { does: 'park', hands: { chauffeur: 'page' } } }], ['You know that story', { shot: 'close', mood: 'warm' }], ['No, take it', { shot: 'you', mood: 'warm', van: { hands: { you: 'page' } } }],
      ['Watch. Then', { shot: 'close', mood: 'worried' }], ['I will watch one', { shot: 'two', mood: 'quiet' }], ['And on the way home', { shot: 'close', mood: 'dry' }],
      ['It was no trouble', { shot: 'close', mood: 'sad' }], ['Ask somebody who', { shot: 'two', mood: 'tired', van: { does: 'slow' } }],
    ],
    after: { 0: [{ who: 'you', text: '', shot: 'insert', prop: 'page', van: { hold: 3.5 } }] },
  },
};

/** Whether there is a way to play this one in the van. */
export const onTheRoad = (id: string): boolean => id in SETS;

/** What is said, with what goes with it. A line nobody thought about is looked at like any other. */
export function onRoad(id: string, text: string): Line[] {
  const { ways } = SETS[id];
  return breaths(text).map((t) => {
    // What she says about last time can share a breath with what comes next. The first of the two is looked at, and what changes hands does so for both.
    const found = ways.filter(([words]) => t.includes(words)).sort((a, b) => t.indexOf(a[0]) - t.indexOf(b[0])).map(([, w]) => w), { from, shot, van: _, ...rest } = found[0] ?? {};
    const van = found.some((w) => w.van) ? Object.assign({}, ...found.map((w) => w.van)) as Van : undefined;
    return { who: JET, text: t, shot: shot ?? 'close', ...rest, ...((from || van) && { van: { ...van, ...(from && { from }) } }) };
  });
}
export const afterwards = (id: string, answer: number): readonly Line[] => SETS[id].after?.[answer] ?? [];

export function roadScene(moment: StoryMoment, caption: string): Scene {
  const id = moment.event.id, { light, there, opens } = SETS[id], lines = onRoad(id, moment.text);
  // The first line is in the picture that was there while the place was named.
  lines[0] = { ...lines[0], van: { ...opens, ...lines[0].van, hands: { ...opens.hands, ...lines[0].van?.hands } } };
  return {
    id, set: 'van', light, caption, there, slips: moment.slips,
    beats: [...lines, { ask: moment.choices.map((c) => ({ say: c.text, ...(c.hint && { hint: c.hint }), then: [] })) }],
  };
}
/** What an answer leads to: her reply, and what is seen of the road after it. */
export const roadReply = (id: string, answer: number, reply: string): Line[] => [...onRoad(id, reply), ...afterwards(id, answer)];
