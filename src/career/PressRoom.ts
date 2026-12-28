import { getCircuit } from '../data/tracks/circuits';
import type { Career } from './Career';
import { mainRival } from './Goals';
import { PRESS_BACK, PRESS_SILENT } from './PressBack';
import { airedThisSeason, saidThisSeason, type Said, type Tone } from './Said';
import { ordinal } from './story/facts';
import { sortedStandings, type RoundResult } from './Season';
import { TIER_CAR, findDriver, findTeam } from './World';

/**
 * What the room asks after a race.
 *
 * Every question belongs to something that happened: a win from the back, a
 * teammate in front, a third retirement. Questions already asked this season
 * are held back until the room runs out of new ones.
 */

type Effect = { label: string; value: number };

export interface Facts {
  /** 0 when the player did not finish. */
  pos: number;
  out: boolean;
  dsq: boolean;
  expected: number;
  /** Places better than the car, negative for worse. */
  over: number;
  wet: boolean;
  pole: boolean;
  fastest: boolean;
  scored: boolean;
  /** Finishes for the player this season, latest last; 0 for a retirement. */
  form: number[];
  table: number;
  /** Points behind the leader, or ahead of second when leading. */
  gap: number;
  left: number;
  round: number;
  mateAhead: boolean | null;
  rivalAhead: boolean | null;
  rivalId?: string;
  /** The last car to reach the flag. */
  last: boolean;
  heat: number;
  owner: boolean;
  tier: string;
  pressure: number;
  fans: number;
  contractUp: boolean;
  trust: number;
  /** Something the story has done, or a scene that has been played. */
  story: (id: string) => boolean;
}

export interface Asked {
  id: string;
  /** About the race just run, or about everything else. */
  about: 'race' | 'season';
  when: (f: Facts) => boolean;
  /** Only ever asked once. */
  once?: true;
  text: string;
  answers: [Tone, string, ...Effect[]][];
}

const T = (value: number): Effect => ({ label: 'Trust', value });
const F = (value: number): Effect => ({ label: 'Fan rating', value });
const P = (value: number): Effect => ({ label: 'Pressure', value });
const R = (value: number): Effect => ({ label: 'Rivalry', value });
const M = (value: number): Effect => ({ label: 'Team morale', value });
const N = (value: number): Effect => ({ label: 'Reputation', value });

