import type { Chapter } from '../types';

export const EIGHT: Chapter = {
  id: 'eight', title: 'The last corner',
  before: {
    id: 'eight-a', set: 'garage', light: 'night', caption: 'Jeddah. The last race.',
    there: ['ruth', 'owen'],
    beats: [
      { who: 'ruth', text: 'I have done the sum four times. Owen, tell them the place.', shot: 'wide', mood: 'quiet' },
      { who: 'owen', text: 'Fourth. We need fourth or better.', shot: 'close', mood: 'hard', only: { has: 'need-4' } },
      { who: 'owen', text: 'Fifth. We need fifth or better.', shot: 'close', mood: 'hard', only: { has: 'need-5' } },
      { who: 'owen', text: 'Sixth. We need sixth or better.', shot: 'close', mood: 'hard', only: { has: 'need-6' } },
      { who: 'owen', text: 'Eighth. We need eighth or better. You did the rest already.', shot: 'close', mood: 'warm', only: { has: 'need-8' } },
      { who: 'owen', text: 'That beats Lumen. Then everybody keeps their job, and I do not have to teach physics.', shot: 'over', mood: 'dry' },
      { who: 'ruth', text: 'And Mr Vale rang. Albion would like their answer tonight.', shot: 'close', mood: 'dry', wait: 0.4 },
      { who: 'you', text: 'They have had it.', shot: 'you', mood: 'hard', only: { has: 'rory-safe' } },
      { only: { not: 'rory-safe' }, ask: [
        { say: 'Tell him no.', sets: ['no-albion'], then: [{ who: 'ruth', text: 'I already have. I like to save time.', shot: 'close', mood: 'amused' }] },
        { say: 'Tell him after the race.', sets: ['albion-later'], then: [{ who: 'ruth', text: 'He will not enjoy that. Good.', shot: 'close', mood: 'dry' }] },
      ] },
      { act: 'enter', who: 'ivan', shot: 'wide' },
      { who: 'ivan', text: 'I have one arm and nothing to do. Give me a headset.', shot: 'close', mood: 'dry' },
      { who: 'owen', text: 'You are not allowed to touch the button.', shot: 'two', on: 'ivan', mood: 'dry' },
      { who: 'ivan', text: 'Of course not.', shot: 'close', mood: 'plain', wait: 0.3 },
      { act: 'take', who: 'ruth', prop: 'letter', shot: 'insert' },
      { who: 'ruth', text: 'You asked me for this once.', shot: 'over', mood: 'warm', only: { has: 'asked-back' } },
      { who: 'ruth', text: 'I think that you should have this now.', shot: 'over', mood: 'warm', only: { not: 'asked-back' } },
      { ask: [
        { say: 'Keep it until I am back.', sets: ['letter-kept'], then: [{ who: 'ruth', text: 'It is in the drawer, then. You know where the drawer is.', shot: 'close', mood: 'quiet' }] },
        { say: 'Read it to me.', sets: ['letter-read'], then: [
          { who: 'ruth', text: 'I am very good in the rain, and I am not scared of corners.', shot: 'insert', prop: 'letter', mood: 'warm' },
          { who: 'you', text: 'It is not going to rain.', shot: 'you', mood: 'amused' },
          { who: 'ruth', text: 'Then we shall have to rely on the corners.', shot: 'close', mood: 'proud', wait: 0.5 } ] },
        { say: 'It is yours. I posted it.', sets: ['letter-hers'], then: [{ who: 'ruth', text: 'So you did.', shot: 'close', mood: 'warm', wait: 0.8 }] },
      ] },
      { who: 'owen', text: 'Come on, Nineteen. Let us go and annoy some people.', shot: 'wide', mood: 'warm' },
    ],
  },
  moment: {
    id: 'eight', circuit: 'jeddah', title: 'Eighth is alive',
    brief: 'Four laps of the last race. Sixty-one jobs, and one car.',
    start: 'rolling', lap: 47, of: 50, place: 9, light: 'night',
    near: [{ car: 'WHI', gapS: -6.0, tyre: 'medium', ageLaps: 24, level: -42 }, { car: 'VAS', gapS: -4.8, tyre: 'hard', ageLaps: 26, level: -40 }, { car: 'TAN', gapS: -3.7, tyre: 'medium', ageLaps: 24, level: -35 }, { car: 'LIN', gapS: -2.5, tyre: 'hard', ageLaps: 27, level: -40 }, { car: 'MBE', gapS: -1.3, tyre: 'hard', ageLaps: 27, level: -40 }, { car: 'NOV', gapS: 2.2, level: -10 }],
    tyre: { compound: 'soft', ageLaps: 5 },
    goal: { kind: 'need', label: 'Finish {need} or better' },
    extra: [{ kind: 'ahead', car: 'WHI', label: 'Finish ahead of Rory' }, { kind: 'place', place: 3, label: 'Finish on the podium' }],
    radio: [
      { cue: { at: 'seconds', n: 4 }, lines: [
        { who: 'owen', text: 'Radio check.', mood: 'quiet' },
        { who: 'you', text: 'I can hear my own heart.', mood: 'quiet' },
        { who: 'owen', text: 'Still going, then. Good. You have the best tyres out there. Use them.', mood: 'warm' } ] },
      { cue: { at: 'firstPass' }, lines: [{ who: 'owen', text: 'One. Next.', mood: 'hard' }] },
      { cue: { at: 'halfway' }, lines: [
        { who: 'owen', text: 'Nobody in this garage is sitting down.', mood: 'worried' },
        { who: 'you', text: 'Is Walt watching?', mood: 'warm' },
        { who: 'owen', text: 'He is watching from behind the sofa. He rang to tell us.', mood: 'warm' } ] },
      { cue: { at: 'contact' }, lines: [{ who: 'owen', text: 'I felt that from here. Is it all there?', mood: 'worried' }, { who: 'you', text: 'Enough of it.', mood: 'hard' }] },
      { cue: { at: 'within', car: 'WHI', gapS: 0.8 }, lines: [{ who: 'owen', text: 'That is Rory in front of you. You know how he drives. You have known since you were eleven.', mood: 'quiet' }] },
      { cue: { at: 'lastLap' }, only: { has: 'passed-WHI' }, lines: [
        { who: 'ivan', text: 'This is Ivan. I am not allowed to touch the button. Whitfield is behind you, so there is nothing to look at. Drive. Goodbye.', mood: 'plain' },
        { who: 'owen', text: 'You heard the man.', mood: 'laugh' } ] },
      { cue: { at: 'lastLap' }, only: { not: 'passed-WHI' }, lines: [
        { who: 'ivan', text: 'This is Ivan. I am not allowed to touch the button. Listen. Whitfield. The last corner. You remember. Goodbye.', mood: 'plain' },
        { who: 'owen', text: 'You heard the man.', mood: 'laugh' } ] },
      { cue: { at: 'flag' }, only: { has: 'saved' }, lines: [
        { who: 'you', text: 'Tell me. Owen, tell me!', mood: 'shout' },
        { who: 'owen', text: 'Eighth. We are eighth. There is a Kestrel next year.', mood: 'proud', wait: 1.6 },
        { who: 'ivan', text: 'Hand!', mood: 'shout' } ] },
      { cue: { at: 'flag' }, only: { not: 'saved' }, lines: [
        { who: 'you', text: 'Tell me.', mood: 'quiet' },
        { who: 'owen', text: 'Ninth. It was not enough. I am sorry, Nineteen.', mood: 'sad', wait: 1.8 },
        { who: 'you', text: 'Do not be. Tell Mila to look for the hand.', mood: 'quiet', wait: 0.6 } ] },
    ],
    after: [{ flag: 'saved', when: 'goal' }, { flag: 'eight-beat-rory', when: 'extra0' }, { flag: 'eight-podium', when: 'extra1' }],
  },
  after: {
    id: 'eight-b', set: 'shed', light: 'day', caption: 'Walt\'s kart track. The first Sunday of the winter.',
    there: ['walt', 'owen'],
    beats: [
      { who: 'walt', text: 'Ruth called it an open day. The whole team came, all sixty-one of them, and one of them mended the kettle.', shot: 'wide', mood: 'proud', only: { has: 'saved' } },
      { who: 'owen', text: 'Two thousand people paid to get in. That is enough to buy the land. Ruth did the sum four times.', shot: 'two', on: 'walt', mood: 'warm', only: { has: 'saved' } },
      { who: 'owen', text: 'She sold the name, and the lorries, and the wind tunnel. Then she bought a field.', shot: 'wide', mood: 'quiet', only: { not: 'saved' } },
      { who: 'walt', text: 'This field. She walked in with the paper, and asked me if I needed any staff. I said, how many? She said, sixty-one.', shot: 'close', mood: 'warm', only: { not: 'saved' } },
      { who: 'owen', text: 'I start on Monday. I have to teach eleven-year-olds to box.', shot: 'close', mood: 'laugh', only: { not: 'saved' } },
      { who: 'owen', text: 'And you? Where are you going to drive?', shot: 'over', mood: 'quiet', only: { not: 'saved' } },
      { who: 'you', text: 'Here. Until somebody writes back.', shot: 'you', mood: 'warm', wait: 0.6, only: { not: 'saved' } },
      { who: 'owen', text: 'So. No to Albion. You do know that they have a wind tunnel, and we have a kettle?', shot: 'over', mood: 'amused', only: { has: ['saved', 'no-albion'] } },
      { who: 'owen', text: 'So. You gave up a seat at Albion, for Rory. You do know that we only have a kettle?', shot: 'over', mood: 'amused', only: { has: ['saved', 'rory-safe'] } },
      { who: 'you', text: 'Somebody has to finish the tea.', shot: 'you', mood: 'warm', only: { has: ['saved', 'no-albion'] } },
      { who: 'you', text: 'Somebody has to finish the tea.', shot: 'you', mood: 'warm', only: { has: ['saved', 'rory-safe'] } },
      { who: 'owen', text: 'So. You said to ask you after two races. Are you staying?', shot: 'over', mood: 'quiet', only: { has: ['saved', 'ask-later'], not: ['no-albion', 'rory-safe'] } },
      { who: 'owen', text: 'So. Are you staying?', shot: 'over', mood: 'quiet', only: { has: 'saved', not: ['ask-later', 'no-albion', 'rory-safe'] } },
      { only: { has: 'saved', not: ['no-albion', 'rory-safe'] }, ask: [
        { say: 'Somebody has to finish the tea.', sets: ['stayed'], then: [{ who: 'owen', text: 'Good. I had not learned to spell anybody else.', shot: 'close', mood: 'warm' }] },
        { say: 'I am going, Owen. I am sorry.', sets: ['left'], then: [
          { who: 'owen', text: 'Do not be. I will write.', shot: 'close', mood: 'warm', wait: 1.0 },
          { who: 'you', text: 'Check the name.', shot: 'you', mood: 'amused' } ] },
      ] },
      { who: 'owen', text: 'Rory starts here on Monday, by the way. Ruth rang him. He asked if he should bring his own mug.', shot: 'close', mood: 'laugh', only: { has: ['saved', 'left'] } },
      { who: 'owen', text: 'Rory sent a card. He has kept his seat. There is a golfer on the front.', shot: 'close', mood: 'amused', only: { has: 'saved', not: 'left' } },
      { who: 'walt', text: 'There is post. It has come to the track, but it is for you.', shot: 'over', mood: 'warm', wait: 0.8 },
      { act: 'give', who: 'walt', prop: 'post', shot: 'insert' },
      { who: 'you', text: 'Dear Nineteen. I am eleven. I am quite good in the rain. I have written to seven teams so far.', shot: 'insert', prop: 'post', mood: 'quiet', wait: 0.8 },
      { who: 'owen', text: 'What does it say at the bottom?', shot: 'two', on: 'walt', mood: 'quiet' },
      { who: 'you', text: 'It says, please write back even if it is no.', shot: 'insert', prop: 'post', mood: 'quiet', wait: 1.0 },
      { ask: [
        { say: 'Has anybody got a pen?', sets: ['pen'], then: [{ who: 'walt', text: 'I will get the good one.', shot: 'close', mood: 'warm' }] },
        { say: 'Where does she live?', sets: ['drive-there'], then: [{ who: 'walt', text: 'Forty minutes. You have done more with less.', shot: 'close', mood: 'amused' }] },
        { say: 'Owen, how do you spell her name?', sets: ['owen-letter'], then: [{ who: 'owen', text: 'I am going to check it twice.', shot: 'close', mood: 'laugh' }] },
      ] },
      { who: 'walt', text: 'That will be number twenty, then.', shot: 'wide', mood: 'warm', wait: 1.4 },
    ],
  },
};
