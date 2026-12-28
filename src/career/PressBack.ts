import type { Asked, Facts } from './PressRoom';
import type { Said } from './Said';

/**
 * Questions that only exist because of something the player said before.
 *
 * `from` finds the thing in what was said this season, and the question reads it
 * back word for word. {quote} is what was said, {place} is where, {posth} is
 * today. Each is asked once a season at most.
 */

export interface Back extends Omit<Asked, 'about' | 'when' | 'once'> {
  /** The older remark this is about, and what has to be true today. */
  from: (q: Said, f: Facts) => boolean;
  /** Races that have to go by first. One is the very next race. */
  after?: number;
}

const T = (value: number) => ({ label: 'Trust', value });
const F = (value: number) => ({ label: 'Fan rating', value });
const P = (value: number) => ({ label: 'Pressure', value });
const R = (value: number) => ({ label: 'Rivalry', value });
const M = (value: number) => ({ label: 'Team morale', value });
const N = (value: number) => ({ label: 'Reputation', value });

const is = (q: Said, ...ids: string[]): boolean => ids.includes(q.id);

export const PRESS_BACK: readonly Back[] = [
  // --- You made it sound easy ------------------------------------------------------
  { id: 'back-easy', from: (q, f) => q.kind === 'boast' && q.pos > 0 && f.pos >= q.pos + 6,
    text: '{In} you told us, "{quote}" Today you finished {posth}. Which one was wrong?',
    answers: [['warm', 'The first one. I was showing off. I would like it back, please.', F(4), P(-2)],
      ['cool', 'Neither. That was that day and this is this one.', P(-1)],
      ['hot', 'Today was wrong. Come to the next one.', F(3), P(4)]] },
  { id: 'back-again', from: (q, f) => q.kind === 'boast' && f.pos === 1,
    text: '{In} you told us, "{quote}" We thought it was a joke, and today you won. Should we have been writing this down?',
    answers: [['warm', 'Please do not. My engineer reads it out to me.', F(4), T(2)],
      ['cool', 'You are paid to write things down. I thought that you were.', P(-2)],
      ['hot', 'Write it bigger this time.', F(4), P(3), R(4)]] },
  { id: 'back-same', from: (q, f) => q.kind === 'boast' && f.pos === 0 && !f.dsq,
    text: '{In} you told us, "{quote}" Today you did not reach the flag. How does it sound to you now?',
    answers: [['warm', 'Like somebody I would not like to sit next to.', F(5), P(-2)],
      ['cool', 'It sounds like a sunny day.', P(-1)],
      ['hot', 'It sounds right. The car did not hear it.', T(-4), F(3)]] },

  // --- You put it on the team, or you thanked them --------------------------------------
  { id: 'back-blame', from: (q, f) => q.kind === 'blame' && f.pos > 0 && f.over >= 2,
    text: '{In} you said this about the team: "{quote}" Today you finished {posth}, and nobody expected that from that car. Have you spoken to them?',
    answers: [['warm', 'I have. I took a cake. They made me cut it.', T(5), M(5)],
      ['cool', 'We speak every day. Most of it is numbers.', P(-2)],
      ['sharp', 'Something worked, did it not?', T(-3), F(3)]] },
  { id: 'back-crew', from: (q, f) => q.kind === 'crew' && f.pos === 0 && !f.dsq,
    text: '{In} you thanked the crew. "{quote}" Today the car did not get to the end. Would you still say it?',
    answers: [['warm', 'I would say it louder. They will be here until two tonight, and I will not.', T(5), M(6)],
      ['cool', 'I would say it after I have seen what broke.', P(-1)],
      ['hot', 'Ask me when I have stopped walking.', T(-4), P(2)]] },
  { id: 'back-own', from: (q, f) => is(q, 'pts-under-0') && f.pos > 0,
    text: '{In} you told us that it was your fault and that the car was fine. Nobody says that in here. Has anybody asked you to stop?',
    answers: [['warm', 'My manager did. I told him that it was my fault.', F(5), T(3)],
      ['cool', 'It is quicker. You all go home sooner.', P(-3)],
      ['sharp', 'You should try it. Your paper had me in the wrong car once.', F(4)]] },
  { id: 'back-tyre', from: (q, f) => is(q, 'pts-wet-2') && f.wet && f.pos > 0,
    text: 'The last time that it rained, {in}, you said, "{quote}" It rained again today. Was it the right tyre this time?',
    answers: [['warm', 'It was. I asked twice. They told me to drive the car.', T(4), F(3)],
      ['cool', 'It was round and it was wet. We finished on it.', P(-2)],
      ['sharp', 'Nearly.', T(-2), F(2)]] },

  // --- You promised ------------------------------------------------------------------------
  { id: 'back-first', from: (q, f) => is(q, 'goal-year-2') && f.table >= 5 && f.round >= 5, after: 3,
    text: 'Early in the season I asked you what a good year looks like, and you said one word. "{quote}" You are number {table} in the championship. Would you like another word?',
    answers: [['warm', '"Sorry." No. "Patience." I will take patience.', F(5), P(-3)],
      ['cool', 'It is the same word. It is only further away.', P(1), N(1)],
      ['hot', '"Next."', F(3), P(4)]] },
  { id: 'back-yes', from: (q, f) => is(q, 'goal-year-2') && f.table === 1 && f.round >= 4, after: 3,
    text: 'Early in the season you told us what a good year would be. "{quote}" You lead the championship. Did you know something?',
    answers: [['warm', 'I knew that there were a lot of races left to be wrong in. There still are.', F(4), P(-2)],
      ['cool', 'I knew the question was coming. I did not know the answer.', N(2)],
      ['hot', 'Yes.', F(3), P(3)]] },
  { id: 'back-number', from: (q, f) => is(q, 'riv-ahead-count-2') && f.rivalAhead === false && f.pos > 0,
    text: '{In} you told us that you know how often {rival} has beaten you. "{quote}" You were ahead today. What is the number now?',
    answers: [['warm', 'One better than it was. I rang the man who counts. He had already rung me.', F(5), R(-2)],
      ['cool', 'You keep count. You told me so.', P(-2)],
      ['hot', 'Not small enough.', R(7), P(2)]] },

  // --- You had a go at somebody --------------------------------------------------------------
  { id: 'back-mock', from: (q, f) => q.kind === 'mock' && !!q.about && f.rivalId === q.about && f.rivalAhead === true,
    text: '{In} you were asked about {rival}, and you said, "{quote}" Today {rival} finished ahead of you. Would you like to add to it?',
    answers: [['warm', 'Only this. It was a good drive, and I should talk less.', R(-6), F(4)],
      ['cool', 'No. It was said on a different day.', P(-1)],
      ['hot', 'Yes. There is another race.', R(9), P(3)]] },
  { id: 'back-kind', from: (q, f) => q.kind === 'kind' && !!q.about && f.rivalId === q.about && f.heat >= 45,
    text: '{In} you were very nice about {rival}. "{quote}" There has been some paint swapped since. Is that still how you feel?',
    answers: [['warm', 'It is. You can like somebody and still want the corner.', R(-5), N(2)],
      ['cool', 'I feel the same. I leave a bit more room, that is all.', P(-2)],
      ['hot', 'I was being polite.', R(8), F(3)]] },
  { id: 'back-mate', from: (q, f) => is(q, 'mate-behind-2') && f.mateAhead === true && f.pos > 0,
    text: '{In} we asked if this team has a number one, and you said, "{quote}" Today {teammate} finished ahead of you. So I will ask the question again.',
    answers: [['warm', 'And I will give you a better answer. There are two of us, and today I was the other one.', T(5), F(3)],
      ['cool', 'It is on the timing screen. It moves.', P(-1)],
      ['hot', 'Today does not count.', T(-4), F(2), P(2)]] },
  { id: 'back-machine', from: (q, f) => is(q, 'mate-ahead-2') && f.mateAhead === false && f.pos > 0,
    text: '{In} {teammate} beat you, and you said, "{quote}" Today you beat {teammate}. Was it the same machinery this time?',
    answers: [['warm', 'It was the same both times. I was cross. I have said so to the people who build them.', T(6), M(5)],
      ['cool', 'You would have to ask somebody with a spanner.', P(-1)],
      ['sharp', 'Today it was.', T(-3), F(3)]] },

  // --- You made us laugh, and we remember ---------------------------------------------------------
  { id: 'back-tired', from: (q) => is(q, 'heat-2'),
    text: '{In} I said that you looked tired, and you said, "{quote}" So I did. Ten laps, in a hired kart. I cannot turn my head. How do you do this every week?',
    answers: [['warm', 'Badly, for the first ten years. Put some ice on it. Did you enjoy it?', F(6), P(-3)],
      ['cool', 'Neck exercises. I will send you the sheet.', F(3)],
      ['sharp', 'What was your lap time?', F(5)]] },
  { id: 'back-dayoff', from: (q) => is(q, 'pod-upset-0'),
    text: '{In} you were on the podium, and you told us that you had promised the car a day off. Did it get one?',
    answers: [['warm', 'It did. It spent it in pieces on the floor. It seemed happy.', F(5)],
      ['cool', 'The crew did not. You could put that in.', M(4), T(2)],
      ['sharp', 'It is a car.', F(4)]] },
  { id: 'back-flat', from: (q) => is(q, 'step-f2-2'), after: 1,
    text: '{In} we talked about Formula 2, and you said, "{quote}" You are number {table} in the championship. Have you found a flat?',
    answers: [['warm', 'I found one with a very small kitchen. It is still there if I do not go up.', F(5)],
      ['cool', 'I have stopped looking. I am driving instead.', P(-3)],
      ['hot', 'I have paid the deposit.', F(3), P(5)]] },
  { id: 'back-next', from: (q, f) => is(q, 'out-again-2') && f.pos > 0,
    text: '{In} I asked how much patience you had left, and you said, "{quote}" This is the next question. How much now?',
    answers: [['warm', 'A little more. You waited for the answer, so you clearly had some to lend.', F(5), T(2)],
      ['cool', 'We finished today. That helps.', P(-3)],
      ['sharp', 'You had to wait, and I had to walk back. Shall we call it even?', F(4), P(-1)]] },
  { id: 'back-head', from: (q, f) => is(q, 'pts-none-2') && f.scored,
    text: '{In} I asked if there was anything to take home, and you said, "{quote}" Today you have points. How is the head?',
    answers: [['warm', 'Much better. I recommend points. You can get them on a Sunday without a prescription.', F(5)],
      ['cool', 'Clear, thank you.', P(-3)],
      ['sharp', 'It was fine until I came in here.', F(3)]] },
  { id: 'back-last', from: (q, f) => is(q, 'advice-0') && f.last,
    text: '{In} we asked what you would tell a child at home, and you said, "{quote}" You were last today. So?',
    answers: [['warm', 'I checked. I am still here. It is very good advice and I do not enjoy it.', F(7), P(-4)],
      ['cool', 'Somebody has to be. I had said so in public.', F(3), N(1)],
      ['sharp', 'I meant the children.', F(5)]] },
  { id: 'back-sunday', from: (q) => is(q, 'dsq-2'), after: 1,
    text: '{In} you said this about the stewards: "{quote}" Have they forgiven you?',
    answers: [['warm', 'One of them held a door open for me. I walked through it very slowly.', F(5), N(1)],
      ['cool', 'They do not do forgiving. They do rules. That is fair.', N(3)],
      ['sharp', 'I have not asked. I have been busy on Sunday evenings.', F(4)]] },
];

/** For somebody who has walked past everybody, three races or more in a row. */
export const PRESS_SILENT: Omit<Back, 'from'> = {
  id: 'back-quiet',
  text: 'You have gone home {silent} times in a row without a word to anybody in here. We have started to make things up about the weather. What did you want to say?',
  answers: [['warm', 'That I was tired, and that it was never about you. How has the weather been?', F(6), P(-3)],
    ['cool', 'Nothing. That is why I went home.', P(-2)],
    ['hot', 'I will say it on the track. You will hear it from here.', F(4), P(4)]],
};