export const PRESS_QUESTIONS: readonly Asked[] = [
  // --- Winning ------------------------------------------------------------------
  { id: 'won-led', about: 'race', when: (f) => f.pos === 1 && f.pole, text: 'Pole on Saturday, the win on Sunday. Was there a moment you thought it might get away?',
    answers: [['warm', 'About forty of them. The pit wall talked me through every one.', T(3), M(3)],
      ['cool', 'No. We did the work on Friday.', P(-3)],
      ['hot', 'Only when I got bored.', F(3), R(4)]] },
  { id: 'won-charge', about: 'race', when: (f) => f.pos === 1 && !f.pole, text: 'You did not start at the front and you finished there. Where was that race won?',
    answers: [['warm', 'In the pit lane. The crew gave me clean air and I just had to use it.', T(3), M(4)],
      ['cool', 'Lap by lap. There was no one big move.', P(-2)],
      ['sharp', 'In the places other people lift.', F(3), P(2)]] },
  { id: 'won-upset', about: 'race', when: (f) => f.pos === 1 && f.expected >= 6, text: 'Nobody in this room had you winning today. Did you?',
    answers: [['warm', 'No. And I am going to enjoy saying that for about a week.', F(5)],
      ['cool', 'I thought we would be close. Close was enough.', N(1)],
      ['hot', 'You might want to change the room.', F(4), P(3)]] },
  { id: 'won-again', about: 'race', when: (f) => f.pos === 1 && f.form.filter((p) => p === 1).length >= 3, text: 'Another win. Is it getting easier?',
    answers: [['cool', 'It gets quieter. That is not the same thing.', P(-3)],
      ['warm', 'The car is getting better. I am trying to keep up with it.', T(3), M(3)],
      ['hot', 'For me, yes.', F(2), R(6), P(3)]] },
  { id: 'won-wet', about: 'race', when: (f) => f.pos === 1 && f.wet, text: 'That was a wet race, and you made it look like a dry one. What did you know that they did not?',
    answers: [['warm', 'Where the puddles were. I found most of them on lap one.', F(4)],
      ['cool', 'When to be patient.', P(-3)],
      ['sharp', 'That the grip was off the line. It always is.', N(1)]] },

  // --- The podium ----------------------------------------------------------------
  { id: 'pod-close', about: 'race', when: (f) => f.pos === 2, text: 'Second, behind {winner}. Is that a good day or a missed one?',
    answers: [['warm', 'A good one. {winner} drove better today.', N(1), R(-3)],
      ['cool', 'It is second-place points. Ask me in the last race.', P(-2)],
      ['hot', 'A missed one. That was mine.', F(3), P(4)]] },
  { id: 'pod-third', about: 'race', when: (f) => f.pos === 3, text: 'Third place. When did you know you had the podium?',
    answers: [['warm', 'When the engineer stopped breathing on the radio.', F(3), T(2)],
      ['cool', 'At the line. Not before.', P(-2)],
      ['sharp', 'When the people behind me ran out of ideas.', R(3), F(2)]] },
  { id: 'pod-upset', about: 'race', when: (f) => f.pos > 1 && f.pos <= 3 && f.expected >= 8, text: 'That car has no business on a podium. What did you do to it?',
    answers: [['warm', 'I promised it a day off.', F(4), T(2)],
      ['cool', 'We got the tyres right and everybody else did not.', M(4)],
      ['sharp', 'It has as much business there as I have.', N(1), P(2)]] },

  // --- The points, and just outside ------------------------------------------------
  { id: 'pts-solid', about: 'race', when: (f) => f.scored && f.pos > 3 && Math.abs(f.over) <= 2, text: 'P{pos}. A quiet afternoon, or did we miss something?',
    answers: [['cool', 'Quiet is underrated. We take the points.', P(-3)],
      ['warm', 'You missed two very good pit stops. Go and write about them.', M(4), T(2)],
      ['sharp', 'You missed me shouting for half the race.', F(3)]] },
  { id: 'pts-over', about: 'race', when: (f) => f.scored && f.pos > 3 && f.over >= 3, text: 'P{pos} in that car looks like more than it had. Are you driving over your head?',
    answers: [['warm', 'I hope so. Somebody has to.', F(4)],
      ['cool', 'The car is better than people think.', T(4), M(3)],
      ['hot', 'I am driving. Everybody else can explain themselves.', R(4), P(3)]] },
  { id: 'pts-under', about: 'race', when: (f) => f.pos > 3 && f.over <= -4, text: 'The car looked quicker than P{pos}. What went wrong?',
    answers: [['warm', 'I did. The car was fine.', T(4), P(3)],
      ['sharp', 'We stopped at the wrong time, and we will be talking about it tonight.', T(-4), M(-4)],
      ['cool', 'I would like to see the data before I say.', P(1)]] },
  { id: 'pts-none', about: 'race', when: (f) => f.pos > 0 && !f.scored && f.over > -4, text: 'No points today. Is there anything to take home from it?',
    answers: [['cool', 'Every lap we did today is a lap we understand.', P(-2)],
      ['warm', 'Ask the mechanics. They did everything right and got nothing for it.', M(4), T(2)],
      ['hot', 'A headache.', F(3), T(-1)]] },
  { id: 'pts-first', about: 'race', when: (f) => f.scored && f.form.filter((p) => p > 0).length >= 2 && f.pos > 3 && f.table >= 10, text: 'Those points matter to a team like {team}. What did they say on the radio?',
    answers: [['warm', 'Nothing I could make out. It was mostly noise.', T(3), F(2)],
      ['cool', '"Good job. Bring the car back."', P(-2)],
      ['sharp', 'They asked why it took so long. Fair question.', P(2), N(1)]] },
  { id: 'pts-wet', about: 'race', when: (f) => f.wet && f.pos > 1, text: 'What was it like out there in the rain?',
    answers: [['warm', 'Like driving with your eyes shut and somebody throwing buckets at you. I loved it.', F(4)],
      ['cool', 'Slippery. We kept it on the road.', P(-2)],
      ['sharp', 'We should have been on the other tyre ten laps sooner.', T(-3)]] },
  { id: 'fastest', about: 'race', when: (f) => f.fastest && f.pos !== 1 && !f.out, text: 'You set the fastest lap of the race. So why are you not sitting in the middle chair?',
    answers: [['cool', 'One lap is one lap. They count all of them.', P(-1)],
      ['warm', 'Because {winner} did every lap nearly as good.', R(-3), N(1)],
      ['hot', 'I have been asking the same thing since the flag.', F(2), T(-2)]] },
  { id: 'pole-lost', about: 'race', when: (f) => f.pole && f.pos > 1, text: 'You were on pole. What happened to the race?',
    answers: [['warm', '{winner} happened to it. Fair play.', R(-3), N(1)],
      ['cool', 'We had a car for one lap and they had one for all of them.', P(-1)],
      ['sharp', 'We happened to it. We will sort it out.', T(-3), P(2)]] },

  // --- Not finishing ----------------------------------------------------------------
  { id: 'out-plain', about: 'race', when: (f) => f.out && !f.dsq, text: 'You did not see the flag. Talk us through it.',
    answers: [['warm', 'The crew had built me a good car, and that is why it hurts.', M(5), P(2)],
      ['cool', 'I will look at the data before I say something I cannot support.', P(-1)],
      ['hot', 'I was a passenger from the moment it let go.', T(-5), F(3)]] },
  { id: 'out-again', about: 'race', when: (f) => f.out && f.form.filter((p) => p === 0).length >= 3, text: 'You have not finished a lot of races this season. How much patience is left?',
    answers: [['warm', 'More than you would think. Nobody is working harder than those people.', T(4), M(5)],
      ['cool', 'Patience is not the word. We need to finish.', P(2)],
      ['hot', 'None. Next question.', T(-5), F(2), P(4)]] },
  { id: 'dsq', about: 'race', when: (f) => f.dsq, text: 'The stewards took your result away. Were they right?',
    answers: [['cool', 'It is in the rules. We read them and we got it wrong.', N(2)],
      ['warm', 'It is hard on the crew. It was not their mistake.', M(4)],
      ['hot', 'They found something to do on a Sunday evening.', F(4), N(-3)]] },

  // --- Teammate ---------------------------------------------------------------------
  { id: 'mate-behind', about: 'race', when: (f) => f.mateAhead === false && f.pos > 0, text: 'You finished ahead of {teammate} in the same car. Is there a number one in this team?',
    answers: [['warm', 'There are two of us, and we both need the other one to be quick.', T(4)],
      ['cool', 'The timing screen puts them in order. I do not have to.', P(-1)],
      ['hot', 'You have just answered your own question.', T(-3), F(2)]] },
  { id: 'mate-ahead', about: 'race', when: (f) => f.mateAhead === true && f.pos > 0, text: '{teammate} beat you today with the same machinery. How does that sit?',
    answers: [['warm', '{teammate} did a better job. I will be looking at the traces tonight.', T(4), P(1)],
      ['cool', 'It is one race.', P(-1)],
      ['sharp', 'It was not quite the same machinery.', T(-5), R(3)]] },

  // --- The rival --------------------------------------------------------------------
  { id: 'riv-ahead', about: 'race', when: (f) => f.rivalAhead === true && f.heat >= 25, text: '{rival} came out on top this time. Is this getting personal?',
    answers: [['warm', '{rival} makes me better. I would not swap that for anything.', R(-6), N(1)],
      ['cool', 'It is a race. They are all personal.', F(2)],
      ['hot', 'It got personal at the second corner.', R(10), F(3)]] },
  { id: 'riv-behind', about: 'race', when: (f) => f.rivalAhead === false && f.heat >= 25 && f.pos > 0, text: 'You finished ahead of {rival}. Did you enjoy that more than you should have?',
    answers: [['warm', 'It was a good clean fight. We will both sleep.', R(-5), N(1)],
      ['cool', 'It is the same number of points whoever is behind you.', P(-2)],
      ['hot', 'I enjoyed it exactly as much as I should have.', R(9), F(4)]] },
  { id: 'riv-ahead-look', about: 'race', when: (f) => f.rivalAhead === true && f.heat >= 25, text: '{rival} finished ahead of you. When did you last see that car?',
    answers: [['warm', 'Just now, when I walked past it. It is a lovely car. It was in the wrong place.', R(-5), F(3)],
      ['cool', 'I was looking at my own race.', P(-2)],
      ['sharp', 'I can still see it now, if I shut my eyes.', R(6), P(2)]] },
  { id: 'riv-ahead-count', about: 'race', when: (f) => f.rivalAhead === true && f.heat >= 40, text: 'Do you keep count of the races that {rival} finishes ahead of you?',
    answers: [['warm', 'No. The man who sold me my first kart does. He rings me with the number.', F(5), R(-2)],
      ['cool', 'You keep count for me. Thank you.', P(-1)],
      ['hot', 'I know the number. I am going to change it.', R(8), P(3)]] },
  { id: 'riv-behind-mirror', about: 'race', when: (f) => f.rivalAhead === false && f.heat >= 25 && f.pos > 0, text: '{rival} was behind you at the flag. How often did you look in your mirrors?',
    answers: [['warm', 'All the time. You do not relax with {rival} on the track. That is a compliment.', R(-6), N(1)],
      ['cool', 'As often as I always do.', P(-2)],
      ['sharp', 'At the start. After that there was nothing in them.', R(8), F(3)]] },
  { id: 'riv-behind-next', about: 'race', when: (f) => f.rivalAhead === false && f.heat >= 40 && f.pos > 0 && f.left > 0, text: 'You beat {rival} today. What happens the next time that you both want the same corner?',
    answers: [['warm', 'We leave each other room, and we have a very good race.', R(-7), N(2)],
      ['cool', 'Whoever gets there first has it.', P(-1), F(2)],
      ['hot', 'I will be in it already.', R(9), F(3)]] },
  { id: 'riv-quote', about: 'season', when: (f) => f.heat >= 45, text: 'There is one camera now that does nothing but follow you and {rival}. Does it feel like a race inside the race?',
    answers: [['warm', 'It does, and it is a good one. Tell {rival} I said so.', R(-7), F(3)],
      ['cool', 'There are a lot of other cars out there. I look at all of them.', P(-1)],
      ['hot', 'It does. I hope the camera can keep up.', R(10), F(4)]] },
  { id: 'riv-title', about: 'season', when: (f) => f.heat >= 35 && f.table <= 5, text: 'Does the championship go through {rival}?',
    answers: [['cool', 'It goes through whoever is in front of me on the day.', P(-2)],
      ['warm', 'Probably. And I hope it goes to the last race.', F(4), R(-2)],
      ['sharp', '{rival} would like that.', R(8)]] },

  // --- The championship --------------------------------------------------------------
  { id: 'lead', about: 'season', when: (f) => f.table === 1 && f.round >= 2, text: 'You lead the championship. Has anybody started treating you differently?',
    answers: [['warm', 'The canteen gives me more potatoes. It is mostly that.', F(4)],
      ['cool', 'It is a table. It changes every week.', P(-3)],
      ['hot', 'They have started saying "good morning" first.', F(2), P(2), R(3)]] },
  { id: 'chase', about: 'season', when: (f) => f.table > 1 && f.table <= 4 && f.round >= 3 && f.left > 0, text: 'You are {gap} off the lead with {left} to go. Is it on?',
    answers: [['cool', 'We are racing one weekend at a time. I know how that sounds.', P(-3)],
      ['warm', 'It is on if the car keeps getting better, and they keep making it better.', T(3), M(3)],
      ['hot', 'It has been on since round one.', F(4), P(4)]] },
  { id: 'last-few', about: 'season', when: (f) => f.left > 0 && f.left <= 2 && f.table <= 5, text: 'We are nearly out of races. Are you sleeping?',
    answers: [['warm', 'Like a baby. I wake up every two hours and cry.', F(5)],
      ['cool', 'Yes. Seven hours.', P(-3)],
      ['sharp', 'I hope the others are not.', R(5), P(1)]] },
  { id: 'midfield', about: 'season', when: (f) => f.table > 8 && f.round >= 4, text: 'P{table} in the championship. Is this the season you were promised?',
    answers: [['warm', 'Nobody promised me anything. They gave me a car and a chance.', T(4)],
      ['cool', 'The season is not finished.', P(-1)],
      ['sharp', 'Not yet. We both know what has to change.', T(-4), P(2)]] },
  { id: 'goal-year', about: 'season', when: (f) => f.round <= 2, text: 'It is early, but what does a good year look like for you?',
    answers: [['cool', 'Being better in the last race than I was today.', P(-3)],
      ['warm', 'Everybody in this team smiling at the end of it.', T(3), M(3)],
      ['hot', 'First.', F(4), P(5)]] },
  { id: 'halfway', about: 'season', when: (f) => f.round >= 4 && Math.abs(f.left - f.round) <= 1, text: 'We are halfway through the season. What mark would you give yourself?',
    answers: [['warm', 'Seven. The team gets a nine.', T(4), M(4)],
      ['cool', 'I do not give marks. I get given them.', P(-1)],
      ['sharp', 'Ask me what I would give the car.', T(-3), F(2)]] },
  { id: 'form-good', about: 'season', when: (f) => f.form.length >= 3 && f.form.slice(-3).every((p) => p > 0 && p <= 6), text: 'You have not been outside the top six for three races. What has clicked?',
    answers: [['warm', 'My engineer has finally worked out what I mean when I wave my hands about.', T(4), F(2)],
      ['cool', 'Nothing clicked. We kept doing the same things.', P(-3)],
      ['sharp', 'I stopped listening to advice.', T(-2), F(3)]] },
  { id: 'form-bad', about: 'season', when: (f) => f.form.length >= 3 && f.form.slice(-3).every((p) => p === 0 || p > 12), text: 'It has been a hard few weeks. How do you stop it getting into your head?',
    answers: [['warm', 'I ring people who knew me before any of this.', P(-6)],
      ['cool', 'I get back in the car.', P(-3)],
      ['hot', 'By leaving rooms like this one.', F(-2), P(-4), N(-1)]] },

  // --- What the paddock has been talking about ----------------------------------------
  { id: 'story-voice', about: 'season', once: true, when: (f) => f.story('ines-away') && f.story('joss-first'), text: 'There is a new voice on your radio. What do you miss about the old one?',
    answers: [['warm', 'The gaps. She always knew when not to talk.', F(3), P(-2)],
      ['cool', 'I would rather tell you what I like about the new one.', T(4)],
      ['sharp', 'Being told that I was wrong before I had done it.', F(4)]] },
  { id: 'story-back', about: 'season', once: true, when: (f) => f.story('ines-back'), text: 'Your engineer left you and then he came back. How does that work?',
    answers: [['warm', 'He walked in and told me that I was turning in too early. So, very well.', T(4), F(3)],
      ['cool', 'We had a race to get ready for.', P(-3)],
      ['sharp', 'He missed the coffee. You have not tasted the coffee.', F(4)]] },
  { id: 'story-club', about: 'season', once: true, when: (f) => f.story('club-saved'), text: 'There is a kart club that is still open, and people say that you had something to do with it. Why that one?',
    answers: [['warm', 'It was the only one that let me in without asking who my father was.', F(6)],
      ['cool', 'You should ask Walt. He did the work.', N(2)],
      ['sharp', 'I still owe them for a fence.', F(4)]] },
  { id: 'story-ada', about: 'season', once: true, when: (f) => f.story('junior-grid'), text: 'Ada Marsh says that you once saved her a chair. She will not tell us any more than that. Will you?',
    answers: [['warm', 'It was only a chair. She did everything else.', F(5), N(1)],
      ['cool', 'If she has not told you, then neither will I.', N(2)],
      ['sharp', 'I would like it back now. She is getting quick.', F(4)]] },
  { id: 'story-long', about: 'season', once: true, when: (f) => f.story('hanne-printed'), text: 'Everybody in this room has read nine thousand words about you. Is there anything left for us to ask?',
    answers: [['warm', 'You could ask me how you are. Nobody ever does. How are you?', F(5)],
      ['cool', 'You could ask about the race.', P(-3)],
      ['sharp', 'She used all of the good questions. I am sorry.', F(3), N(1)]] },
  { id: 'story-whole', about: 'season', once: true, when: (f) => f.owner && f.story('kept-whole'), text: 'We hear that somebody tried to buy your team, more than once. Why did you say no?',
    answers: [['warm', 'There are two hundred people who would have had to hear it from me.', M(6)],
      ['cool', 'It was not for sale. It still is not.', N(2)],
      ['sharp', 'He measured the canteen.', M(4), F(3)]] },
  { id: 'story-shares', about: 'season', once: true, when: (f) => f.owner && f.story('crew-owned'), text: 'The people who build your car now own a piece of it. Has anything changed?',
    answers: [['warm', 'They turn the lights off. And they look at me differently when I hit something.', M(6), F(3)],
      ['cool', 'Everybody reads the accounts now.', N(2)],
      ['hot', 'Yes. Two hundred people want to win as much as I do.', M(5), P(2)]] },

  // --- Everything else -----------------------------------------------------------------
  { id: 'step-f2', about: 'season', when: (f) => f.tier === 'F3' && f.table <= 3 && f.round >= 3, text: 'The top two go up to Formula 2. Are you allowed to think about that yet?',
    answers: [['cool', 'I am allowed. I am choosing not to.', P(-3)],
      ['warm', 'I think about it every night and pretend I do not every morning.', F(4)],
      ['hot', 'I have started looking at flats.', F(2), P(4)]] },
  { id: 'step-f1', about: 'season', when: (f) => f.tier === 'F2' && f.table <= 5 && f.round >= 3, text: 'There were three Formula 1 team bosses on your pit wall this weekend. Did you notice?',
    answers: [['cool', 'I noticed the traffic.', P(-2)],
      ['warm', 'I noticed. My hands were shaking a bit. Do not print that.', F(5), P(1)],
      ['sharp', 'I hope they were taking notes.', N(1), P(3)]] },
  { id: 'seat', about: 'season', when: (f) => !f.owner && f.contractUp && f.round >= 4, text: 'Your contract ends this season. Will you be at {team} next year?',
    answers: [['warm', 'I would like to be. I have told them so.', T(6)],
      ['cool', 'My manager gets paid to answer that.', P(-1)],
      ['sharp', 'That depends on what the car is like.', T(-5), N(1)]] },
  { id: 'trust', about: 'season', when: (f) => !f.owner && f.trust < 35, text: 'We hear things are cool between you and the team. Is that fair?',
    answers: [['warm', 'They have every right to expect more. So do I.', T(6), P(2)],
      ['cool', 'You hear a lot of things.', P(-1)],
      ['hot', 'It would be warmer if the car was quicker.', T(-6), F(3)]] },
  { id: 'fans', about: 'season', when: (f) => f.fans >= 45, text: 'There were a lot of banners with your name on them out there. Does it help?',
    answers: [['warm', 'I read every one on the parade lap. One was spelled wrong. That is my favourite.', F(5)],
      ['cool', 'You cannot hear them over the engine. But you know.', F(2)],
      ['sharp', 'It would help more if they could push.', F(2)]] },
  { id: 'heat', about: 'season', when: (f) => f.pressure >= 50, text: 'You look tired. Is the pressure getting to you?',
    answers: [['warm', 'A bit. I would be lying if I said otherwise.', P(-7), F(2)],
      ['cool', 'It is a long season.', P(-2)],
      ['hot', 'You try it.', P(3), F(2)]] },
  { id: 'owner-why', about: 'season', when: (f) => f.owner && f.round <= 3, text: 'You own the team and you drive the car. Who tells you when you are wrong?',
    answers: [['warm', 'Everybody. All day. It is wonderful.', M(5), F(2)],
      ['cool', 'The stopwatch.', P(-2)],
      ['sharp', 'Mostly people in this room.', F(3)]] },
  { id: 'owner-money', about: 'season', when: (f) => f.owner && f.round >= 4, text: 'People say a team this size cannot last against the big ones. Can it?',
    answers: [['warm', 'It has two hundred very stubborn people in it. I would not bet against them.', M(6)],
      ['cool', 'The accounts are published. Have a look.', P(-1)],
      ['hot', 'They said that about the big ones once.', F(4), P(3)]] },
  { id: 'advice', about: 'season', when: () => true, text: 'What would you tell a kid watching this at home who wants to do what you do?',
    answers: [['warm', 'Finish last a few times. It does not kill you, and then you stop being afraid of it.', F(5)],
      ['cool', 'Learn how the car works.', N(1)],
      ['sharp', 'Start saving.', F(2)]] },
  { id: 'track', about: 'season', when: () => true, text: 'Where on this circuit do you actually enjoy yourself?',
    answers: [['warm', 'Wherever I am side by side with somebody.', F(3)],
      ['cool', 'The fast bits, when the car is right. Not today, every lap.', P(-1)],
      ['sharp', 'The pit lane. It is the only place nobody is trying to pass me.', F(3)]] },
  { id: 'next', about: 'season', when: (f) => f.left > 0, text: 'What do you do between now and the next one?',
    answers: [['warm', 'I am spending two days at the factory. I want to see who built this thing.', T(3), M(4)],
      ['cool', 'Sleep, train, simulator. In that order.', P(-4)],
      ['hot', 'Watch today back until I am annoyed enough.', P(3), N(1)]] },
  { id: 'rules', about: 'season', when: (f) => f.round >= 3, text: 'These cars run out of battery before the end of the straight if you get it wrong. Do you like racing them?',
    answers: [['warm', 'I do. You have to think, and most of us were not hired for that.', F(4)],
      ['cool', 'It is the same for everybody.', P(-1)],
      ['sharp', 'Ask me after a race where I did not run out.', F(2)]] },
];

