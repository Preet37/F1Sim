import type { Mood } from '../story/types';
import type { Career } from './Career';
import { engineersPick } from './Advice';
import type { DepartmentId } from './MyTeam';

/**
 * The people who run the departments, and what they say.
 *
 * They are made up. Every line is a whole sentence with no name and no number in it, so it
 * can be recorded once; the figures stand beside it on the screen. Teo Lindqvist, the chief
 * designer from the story, is above all four of them.
 */
export type HeadId = DepartmentId;

export interface Head { id: HeadId; name: string; role: string; portrait: string; voice: string }

export const HEADS: Record<HeadId, Head> = {
  aero: { id: 'aero', name: 'Sumi Hartog', role: 'Head of aerodynamics', portrait: 'f3', voice: 'sumi' },
  chassis: { id: 'chassis', name: 'Dele Morgan', role: 'Head of the chassis', portrait: 'm5', voice: 'dele' },
  powertrain: { id: 'powertrain', name: 'Anselm Kreutz', role: 'Head of engines', portrait: 'm9', voice: 'anselm' },
  durability: { id: 'durability', name: 'Morag Tennant', role: 'Head of testing', portrait: 'f10', voice: 'morag' },
};
export const HEAD_IDS = Object.keys(HEADS) as HeadId[];

/** What they can be talking about. The first four are reasons for what they want to build. */
export type Topic = 'soon' | 'value' | 'big' | 'opens'
  | 'hello' | 'ready' | 'failed' | 'moved' | 'busy' | 'hours' | 'broke' | 'cap' | 'mood';

type Way = readonly [Mood, string];

/** The number one thing about each of them is in `cast.ts`, beside their voice. */
export const SAYS: Record<HeadId, Partial<Record<Topic, readonly Way[]>>> = {
  aero: {
    hello: [['warm', 'Sumi Hartog. I look after the wind tunnel. I do not like guessing, so I measure everything.']],
    soon: [['plain', 'This one is small. I have already tested it twice, and it works.']],
    value: [['plain', 'I compared everything we could build. Nothing else gives this much speed for the money.']],
    big: [['proud', 'This is the big one. It takes a long time, so let us start today.']],
    opens: [['plain', 'This part is not the fastest I have. But the best ones only work after it.']],
    ready: [['proud', 'It is on the car, and the numbers are exactly what I promised.'], ['amused', 'The new part works. I checked it three times, because it looked too good.']],
    failed: [['sad', 'The tunnel said yes, and the check said no. I am sorry.'], ['hard', 'The part has failed. I know why, and I will not make that mistake again.']],
    moved: [['proud', 'The new tunnel is open. It is bigger, it is faster, and it is mine.']],
    busy: [['dry', 'We are in the tunnel day and night. Please do not ask me if it is ready.']],
    hours: [['hard', 'We have used all our tunnel hours. The rules say stop, so I have to stop.']],
    broke: [['worried', 'I have a very good idea and no money to build it. Call me when that changes.']],
    cap: [['worried', 'We are at the spending limit. One more part, and the inspectors will come.']],
    mood: [['tired', 'My people are tired, and tired people make mistakes. Come and see them.']],
  },
  chassis: {
    hello: [['laugh', 'Dele Morgan. I used to build rally cars in a shed. This is a much nicer shed.']],
    soon: [['warm', 'It is a quick job, and you will feel it in the first slow corner.']],
    value: [['warm', 'If it were my money, I would buy this one. It does a lot, and it does not cost much.']],
    big: [['proud', 'This is a big job. New drawings, new everything. But the car will be a different animal.']],
    opens: [['amused', 'This one is boring, I know. But I need it before I can build the good stuff.']],
    ready: [['laugh', 'It is on, and it fits. You will like this one in the slow corners.'], ['proud', 'Done! The whole workshop stayed late to see it go on the car.']],
    failed: [['sad', 'It cracked on the test bench. Better there than with you in it.'], ['sad', 'I am sorry, boss. It did not pass, and the money is gone.']],
    moved: [['laugh', 'We are in the new hall. I got lost twice this morning. I love it.']],
    busy: [['amused', 'We are building it now. Mind the floor, it is wet.']],
    broke: [['worried', 'The cupboard is empty. I can fix things, but I cannot build anything new.']],
    cap: [['worried', 'We have almost spent what the rules allow. After this, it gets expensive.']],
    mood: [['tired', 'They are good people, but they are fed up. Bring cake. I am serious.']],
  },
  powertrain: {
    hello: [['dry', 'Kreutz. Engines. The rest of the car is only there to carry them.']],
    soon: [['dry', 'A small change. It will be ready soon, and it will not break.']],
    value: [['plain', 'This is the best power for the price. I have done the sums on paper.']],
    big: [['proud', 'It is a lot of work, and it will be late. It will also be the best thing I have built.']],
    opens: [['dry', 'First this, then the interesting part. You do not put the roof on before the walls.']],
    ready: [['proud', 'It runs. Listen to it on the straight. You will hear the difference.'], ['dry', 'The new part is in the car. It was ready on the day I said, as always.']],
    failed: [['hard', 'It broke on the test stand. It was a very expensive noise.'], ['hard', 'The part is no good. I will not put it in a car with my name on it.']],
    moved: [['amused', 'The new test stand is running. The neighbours have already called.']],
    busy: [['warm', 'It is on the test stand. It is loud, and I am happy.']],
    broke: [['dry', 'There is no money. An engine does not run on hope. I have tried.']],
    cap: [['worried', 'The limit is nearly reached. We can go over it, and then we can pay for it twice.']],
    mood: [['sad', 'Nobody sings in my workshop any more. They need to see you.']],
  },
  durability: {
    hello: [['dry', 'Morag Tennant. I break things for a living, so that they do not break on Sunday.']],
    soon: [['plain', 'It is a wee job. Do it now, and that is one thing less to go wrong.']],
    value: [['plain', 'Races are lost in the garage. This saves more of them than anything else at the price.']],
    big: [['hard', 'This is slow, and it costs a lot. So does stopping at the side of the track.']],
    opens: [['plain', 'Start with this one. Until it is done, I am only guessing at the rest.']],
    ready: [['proud', 'It is done. I tried to break it for a week, and I could not.'], ['amused', 'It is on the car. I still do not trust it, but I never trust anything.']],
    failed: [['dry', 'It broke. I said that it might. I take no pleasure in being right.'], ['dry', 'That one is for the bin. At least we know now, and not on the last lap.']],
    moved: [['amused', 'The new test house is open. We have broken three things already.']],
    busy: [['plain', 'It has been shaking for two days. If it lives until Friday, you can have it.']],
    broke: [['worried', 'There is no money for tests. So the car will do the testing, on Sunday.']],
    cap: [['dry', 'We are close to the spending limit. Fines do not make a car stronger.']],
    mood: [['worried', 'My team has stopped complaining. That is when I start to worry.']],
  },
};

