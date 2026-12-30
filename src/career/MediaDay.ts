import { getCircuit } from '../data/tracks/circuits';
import type { Career } from './Career';
import type { PressQuestionText } from './PressRoom';
import type { ReporterId } from './Reporters';
import { airedThisSeason, type Tone } from './Said';
import { mainRival } from './Goals';

/**
 * Thursday: the press conference before a weekend.
 *
 * Nobody is out of breath and nothing has happened yet. The driver sits behind
 * a table in clean clothes, somebody from the circuit runs it, and people put
 * their hands up. So the questions are about what is coming, and the answers
 * are the ones that people get reminded of on Sunday.
 *
 * None of them has a name or a number in it: all of it is said out loud.
 */

type Effect = { label: string; value: number };
interface About { first: boolean; last: boolean; late: boolean; led: boolean; good: boolean; bad: boolean; out: boolean; wet: boolean; fast: boolean; tight: boolean; heat: boolean; owner: boolean; won: boolean; rookie: boolean }
export interface Thursday { id: string; by: ReporterId; when: (f: About) => boolean; text: string; answers: [Tone, string, ...Effect[]][] }

const T = (value: number): Effect => ({ label: 'Trust', value });
const F = (value: number): Effect => ({ label: 'Fan rating', value });
const P = (value: number): Effect => ({ label: 'Pressure', value });
const R = (value: number): Effect => ({ label: 'Rivalry', value });
const M = (value: number): Effect => ({ label: 'Team morale', value });

/** What the person with the microphone on the stage says. */
export const WELCOME = {
  open: 'Good afternoon, and welcome to the press conference. We will go straight to the floor. First hand up, please.',
  close: 'That is all we have time for. Thank you, and have a good weekend.',
} as const;