function facts(career: Career, result: RoundResult): Facts {
  const s = career.state;
  const me = s.playerDriverId;
  const out = new Set([...result.retired, ...(result.disqualified ?? [])]);
  const place = (r: RoundResult, id: string): number =>
    r.retired.includes(id) || (r.disqualified ?? []).includes(id) ? 0 : r.order.indexOf(id) + 1;
  const pos = place(result, me);
  const table = sortedStandings(s.season.tiers[s.tier]);
  const at = Math.max(0, table.findIndex((e) => e.driverId === me));
  const against = table[at === 0 ? 1 : 0];
  const ahead = (id: string | undefined): boolean | null => {
    if (!id || !result.order.includes(id)) return null;
    const theirs = place(result, id);
    if (theirs === 0) return pos === 0 ? null : false;
    return pos === 0 || theirs < pos;
  };
  const mate = career.teammate()?.id;
  const rival = mainRival(s);
  const expected = career.lastRace?.expected ?? (pos || 10);
  return {
    pos, out: pos === 0, dsq: (result.disqualified ?? []).includes(me), expected,
    over: pos === 0 ? 0 : expected - pos,
    wet: result.wetRace, pole: result.poleDriverId === me, fastest: result.fastestLapDriverId === me,
    scored: pos > 0 && pos <= TIER_CAR[s.tier].points.length,
    form: s.season.tiers[s.tier].results.map((r) => place(r, me)),
    table: at + 1, gap: Math.abs((against?.points ?? 0) - (table[at]?.points ?? 0)),
    left: Math.max(0, career.calendar.length - result.round - 1), round: result.round + 1,
    mateAhead: ahead(mate),
    rivalAhead: rival && rival.driverId !== mate && !out.has(rival.driverId) ? ahead(rival.driverId) : null,
    rivalId: rival?.driverId, last: pos > 1 && result.order.every((id, i) => i < pos || out.has(id)),
    heat: rival?.heat ?? 0, owner: s.mode === 'myteam', tier: s.tier,
    pressure: s.narrative.pressure, fans: s.narrative.fanRating,
    contractUp: s.contractYears <= 1 && !s.narrative.preContract, trust: s.narrative.trust ?? 50,
    story: (id) => s.narrative.flags[id] === true || s.narrative.answers?.[id] !== undefined,
  };
}