/** What the chief designer says about them. */
export const TEO_SAYS = {
  over: ['amused', 'These four know more than I do. I draw the car, and they tell me why it will not work.'],
  idle: ['warm', 'Everybody is free today. That never happens. Give them something to do.'],
} as const satisfies Record<string, Way>;

/** Something a head came to tell the owner, kept until it was heard. */
export interface HeadNews { from: HeadId; kind: 'ready' | 'failed' | 'moved'; what: string; lapS?: number; season: number; round: number }

/** As many as anybody wants to hear after coming back from a holiday. */
export const NEWS_KEPT = 4;

export function lineOf(id: HeadId, topic: Topic, n = 0): { text: string; mood: Mood } | null {
  const ways = SAYS[id][topic];
  if (!ways) return null;
  const [mood, text] = ways[Math.abs(n) % ways.length];
  return { mood, text };
}

/** Teo comes in the first season, and can leave. */
export function teoIsHere(career: Career): boolean {
  const n = career.state.narrative;
  return n.firedEvents.some((k) => k.startsWith('hire-box')) && !n.flags['teo-gone'];
}

/** Under this a department says so. The price and the risk are both well up by then. */
export const LOW_MOOD = 35;

/** What a head has to say today, and what it is about. */
export function headToday(career: Career, id: HeadId): { topic: Topic; text: string } | null {
  const t = career.myTeam, say = (topic: Topic): { topic: Topic; text: string } | null => {
    const l = lineOf(id, topic, career.round);
    return l && { topic, text: l.text };
  };
  if (!t) return null;
  if (!t.met?.includes(id)) return say('hello');
  const dept = t.departments[id];
  // Nothing can start before there is a test house.
  if (dept.level < 1) return t.works?.some((w) => w.department === id) ? null : say('opens');
  if (t.projects.some((p) => p.department === id)) return say('busy');
  if (t.developmentBanRounds > 0) return null;
  const pick = engineersPick(career, id);
  if (pick) return say(dept.morale < LOW_MOOD ? 'mood' : pick.reason);
  const least = career.quoteProject(id, 'refinement');
  if (!career.hoursFor(least.use)) return say('hours');
  return say(career.capHeadroomUsd() < least.costUsd ? 'cap' : 'broke');
}