export const THURSDAY: readonly Thursday[] = [
  { id: 'thu-first', by: 'hanne', when: (f) => f.first, text: 'It is the first race of the year. What have you changed over the winter?',
    answers: [['warm', 'My coffee, my neck, and how long I listen before I speak. The last one is new.', F(3), T(2)],
      ['cool', 'We changed what the data told us to change.', P(-3)],
      ['hot', 'My mind about finishing second.', F(3), P(4)]] },
  { id: 'thu-rookie', by: 'wren', when: (f) => f.rookie && f.first, text: 'It is your first race here, and it is my first one too. Are you nervous?',
    answers: [['warm', 'Yes. Shall we both pretend that we are not?', F(5), P(-2)],
      ['cool', 'I have done this before, on smaller tracks. The kerbs are the same colour.', P(-3)],
      ['sharp', 'I was not. Then you asked.', F(3)]] },
  { id: 'thu-last', by: 'hanne', when: (f) => f.last, text: 'This is the last one of the year. What do you want from it?',
    answers: [['warm', 'A clean race, and a long dinner with everybody who built this car.', M(5)],
      ['cool', 'The same as the first one. Points, and no mistakes.', P(-3)],
      ['hot', 'I want them to have to wait all winter to beat me.', F(4), P(4)]] },
  { id: 'thu-won', by: 'pike', when: (f) => f.won, text: 'You won the last one. So is anything less than that a bad weekend now?',
    answers: [['warm', 'No. A bad weekend is one where nobody learns anything.', T(3), M(2)],
      ['cool', 'It starts at nothing again tomorrow.', P(-3)],
      ['hot', 'Yes.', F(3), P(5)]] },
  { id: 'thu-good', by: 'hanne', when: (f) => f.good, text: 'You come here in good form. How do you keep hold of it?',
    answers: [['warm', 'By not looking straight at it. The team does the looking.', T(3), M(3)],
      ['cool', 'Sleep, and the same breakfast.', P(-4)],
      ['sharp', 'By letting other people worry about it.', R(4), F(2)]] },
  { id: 'thu-bad', by: 'pike', when: (f) => f.bad, text: 'The last few races have not gone your way. Is there a plan, or is there only hope?',
    answers: [['warm', 'There is a plan. It has a lot of people\'s names on it, and mine is one of them.', M(5), T(2)],
      ['cool', 'A plan. You will see it on Sunday.', P(-1)],
      ['hot', 'There was never any hope. Hope is for people without a plan.', F(4), P(3)]] },
  { id: 'thu-out', by: 'wren', when: (f) => f.out, text: 'You did not finish the last race. When you get in the car tomorrow, do you think about it?',
    answers: [['warm', 'For one lap. After that there is not any room.', F(3), P(-2)],
      ['cool', 'They fixed it. I have read the whole report.', T(4), P(-2)],
      ['sharp', 'I had stopped. Thank you.', F(3)]] },
  { id: 'thu-led', by: 'pike', when: (f) => f.led, text: 'You arrive as the championship leader. Do you race to win, or do you race not to lose?',
    answers: [['warm', 'I race the way that got us here. We would feel silly doing anything else.', T(3), M(3)],
      ['cool', 'I race whoever is next to me.', P(-3)],
      ['hot', 'To win. The other one is for people who own a calculator.', F(4), P(4)]] },
  { id: 'thu-late', by: 'hanne', when: (f) => f.late, text: 'There are not many races left. Does the car feel any heavier?',
    answers: [['warm', 'A little. Then I shut the visor, and it is only a car.', F(4), P(-3)],
      ['cool', 'It weighs what it weighs. We check.', P(-3)],
      ['hot', 'I hope that theirs does.', R(6), P(2)]] },
  { id: 'thu-heat', by: 'pike', when: (f) => f.heat, text: 'You and a certain other driver have not been very friendly. Have you spoken since the last race?',
    answers: [['warm', 'We said good morning at the coffee machine. It was a good start.', R(-7), F(2)],
      ['cool', 'We speak on the track.', P(-1)],
      ['hot', 'No. I have nothing to add.', R(8), F(3)]] },
  { id: 'thu-wet', by: 'wren', when: (f) => f.wet, text: 'They say that it might rain. Do you want it to?',
    answers: [['warm', 'I always want it to. Ask me again when I cannot see anything.', F(4)],
      ['cool', 'It rains on everybody.', P(-3)],
      ['hot', 'Yes. It shows who is driving.', F(3), P(3)]] },
  { id: 'thu-fast', by: 'wren', when: (f) => f.fast, text: 'This is a very fast circuit. Is there a corner here that frightens you?',
    answers: [['warm', 'There is one. I am not going to say which, because my mother reads this.', F(6)],
      ['cool', 'It has my attention. That is not the same as fear.', P(-2)],
      ['sharp', 'Only the one into this room.', F(4)]] },
  { id: 'thu-tight', by: 'hanne', when: (f) => f.tight, text: 'It is hard to pass here. Is the weekend over if Saturday goes wrong?',
    answers: [['warm', 'No. We have two people on the pit wall who do nothing else but find another way past.', T(3), M(3)],
      ['cool', 'It gets longer. It is not over.', P(-2)],
      ['hot', 'It is hard for other people to pass here.', F(3), P(3), R(3)]] },
  { id: 'thu-owner', by: 'hanne', when: (f) => f.owner, text: 'You own the team, and tomorrow you drive for it. Which of the two of you slept last night?',
    answers: [['warm', 'The driver. The owner was up doing the wages.', M(5), F(3)],
      ['cool', 'Both. It is the same bed.', P(-3)],
      ['sharp', 'Neither. Somebody rang me about a story in your paper.', F(3)]] },
  { id: 'thu-goal', by: 'hanne', when: () => true, text: 'What would make you happy on Sunday evening?',
    answers: [['warm', 'Everybody back in one piece, and somebody spilling something on the engineer.', M(4), F(2)],
      ['cool', 'To have used everything the car had.', P(-2)],
      ['hot', 'The heavy one. The trophy in the middle.', F(4), P(5)]] },
  { id: 'thu-learn', by: 'wren', when: () => true, text: 'What is the first thing you do when you get to a circuit?',
    answers: [['warm', 'I walk it. It takes an hour, and I always find a corner that I have been doing wrong.', T(3), F(2)],
      ['cool', 'I find the engineers. Then I find the coffee.', M(2), P(-2)],
      ['sharp', 'I look for somewhere to hide from this.', F(4)]] },
  { id: 'thu-car', by: 'pike', when: () => true, text: 'Be honest. Is the car good enough?',
    answers: [['warm', 'It is better than it was, and the people who build it have not been home much.', M(6), T(3)],
      ['cool', 'Ask me on Saturday. Then I will know.', P(-2)],
      ['hot', 'I am good enough. We will see about the car.', T(-5), F(4)]] },
  { id: 'thu-mate', by: 'pike', when: (f) => !f.owner, text: 'If you and your team-mate get to the first corner together, who lifts?',
    answers: [['warm', 'We have talked about it. We would both like a car on Monday.', T(5)],
      ['cool', 'Whoever is behind.', P(-1), F(2)],
      ['hot', 'I have never seen where that pedal is.', T(-4), F(5)]] },
  { id: 'thu-routine', by: 'hanne', when: () => true, text: 'Do you still enjoy Thursdays?',
    answers: [['warm', 'I do today. It is quiet, and nobody has beaten me yet.', F(4), P(-2)],
      ['cool', 'They are part of the job. I like the next three days more.', P(-2)],
      ['sharp', 'I enjoy the end of them.', F(3)]] },
  { id: 'thu-kids', by: 'wren', when: () => true, text: 'There are children by the gate who have been there since six o\'clock. What do you say to them?',
    answers: [['warm', 'I ask them what they would do in turn one. Last year one of them was right.', F(7)],
      ['cool', 'I say thank you, and I sign everything.', F(4)],
      ['sharp', 'I ask if any of them can drive on Sunday. In case.', F(5)]] },
];