export interface PressQuestionText {
  id: string;
  text: string;
  /** The driver it is about, when it is about one. */
  about?: string;
  answers: { id: string; tone: Tone; text: string; effects: Effect[] }[];
}

/** Where something was said, as it is said: "in Spa", "at the Red Bull Ring". */
export function atCircuit(id: string): string {
  const { name } = getCircuit(id);
  return id === 'redbullring' ? 'at the ' + name : (id === 'silverstone' || id === 'interlagos' ? 'at ' : 'in ') + name;
}

/** How often the room brings up something older, when there is something to bring up. */
const REMINDS = 0.6;

/** Something said earlier this season that today makes worth bringing up. */
function lookBack(career: Career, f: Facts, roll: number): { q: (typeof PRESS_BACK)[number] | typeof PRESS_SILENT; of?: Said } | null {
  const n = career.state.narrative;
  const used = airedThisSeason(career.state);
  if ((n.quiet?.races ?? 0) >= 3 && !used.includes(PRESS_SILENT.id)) return { q: PRESS_SILENT };
  const found = PRESS_BACK.filter((q) => !used.includes(q.id)).flatMap((q) => {
    const of = saidThisSeason(career.state).reverse().find((x) => x.round + (q.after ?? 0) < f.round && q.from(x, f));
    return of ? [{ q, of }] : [];
  });
  return found.length > 0 && roll < REMINDS ? found[Math.floor((roll / REMINDS) * found.length)] : null;
}

