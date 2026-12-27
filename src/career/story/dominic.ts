import type { CareerEvent } from './types';

/**
 * Page nineteen. The manager has been taking more than he said, and the reason
 * is not the one it looks like. Driver careers only: an owner pays himself.
 */
export const DOMINIC: CareerEvent[] = [
  {
    id: 'dom-page', arc: 'dominic', title: 'Page nineteen', speaker: 'mentor', phase: 'pre',
    when: { mode: 'driver', minSeason: 2, minRound: 2, notFlag: 'dom-away' },
    text: 'Do you read your contracts? No. Nor do I. But I was looking for my glasses, and I sat down with yours, and I got as far as page nineteen. It says that Dominic takes fifteen per cent. Fifteen. You told me that it was ten. Maybe there is a reason. I am only telling you what is on page nineteen.',
    choices: [
      { text: 'I will ask him.', hint: 'Straight to his face',
        effects: { pressure: 3, bond: 4 }, memory: 'Walt read your contract. Dominic was taking fifteen per cent, and you had thought it was ten.',
        reply: 'Good. Ask him nicely first. You can always stop being nice. It is hard to go the other way.' },
      { text: 'Say nothing. I want to see if he tells me.', hint: 'You wait',
        effects: { pressure: 6, consistency: 0.004 }, memory: 'Walt read your contract. You waited to see if Dominic would tell you about page nineteen himself.',
        reply: 'That is a cold way to do it. It might be a clever way. I will keep my mouth shut. I will try.' },
      { text: 'He is finished. Tell him to clear his desk.', hint: 'You are on your own now',
        effects: { pressure: 8, pay: 0.1, bond: -3 }, others: { manager: -25 }, flag: 'dom-away', memory: 'Walt read your contract, and you sacked Dominic the same afternoon.',
        reply: 'Without asking him why? All right. You are angry. I would be angry. I will tell him. I do not think I am going to enjoy it.' },
    ],
  },
  {
    id: 'dom-ask', arc: 'dominic', title: 'The other five', speaker: 'manager', phase: 'pre',
    when: { after: { 'dom-page': [0] }, delay: 1 },
    text: 'Page nineteen. Yes. I have been waiting for this. In your first season, nobody would insure you. You were nobody, in the slowest car there was. If you had been hurt, there was nothing. So I paid for it. Out of my own pocket. The extra five is me, taking it back. I should have told you. I was ashamed that I needed it back.',
    choices: [
      { text: 'Why did you not just say so?', hint: 'He takes his glasses off',
        effects: { bond: 13, pressure: -5 }, memory: 'The extra five per cent was Dominic, paying himself back for insuring you when nobody else would.',
        reply: 'Because I am a man who has nice cufflinks. People do not hire me to be short of money. It was vanity. That is all it was.' },
      { text: 'Keep what you are owed. Then it goes back to ten.', hint: 'Fair, and more money for you',
        effects: { pay: 0.05, bond: 8, consistency: 0.005 }, memory: 'Dominic had been paying himself back for your insurance. You agreed that it would go back to ten per cent.',
        reply: 'It was paid off in the spring. I forgot to stop. No. That is not true. I noticed, and I did not stop. It stops today.' },
      { text: 'You should have told me. We are done.', hint: 'You walk out',
        effects: { pressure: 6, pay: 0.1, bond: -20 }, flag: 'dom-away', memory: 'Dominic told you why he had taken the extra five per cent. You let him go anyway.',
        reply: 'Yes. I should have. Here is the key to the filing cabinet. The second drawer sticks. You have to talk to it.' },
    ],
  },
  {
    id: 'dom-confess', arc: 'dominic', title: 'He brought the page with him', speaker: 'manager', phase: 'pre',
    when: { after: { 'dom-page': [1] }, delay: 2 },
    text: 'I need to tell you something, and I have brought the page with me so that I cannot lose my nerve. I take fifteen, not ten. In your first season nobody would insure you, so I paid, and I have been taking it back a bit at a time. I ought to have said. And then I left it so long that I did not know how to.',
    choices: [
      { text: 'I know. I was waiting for you to say it.', hint: 'He sits down very suddenly',
        effects: { bond: 15, reputation: 1 }, memory: 'Dominic came and told you about page nineteen himself. You had known the whole time.',
        reply: 'You KNEW? You let me order the lobster! I have been ill for a month! That is, no. That is fair. That is completely fair.' },
      { text: 'Thank you for paying. Now it stops.', hint: 'Straight, and kind',
        effects: { pay: 0.05, bond: 11, pressure: -5 }, memory: 'Dominic came and told you about page nineteen himself. You thanked him, and it went back to ten.',
        reply: 'It stops today. I have crossed it out. I have initialled it. I have initialled it twice, I was so pleased.' },
    ],
  },
  {
    id: 'dom-alone', arc: 'dominic', title: 'You did it yourself', speaker: 'engineer', anyEngineer: true, phase: 'pre',
    when: { after: { 'dom-page': [2], 'dom-ask': [2] } },
    text: 'I heard that you did your own sponsor meeting. I also heard that they offered you a number and you said, "That seems like a lot," and they made it smaller. I am not laughing. There is a phone ringing in Dominic\'s old office. It has been ringing since Monday. Somebody should probably pick it up.',
    choices: [
      { text: 'I will ring Dominic.', hint: 'You miss him. It is annoying',
        effects: { pressure: -6, bond: 3 }, others: { manager: 10 }, memory: 'You tried to be your own manager, and talked your own price down. Then you rang Dominic.',
        reply: 'Good. Ring him before you sell the car.' },
      { text: 'I am going to learn how to do this.', hint: 'You read page one to page nineteen',
        effects: { reputation: 3, pressure: 5, consistency: 0.005 }, memory: 'You tried to be your own manager, and talked your own price down. You stuck at it.',
        reply: 'Start with not saying "that seems like a lot".' },
    ],
  },
  {
    id: 'dom-back', arc: 'dominic', title: 'I bought my own coffee', speaker: 'manager', fromAway: true, phase: 'pre',
    when: { after: { 'dom-alone': true } },
    text: 'I am outside. I did not want to come in without being asked. I have written down every penny I ever took and what it was for. It is all here. The extra was for your insurance, that first year, when nobody else would pay it. I am not asking for anything. Actually, that is not true. I am asking for my job.',
    choices: [
      { text: 'Come in. Ten per cent. And you tell me things.', hint: 'He is back, on your terms',
        effects: { bond: 18, reputation: 2, pressure: -8 }, clear: 'dom-away', memory: 'Dominic came back with a list of every penny. You gave him his job, at ten per cent.',
        reply: 'Ten per cent, and I tell you things. The first thing is that somebody has moved my chair.' },
      { text: 'You paid for my insurance? Why did you not say?', hint: 'You had not known',
        effects: { bond: 22, pressure: -5 }, clear: 'dom-away', memory: 'Dominic came back, and you found out that he had paid for your insurance when nobody else would.',
        reply: 'You were very young, and you had just bought your first proper helmet, and you were so proud of it. I was not going to talk to you about hospitals.' },
    ],
  },
  {
    id: 'dom-deal', arc: 'dominic', title: 'A very good breakfast', speaker: 'manager', phase: 'pre', ends: true,
    when: { after: { 'dom-ask': [0, 1], 'dom-confess': true, 'dom-back': true }, delay: 3 },
    text: 'I would like to make it up to you, and I only know one way to do that. I have had three breakfasts this morning. I can get you more money where you are, or I can get you more time where you are, or I can get you a phone call from somebody better at the end of the season. I can do one of them really well. Which one?',
    choices: [
      { text: 'More money. Page nineteen money.', hint: 'Better paid, from today',
        effects: { pay: 0.15, bond: 6 }, memory: 'Dominic wanted to make it up to you. He got you a pay rise before lunch.',
        reply: 'Done. I made him cry. In a good way. I took ten per cent, and I counted it out loud.' },
      { text: 'More time. I want to stay and build something.', hint: 'Another year, and a warmer team',
        effects: { years: 1, trust: 8, bond: 7 }, memory: 'Dominic wanted to make it up to you. He got you another year.',
        reply: 'One more year. They were going to offer it anyway, but they did not know that until I explained it to them.' },
      { text: 'The phone call.', hint: 'An offer from a quicker team at the end of the season',
        effects: { seat: 1, reputation: 2, bond: 6 }, memory: 'Dominic wanted to make it up to you. He got you an offer from a quicker team.',
        reply: 'It will ring in the last week of the season. Act surprised. Not that surprised. A bit less. There.' },
    ],
  },
];
