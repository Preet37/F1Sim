import type { CareerEvent, When } from './types';

/**
 * Where you come from, and who does not believe in it.
 *
 * Each of the four beginnings has its own first season. Somebody doubts you,
 * and they have a thing to prove it with: Hanne has a list of eleven names,
 * Owen has a sum, Nuno puts up a hook, and Gordon Pike has already written the
 * headline. Somebody else asks about the worry underneath. The thing comes back
 * at the end of that year, once in Formula 2 and once in Formula 1, and by then
 * it means something different.
 *
 * The kart club kid has the letters (`ladder.ts`) and the film crew (`film.ts`)
 * in that year as well, so there is less here for them.
 */
const year1 = (origin: string, minRound: number): When => ({ mode: 'driver', tiers: ['F3'], maxSeason: 1, origin: [origin], minRound });
/** Near the end of the first year. The doubt has to have been said, and there is a race to come. */
const ending = (origin: string, doubt: string): When => ({ ...year1(origin, 7), after: { [doubt]: true }, delay: 2, minLeft: 1 });
/** Once in the first year in Formula 2, and once in the first year in Formula 1. */
const again = (tier: string, doubt: string): When =>
  ({ mode: 'driver', tiers: [tier], newTier: true, minRound: 4, after: { [doubt]: true }, laterSeason: true });

/** The first day of the other three. The kart club kid's is `f3-arrival`. */
export const ORIGIN_DAYS: CareerEvent[] = [
  {
    id: 'late-first', title: 'One page', speaker: 'engineer', phase: 'opening', once: 'career', chapter: true,
    when: { mode: 'driver', tiers: ['F3'], maxSeason: 1, origin: ['late'] },
    text: 'I am Owen, I run your side of the garage. Every car in Formula 3 is built the same, and ours is still the one at the back. The top two drivers go up at the end of the year. They give me a file about whoever I am getting, and it is usually this thick. Yours is one page, and most of it is your address. What shall I write on it?',
    choices: [
      { text: 'Quick. Late, but quick.', hint: 'More speed, more eyes on you',
        effects: { skill: 0.006, fans: 2, pressure: 5 }, memory: 'On your first day Owen had one page about you. You told him to write "quick" on it.',
        reply: 'One word. That is the best file that I have ever been given. It fits in my pocket.' },
      { text: 'Nothing yet. Watch first.', hint: 'Steadier, and he likes it',
        effects: { consistency: 0.01, pressure: -4, bond: 5 }, memory: 'On your first day Owen had one page about you. You told him to watch first and write later.',
        reply: 'Good. I do my best work when nobody has told me what I am going to see.' },
      { text: 'Leave room. I learn fast.', hint: 'Better wheel to wheel',
        effects: { racecraft: 0.008, trust: 3, bond: 3 }, memory: 'On your first day Owen had one page about you. You told him to leave some room on it.',
        reply: 'I have stapled a second page to it. It is empty. Go and do something about that.' },
    ],
  },
  {
    id: 'mech-first', title: 'Put the spanner down', speaker: 'engineer', phase: 'opening', once: 'career', chapter: true,
    when: { mode: 'driver', tiers: ['F3'], maxSeason: 1, origin: ['mechanic'] },
    text: 'Put the spanner down. I am Owen, I run your side of the garage, and you are the driver. You have been in here for four minutes and you have tidied the wall. Every car in Formula 3 is built the same, and ours is still the one at the back. The top two drivers go up at the end of the year. So which one of you have they sent me? The one with the gloves, or the one with the helmet?',
    choices: [
      { text: 'The helmet. I will leave the wall alone.', hint: 'More speed',
        effects: { skill: 0.006, pressure: 3 }, memory: 'On your first day you tidied the spanners. You promised Owen that you would leave the wall alone.',
        reply: 'Good. It is very tidy, though. I am going to say that I did it.' },
      { text: 'Both. They came in the same bag.', hint: 'Better on tyres',
        effects: { tyreManagement: 0.012, trust: 5, bond: 5 }, memory: 'On your first day you told Owen that he was getting the driver and the mechanic.',
        reply: 'Then I have a driver who can tell me what is broken, and not only that something is. I have waited years for one of those.' },
      { text: 'Who put the ten next to the thirteen?', hint: 'The garage likes you',
        effects: { trust: 6, pressure: -4, bond: 3 }, memory: 'On your first day you found two spanners in the wrong order. It was a test.',
        reply: 'That was Nuno. He did it on purpose. It is a test, and you are the first driver who has ever passed it.' },
    ],
  },
  {
    id: 'sim-first', title: 'What the bedroom did not have', speaker: 'engineer', phase: 'opening', once: 'career', chapter: true,
    when: { mode: 'driver', tiers: ['F3'], maxSeason: 1, origin: ['simracer'] },
    text: 'I am Owen, I run your side of the garage. Every car in Formula 3 is built the same, and ours is still the one at the back. The top two drivers go up at the end of the year. Now. You have done thousands of laps, and nearly all of them were in a bedroom. So I have made a list of what the bedroom did not have. It has a smell. It has a weight. And it hurts. Is there anything else that you want on the list?',
    choices: [
      { text: 'No. I know where the corners go.', hint: 'Steadier',
        effects: { consistency: 0.01, pressure: -3 }, memory: 'On your first day you told Owen that you knew where the corners went.',
        reply: 'You do. I checked. You know where they go better than I do. Now we will find out what they weigh.' },
      { text: 'Other people. They were quieter at home.', hint: 'Better wheel to wheel',
        effects: { racecraft: 0.01, bond: 4 }, memory: 'On your first day you asked Owen to put "other people" on the list of things a bedroom does not have.',
        reply: 'I will put them at the top. One of them will be next to you at the first corner, and you will be able to smell the brakes.' },
      { text: 'Somebody to bring me sandwiches.', hint: 'He laughs',
        effects: { fans: 3, pressure: -8, bond: 6 }, memory: 'On your first day you asked Owen who was going to bring the sandwiches.',
        reply: 'We have a machine for that. It has never once asked anybody if they were warm enough.' },
    ],
  },
];

