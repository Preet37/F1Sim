import type { CareerEvent } from './types';

/**
 * The next one. A junior driver called Ada Marsh follows the player round, and
 * the player finds out what it is like to be Walt. She is young, so other people
 * pass on what she says.
 */
export const JUNIOR: CareerEvent[] = [
  {
    id: 'junior-shadow', arc: 'junior', title: 'Somebody behind you', speaker: 'mentor', phase: 'pre',
    when: { minSeason: 4, tiers: ['F1'], minRound: 2 },
    text: 'I have never asked you for a favour. I am asking now. There is a girl here called Ada Marsh. She is seventeen, she is quick, and nobody will talk to her, because her family has not got any money. Does that sound like anybody? Let her follow you for a weekend. She will not say a word.',
    choices: [
      { text: 'She can have a chair next to mine.', hint: 'You remember what it was like',
        effects: { bond: 11, pressure: -3 }, memory: 'Walt asked you to look after a young driver called Ada Marsh. You gave her the next chair.',
        reply: 'I knew it. I had already told her yes. I would have been in a lot of trouble.' },
      { text: 'One weekend. She carries her own bag.', hint: 'It is a yes',
        effects: { bond: 6, consistency: 0.005 }, memory: 'Walt asked you to look after a young driver called Ada Marsh. You gave her one weekend.',
        reply: 'She has only got one bag. It is a carrier bag. She will be there at six.' },
      { text: 'I am not a teacher, Walt.', hint: 'He has heard that before. From himself',
        effects: { bond: 1, pressure: -2 }, memory: 'Walt asked you to look after a young driver called Ada Marsh. You told him that you were not a teacher.',
        reply: 'No. Neither was I. She will be there on Friday anyway. I gave her your lanyard.' },
    ],
  },
  {
    id: 'junior-question', arc: 'junior', title: 'Page after page', speaker: 'engineer', anyEngineer: true, phase: 'pre',
    when: { after: { 'junior-shadow': true }, delay: 1 },
    text: 'Your shadow has not said a word for two days. She has filled a whole notebook. I looked over her shoulder. It does not say anything about the car. It says what time you eat. It says who you say good morning to. On the last page she has written, "Is it all right to be frightened?" She left it open. I think you were meant to see it.',
    choices: [
      { text: 'Write "yes" under it.', hint: 'One word is enough',
        effects: { pressure: -10, bond: 5 }, others: { mentor: 4 }, memory: 'Ada wrote down a question about being frightened. You wrote "yes" under it.',
        reply: 'She closed it and went a bit pink. Then she drank a whole cup of our coffee. That is the bravest thing I have seen all year.' },
      { text: 'Sit down and tell her about my worst day.', hint: 'You had not told anybody before',
        effects: { consistency: 0.009, bond: 6 }, others: { mentor: 4 }, memory: 'Ada wrote down a question about being frightened. You told her about your worst day.',
        reply: 'I heard some of that. I did not know about the bit with the bus. You should have rung me.' },
      { text: 'Put her in the simulator. Frightened goes away when you are busy.', hint: 'She is quick. She is really quick',
        effects: { skill: 0.006, pressure: 2 }, memory: 'Ada wrote down a question about being frightened. You put her in the simulator.',
        reply: 'She was two tenths off you by lunch. I have not told anybody. I am telling you, so that you have a bad afternoon.' },
    ],
  },
  {
    id: 'junior-race', arc: 'junior', title: 'Twentieth', speaker: 'mentor', phase: 'pre',
    when: { after: { 'junior-question': true }, delay: 3 },
    text: 'Ada had her first Formula 3 race on Sunday. She got a drive for one weekend, because somebody had a cold. She was twentieth. She did not ring her mum and she did not ring me. She rang you, did she not? What did you tell her?',
    choices: [
      { text: 'That twentieth is not last.', hint: 'It is what Walt would have said',
        effects: { pressure: -6, bond: 9 }, memory: 'Ada finished twentieth in her first race. You told her that it was not last.',
        reply: 'That is what I told you! That is exactly what I said to you! Word for word! In the rain, by the tea van!' },
      { text: 'Every mistake, in order. She asked.', hint: 'She wrote them all down',
        effects: { racecraft: 0.009, bond: 4 }, memory: 'Ada finished twentieth in her first race. You went through every mistake with her.',
        reply: 'She rang me after that. She said you were on the phone for two hours, and she had never been so happy. There is something wrong with the pair of you.' },
      { text: 'Nothing. I listened.', hint: 'It was the right thing',
        effects: { consistency: 0.007, bond: 7 }, memory: 'Ada finished twentieth in her first race. You listened.',
        reply: 'It took me thirty years to learn that one. How long did it take you? Four? I am a better teacher than I thought.' },
    ],
  },
  {
    id: 'junior-money', arc: 'junior', title: 'A drive costs money', speaker: 'manager', phase: 'pre',
    when: { after: { 'junior-race': true }, delay: 2 },
    text: 'The Marsh girl. There is a seat for her in Formula 3 next year, and they want half a budget with it. Her father sells carpets. He offered them carpets. I have been a manager for a long time, and I have never once told a client to spend money on somebody else. So I am not telling you. I am only sitting here, saying nothing, quite loudly.',
    choices: [
      { text: 'Pay it. Do not tell her who it was.', hint: 'It costs you, and nobody knows',
        effects: { pay: -0.08, money: -900_000, bond: 12, pressure: -8 }, flag: 'ada-paid', memory: 'Ada needed money for a seat. You paid, and told Dominic to keep it quiet.',
        reply: 'I will say that it was a carpet company. I will deny everything. I am going to go outside for a moment.' },
      { text: 'Make them watch her drive. Then ask about money.', hint: 'You put your name on it',
        effects: { reputation: 3, bond: 6, prep: -1 }, flag: 'ada-spoke', memory: 'Ada needed money for a seat. You made the team watch her drive first.',
        reply: 'You stood on the pit wall with your arms folded for three hours. By the end of it they were asking HER what she wanted.' },
      { text: 'It has to come from somewhere else.', hint: 'It might still work out',
        effects: { bond: -2 }, memory: 'Ada needed money for a seat. You said it had to come from somewhere else.',
        reply: 'I understand. I do. I will ask some people who owe me a favour. It is a short list, and they are all very tired of me.' },
    ],
  },
  {
    id: 'junior-grid', arc: 'junior', title: 'She has your number on her glove', speaker: 'journalist', phase: 'pre', ends: true,
    when: { after: { 'junior-money': [0, 1] }, delay: 3 },
    recall: [
      { when: { flag: 'ada-paid' }, text: 'I know who the carpet company is. I am not going to print it. I just want you to know that I know.' },
    ],
    text: 'Ada Marsh is on the Formula 3 list. A full season. I interviewed her this morning. I asked who her hero was, and she said she did not have one, she had somebody who saved her a chair. She has a number written on the inside of her glove. It is yours. What do I write about you?',
    choices: [
      { text: 'Write about her.', hint: 'She does, and everybody reads it',
        effects: { fans: 6, reputation: 4, bond: 7 }, memory: 'Ada got her seat. You told Hanne to write about her and not about you.',
        news: { headline: 'Ada Marsh gets her chance', detail: 'She will race a full season in Formula 3. She says that somebody saved her a chair.' },
        reply: 'I was hoping you would say that. I have written it already. You are in the last line.' },
      { text: 'Write that Walt started it.', hint: 'Walt frames the page',
        effects: { fans: 4, pressure: -8, bond: 4 }, others: { mentor: 12 }, memory: 'Ada got her seat. You told Hanne that Walt had started it.',
        news: { headline: 'Two drivers, one kart club', detail: 'Ada Marsh follows {first} {last} out of Walt Hargreaves\'s yard and into Formula 3.' },
        reply: 'He cried on the phone. Then he spelled his own name wrong for me.' },
      { text: 'Write that I am watching my mirrors.', hint: 'You feel eighteen again',
        effects: { skill: 0.008, fans: 4 }, memory: 'Ada got her seat. You told Hanne that you were watching your mirrors.',
        news: { headline: '{last}: "I am watching my mirrors"', detail: 'Ada Marsh has a full season in Formula 3, and somebody on the grid is keeping an eye on her.' },
        reply: 'She has read it. She said, "Good."' },
    ],
  },
  {
    id: 'junior-carpets', arc: 'junior', title: 'Four hundred carpets', speaker: 'mentor', phase: 'pre', ends: true,
    when: { after: { 'junior-money': [2] }, delay: 3 },
    text: 'You will never guess. Ada\'s dad put her on the side of his van. "Every carpet sold buys a lap." It has been in all the papers. He has sold four hundred carpets. She has got the seat. The car is going to have a rug on the side of it. Not a real one. I did ask.',
    choices: [
      { text: 'Put me down for a carpet.', hint: 'It is brown. It is very brown',
        effects: { fans: 5, pay: -0.01, money: -20_000, pressure: -8, bond: 7 }, memory: 'Ada\'s father sold four hundred carpets to pay for her seat. You bought one.',
        reply: 'I have already put you down for two. You will like them. They do not show the oil.' },
      { text: 'I should have helped, Walt.', hint: 'He does not let you off, quite',
        effects: { consistency: 0.006, bond: 8 }, memory: 'Ada\'s father sold four hundred carpets to pay for her seat. You wished that you had helped.',
        reply: 'You gave her a chair and you picked up the phone. But yes. Next time. There is always a next one. That is the good bit.' },
    ],
  },
];