/** Two questions: one about the race, one about anything else. Three when there is a rivalry to ask about. */
/** Somebody else's team has no morale you can move, but it does hear what you say about it. */
function hired(effects: Effect[]): Effect[] {
  const trusted = effects.some((e) => e.label === 'Trust');
  return effects.flatMap((e) => (e.label !== 'Team morale' ? [e] : trusted ? [] : [{ ...e, label: 'Trust' }]));
}

export function pressQuestions(career: Career, result: RoundResult): PressQuestionText[] {
  const s = career.state;
  const f = facts(career, result);
  const rng = career.chance('press', result.round);
  const n = s.narrative;
  const asked = n.askedInPress ?? (n.askedInPress = []);
  const taken: Asked[] = [];
  const pick = (about: Asked['about'], more?: (q: Asked) => boolean): void => {
    const pool = PRESS_QUESTIONS.filter((q) => q.about === about && !taken.includes(q)
      && !(q.once && n.flags['asked-' + q.id]) && q.when(f) && (!more || more(q)));
    if (pool.length === 0) return;
    // The one that has been left longest, with a little chance among equals.
    const age = (q: Asked): number => asked.lastIndexOf(q.id);
    const oldest = Math.min(...pool.map(age));
    const fresh = pool.filter((q) => age(q) <= Math.max(-1, oldest));
    taken.push(fresh[Math.floor(rng.next() * fresh.length)]);
  };
  pick('race');
  // A hot rivalry gets a question of its own, but not after every race: that would be the same talk all year.
  const aboutRival = (q: Asked): boolean => q.id.startsWith('riv-');
  if (f.rivalAhead !== null && f.heat >= 45 && !taken.some(aboutRival) && rng.next() < 0.6) pick('race', aboutRival);
  // Something the player said weeks ago is a better question than anything about the season.
  const back = lookBack(career, f, career.chance('press-back', result.round).next());
  if (back) airedThisSeason(s).push(back.q.id);
  else pick('season', taken.some(aboutRival) ? (q) => !aboutRival(q) : undefined);
  for (const q of taken) {
    asked.push(q.id);
    if (q.once) n.flags['asked-' + q.id] = true;
  }
  if (asked.length > 60) asked.splice(0, asked.length - 60);

  const last = (id: string | undefined): string => (id ? findDriver(s.world, id)?.lastName : '') ?? '';
  const words: Record<string, string> = {
    pos: String(f.pos), table: String(f.table), gap: f.gap === 0 ? 'no points at all' : f.gap === 1 ? 'one point' : f.gap + ' points', left: String(f.left),
    winner: last(result.order[0]), rival: last(mainRival(s)?.driverId), teammate: career.teammate()?.lastName ?? '',
    team: findTeam(s.world, s.teamId)?.shortName ?? '',
    posth: ordinal(f.pos), silent: ordinalCount(n.quiet?.races ?? 0),
    quote: (back?.of?.text ?? '').replace(/"/g, '\''), in: back?.of ? atCircuit(back.of.circuit) : '',
  };
  words.In = words.in.charAt(0).toUpperCase() + words.in.slice(1);
  // A name that ends in "Jr." already has its full stop.
  const fill = (t: string): string => t.replace(/\{(\w+)\}/g, (_, k: string) => words[k] ?? '').replace(/\.\.(?!\.)/g, '.');
  const about = (q: { id: string; text: string }): string | undefined => (/\{rival\}/.test(q.text) ? f.rivalId
    : /\{teammate\}/.test(q.text) ? career.teammate()?.id : undefined);
  return [...taken, ...(back ? [back.q] : [])].map((q) => ({
    id: q.id, text: fill(q.text), about: about(q),
    answers: q.answers.map(([tone, text, ...effects], i) => ({ id: q.id + '-' + i, tone, text: fill(text), effects: s.team ? effects : hired(effects) })),
  }));
}

/** Races without a word before somebody stands in the way. */
const PATIENT_FOR = 2;

/**
 * The reporters have a reason to come to the player, and not the other way round: a first race,
 * a place on the podium, a race that ended early, or a few weeks without a word. On any other
 * day the door is open, and nobody has to go through it.
 */
export function pressWaits(career: Career, result: RoundResult): boolean {
  const { narrative: n, playerDriverId: me, endedReason } = career.state;
  if (endedReason) return false;
  const pos = result.order.indexOf(me) + 1;
  const gone = result.retired.includes(me) || (result.disqualified ?? []).includes(me);
  return gone || (pos > 0 && pos <= 3) || !n.said?.length || (n.quiet?.races ?? 0) >= PATIENT_FOR;
}

const ordinalCount = (n: number): string => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] ?? String(n);