/** Somebody who does not believe it, and what they have to prove it with. */
export const ORIGIN_DOUBTS: CareerEvent[] = [
  {
    id: 'kart-list', title: 'The twelfth name', speaker: 'journalist', phase: 'pre', once: 'career', chapter: true,
    // After Priya, who only comes to somebody who has not won anything yet.
    when: year1('karting', 4),
    text: 'I keep a list. It is of drivers from kart clubs who were going to be the next big thing. I have written about eleven of them, one page each. Two are teachers now, and one sells boats. I have never needed a second page for anybody. You are number twelve, and I have just finished your page. I thought that you should hear that from me.',
    choices: [
      { text: 'Leave the next page empty.', hint: 'She says that she will',
        effects: { skill: 0.005, pressure: 3, bond: 5 }, memory: 'Hanne has written about eleven drivers from kart clubs, one page each. You are the twelfth. You told her to leave the next page empty.',
        reply: 'I will. It is a nice notebook, and I would be glad to spoil it.' },
      { text: 'Which one sells boats? I may need a job.', hint: 'It takes the weight off',
        effects: { fans: 4, pressure: -8, bond: 5 }, memory: 'Hanne has written about eleven drivers from kart clubs, one page each. You are the twelfth. You asked for the number of the one who sells boats.',
        reply: 'I will write it down for you. The boats are good. The racing was better.' },
    ],
  },
  {
    id: 'late-sum', title: 'Forty thousand laps', speaker: 'engineer', phase: 'pre', once: 'career', chapter: true,
    when: year1('late', 2),
    text: 'I have done a sum, and I do not like it. Most of this grid has raced since the age of eight. That is about forty thousand laps each. Then I did yours. You have nine hundred. There is no setting on the car for that. I am not saying that it cannot be done. I am saying that I have never seen it done, and I looked.',
    choices: [
      { text: 'Then make each of mine count double.', hint: 'Better wheel to wheel',
        effects: { racecraft: 0.008, pressure: 3, bond: 4 }, memory: 'Owen worked out that the others have done forty thousand laps, and you have done nine hundred. You told him to make yours count double.',
        reply: 'I can do that. We talk about every single one of them. You are going to be so tired of me.' },
      { text: 'Keep that sheet. I want to see it again.', hint: 'He will not forget',
        effects: { skill: 0.005, bond: 5 }, memory: 'Owen worked out that the others have done forty thousand laps, and you have done nine hundred. You told him to keep the sheet.',
        reply: 'It is at the front of the folder. I would love to be wrong. When it happens, I write down the date.' },
    ],
  },
  {
    id: 'mech-hook', title: 'A hook by the door', speaker: 'mechanic', phase: 'pre', once: 'career', chapter: true,
    when: year1('mechanic', 2),
    recall: [{ when: { stranger: true }, text: 'I am Nuno. Left rear wheel.' }],
    text: 'I have put up a hook, by the door. It is for your overalls. The old ones, with the oil on. A long time ago I knew a boy who could drive. He had my job, and then he had your job, and then he had no job, because somebody else was doing mine. So there is a hook. It is not to be unkind. I would want somebody to do it for me.',
    choices: [
      { text: 'Leave it up. I will hang my helmet on it.', hint: 'More speed',
        effects: { skill: 0.005, pressure: 3, bond: 4 }, memory: 'Nuno put up a hook for your old overalls, for when you need them again. You said that you would hang your helmet on it.',
        reply: 'It is a small hook. It was made for overalls. We will see.' },
      { text: 'Thank you, Nuno. I mean it.', hint: 'He is not used to that',
        effects: { pressure: -8, trust: 4, bond: 8 }, memory: 'Nuno put up a hook for your old overalls, for when you need them again. You thanked him, and you meant it.',
        reply: 'Yes. Good. I made it strong. I hope that it gets very dusty.' },
    ],
  },
  {
    id: 'sim-headline', title: 'He has it ready', speaker: 'tabloid', phase: 'pre', once: 'career', chapter: true,
    when: year1('simracer', 2),
    text: 'Gordon Pike, Full Course. I have got a headline about you. I wrote it before your first race. Do you want to hear it? It says, "Game over." I am not going to use it today. It is going to live in my wallet until I need it. I am only telling you because I am a gentleman.',
    choices: [
      { text: 'Can I sign it?', hint: 'He was not ready for that',
        effects: { fans: 5, pressure: -6, bond: 5 }, memory: 'Gordon Pike has a headline ready for the day that you stop. It says "Game over". You signed it.',
        news: { headline: '{last} signs a headline that nobody has used', detail: 'It says "Game over", and it is in a reporter\'s wallet. The signature is very neat.' },
        reply: 'Can you what? Here. Use my pen. Oh, that is annoying. Now it is worth something.' },
      { text: 'Keep it dry. You will have it a long time.', hint: 'More speed, more pressure',
        effects: { skill: 0.005, fans: 2, pressure: 4, bond: 2 }, memory: 'Gordon Pike has a headline ready for the day that you stop. It says "Game over". You told him to keep it dry.',
        reply: 'That is good. That is better than mine. Do you want a job?' },
    ],
  },
];

