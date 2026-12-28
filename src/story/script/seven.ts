import type { Chapter } from '../types';

export const SEVEN: Chapter = {
  id: 'seven', title: 'One lap',
  before: {
    id: 'seven-a', set: 'shed', light: 'dusk', caption: 'Walt\'s kart track. Tuesday.',
    there: ['walt'],
    beats: [
      { who: 'walt', text: 'They have sold the land. It is going to be warehouses. The man came round himself, and he brought cake, so I could not even shout at him.', shot: 'wide', mood: 'tired' },
      { who: 'you', text: 'When?', shot: 'you', mood: 'worried' },
      { who: 'walt', text: 'When the season ends. Forty-one years I have opened that gate.', shot: 'close', mood: 'sad' },
      { who: 'walt', text: 'He said that I could have it, for the same money. So I looked in the biscuit tin.', shot: 'over', mood: 'dry', wait: 0.4 },
      { act: 'give', who: 'walt', prop: 'box', shot: 'insert' },
      { who: 'walt', text: 'I was clearing out, and I found these.', shot: 'over', mood: 'plain' },
      { who: 'you', text: 'You kept copies?', shot: 'insert', prop: 'box', mood: 'quiet', wait: 0.6 },
      { who: 'walt', text: 'All nineteen. I typed them, you know. You only did the first one by hand, and then your wrist hurt. That was the one to Miss Kestrel.', shot: 'close', mood: 'warm' },
      { who: 'walt', text: 'I never thought that a letter would get you in.', shot: 'close', mood: 'quiet', wait: 0.5 },
      { ask: [
        { say: 'Then why did we send them?', sets: ['why-send'], then: [{ who: 'walt', text: 'Because every week that you were waiting for the post, you came back on Sunday.', shot: 'close', mood: 'warm' }] },
        { say: 'One of them did.', sets: ['one-did'], then: [{ who: 'walt', text: 'Eleven years late. I have had parcels like that.', shot: 'close', mood: 'amused' }] },
        { say: 'I would have stopped without them.', sets: ['would-have-stopped'], then: [{ who: 'walt', text: 'I know. I used to post them on different days.', shot: 'close', mood: 'warm' }] },
      ] },
      { who: 'walt', text: 'Go on. You have got a race, and I have got a gate to paint.', shot: 'wide', mood: 'warm' },
      { who: 'you', text: 'They are knocking it down, Walt.', shot: 'you', mood: 'quiet' },
      { who: 'walt', text: 'Then they can knock down a nice one.', shot: 'close', mood: 'proud', wait: 0.6 },
    ],
  },
  moment: {
    id: 'seven', circuit: 'bahrain', title: 'Everything at once',
    brief: 'Qualifying. Kestrel have one car, and it scores nothing from the back. One set of new tyres, one lap.',
    start: 'lap', lap: 1, of: 1, place: 12, light: 'night',
    rivals: -13, tyre: { compound: 'soft', ageLaps: 0 },
    goal: { kind: 'gridPlace', place: 10, label: 'Qualify in the top ten' },
    extra: [{ kind: 'gridPlace', place: 6, label: 'Qualify in the top six' }, { kind: 'clean', label: 'Stay inside the lines' }],
    radio: [
      { cue: { at: 'seconds', n: 3 }, lines: [
        { who: 'owen', text: 'One set of tyres left. One lap. I am going to stop talking, which will be hard for both of us.', mood: 'dry' } ] },
      { cue: { at: 'lights' }, lines: [{ who: 'owen', text: 'Clear road. Go and find it.', mood: 'quiet' }] },
      { cue: { at: 'halfway' }, lines: [{ who: 'owen', text: 'Yes. Yes. Keep going.', mood: 'quiet' }] },
      { cue: { at: 'offTrack' }, lines: [{ who: 'owen', text: 'Forget it. It has gone. The next corner is still there.', mood: 'hard' }] },
      { cue: { at: 'flag' }, only: { has: 'seven-six' }, lines: [{ who: 'you', text: 'How was that?' }, { who: 'owen', text: 'I am looking at it. I think that the clock is broken. Do not move.', mood: 'proud' }] },
      { cue: { at: 'flag' }, only: { has: 'seven-good', not: 'seven-six' }, lines: [{ who: 'you', text: 'How was that?' }, { who: 'owen', text: 'Top ten. In this car. I am going to have to sit down.', mood: 'proud' }] },
      { cue: { at: 'flag' }, only: { not: 'seven-good' }, lines: [{ who: 'you', text: 'How was that?' }, { who: 'owen', text: 'Close. Not close enough. We will do it the long way round.', mood: 'warm' }] },
    ],
    after: [{ flag: 'seven-six', when: 'extra0' }, { flag: 'seven-good', when: 'goal' }],
  },
  after: {
    id: 'seven-b', set: 'garage', light: 'dusk', caption: 'Bahrain. Sunday night, after the race.',
    there: ['rory'],
    beats: [
      { who: 'rory', text: 'You found half a second on Saturday. Where do you keep them?', shot: 'wide', mood: 'warm', only: { has: 'seven-good' } },
      { who: 'rory', text: 'You looked quick on Saturday. The clock did not think so, but you looked it.', shot: 'wide', mood: 'warm', only: { not: 'seven-good' } },
      { who: 'rory', text: 'There is only one seat, you know. At Albion.', shot: 'close', mood: 'quiet', wait: 0.7 },
      { who: 'you', text: 'Dominic said that it was your idea.', shot: 'you', mood: 'worried' },
      { who: 'rory', text: 'It is my seat.', shot: 'close', mood: 'hard', wait: 0.6 },
      { who: 'rory', text: 'I found out on Tuesday. My father plays golf with them. They told him on the ninth hole.', shot: 'over', mood: 'sad' },
      { who: 'rory', text: 'You beat me at Monza, and since then nobody there looks at me.', shot: 'close', mood: 'quiet', only: { has: 'five-beat-rory' } },
      { who: 'rory', text: 'I beat you at Monza, and they still rang my father.', shot: 'close', mood: 'quiet', only: { not: 'five-beat-rory' } },
      { who: 'you', text: 'Dominic told the newspaper about Kestrel as well.', shot: 'you', mood: 'plain' },
      { who: 'rory', text: 'Of course he did. When a team closes, somebody has to find its drivers a home. He looks after people.', shot: 'close', mood: 'dry' },
      { who: 'you', text: 'Generally.', shot: 'you', mood: 'dry' },
      { ask: [
        { say: 'Then I am not coming.', sets: ['rory-safe'], then: [
          { who: 'rory', text: 'Do not be nice about it. I have practised a whole speech.', shot: 'close', mood: 'amused' },
          { who: 'rory', text: 'Thank you.', shot: 'close', mood: 'quiet', wait: 1.0 } ] },
        { say: 'Then drive faster.', sets: ['rory-cold'], then: [
          { who: 'rory', text: 'There you are. I wondered when you would turn up.', shot: 'close', mood: 'hard' } ] },
        { say: 'What are you going to do?', sets: ['rory-friend'], then: [
          { who: 'rory', text: 'I am going to stand on his shoes.', shot: 'close', mood: 'laugh', wait: 0.4 } ] },
      ] },
      { who: 'rory', text: 'See you at the last one.', shot: 'wide', mood: 'quiet' },
      { act: 'leave', who: 'rory', shot: 'wide' },
    ],
  },
};
