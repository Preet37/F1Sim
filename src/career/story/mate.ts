import type { CareerEvent } from './types';

/**
 * The same car. Two drivers, one team, one new front wing.
 *
 * Like the rival, a teammate can be somebody real. They never say a word and
 * nobody repeats one, so it is told through chairs, chips, tape and tyres by the
 * people who work between the two of you.
 */
export const MATE: CareerEvent[] = [
  {
    id: 'mate-slow', arc: 'mate', title: 'A chair at the debrief', speaker: 'principal', phase: 'pre',
    asOwner: { speaker: 'engineer' },
    when: { minMateLead: 3, minRound: 4, minLeft: 2 },
    text: 'You are ahead of your teammate on Sundays, and everybody here can count. This morning there is a chair outside your debrief. Your teammate carried it over from the other side of the garage and sat down on it with a notebook, right next to the door. The door does not shut properly. I could bring the chair inside. What you say about the car, where you brake, everything. It is your two hours, so I am asking you, and I would understand a no.',
    choices: [
      { text: 'Bring the chair in. No secrets.', hint: 'Your teammate gets quicker. So does the team',
        effects: { mateSkill: 0.006, trust: 9, reputation: 2 }, others: { teammate: 18 }, memory: '{teammate} put a chair outside the door of your debrief. You pulled it up to the table.',
        reply: 'I have seen people drive for twenty years and never do that. Two chairs, then.' },
      { text: 'Send out my setup sheet. The debrief is mine.', hint: 'Halfway',
        effects: { trust: 4 }, others: { teammate: 6 }, memory: '{teammate} put a chair outside the door of your debrief. You sent out the setup sheet.',
        reply: 'That is fair. It is more than most people would give.' },
      { text: 'No. I found that time. I am keeping it.', hint: 'Your edge stays yours',
        effects: { racecraft: 0.006, trust: -5 }, others: { teammate: -12 }, memory: '{teammate} put a chair outside the door of your debrief. You left it outside.',
        reply: 'I said that I would understand it, and I do. I will find somebody to mend the door.' },
    ],
  },
  {
    id: 'mate-fast', arc: 'mate', title: 'The time is in the same car', speaker: 'engineer', anyEngineer: true, phase: 'pre',
    when: { maxMateLead: -2, minRound: 3, minLeft: 2 },
    text: 'There is a score on Sundays, and your teammate has the big number. I am not going to dress it up. It is the same car. I have checked, I measured them both. That is good news, if you look at it the right way round. All of that time exists. It is forty metres away, on the other side of the garage.',
    choices: [
      { text: 'Then I will walk over there and ask.', hint: 'It is hard, and it works',
        effects: { racecraft: 0.01, trust: 5 }, others: { teammate: 11 }, memory: '{teammate} was ahead of you on Sundays. You walked across the garage and asked how.',
        reply: 'You were over there for an hour. I could hear laughing. I have never felt so left out.' },
      { text: 'Find it for me in the data.', hint: 'You do it the quiet way',
        effects: { consistency: 0.008, bond: 5 }, memory: '{teammate} was ahead of you on Sundays. You and your engineer went looking for it in the data.',
        reply: 'I have found some. It is in the bits that you think are easy.' },
      { text: 'I will be in front on Sunday.', hint: 'You will have to be, now',
        effects: { skill: 0.006, pressure: 8 }, others: { teammate: -5 }, memory: '{teammate} was ahead of you on Sundays. You said that it would not last.',
        reply: 'I will write down the date.' },
    ],
  },
  {
    id: 'mate-wing', arc: 'mate', title: 'One new wing', speaker: 'principal', phase: 'pre',
    asOwner: { speaker: 'engineer', text: 'The new front wing is finished, and it is quick. Here is the problem. We have made one. The second one will not be ready for a month. There are two cars, there are two drivers, and there is a very expensive piece of carbon on the table between them. Your teammate is outside. It is your team. Who gets it?' },
    when: { after: { 'mate-slow': true, 'mate-fast': true } },
    text: 'The new front wing is finished, and it is quick. Here is the problem. We have made one. The second one will not be ready for a month. There are two cars, there are two drivers, and there is a very expensive piece of carbon on the table between them. Your teammate is outside. I would like to hear what you think before I decide.',
    choices: [
      { text: 'Toss a coin. Both of us watching.', hint: 'Nobody can argue with a coin',
        effects: { trust: 6, fans: 2, pressure: -3 }, others: { teammate: 9 }, memory: 'There was one new front wing and two cars. You and {teammate} tossed a coin for it.',
        reply: 'It landed on its edge, against the coffee machine. I am not joking. We had to do it again. It came up yours.' },
      { text: 'Give it to {teammate}. I can wait.', hint: 'It will be remembered',
        effects: { trust: 10, reputation: 2 }, others: { teammate: 18 }, memory: 'There was one new front wing and two cars. You gave it to {teammate}.',
        reply: 'I passed it on. There was quite a long silence. This afternoon there was a cake on your seat, in the shape of a front wing. It was not really the shape of a front wing. I could see what they meant.' },
      { text: 'It goes on my car.', hint: 'A quicker car, and a cooler garage',
        effects: { car: 0.003, trust: -4 }, others: { teammate: -13 }, memory: 'There was one new front wing and two cars. You took it.',
        reply: 'All right. It is on your car. Your teammate nodded. It was not one of the good nods.' },
    ],
  },
  {
    id: 'mate-turn', arc: 'mate', title: 'Two forks', speaker: 'mechanic', phase: 'post', place: 'garage',
    when: { after: { 'mate-wing': true }, delay: 1, teammateAhead: true, minMateBond: 55 },
    text: 'Your teammate was in front of you today. There is something on your workbench. It is a plate of chips. It is the biggest plate that I have ever seen, and it came across the garage on a wheel trolley, with a cloth over it. Some of the time that they have found over there is yours, and everybody knows it. I think the chips are how you say that. There are two forks.',
    choices: [
      { text: 'Two forks. Then we both eat.', hint: 'You are a team',
        effects: { pressure: -8, trust: 5 }, others: { teammate: 8 }, memory: '{teammate} beat you, and sent over the biggest plate of chips in the paddock. You ate it together.',
        reply: 'I counted the chips at the start, and I kept counting. I have never seen two people share anything so exactly.' },
      { text: 'Send the plate back. I want my setup on it.', hint: 'It only sounds like a joke',
        effects: { skill: 0.005 }, others: { teammate: 4 }, memory: '{teammate} beat you, and sent over a plate of chips. You asked for your setup back.',
        reply: 'It is in a frame. It is on the wall, on their side. You will have to go round there and unscrew it. They have left you a screwdriver.' },
    ],
  },
  {
    id: 'mate-turn-cold', arc: 'mate', title: 'Four conversations', speaker: 'principal', phase: 'post', place: 'garage',
    asOwner: { speaker: 'engineer' },
    when: { after: { 'mate-wing': true }, delay: 1, teammateAhead: true, maxMateBond: 54 },
    text: 'Your teammate finished in front of you today, in the same car. I was watching when the two of you came in. You each put your helmet down, and you each looked at the floor. There is about six metres of it between you. I have been counting. The two of you have had four conversations since I started, and one of them was about a door.',
    choices: [
      { text: 'That is my fault. I will go over there.', hint: 'The air clears',
        effects: { trust: 7, pressure: -4 }, others: { teammate: 14 }, memory: '{teammate} beat you. The two of you had only ever had four conversations, so you walked across the garage and made it five.',
        reply: 'Six metres. It took you a second and a half. That makes five.' },
      { text: 'Then let us keep it to lap times.', hint: 'You both go faster, alone',
        effects: { skill: 0.006, pressure: 4 }, others: { teammate: -7 }, memory: '{teammate} beat you, and you decided to keep it to lap times.',
        reply: 'Lap times. All right. The one on that side was two tenths better, by the way.' },
    ],
  },
  {
    id: 'mate-holds', arc: 'mate', title: 'Whose hands', speaker: 'principal', phase: 'pre',
    asOwner: { speaker: 'engineer' },
    when: { after: { 'mate-wing': true }, delay: 3 },
    text: 'The drawing office has started on the next car, and they have asked a simple question. Whose hands is it for? Your car is set up with a sharp front end. The other one is set up calm. They can draw either of them. They cannot draw both, and they would like to know by the end of the week.',
    choices: [
      { text: 'Mine. Sharp.', hint: 'A car that suits you',
        effects: { grip: 0.002, skill: 0.004, trust: -2 }, others: { teammate: -8 }, memory: 'The drawing office asked whose hands the next car was for. You said yours.',
        reply: 'Sharp it is. I will order some thicker gloves for your teammate.' },
      { text: 'Get both of us in the room. We will agree one.', hint: 'It takes four hours. It is worth it',
        effects: { car: 0.003, trust: 7 }, others: { teammate: 11 }, memory: 'The drawing office asked whose hands the next car was for. You and {teammate} worked it out together.',
        reply: 'Four hours, two pizzas and a drawing of a fish that nobody can explain. But there is one car on the board, and it fits both of you.' },
      { text: 'Whoever is ahead on points. Fair is fair.', hint: 'Something to race for',
        effects: { racecraft: 0.007, pressure: 4 }, others: { teammate: 3 }, memory: 'The drawing office asked whose hands the next car was for. You said it should be whoever had more points.',
        reply: 'I like that. It is simple, and it will make Sundays very interesting for me.' },
    ],
  },
  {
    id: 'mate-note', arc: 'mate', title: 'A note on the steering wheel', speaker: 'engineer', anyEngineer: true, phase: 'pre', ends: true,
    when: { after: { 'mate-turn': true, 'mate-turn-cold': true, 'mate-holds': true }, minMateBond: 55 },
    text: 'There was a piece of tape on your steering wheel this morning. It has a drawing of turn four on it, and a very big 3. Third gear. I tried it on the computer, and it is quicker. The tape is from the other side of the garage. One of the mechanics saw your teammate stand next to your car with it for nearly a minute, and then stick it on.',
    choices: [
      { text: 'Draw them turn nine. Later on the brakes than you think.', hint: 'Both cars get quicker',
        effects: { racecraft: 0.01, trust: 7, mateSkill: 0.004 }, others: { teammate: 10 }, memory: '{teammate} left a drawing of turn four on your steering wheel. You sent back turn nine.',
        reply: 'I took it over there. They have turned one of their screens round, so that we can see it from here. I have turned one of ours. Nobody has said a word. It is the nicest conversation that this garage has ever had.' },
      { text: 'Nearly a minute?', hint: 'It becomes a joke between the two of you',
        effects: { pressure: -9, consistency: 0.007 }, others: { teammate: 9 }, memory: '{teammate} stood next to your car with a secret for nearly a minute, and then stuck it on your steering wheel.',
        reply: 'Fifty seconds. They are mechanics, they time everything. Nobody breathed. Since this morning there is a clock on that side with one minute painted on it in red.' },
    ],
  },
  {
    id: 'mate-wall', arc: 'mate', title: 'Tape on the floor', speaker: 'mechanic', phase: 'pre', ends: true,
    when: { after: { 'mate-turn': true, 'mate-turn-cold': true, 'mate-holds': true }, maxMateBond: 54 },
    text: 'Somebody has put a line of tape down the middle of the garage floor. Your side, and your teammate\'s side. We thought that it was you. The mechanics over there thought that it was not you. Nobody can remember who did it. I have to go out of the door and in again to fetch a spanner. The coffee is on your side.',
    choices: [
      { text: 'Pull it up. This is stupid.', hint: 'You each take one end',
        effects: { trust: 9, morale: 6, pressure: -5 }, others: { teammate: 18 }, memory: 'There was a line of tape down the middle of the garage. You and {teammate} pulled it up together.',
        reply: 'You took this end, and your teammate took that end, and it came up in one piece. I have made it into a ball. It is the first thing the two of you have ever made.' },
      { text: 'Leave it. I drive better with a line on the floor.', hint: 'Two garages, one roof',
        effects: { skill: 0.007, trust: -7 }, others: { teammate: -8 }, memory: 'There was a line of tape down the middle of the garage. You left it there.',
        reply: 'All right. There is a second line now, next to the first one. It is a bit straighter. We are going to run out of floor.' },
      { text: 'Move the coffee onto the line.', hint: 'It is a start',
        effects: { trust: 4, fans: 3 }, others: { teammate: 9 }, memory: 'There was a line of tape down the middle of the garage. You put the coffee on it.',
        reply: 'It is right on the line. I measured it. Ten minutes later the milk came over from the other side, all by itself.' },
    ],
  },
  {
    id: 'mate-gone', arc: 'mate', title: 'Two colours', speaker: 'engineer', anyEngineer: true, phase: 'pre', chapter: true, parting: true, ends: true,
    when: { minRound: 2 },
    recall: [
      { when: { newTeam: true }, text: 'A box has come from your old garage. It is everything that got left behind. One glove, a very old sandwich, and this.' },
      { when: {}, text: 'They have cleared out {exmate}\'s side of the garage, and this had fallen down behind the workbench.' },
    ],
    text: 'It is one lap of yours and one lap of {exmate}\'s, printed on the same sheet. Same car, two colours. Somebody has put a tick in all the corners where you were quicker, and somebody has put a tick in all the corners where you were not. You never finished that one, you two. What shall I do with it?',
    choices: [
      { text: 'Put it up where I can see it.', hint: 'There is still something in it',
        effects: { racecraft: 0.006, pressure: -3 }, memory: 'You found an old sheet with one lap of yours and one of {exmate}\'s on it. You put it on the wall.',
        reply: 'It is next to the clock. There are four corners on it that are still not yours. I counted.' },
      { text: 'Post it on. Half of it is not mine.', hint: 'It is a small thing, and it travels',
        effects: { reputation: 2 }, others: { teammate: 10 }, memory: 'You found an old sheet with one lap of yours and one of {exmate}\'s on it. You sent it on.',
        reply: 'It went on Monday, and today there is a parcel for you. It is a mug. It has a lap drawn all the way round it, in two colours.' },
    ],
  },
];
