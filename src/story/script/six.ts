import type { Chapter } from '../types';

export const SIX: Chapter = {
  id: 'six', title: 'Forty letters and a train',
  before: {
    id: 'six-a', set: 'garage', light: 'grey', caption: 'Suzuka. Everybody has read it.',
    there: ['ruth', 'owen'],
    beats: [
      { who: 'ruth', text: 'It is true.', shot: 'wide', mood: 'quiet' },
      { who: 'ruth', text: 'I told you on Wednesday, and you all came anyway. I have not got the words for that, so I bought some doughnuts.', shot: 'close', mood: 'warm', only: { has: 'gave-ruth-time' } },
      { who: 'ruth', text: 'I should have told you myself. I was going to tell you when I had fixed it, and I have not fixed it.', shot: 'close', mood: 'sad', only: { not: 'gave-ruth-time' } },
      { who: 'ruth', text: 'If anybody would like to go home, I will drive you to the airport. I will not think less of you. That is all.', shot: 'over', mood: 'quiet' },
      { who: 'owen', text: 'Has anybody seen the ten millimetre socket?', shot: 'wide', mood: 'plain', wait: 1.8 },
      { act: 'leave', who: 'ruth', shot: 'wide' },
      { who: 'owen', text: 'You wrote nineteen letters. Three wrote back.', shot: 'over', mood: 'quiet', wait: 0.6 },
      { who: 'you', text: 'That is right.', shot: 'you' },
      { who: 'owen', text: 'One of them spelled your name wrong.', shot: 'close', mood: 'quiet' },
      { who: 'you', text: 'How do you know that?', shot: 'you', mood: 'quiet', wait: 1.0 },
      { who: 'owen', text: 'I was twenty-six. It was my first job, at another team. I had forty letters on my desk, and a train at six.', shot: 'close', mood: 'sad' },
      { who: 'you', text: 'I had it on my wall.', shot: 'you', mood: 'quiet' },
      { who: 'owen', text: 'Oh, no.', shot: 'close', mood: 'worried' },
      { who: 'you', text: 'Walt framed it.', shot: 'you', mood: 'amused' },
      { who: 'owen', text: 'Oh, no.', shot: 'close', mood: 'sad', wait: 0.3 },
      { ask: [
        { say: 'It was the only one signed by hand.', sets: ['owen-hand'], then: [
          { who: 'owen', text: 'I wanted it to look as if somebody had read it.', shot: 'close', mood: 'quiet' },
          { who: 'you', text: 'Had they?', shot: 'you', mood: 'quiet' },
          { who: 'owen', text: 'Twice.', shot: 'close', mood: 'warm', wait: 0.6 } ] },
        { say: 'You could have said yes.', sets: ['owen-yes'], then: [{ who: 'owen', text: 'I was the junior. I could not say yes to lunch.', shot: 'close', mood: 'dry' }] },
        { say: 'Spell it now.', sets: ['owen-spell'], then: [
          { who: 'owen', text: 'N. I. N. E.', shot: 'close', mood: 'quiet', wait: 0.7 },
          { who: 'you', text: 'That will do.', shot: 'you', mood: 'warm' } ] },
      ] },
    ],
  },
  moment: {
    id: 'six', circuit: 'suzuka', title: 'Talk it home',
    brief: 'The engine is failing. Five laps. Every car behind you knows.',
    start: 'rolling', lap: 49, of: 53, place: 7, light: 'grey',
    near: [{ car: 'NOV', gapS: 5.5 }, { car: 'SAN', gapS: 9 }, { car: 'LAR', gapS: 13 }, { car: 'HOF', gapS: 17 }, { car: 'MBE', gapS: -8 }],
    rivals: -3, tyre: { compound: 'hard', ageLaps: 18 }, power: 0.9,
    goal: { kind: 'place', place: 10, label: 'Finish in the points' },
    extra: [{ kind: 'place', place: 8, label: 'Finish 8th or better' }, { kind: 'finish', label: 'Get it to the flag' }],
    radio: [
      { cue: { at: 'seconds', n: 5 }, lines: [
        { who: 'you', text: 'Something is wrong. It has gone flat.', mood: 'urgent' },
        { who: 'owen', text: 'I can see it. It is hurt. High gears, gentle hands. We are going to talk it home.', mood: 'quiet' } ] },
      { cue: { at: 'seconds', n: 55 }, lines: [
        { who: 'you', text: 'Talk about something else.', mood: 'worried' },
        { who: 'owen', text: 'Like what?' },
        { who: 'you', text: 'The train at six. Where was it going?' },
        { who: 'owen', text: 'Cardiff.' } ] },
      { cue: { at: 'halfway' }, lines: [
        { who: 'you', text: 'Did you catch it?' },
        { who: 'owen', text: 'No. I went back up to check how you spell your name.', mood: 'quiet' },
        { who: 'you', text: 'You got it wrong.', mood: 'amused' },
        { who: 'owen', text: 'I got it right the first time. Then I changed it.', mood: 'laugh', wait: 0.5 } ] },
      { cue: { at: 'passedBy', car: 'NOV' }, lines: [{ who: 'owen', text: 'Let him go. He is not our race. The flag is our race.', mood: 'quiet' }] },
      { cue: { at: 'within', car: 'SAN', gapS: 1.2 }, lines: [{ who: 'owen', text: 'Santos is close. Make the car wide. You know how to be a bus.', mood: 'warm' }] },
      { cue: { at: 'lastLap' }, lines: [{ who: 'owen', text: 'Last lap. Do not say anything nice to it. It will hear you.', mood: 'worried' }] },
      { cue: { at: 'flag' }, only: { has: 'six-good' }, lines: [{ who: 'owen', text: 'Park it. Park it anywhere. That was the best drive that nobody will ever talk about.', mood: 'proud' }] },
      { cue: { at: 'flag' }, only: { not: 'six-good' }, lines: [{ who: 'owen', text: 'You could not have done any more with that. Nobody could.', mood: 'warm' }] },
    ],
    after: [{ flag: 'six-good', when: 'goal' }, { flag: 'six-out', when: 'missed' }],
  },
  after: {
    id: 'six-b', set: 'garage', light: 'night', caption: 'The garage. Everybody else has gone to bed.',
    there: ['owen'],
    beats: [
      { who: 'owen', text: 'There is a hole in it. You could post a letter through that.', shot: 'wide', mood: 'dry' },
      { who: 'you', text: 'Would you answer it?', shot: 'you', mood: 'amused' },
      { who: 'owen', text: 'I would check the name first.', shot: 'close', mood: 'laugh' },
      { act: 'sit', who: 'owen', shot: 'two' },
      { who: 'owen', text: 'If we go under, I am going to teach physics. Year nine. In Swansea.', shot: 'close', mood: 'tired', wait: 0.8 },
      { who: 'you', text: 'Would you be any good?', shot: 'you' },
      { who: 'owen', text: 'I would be terrible. I would keep asking them to box.', shot: 'close', mood: 'amused' },
      { who: 'owen', text: 'You should take that Albion seat, you know. I would.', shot: 'over', mood: 'quiet', wait: 0.7, only: { has: 'told-owen' } },
      { who: 'owen', text: 'Whoever nobody was, with the shoes. If it is a good seat, take it.', shot: 'over', mood: 'quiet', wait: 0.7, only: { has: 'lied-owen' } },
      { ask: [
        { say: 'Who would I talk to?', sets: ['stay-owen'], then: [{ who: 'owen', text: 'They will have somebody. He will probably be able to spell.', shot: 'close', mood: 'warm' }] },
        { say: 'I might.', sets: ['might-go'], then: [{ who: 'owen', text: 'Good. Do not tell me when. I will only be nice about it.', shot: 'close', mood: 'sad' }] },
        { say: 'Two races, Owen. Ask me then.', sets: ['ask-later'], then: [{ who: 'owen', text: 'Two races. Right. I will put it on the board.', shot: 'close', mood: 'dry' }] },
      ] },
    ],
  },
};
