import type { CareerEvent } from './types';

/**
 * Things said once that come back.
 *
 * "I will be in front next time." "Ask me when I lose." Somebody wrote each of
 * these down when the player said it. These are the days they are taken out
 * again, and what they say depends on what happened in between.
 */
export const KEPT: CareerEvent[] = [
  // --- "I will be in front next time" --------------------------------------------------
  {
    id: 'mate-board-clean', title: 'A clean white square', speaker: 'principal', phase: 'post', chapter: true,
    when: { mode: 'driver', after: { 'mate-ahead': [2] }, delay: 1, unheard: ['mate-board-still'], finished: true, teammateAhead: false },
    facts: ['pos', 'teammate'],
    text: 'You will have seen the whiteboard in my office. It said that you were going to be in front next time. I wrote it up so that I would not forget, and then everybody who came in read it, and I could see them counting. Today your teammate was behind you. So I have wiped it. There is a clean white square there now, and people are already asking me what goes in it.',
    choices: [
      { text: 'The same again.', hint: 'You are not finished',
        effects: { trust: 6, skill: 0.004, pressure: 4 }, memory: 'You had promised to finish in front of {teammate} next time, and you did.',
        reply: 'I had already put the lid back on the pen. Good.' },
      { text: 'Both of us in the points.', hint: 'The whole garage reads that board',
        effects: { trust: 8, morale: 4 }, others: { teammate: 8 }, memory: 'You had promised to finish in front of {teammate} next time, and you did. Then you asked for something for both of you.',
        reply: 'For both of you. I have been doing this for a long time, and nobody has ever asked me to write that.' },
      { text: 'Leave it clean. I like it clean.', hint: 'You breathe out',
        effects: { pressure: -9, trust: 4 }, memory: 'You had promised to finish in front of {teammate} next time, and you did, and the board was wiped.',
        reply: 'So do I. It is the only tidy thing in there.' },
    ],
  },
  {
    id: 'mate-board-still', title: 'It is still on the board', speaker: 'principal', phase: 'post', chapter: true,
    when: { mode: 'driver', after: { 'mate-ahead': [2] }, delay: 1, unheard: ['mate-board-clean'], teammateAhead: true, minLeft: 1 },
    facts: ['teammate'],
    text: 'There is a line on the whiteboard in my office. It says that you are going to be in front next time. This was next time, and your teammate was in front. I have not rubbed it out. I have written a small number two after it. I would like to know how many numbers I am going to need.',
    choices: [
      { text: 'None. I should not have said it.', hint: 'It takes some of the weight off',
        effects: { pressure: -8, trust: 2 }, memory: 'You had promised to finish in front of {teammate} next time, and it did not happen. You took it back.',
        reply: 'You are allowed to say it. I only wish that you would say it after, and not before. I will wipe it off.' },
      { text: 'Leave it up until it is true.', hint: 'You see it every time you walk past',
        effects: { skill: 0.007, racecraft: 0.004, pressure: 9 }, memory: 'You had promised to finish in front of {teammate} next time, and it did not happen. You left it on the board.',
        reply: 'It is a permanent pen. I found that out this morning.' },
      { text: 'Show me their laps next to mine.', hint: 'A long evening, and a useful one',
        effects: { racecraft: 0.008, consistency: 0.004, trust: 3 }, memory: 'You had promised to finish in front of {teammate} next time, and it did not happen. You spent the evening on the laps.',
        reply: 'I was hoping for that one. They are on the table. I have made a start.' },
    ],
  },

  // --- "Will be higher this time" ------------------------------------------------------------
  {
    id: 'close-preview-yes', title: 'The third true one', speaker: 'journalist', phase: 'closing', chapter: true, every: 4,
    when: { chose: { 'open-midfield': [0] }, improved: true },
    facts: ['lastpos', 'table'],
    text: 'I keep the previews. I told you that I read them back in the last week of the season, and this is that week. Yours says, "Will be higher this time." And you are. I have read out forty of these since this morning. This is the third one that was true.',
    choices: [
      { text: 'What were the other two?', hint: 'You are in odd company',
        effects: { bond: 9, pressure: -5 }, memory: 'She had kept the line you gave her for the preview. It was one of three that came true.',
        reply: 'A driver who said that it would rain at Spa. And the cook, who said that she would leave. The soup has not been the same.' },
      { text: 'Take down next year\'s now. "Higher again."', hint: 'It is in print now',
        effects: { reputation: 3, fans: 3, pressure: 5 }, memory: 'She had kept the line you gave her for the preview, and it was true. You gave her another one.',
        news: { headline: '{last} says it again', detail: 'P{lastpos} last year, P{table} this year, and we are told that it does not stop here.' },
        reply: 'Before the winter? You are not leaving yourself a lot of room. I like it. Printed.' },
    ],
  },
  {
    id: 'close-preview-no', title: 'I read them back', speaker: 'journalist', phase: 'closing', chapter: true, every: 4,
    when: { chose: { 'open-midfield': [0] }, improved: false },
    facts: ['lastpos', 'table'],
    text: 'I keep the previews. I told you that I read them back in the last week of the season, and this is that week. Yours says, "Will be higher this time." And you are not. I do not enjoy this part. I do it because everybody else only prints the promises.',
    choices: [
      { text: 'Print the two next to each other.', hint: 'The paddock respects it',
        effects: { reputation: 3, bond: 8 }, memory: 'She read back the line you gave her for the preview. It had not come true, and you told her to print it.',
        news: { headline: '{last} asks us to print this', detail: 'The promise was to finish higher than P{lastpos}. The season ended in P{table}.' },
        reply: 'You are sure? Two people have asked me today if I could lose the notebook. One of them offered me a watch.' },
      { text: 'I meant it when I said it.', hint: 'She knows',
        effects: { pressure: -6, bond: 6, skill: 0.004 }, memory: 'She read back the line you gave her for the preview. It had not come true, but you had meant it.',
        reply: 'I know. That is why I wrote it down. I do not write down the ones who do not mean it.' },
    ],
  },

  // --- "Ask me when I lose" ------------------------------------------------------------------------
  {
    id: 'close-asked-to', title: 'In pencil', speaker: 'journalist', phase: 'closing', once: 'career', chapter: true,
    when: { lastYear: { 'close-champion-again': [0] }, minPosition: 2 },
    facts: ['table'],
    text: 'A year ago you were champion, and I asked you when you would get tired of it. You said, "Ask me when I lose." I wrote it in my diary, in pencil, on today\'s page. You have lost, and it is today. I have walked round the building twice to see if I could forget. So. When did you get tired of it?',
    choices: [
      { text: 'I did not. I got beaten.', hint: 'People will repeat that one',
        effects: { reputation: 4, fans: 4, skill: 0.005, pressure: 3 }, memory: 'You had told her to ask you when you lost. She asked, and you said that you were not tired, only beaten.',
        news: { headline: '"I did not get tired. I got beaten."', detail: '{first} {last}, the champion until this evening.' },
        reply: 'I am going to go over that one in pen.' },
      { text: 'In about the fourth race. I did not tell anybody.', hint: 'You have not said it out loud before',
        effects: { pressure: -16, bond: 12 }, memory: 'You had told her to ask you when you lost. She asked, and you told her the truth.',
        reply: 'I know. I was at the fourth race. I have been waiting for you to say it, and I am not going to print it. Go home. Sleep.' },
      { text: 'Rub it out, and ask me next year.', hint: 'You are not finished',
        effects: { racecraft: 0.007, pressure: 4, bond: 4 }, memory: 'You had told her to ask you when you lost. She asked, and you told her to try again in a year.',
        reply: 'I brought a rubber. I thought that you might say that.' },
    ],
  },

  // --- "I do not want to have this conversation twice" ----------------------------------------------
  {
    id: 'close-mate-cancel', title: 'A meeting we do not need', speaker: 'principal', phase: 'closing', chapter: true, every: 3,
    when: { mode: 'driver', lastYear: { 'close-mate-lost': [2] }, newTeam: false, minMateLead: 1 },
    facts: ['matescore', 'teammate'],
    text: 'I have a meeting in my diary for this evening. I put it there a year ago. You had been beaten by the car next to yours, and you told me that you did not want to have that conversation twice, so I booked it, so that we could cancel it. You beat your teammate this year. I have just crossed it out. I pressed so hard that it has gone through to March.',
    choices: [
      { text: 'What do we do with the hour?', hint: 'They have already thought about it',
        effects: { trust: 8, pressure: -9 }, memory: 'You had said that your teammate would not beat you two years in a row, and you were right. The meeting was cancelled.',
        reply: 'I have bread, and I have cheese, and I have a window. Sit down. We are not going to talk about racing.' },
      { text: 'Book it again for next year.', hint: 'It worked once',
        effects: { trust: 6, skill: 0.007, pressure: 4 }, memory: 'You had said that your teammate would not beat you two years in a row, and you were right. You had the meeting booked again.',
        reply: 'The same day, at the same time. I hope that you never come.' },
    ],
  },
  {
    id: 'close-mate-again', title: 'The meeting we were going to cancel', speaker: 'principal', phase: 'closing', chapter: true, every: 3,
    when: { mode: 'driver', lastYear: { 'close-mate-lost': [2] }, newTeam: false, maxMateLead: -1 },
    facts: ['matescoreback', 'teammate'],
    text: 'There is a meeting in my diary that we were going to cancel. It is now. Your teammate was in front again. A year ago you told me that you did not want to have this conversation twice. I do not want to have it either, so I am not going to say anything. I am going to sit here, and you are going to tell me what you need.',
    choices: [
      { text: 'To start again. Everything, from the first Friday.', hint: 'A hard winter',
        effects: { racecraft: 0.008, consistency: 0.006, pressure: 5, trust: 2 }, memory: 'The car next to yours beat you for a second year. You asked to start again from nothing.',
        reply: 'Then we start on Monday. I will bring the bread. It is going to be a long one.' },
      { text: 'Somebody to tell me that I am still good at this.', hint: 'It is hard to ask for',
        effects: { pressure: -14, trust: 5 }, memory: 'The car next to yours beat you for a second year. You asked your boss if you were still good at this.',
        reply: 'You are. I have two cars, and I can have anybody I like in them, and I have you. I ought to have said that in the spring.' },
    ],
  },
];
