import type { CareerEvent } from './types';

/**
 * The bad days, and what comes after them.
 *
 * A car that comes back on a truck twice, a boss who has been asked a question,
 * a factory that is reading job adverts. These are chapters, because the worst
 * week of a season is the one week when nobody should be quiet, and the ones
 * with something at stake are settled by the races that follow.
 */
export const LOW: CareerEvent[] = [
  // --- Two in a row on the back of a truck --------------------------------------------
  {
    id: 'low-truck', title: 'On the truck again', speaker: 'mechanic', phase: 'post', once: 'career', chapter: true,
    when: { outRun: 2 },
    text: 'It came back on the truck. Last time also. That is two. The crew have not gone home. They are standing round the car. They think that it was them. Maybe it was. I do not know yet. You could come and stand there. Or not. Either way, they will remember.',
    choices: [
      { text: 'I am coming.', hint: 'The crew will not forget it',
        effects: { trust: 7, morale: 6, bond: 12 }, memory: 'Two races in a row ended on the truck. You went and stood with the crew.',
        reply: 'You did not say anything. That was right. Rui gave you his stool. He has never given anybody his stool.' },
      { text: 'Send them home, Nuno. They need to sleep.', hint: 'A rested crew makes fewer mistakes',
        effects: { pit: 0.03, morale: 4, bond: 6 }, memory: 'Two races in a row ended on the truck. You had Nuno send the crew home to sleep.',
        reply: 'They will not sleep. But they will lie down. That is something.' },
      { text: 'Find out which part. Both times.', hint: 'The car gets tougher, and they feel watched',
        effects: { reliability: 0.006, morale: -4, bond: -2 }, memory: 'Two races in a row ended on the truck. You wanted to know which part it was.',
        reply: 'Yes. You will have it on Tuesday. In a bag, with a label.' },
    ],
  },
  {
    id: 'low-gloves', title: 'The rest of the afternoon', speaker: 'journalist', phase: 'post', once: 'career', chapter: true,
    when: { outRun: 2, minSeason: 2 },
    text: 'You were out of the car early again. That is two Sundays. I was standing by the truck, and I saw you take your gloves off and fold them. Then you unfolded them, and folded them again. You did it four times. The others were still racing. What do you do with the rest of the afternoon?',
    choices: [
      { text: 'I watch it. All of it.', hint: 'You learn something, and it hurts',
        effects: { racecraft: 0.008, pressure: 4, bond: 5 }, memory: 'You were out of two races in a row. You told Hanne that you had watched the rest of both of them.',
        reply: 'Standing up?' },
      { text: 'You just saw it. I fold my gloves.', hint: 'It is the truest thing you say all year',
        effects: { fans: 6, pressure: -6, bond: 9 }, memory: 'You were out of two races in a row. You told Hanne that you fold your gloves.',
        news: { headline: 'What {last} does when the car stops', detail: 'Two races in a row have ended early. {first} {last} says that there is not much to do except fold a pair of gloves.' },
        reply: 'That is the whole piece. One line. My editor will ring me in about four minutes.' },
      { text: 'I would rather you did not print that.', hint: 'She does not',
        effects: { pressure: -4, bond: 6 }, memory: 'You were out of two races in a row. You asked Hanne not to print what she had seen, and she did not.',
        reply: 'Then I did not see it.' },
    ],
  },
  {
    id: 'low-home', title: 'About the greenhouse', speaker: 'mentor', phase: 'post', once: 'career', chapter: true,
    when: { outRun: 2, minSeason: 3 },
    text: 'I am having trouble with the greenhouse. It is the third pane along. I put new glass in and it cracked, and I put new glass in again and it cracked again, and there is nothing the matter with the glass. So it is not the glass, is it? It is the thing that the glass is sitting in. I have been thinking about that all afternoon. I turned the television off, by the way.',
    choices: [
      { text: 'What is the glass sitting in, Walt?', hint: 'You both know what he is talking about',
        effects: { consistency: 0.008, pressure: -7, bond: 7 }, memory: 'Two races in a row had ended early, and Walt rang to talk about his greenhouse.',
        reply: 'The frame is bent. It has been bent for years. You can put in as much new glass as you like. Go and look at your frame.' },
      { text: 'You could have said that you were worried.', hint: 'He is not good at that',
        effects: { pressure: -5, bond: 5 }, memory: 'Two races in a row had ended early. You told Walt that he could say he was worried.',
        reply: 'I did say. I said it about the greenhouse.' },
    ],
  },

  // --- The last weeks of a contract ----------------------------------------------------------
  {
    id: 'low-late', title: 'Dry toast', speaker: 'manager', phase: 'pre', chapter: true, every: 3,
    when: { mode: 'driver', contractUp: true, maxTrust: 40, minLeft: 1, maxLeft: 3, unheard: ['low-boss'] },
    text: 'I took your boss to breakfast. They had toast. DRY toast! Nobody orders dry toast with somebody that they want to keep. Your contract runs out after the last race, and I have not been told no. I have been told that it was a lovely breakfast, which is so much worse. What do you want me to do?',
    choices: [
      { text: 'Ring the others. I will drive for whoever picks up.', hint: 'A seat somewhere else, if it comes to that',
        effects: { seat: 1, trust: -3, bond: 5, pressure: -3 }, memory: 'In the last weeks of your contract, your boss had dry toast with Dominic. You told him to ring the other teams.',
        reply: 'One of them picked up before it rang. I did not know that a telephone could do that. There is a seat for you there, if you want it.' },
      { text: 'Give me until the last race.', hint: 'You want to change their mind',
        effects: { skill: 0.006, trust: 5, pressure: 6 }, memory: 'In the last weeks of your contract, your boss had dry toast with Dominic. You asked him to wait until the last race.',
        reply: 'Then I will book a table for the morning after it. I am going to tell them that the eggs are very good.' },
      { text: 'What did they have the time before, Dominic?', hint: 'It is good to laugh at something',
        effects: { pressure: -11, bond: 8 }, memory: 'In the last weeks of your contract, your boss had dry toast with Dominic. You asked what it had been the time before.',
        reply: 'Eggs. Two sorts! And half of my sausage. I should have known that we were happy.' },
    ],
  },
  {
    id: 'open-eggs', title: 'They had eggs', speaker: 'manager', phase: 'opening', chapter: true,
    when: { mode: 'driver', newTeam: false, lastYear: { 'low-late': [0, 1, 2] } },
    text: 'They had EGGS! I took your boss to breakfast again over the winter, and I looked at the plate before I looked at the face. Eggs, and a sausage, and they sent back for more jam. I knew that you were staying before I had sat down. After all that toast! So you have another year here. What are you going to do with it?',
    choices: [
      { text: 'Get them on to the big breakfast.', hint: 'You want more than to stay',
        effects: { skill: 0.006, trust: 4, bond: 4 }, memory: 'The team kept you, after all that dry toast. You wanted them on to the big breakfast.',
        reply: 'It is on a card in my wallet now. I will never explain it to anybody.' },
      { text: 'Make sure that you never have to read toast again.', hint: 'It was a long winter for him as well',
        effects: { pressure: -10, bond: 8 }, memory: 'The team kept you, after all that dry toast. You promised Dominic that he would never have to read it again.',
        reply: 'Thank you. It was getting out of hand. I had started doing it to people on trains.' },
    ],
  },
  {
    id: 'open-toast', title: 'On the train', speaker: 'manager', phase: 'opening', chapter: true,
    when: { mode: 'driver', newTeam: true, newTier: false, lastYear: { 'low-late': [0, 1, 2] } },
    text: 'I met your old boss on a train. The one with the toast. We both had the breakfast off the trolley, so I could not tell anything from it. They wanted to know how you were. I said, "Driving for somebody who orders eggs." And they looked out of the window for a very long time. There was only a wall there. What do I say if it happens again?',
    choices: [
      { text: 'That I said hello.', hint: 'You leave it behind you',
        effects: { pressure: -9, reputation: 2 }, memory: 'Dominic met your old boss on a train, after the year of the dry toast. You sent your regards.',
        reply: 'Hello. Only hello! That is the most expensive word I have ever been given.' },
      { text: 'That I will be the one in front.', hint: 'You have not left it behind you at all',
        effects: { skill: 0.006, pressure: 4, fans: 2 }, memory: 'Dominic met your old boss on a train, after the year of the dry toast. You sent a message about who would be in front.',
        reply: 'I will say it just as they are putting something in their mouth.' },
      { text: 'Nothing. We have eggs now.', hint: 'You look after the people you have',
        effects: { trust: 6, bond: 5 }, memory: 'Dominic met your old boss on a train, after the year of the dry toast. You had nothing to say, because you had eggs now.',
        reply: 'We do. We have so many eggs. I am going to have to buy a bigger belt.' },
    ],
  },

  // --- Three races -----------------------------------------------------------------------
  {
    id: 'low-boss', title: 'Three races', speaker: 'principal', phase: 'pre', once: 'tier', chapter: true,
    when: { mode: 'driver', minRound: 4, minLeft: 4, maxTrust: 40, maxExpected: 13 },
    recall: [
      { when: { contractUp: true }, text: 'Shut the door. Your contract is up at the end of the season, so you know what this is.' },
      { when: {}, text: 'Shut the door. I would like you to hear this from me.' },
    ],
    facts: ['team'],
    text: 'The people who pay for this team have asked me if you are the right driver. I said that I would answer them after three more races. I need you in the top ten once before then. Once, and I can tell them to leave us alone. I am not trying to frighten you. I did not want you to be the only person in the building who did not know.',
    choices: [
      { text: 'You will have it.', hint: 'Three races to finish in the top ten',
        effects: { skill: 0.005, pressure: 9, trust: 3 }, memory: 'The team was asked if you were the right driver. You had three races to answer, and you said that you would.',
        reply: 'I hoped that you would be angry. Angry is useful.' },
      { text: 'Is it them asking, or is it you?', hint: 'A fair question. Three races, all the same',
        effects: { pressure: 5, bond: 6 }, memory: 'The team was asked if you were the right driver. You had three races to answer, and you asked who was asking.',
        reply: 'It was them. If you had not asked me that, it might have been me as well.' },
      { text: 'Then give me {engineer} for a whole day. No phones.', hint: 'You use the time. Three races, all the same',
        effects: { consistency: 0.008, tyreManagement: 0.005, pressure: 4 }, memory: 'The team was asked if you were the right driver. You had three races to answer, and you spent a day at work with your engineer.',
        reply: 'You can have two. I will answer the phones.' },
    ],
  },
  {
    id: 'low-boss-kept', title: 'I have made the call', speaker: 'principal', phase: 'post', once: 'tier', chapter: true,
    when: { mode: 'driver', after: { 'low-boss': true }, delay: 3, scoredSince: { 'low-boss': 1 }, unheard: ['low-boss-lost'], minLeft: 1 },
    text: 'That was three races, so I rang them. I had a speech. I had written it on the back of a menu. I said, "You asked me about my driver." And they said, "Yes, sorry about that." So I still have the speech. Nobody is going to ask me that question again this year. What do you need?',
    choices: [
      { text: 'Can I have that in writing?', hint: 'One more year on your contract',
        effects: { trust: 12, years: 1, pressure: -8 }, memory: 'You had three races to save your seat, and you saved it. The team gave you another year.',
        news: { headline: '{team} keep {last}', detail: 'One more year on the contract, after a few weeks when it did not look likely.' },
        reply: 'It will be on the back of a menu. It will still count.' },
      { text: 'Read me the speech.', hint: 'You find out what they think of you',
        effects: { trust: 16, pressure: -10 }, memory: 'You had three races to save your seat, and you saved it. Your boss read you the speech that was not needed.',
        reply: 'No. It is far too nice. You would be unbearable until Christmas.' },
      { text: 'Nothing. I should not have needed three races.', hint: 'You want more from yourself',
        effects: { trust: 11, skill: 0.006, pressure: 2 }, memory: 'You had three races to save your seat, and you saved it, and it was not enough for you.',
        reply: 'That is the first thing you have said this year that I would have said.' },
    ],
  },
  {
    id: 'low-boss-lost', title: 'I said I would answer', speaker: 'principal', phase: 'post', once: 'tier', chapter: true,
    when: { mode: 'driver', after: { 'low-boss': true }, delay: 3, notScoredSince: { 'low-boss': 1 }, minLeft: 1 },
    text: 'Three races. I said that I would answer them, so I have. I have been told to talk to other drivers about next season, and I am going to have to do it. You will have the same car, and the same people, until the last lap of the year. Nobody here is going to work less hard for you. I am sorry. I do not say that very often, so I may not have done it properly.',
    choices: [
      { text: 'Thank you for telling me yourself.', hint: 'They will not speak badly of you',
        effects: { trust: -5, reputation: 3, bond: 3, pressure: -4 }, memory: 'Three races went by without a top ten, and the team began to look for somebody else. You thanked them for saying so.',
        news: { headline: '{team} look at other drivers', detail: 'The seat next to {teammate} may be free at the end of the season.' },
        reply: 'I have done this to eleven drivers. You are the second one who has said that.' },
      { text: 'Then I am driving for whoever is watching.', hint: 'Other teams hear about it',
        effects: { trust: -8, skill: 0.007, reputation: 2, pressure: 3 }, others: { manager: 4 }, memory: 'Three races went by without a top ten, and the team began to look for somebody else. You decided to drive for whoever was watching.',
        news: { headline: '{last} is on the market', detail: '{team} are talking to other drivers for next season.' },
        reply: 'Good. Make me look like a fool. I would be glad to be one.' },
      { text: 'Keep looking at me as well.', hint: 'It is not over until the last race',
        effects: { trust: -3, consistency: 0.007, pressure: 7 }, memory: 'Three races went by without a top ten, and the team began to look for somebody else. You asked them to keep looking at you as well.',
        reply: 'I am always looking. I have not got anywhere else to look on a Sunday.' },
    ],
  },

  // --- A factory reading job adverts --------------------------------------------------------
  {
    id: 'low-owner', title: 'Four letters', speaker: 'mechanic', phase: 'pre', once: 'career', chapter: true,
    when: { mode: 'myteam', dryRun: 5, minRound: 6, minLeft: 4 },
    text: 'Four people have asked me for a letter. The sort of letter that you need when you want another job. They are good people. They are not angry. They have children, and they can read a results page. I said that I would ask you first. I did not say what you would answer. I do not know.',
    choices: [
      { text: 'Write them. And make them good letters.', hint: 'You lose four people, and the others see how',
        effects: { morale: -3, reputation: 3, pressure: -3, bond: 10 }, memory: 'Four people at the factory wanted to leave. You told Nuno to write them good letters.',
        reply: 'All four came to say thank you. Then one of them went back downstairs and carried on working. I did not ask.' },
      { text: 'Ask them to give me three races.', hint: 'Three races to finish in the top ten',
        effects: { skill: 0.004, pressure: 8, morale: 2, bond: 5 }, memory: 'Four people at the factory wanted to leave. You asked them for three races.',
        reply: 'I will ask. They will say yes. That is not the same as staying.' },
      { text: 'What would make them stay?', hint: 'It costs half a million, and they feel heard',
        effects: { money: -500_000, morale: 9, bond: 8 }, memory: 'Four people at the factory wanted to leave. You asked what would make them stay, and you paid for it.',
        reply: 'A nursery. For the small children. We have an empty room next to the paint. Not that one. The other one.' },
    ],
  },
  {
    id: 'low-owner-kept', title: 'Four pieces of paper', speaker: 'mechanic', phase: 'post', once: 'career', chapter: true,
    when: { mode: 'myteam', after: { 'low-owner': [1] }, delay: 1, scoredSince: { 'low-owner': 1 }, unheard: ['low-owner-lost'] },
    facts: ['pos'],
    text: 'There are points on the board. You asked them for three races. I had the four letters in my pocket, already written. After the flag they came to me one at a time and asked for them back. The last one ate his. I do not think that he planned it. He was very happy, and it was in his hand.',
    choices: [
      { text: 'Tell them I will not ask again.', hint: 'Nobody is leaving',
        effects: { morale: 10, pressure: -7, bond: 8 }, memory: 'You asked four people for three races, and they stayed. One of them ate his letter.',
        reply: 'They know. But I will tell them. It is good to hear a thing twice.' },
      { text: 'What did your letter say, Nuno?', hint: 'There were five',
        effects: { morale: 6, pressure: 3, bond: 14 }, memory: 'You asked four people for three races, and they stayed. There had been a fifth letter.',
        reply: 'You can count. I did not think that you had seen. It was short. I have torn it up. It is a good garage, this.' },
    ],
  },
  {
    id: 'low-owner-lost', title: 'The tools are in the right places', speaker: 'mechanic', phase: 'post', once: 'career', chapter: true,
    when: { mode: 'myteam', after: { 'low-owner': [1] }, delay: 3, notScoredSince: { 'low-owner': 1 } },
    text: 'They gave you the three races. They go on Friday. Two have a job with a team in the south, and two do not have a job yet, and that is the part that I think about. They have put all their tools back in the right places. Every one. I went and looked. I wanted to find one in the wrong place.',
    choices: [
      { text: 'I will be at the gate on Friday.', hint: 'You shake four hands',
        effects: { morale: 3, bond: 12 }, memory: 'Four people left the factory after a run with no points. You stood at the gate and shook their hands.',
        reply: 'It rained. You stayed. The night shift saw you from the window. They have told everybody.' },
      { text: 'Pay the two with no job until they find one.', hint: 'It costs a little, and it gets around',
        effects: { money: -200_000, morale: 7, reputation: 2, bond: 9 }, memory: 'Four people left the factory after a run with no points. You went on paying the two who had nowhere to go.',
        news: { headline: '{myteam} go on paying', detail: 'Two people who have left the team are still being paid until they find work.' },
        reply: 'I told them. One of them had to go and look at a wall for a while.' },
      { text: 'We will be quicker with fewer people.', hint: 'It gets around as well',
        effects: { money: 400_000, morale: -10, bond: -12 }, memory: 'Four people left the factory after a run with no points. You said that you would be quicker without them.',
        reply: 'I will not pass that on.' },
    ],
  },

  // --- And then it turns ------------------------------------------------------------------------
  {
    id: 'low-tap', title: 'The tap', speaker: 'mentor', phase: 'post', chapter: true, every: 4,
    when: { endedDry: 4 },
    recall: [
      { when: { chose: { 'dry-run': [1] } }, text: 'You said that you would do the washing up. Is that the tap? I can hear a tap. It is! It is the tap!' },
      { when: { chose: { 'dry-run': [0] } }, text: 'You can wash the mugs now. Even the clown.' },
      { when: {}, text: 'I had stopped putting the kettle on for the finish. I had got it into my head that it was the kettle.' },
    ],
    facts: ['pos'],
    text: 'Points! After all those weeks! I know that it is only points, and there will be people on the television with cups. I do not care about them. I have been walking up and down this kitchen since the last lap, and I have worn a line in the floor. How are you? Do not say "fine".',
    choices: [
      { text: 'I had forgotten what it felt like.', hint: 'You let yourself have it',
        effects: { pressure: -12, bond: 6 }, memory: 'The long run without points was over. You told Walt that you had forgotten what it felt like.',
        reply: 'It feels the same as it did the first time. I was there for that one as well. You had jam on your visor.' },
      { text: 'Fine.', hint: 'He has known you for a long time',
        effects: { pressure: -7, bond: 7 }, memory: 'The long run without points was over. Walt asked how you were, and you said "fine".',
        reply: 'You are not. You are grinning. I can hear it. It makes the words come out wide.' },
      { text: 'That is one. I want another.', hint: 'You are already looking ahead',
        effects: { skill: 0.006, pressure: 2, bond: 2 }, memory: 'The long run without points was over, and you were already asking for more.',
        reply: 'Have your tea first. It is hot. You have not had a hot one for weeks.' },
    ],
  },

  // --- Nothing left to lose ------------------------------------------------------------------------
  {
    id: 'low-last', title: 'One race with nothing in it', speaker: 'engineer', phase: 'pre', chapter: true, every: 4,
    when: { maxLeft: 1, minPosition: 13, aimMet: false },
    facts: ['table'],
    text: 'This is the last one, and we are a long way down the table. There are twenty cameras here, and I have checked where they are going to point. None of them is going to point at us. That is rare. It means that we can use this race for something that we could never try if it mattered. I have three things written down. You choose.',
    choices: [
      { text: 'Let me start on the wrong tyres and see how long they last.', hint: 'You learn something about tyres',
        effects: { tyreManagement: 0.014, bond: 5 }, memory: 'The last race of a hard year did not count for much, so you and Owen used it to learn about tyres.',
        reply: 'Good. That was the one I had underlined.' },
      { text: 'Let me drive with the radio off.', hint: 'You learn something about yourself',
        effects: { racecraft: 0.010, skill: 0.004, bond: 3 }, memory: 'The last race of a hard year did not count for much. You drove it with the radio off.',
        reply: 'All of it? I will talk anyway. I will just not press the button.' },
      { text: 'No. We race it properly.', hint: 'You do not give any of them away',
        effects: { consistency: 0.008, trust: 5, pressure: 3, bond: 6 }, memory: 'The last race of a hard year did not count for much. You raced it as if it did.',
        reply: 'That was not on the list. I should have put it on the list.' },
    ],
  },
];