function about(career: Career): About {
  const s = career.state, round = career.round, all = career.calendar.length, me = s.playerDriverId;
  const past = s.season.tiers[s.tier].results, before = past[past.length - 1];
  const form = past.slice(-3).map((r) => (r.retired.includes(me) ? 0 : r.order.indexOf(me) + 1));
  const here = getCircuit(career.currentCircuitId), rival = mainRival(s);
  return {
    first: round === 0, last: round === all - 1, late: round >= all - 5 && round < all - 1, led: round > 2 && career.championshipPosition === 1,
    won: !!before && form[form.length - 1] === 1, out: !!before && before.retired.includes(me),
    good: form.length === 3 && form.every((p) => p > 0 && p <= 6), bad: form.length === 3 && form.every((p) => p === 0 || p > 10),
    wet: here.rainChance >= 0.3, fast: ['monza', 'spa', 'silverstone', 'suzuka', 'jeddah', 'redbullring'].includes(here.id), tight: ['monaco', 'hungaroring', 'singapore', 'zandvoort', 'imola'].includes(here.id),
    heat: (rival?.heat ?? 0) >= 45, owner: !!s.team, rookie: s.history.length === 0,
  };
}

/** Every other weekend, and always before the first and the last race of a season. */
export function onThursday(career: Career): boolean {
  if (career.seasonComplete || career.state.endedReason) return false;
  const { round } = career;
  return (round % 2 === 0 || round === career.calendar.length - 1) && !airedThisSeason(career.state).includes('thursday-' + round);
}

export interface RoomQuestion extends PressQuestionText { by: ReporterId }

/** Three questions, from three people. Marks the weekend as done, whatever is answered. */
export function thursdayQuestions(career: Career): RoomQuestion[] {
  const used = airedThisSeason(career.state), f = about(career), rng = career.chance('thursday');
  used.push('thursday-' + career.round);
  const out: Thursday[] = [];
  const open = THURSDAY.filter((q) => q.when(f)), fresh = open.filter((q) => !used.includes(q.id));
  // What is special about this weekend first. The last six can be asked any week.
  const special = fresh.filter((q) => THURSDAY.indexOf(q) < THURSDAY.length - 6), rest = fresh.filter((q) => !special.includes(q)).sort(() => rng.next() - 0.5);
  for (const q of [...special, ...rest, ...open]) if (out.length < 3 && !out.includes(q) && !out.some((x) => x.by === q.by)) out.push(q);
  used.push(...out.map((q) => q.id).filter((id) => !used.includes(id)));
  return out.map((q) => ({
    id: q.id, by: q.by, text: q.text,
    answers: q.answers.map(([tone, text, ...effects], i) => ({
      id: q.id + '-' + i, tone, text,
      // Somebody else's team has no morale you can move, but it does hear what you say about it.
      effects: career.state.team ? effects : effects.flatMap((e) => (e.label !== 'Team morale' ? [e] : effects.some((x) => x.label === 'Trust') ? [] : [{ ...e, label: 'Trust' }])),
    })),
  }));
}
