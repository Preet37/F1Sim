import type { Chapter } from '../types';

export const FIVE: Chapter = {
  id: 'five', title: 'Very nice shoes',
  before: {
    id: 'five-a', set: 'office', light: 'dusk', caption: 'Monza. Saturday evening.',
    there: ['dominic'],
    beats: [
      { who: 'dominic', text: 'Albion want you. Next year. It is a proper seat in a proper car.', shot: 'over', mood: 'warm' },
      { who: 'you', text: 'Albion has two drivers.', shot: 'you' },
      { who: 'dominic', text: 'It was Rory\'s idea. He would rather have you next to him than behind him.', shot: 'close', mood: 'amused' },
      { who: 'dominic', text: 'They would like an answer by the end of the season. And they would like Kestrel not to hear about it.', shot: 'close', mood: 'quiet' },
      { who: 'dominic', text: 'It is more money than this whole lorry park.', shot: 'over', mood: 'amused', wait: 0.4 },
      { ask: [
        { say: 'Tell them yes.', sets: ['albion-yes'], then: [{ who: 'dominic', text: 'I already have. I like to save time.', shot: 'close', mood: 'laugh' }] },
        { say: 'Tell them I am thinking.', sets: ['albion-maybe'], then: [{ who: 'dominic', text: 'Of course. Think as slowly as you like. They pay by the year.', shot: 'close', mood: 'warm' }] },
        { say: 'Tell them no.', sets: ['albion-no'], then: [{ who: 'dominic', text: 'I shall tell them that you are thinking.', shot: 'close', mood: 'amused' }] },
      ] },
      { act: 'leave', who: 'dominic', shot: 'wide' },
      { act: 'enter', who: 'owen', shot: 'wide' },
      { who: 'owen', text: 'Who was that?', shot: 'two' },
      { ask: [
        { say: 'Albion. They have offered me a seat.', sets: ['told-owen'], then: [
          { who: 'owen', text: 'Right. Is it a good one?', shot: 'close', mood: 'quiet', wait: 0.6 },
          { who: 'you', text: 'It is very good.', shot: 'you', mood: 'quiet' },
          { who: 'owen', text: 'Then I am glad. I would be gladder if it was rubbish.', shot: 'close', mood: 'sad' } ] },
        { say: 'Nobody. Wrong door.', sets: ['lied-owen'], then: [
          { who: 'owen', text: 'Right.', shot: 'close', mood: 'quiet', wait: 0.8 },
          { who: 'owen', text: 'Nobody had very nice shoes.', shot: 'close', mood: 'dry', wait: 0.6 } ] },
      ] },
    ],
  },
  moment: {
    id: 'five', circuit: 'monza', title: 'The bus queue',
    brief: 'Five cars in three seconds, nose to tail. Four laps left at Monza.',
    start: 'rolling', lap: 50, of: 53, place: 7, light: 'day',
    near: [{ car: 'WHI', gapS: -2.4, tyre: 'hard', ageLaps: 25, level: -43 }, { car: 'VAS', gapS: -1.8, tyre: 'hard', ageLaps: 26, level: -37 }, { car: 'TAN', gapS: -1.2, tyre: 'hard', ageLaps: 22, level: -24 }, { car: 'LIN', gapS: -0.6, tyre: 'hard', ageLaps: 25, level: -26 }, { car: 'MBE', gapS: 1.1, level: -13 }],
    rivals: -6, tyre: { compound: 'medium', ageLaps: 8 },
    goal: { kind: 'place', place: 5, label: 'Finish 5th or better' },
    extra: [{ kind: 'place', place: 3, label: 'Finish on the podium' }, { kind: 'ahead', car: 'WHI', label: 'Finish ahead of Rory' }],
    radio: [
      { cue: { at: 'seconds', n: 5 }, lines: [{ who: 'owen', text: 'Everybody is towing everybody. It is a bus queue at two hundred miles an hour. Do not get to the front of it too early.', mood: 'dry' }] },
      { cue: { at: 'firstPass' }, lines: [{ who: 'owen', text: 'Lovely. Do that again, and again.', mood: 'warm' }] },
      { cue: { at: 'halfway' }, only: { not: 'passed-WHI' }, lines: [{ who: 'owen', text: 'Whitfield is still in front of you. He thinks that podium is his.', mood: 'quiet' }, { who: 'you', text: 'It looks comfortable.', mood: 'amused' }] },
      { cue: { at: 'passed', car: 'WHI' }, lines: [{ who: 'owen', text: 'You have just passed Rory Whitfield. I am not going to say anything else. I am going to sit very still.', mood: 'worried' }] },
      { cue: { at: 'lastLap' }, lines: [{ who: 'owen', text: 'Last lap. Whatever you have been saving, stop saving it.', mood: 'urgent' }] },
      { cue: { at: 'flag' }, only: { has: 'five-podium' }, lines: [
        { who: 'you', text: 'Owen? Owen, was that a podium? Tell me that was a podium!', mood: 'shout' },
        { who: 'owen', text: 'I have knocked my tea over.', mood: 'quiet', wait: 1.2 },
        { who: 'owen', text: 'Eleven years, Nineteen. I have never knocked my tea over.', mood: 'proud' } ] },
      { cue: { at: 'flag' }, only: { not: 'five-podium' }, lines: [{ who: 'owen', text: 'That is the flag. I have aged about nine years. Well driven.', mood: 'warm' }] },
    ],
    after: [{ flag: 'five-podium', when: 'extra0' }, { flag: 'five-good', when: 'goal' }, { flag: 'five-beat-rory', when: 'extra1' }],
  },
  after: {
    id: 'five-b', set: 'paddock', light: 'night', caption: 'Monza. When the crowd has gone home.',
    there: ['ruth'],
    beats: [
      { act: 'show', who: 'ruth', prop: 'trophy', shot: 'insert', only: { has: 'five-podium' } },
      { who: 'ruth', text: 'My father built a cabinet for these. We keep the printer paper in it.', shot: 'close', mood: 'warm', only: { has: 'five-podium' } },
      { who: 'ruth', text: 'I shall have to find somewhere else for the paper.', shot: 'over', mood: 'proud', wait: 0.7, only: { has: 'five-podium' } },
      { who: 'ruth', text: 'You are in the top five at Monza. My father would have rung everybody he knew.', shot: 'close', mood: 'proud', only: { has: 'five-good', not: 'five-podium' } },
      { who: 'ruth', text: 'It was a good try. I am rather tired of good tries.', shot: 'close', mood: 'tired', only: { not: 'five-good' } },
      { act: 'leave', who: 'ruth', shot: 'wide' },
      { act: 'enter', who: 'hanne', shot: 'wide' },
      { who: 'hanne', text: 'I have a story. It says that if you finish ninth, Kestrel closes, and that sixty-one people do not know it yet.', shot: 'over', mood: 'plain' },
      { who: 'hanne', text: 'It is true. It runs on Thursday.', shot: 'close', mood: 'quiet' },
      { who: 'you', text: 'Why are you telling me?', shot: 'you', mood: 'worried' },
      { who: 'hanne', text: 'Because I liked the one about the letters.', shot: 'close', mood: 'warm', wait: 0.5 },
      { ask: [
        { say: 'Let Ruth tell them first.', sets: ['gave-ruth-time'], then: [{ who: 'hanne', text: 'I can give her until Wednesday night. Not one hour more.', shot: 'close', mood: 'plain' }] },
        { say: 'Then print it.', sets: ['print-it'], then: [{ who: 'hanne', text: 'I was going to. But it is kinder when somebody says so.', shot: 'close', mood: 'quiet' }] },
        { say: 'Who told you?', sets: ['asked-source'], then: [
          { who: 'hanne', text: 'I do not say who.', shot: 'close', mood: 'plain' },
          { who: 'hanne', text: 'He had very nice shoes.', shot: 'close', mood: 'dry', wait: 0.9 } ] },
      ] },
    ],
  },
};