/** The worry underneath, and how the first year ends. */
export const ORIGIN_YEAR: CareerEvent[] = [
  {
    id: 'kart-roof', title: 'A bucket', speaker: 'mentor', phase: 'pre', once: 'career', chapter: true,
    when: { ...year1('karting', 3), notFlag: 'club-lost', notDuring: ['walt'] },
    text: 'It is raining in the tea room, so I have put a bucket under it. That was the roof money, you see. What we sent you off with. We had a vote. It was thirty people and a dog. I was not going to tell you, and then I thought, Mrs Pugh will. Nobody wants it back. I only did not want you to hear about it from Mrs Pugh.',
    choices: [
      { text: 'What if I finish last, Walt?', hint: 'It helps to say it out loud',
        effects: { pressure: -10, bond: 8 }, memory: 'The kart club spent its roof money on sending you racing. You asked Walt what happens if you finish last.',
        reply: 'Then we will have sent somebody who finished last. That is still a lot further than the roof was ever going to go.' },
      { text: 'My first prize money is a roof.', hint: 'A reason to be quick',
        effects: { skill: 0.004, pressure: 4, bond: 7 }, memory: 'The kart club spent its roof money on sending you racing. You promised them a roof.',
        reply: 'There is no hurry. I have got used to the bucket. It does a very nice note when it is half full.' },
    ],
  },
  {
    id: 'late-form', title: 'A wide box', speaker: 'manager', phase: 'pre', once: 'career', chapter: true,
    when: year1('late', 3),
    text: 'I have a form of yours. It has a box on it. How many years have you been racing? And it is a WIDE box. It is made for two numbers. I looked at it for an hour, and I wrote "yes". They have sent it back. What do I tell them? Because it is not only a form. Everybody here has time for a bad year, and they are all going to ask if you have.',
    choices: [
      { text: 'Give them the real number. I can live with it.', hint: 'It helps to say it out loud',
        effects: { pressure: -8, trust: 4, bond: 4 }, memory: 'There was a form that asked how many years you have been racing. You had Dominic write down the real number.',
        reply: 'Just the one number? It looks so lonely in there. All right. I will write it big.' },
      { text: 'Tell them I have no years to waste.', hint: 'You are in a hurry, and now they know',
        effects: { skill: 0.005, pressure: 4, bond: 3 }, memory: 'There was a form that asked how many years you have been racing. You had Dominic write that you have none to waste.',
        reply: 'Ha! I will put exactly that. There is plenty of room in the box.' },
    ],
  },
  {
    id: 'mech-gap', title: 'Two hours and ten minutes', speaker: 'engineer', phase: 'pre', once: 'career', chapter: true,
    when: year1('mechanic', 3),
    text: 'I asked the crew how long it takes to build a new front corner. They all said two hours. Then I asked you, and you said two hours and ten minutes, and who would be doing it. A driver is not supposed to know that. So tell me something. There is a gap, and it is only just big enough. Do you see the gap? Or do you see Rui, at midnight, holding a torch?',
    choices: [
      { text: 'Rui. Every time.', hint: 'It helps to say it out loud',
        effects: { tyreManagement: 0.01, pressure: -6, trust: 5, bond: 6 }, memory: 'Owen asked what you see when there is a gap. You see the mechanic who will have to mend the car.',
        reply: 'I thought so, and I have asked him. He says that he likes midnight, and that you should take the gap.' },
      { text: 'The gap. Rui comes a moment later.', hint: 'Better wheel to wheel',
        effects: { racecraft: 0.008, pressure: 2, bond: 4 }, memory: 'Owen asked what you see when there is a gap. You see the gap first, and the mechanic a moment later.',
        reply: 'That is the right way round. Do not tell Rui. Tell him that you thought about him the whole way there.' },
    ],
  },
  {
    id: 'sim-push', title: 'You get out and you push', speaker: 'mentor', phase: 'pre', once: 'career', chapter: true,
    when: year1('simracer', 3),
    text: 'Do you remember the first day that you came to me? You had won that competition, and you had never sat in anything with an engine in it. So I put you in a kart. You went straight off at the second bend and into the tyres, and you just sat there. I walked over, and you asked me how you start again. I said, well, you get out and you push. Do you still look for it? The button?',
    choices: [
      { text: 'Every time it goes wrong.', hint: 'It helps to say it out loud',
        effects: { pressure: -10, bond: 8 }, memory: 'Walt asked if you still look for the button that starts it all again. You do, every time.',
        reply: 'So do I, and I never even had one. It is all right. You look for it, and then you push.' },
      { text: 'No. I know how to push now.', hint: 'Steadier',
        effects: { consistency: 0.008, bond: 5 }, memory: 'Walt asked if you still look for the button that starts it all again. You told him that you know how to push now.',
        reply: 'You do. You pushed that kart the whole way back, and then you said thank you to it. I told everybody.' },
    ],
  },

  // --- The end of the first year ----------------------------------------------------------------
  {
    id: 'kart-eleven', title: 'She rang all eleven', speaker: 'journalist', phase: 'pre', once: 'career', chapter: true,
    when: ending('karting', 'kart-list'),
    text: 'I rang them, because of you. The eleven on my list. I asked each of them what stopped them. I thought that they would say money, or luck. Nine of them said the same thing. After the first year nobody asked them anything. That was me. I was the one who did not ask. So this is me, asking. Will you still be here when I turn the page?',
    choices: [
      { text: 'Yes. Turn it.', hint: 'More speed, more pressure',
        effects: { skill: 0.004, pressure: 3, bond: 6 }, memory: 'Hanne rang the eleven names on her list. Then she asked if you would still be here when she turned the page. You told her to turn it.',
        reply: 'Not until there is something to put on it. But I have folded down the corner.' },
      { text: 'Ask me again next year.', hint: 'She writes that down',
        effects: { pressure: -6, fans: 3, bond: 8 }, memory: 'Hanne rang the eleven names on her list. Then she asked if you would still be here when she turned the page. You told her to ask again next year.',
        reply: 'I will. I have put it in my diary. I have never had to do that before.' },
    ],
  },
  {
    id: 'late-habits', title: 'He counted the wrong thing', speaker: 'engineer', phase: 'pre', once: 'career', chapter: true,
    when: ending('late', 'late-sum'),
    text: 'I did that sum again. The forty thousand laps. I had counted the wrong thing. I should have counted bad habits. If you start when you are eight, you have years and years to practise yours, and by now you are very good at them. You have not had the time. I still have not seen it done. But I have stopped being sure, and I wanted you to know the day that it happened.',
    choices: [
      { text: 'Write the date on the sheet.', hint: 'He has already done it',
        effects: { pressure: -6, bond: 8 }, memory: 'Owen did his sum again. He had counted laps, and he should have counted bad habits. You told him to write the date on it.',
        reply: 'I have. And the time, and what I had for lunch. It was that sort of day.' },
      { text: 'Give me time. I will find some.', hint: 'Steadier',
        effects: { consistency: 0.006, bond: 6 }, memory: 'Owen did his sum again. He had counted laps, and he should have counted bad habits. You promised to find some.',
        reply: 'I know you will. I have left a column for them.' },
    ],
  },
  {
    id: 'mech-coat', title: 'Somebody else\'s coat', speaker: 'mechanic', phase: 'pre', once: 'career', chapter: true,
    when: ending('mechanic', 'mech-hook'),
    text: 'There was a coat on your hook this morning. It belongs to the new boy. He did not know. I told him that the hook was taken, and he asked me who by, and I did not know what to say. I have been thinking about it since five. Whose hook is it?',
    choices: [
      { text: 'His. I am not going to need it.', hint: 'You mean it',
        effects: { skill: 0.004, pressure: -5, trust: 4, bond: 9 }, memory: 'Somebody hung a coat on the hook that Nuno keeps for you. You gave the hook away.',
        reply: 'Good. I was hoping for that. He is going to be so proud. It is only a hook.' },
      { text: 'Mine. I like to know that it is there.', hint: 'It helps, a hook',
        effects: { tyreManagement: 0.008, pressure: -8, bond: 6 }, memory: 'Somebody hung a coat on the hook that Nuno keeps for you. You asked him to keep it for you.',
        reply: 'Then it is yours. I have put up another one for the boy. There is a lot of wall.' },
    ],
  },
  {
    id: 'sim-wallet', title: 'Is it this week, Gordon?', speaker: 'tabloid', phase: 'pre', once: 'career', chapter: true,
    when: ending('simracer', 'sim-headline'),
    text: 'That headline. "Game over." Every Monday my editor says, is it this week, Gordon? And every Monday I say no. The trouble is the word "over". I did not think about it when I wrote it. It means that you have to stop. And every Friday I come in, and there you are. I have never known anything so selfish.',
    choices: [
      { text: 'See you on Friday, Gordon.', hint: 'It takes the weight off',
        effects: { fans: 4, pressure: -6, bond: 6 }, memory: 'Gordon Pike cannot use his headline, because you keep turning up. You said that you would see him on Friday.',
        reply: 'You see? That is exactly what I mean.' },
      { text: 'Then write a different one.', hint: 'More speed, more pressure',
        effects: { skill: 0.004, fans: 2, pressure: 3, bond: 4 }, memory: 'Gordon Pike cannot use his headline, because you keep turning up. You told him to write a different one.',
        reply: 'I do not give them away. You will have to do something first, and it will have to be short.' },
    ],
  },

];

/** The same thing again, further up. It can wait for anybody whose news cannot. */
export const ORIGIN_BACK: CareerEvent[] = [
  // --- Formula 2 ----------------------------------------------------------------------------------
  {
    id: 'kart-two', title: 'Page two', speaker: 'journalist', phase: 'pre', once: 'career', chapter: true,
    when: again('F2', 'kart-list'),
    recall: [
      { when: { chose: { 'kart-list': [0] } }, text: 'You told me to leave a page empty, so I did.' },
      { when: { chose: { 'kart-list': [1] } }, text: 'The one who sells boats asks about you. He has your picture up in the shop.' },
    ],
    text: 'Eleven drivers from kart clubs, and one page each. This is page two. I have never had to write one before, and I have been looking at it since Monday. I know how to write about somebody who arrives. I do not know how to write about somebody who stays. How does it start?',
    choices: [
      { text: 'With the people who paid for it.', hint: 'The club buys every copy',
        effects: { fans: 5, pressure: -5, bond: 6 }, memory: 'You went up to Formula 2, and Hanne needed a second page about you. You told her to begin with the people who paid.',
        reply: 'Then I need all of their names. I hope that you have nothing to do this evening.' },
      { text: 'With number twelve.', hint: 'More speed',
        effects: { skill: 0.004, pressure: 2, bond: 5 }, memory: 'You went up to Formula 2, and Hanne needed a second page about you. She has crossed out the number, and she uses your name.',
        reply: 'No. I have crossed out the number. I use your name now. I thought that you would have noticed.' },
    ],
  },
  {
    id: 'late-two', title: 'A sum that is right', speaker: 'engineer', phase: 'pre', once: 'career', chapter: true,
    when: again('F2', 'late-sum'),
    text: 'I have brought the sheet with the forty thousand laps on it. I was going to do the sum again for up here. Then I looked at your number. It has gone up a bit. It is still a very small number, and it is in Formula 2. I do not know what to do with a sum that is right and does not matter.',
    choices: [
      { text: 'Put it up on the wall.', hint: 'The garage likes you',
        effects: { pressure: -5, trust: 4, bond: 7 }, memory: 'Owen brought his sum up to Formula 2. It is still right, and it does not matter. It is on the wall.',
        reply: 'I will put it next to the fire notice. They are both about staying calm.' },
      { text: 'Keep counting. I like the number.', hint: 'Steadier',
        effects: { consistency: 0.007, bond: 5 }, memory: 'Owen brought his sum up to Formula 2. It is still right, and it does not matter. You told him to keep counting.',
        reply: 'Good. I was going to anyway. I do not think that I can stop.' },
    ],
  },
  {
    id: 'mech-two', title: 'It has come with us', speaker: 'mechanic', phase: 'pre', once: 'career', chapter: true,
    when: again('F2', 'mech-hook'),
    recall: [
      { when: { chose: { 'mech-coat': [0] } }, text: 'The boy has sent you this. It is the hook. He has got a better one now, and he says that this one is lucky.' },
      { when: {}, text: 'I have brought your hook. I took it off the wall myself. There are two small holes there now.' },
    ],
    text: 'They needed somebody up here for a left rear wheel. I said that I was used to yours. So. This garage has no wall by the door. It has a window. I have walked round it twice. Where do I put the hook?',
    choices: [
      { text: 'By the car. I want to see it when I get in.', hint: 'More speed',
        effects: { skill: 0.004, pressure: 2, bond: 7 }, memory: 'You went up to Formula 2, and Nuno came with you. He brought the hook. It is next to the car.',
        reply: 'It is up. It is a bit low. Mind your head.' },
      { text: 'By the sink. It can hold a towel.', hint: 'It takes the weight off',
        effects: { pressure: -7, trust: 4, bond: 7 }, memory: 'You went up to Formula 2, and Nuno came with you. He brought the hook. It holds a towel now.',
        reply: 'A towel. Yes. That is a good job, for a hook. It is warm, and it is near the door.' },
    ],
  },
  {
    id: 'sim-two', title: 'The young man from his office', speaker: 'tabloid', phase: 'pre', once: 'career', chapter: true,
    when: again('F2', 'sim-headline'),
    text: 'I have a problem, and you did it. They have given me a young man to train, and he found the headline. He asked me who it was about. I said that it was about you. And he said, but that is somebody in Formula 2. He is twenty-three. I have never felt so old. What am I supposed to tell him?',
    choices: [
      { text: 'Tell him that it is a long game.', hint: 'It takes the weight off',
        effects: { fans: 4, pressure: -5, bond: 6 }, memory: 'You went up to Formula 2, and Gordon Pike still had "Game over" in his wallet. You said that it was a long game.',
        reply: 'A long game. That is awful. I am going to use it.' },
      { text: 'Tell him that you were wrong.', hint: 'More speed, more pressure',
        effects: { skill: 0.004, pressure: 3, bond: 4 }, memory: 'You went up to Formula 2, and Gordon Pike still had "Game over" in his wallet. You told him what the word for that is.',
        reply: 'I have been at the paper for thirty years, and I have never had to do that. How do you spell it?' },
    ],
  },

  // --- Formula 1 ----------------------------------------------------------------------------------
  {
    id: 'kart-three', title: 'The end of the list', speaker: 'journalist', phase: 'pre', once: 'career', chapter: true,
    when: again('F1', 'kart-list'),
    text: 'I have closed the list. It was eleven names with one page each, and then there was you, and now the notebook is full. I rang the others to tell them where you are. The one who sells boats had to put the telephone down for a minute. They asked me to ask you something, from all eleven. They want to know if the coffee is any good up here.',
    choices: [
      { text: 'It is terrible. Tell them to come and try it.', hint: 'She writes down eleven names',
        effects: { fans: 5, pressure: -8, bond: 8 }, memory: 'You got to Formula 1, and Hanne closed her list. You invited all eleven of the others for a coffee.',
        reply: 'All eleven? They will come, you know. They have been waiting for somebody to ask.' },
      { text: 'Tell them that all twelve of us got here.', hint: 'It means a lot to twelve people',
        effects: { reputation: 1, fans: 4, bond: 7 }, memory: 'You got to Formula 1, and Hanne closed her list. You told the other eleven that they had come too.',
        reply: 'I am going to put my pen away for a moment. I would like to be the one who tells them that.' },
    ],
  },
  {
    id: 'late-three', title: 'Two signatures', speaker: 'engineer', phase: 'pre', once: 'career', chapter: true,
    when: again('F1', 'late-sum'),
    text: 'I told you once that I had never seen it done, and that I had looked. The nine hundred laps, and the forty thousand. I would like to take that back. I have now seen it done. I have crossed it out, and I have signed it, and I have put the date. It needs a second signature. With only one, it is just a man with a pen.',
    choices: [
      { text: 'Give me the pen.', hint: 'He keeps the sheet',
        effects: { pressure: -8, bond: 10 }, memory: 'You got to Formula 1, and Owen crossed out his sum. You both signed it.',
        reply: 'Thank you. It is going back in the folder. It is the only page in there that I will ever look at for fun.' },
      { text: 'Not yet. We have only just got here.', hint: 'Steadier',
        effects: { consistency: 0.006, pressure: 2, bond: 6 }, memory: 'You got to Formula 1, and Owen crossed out his sum. You told him that it was too early to sign it.',
        reply: 'That is what I would have said. I will keep the pen warm.' },
    ],
  },
  {
    id: 'mech-three', title: 'The boy with your job', speaker: 'mechanic', phase: 'pre', once: 'career', chapter: true,
    when: again('F1', 'mech-hook'),
    text: 'I told you about a boy. He had my job, and then your job, and then no job. I did not tell you all of it. It was me. I had four races. I was quick in one. After that I had to go back and ask, and there was nowhere to hang my coat. That is why there is a hook. I thought that I knew how it ends. I did not. That is all.',
    choices: [
      { text: 'Which one were you quick in?', hint: 'Nobody has ever asked him',
        effects: { pressure: -8, bond: 12 }, memory: 'You got to Formula 1, and Nuno told you who the boy was who lost his job. It was him. You asked about the race that he was quick in.',
        reply: 'The third one. It was raining. I have never told anybody. Oh, it was so good.' },
      { text: 'Come and sit in the car, Nuno.', hint: 'He looks to see who is watching',
        effects: { trust: 6, bond: 12 }, memory: 'You got to Formula 1, and Nuno told you who the boy was who lost his job. It was him. You made him sit in the car.',
        reply: 'No. No, no. Is anybody looking? Only for a minute.' },
    ],
  },
  {
    id: 'sim-three', title: 'Behind glass', speaker: 'tabloid', phase: 'pre', once: 'career', chapter: true,
    when: again('F1', 'sim-headline'),
    recall: [
      { when: { chose: { 'sim-headline': [0] } }, text: 'You signed this once, so I think that it is yours.' },
      { when: { chose: { 'sim-headline': [1] } }, text: 'You told me once to keep this dry. I have gone a bit further.' },
    ],
    text: 'It is in a frame. "Game over." My wife did the glass. I was going to say something clever, and then I thought, no, Gordon. You carried that about for years, and you were waiting for somebody to stop, and they went to Formula 1. So here you are. Hang it somewhere bad.',
    choices: [
      { text: 'It is going in the bathroom.', hint: 'It takes the weight off',
        effects: { fans: 5, pressure: -8, bond: 8 }, memory: 'You got to Formula 1, and Gordon Pike gave you "Game over" in a frame. It hangs in your bathroom.',
        reply: 'That is exactly where I would have put it. We could have been friends, you and I.' },
      { text: 'Keep it. For the next one like me.', hint: 'He goes a bit quiet',
        effects: { reputation: 1, fans: 3, bond: 9 }, memory: 'You got to Formula 1, and Gordon Pike wanted to give you "Game over" in a frame. You told him to keep it for the next one.',
        reply: 'No. The next one gets an empty wallet. I have learned my lesson. Do not tell anybody that I said so.' },
    ],
  },
];
