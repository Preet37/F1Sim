import type { CareerEvent } from './types';

/**
 * Second acts.
 *
 * The first stories are about what the people around the player do for a living.
 * These come later, when they know each other, and each one is about the thing
 * that person said they wanted, or were afraid of, on their own page: Walt who
 * cannot say when something is wrong, Owen and his one perfect weekend, Nuno's
 * daughter, Hanne who does not know how to stop, and Dominic outside a door.
 */

// --- Walt has not rung -----------------------------------------------------------------
const SUNDAY: CareerEvent[] = [
  {
    id: 'sunday-quiet', arc: 'sunday', title: 'Thursday', speaker: 'engineer', anyEngineer: true, phase: 'pre', weight: 30,
    when: { minSeason: 2, minRound: 3, minLeft: 3, notFlag: 'club-lost', notDuring: ['walt'] },
    text: 'It is Thursday, and Walt has not rung you. He always rings on Sunday at six. So I rang the club. A boy called Kit answered. He said that Walt was having a sit down. I asked him where. He said, in a hospital. Walt went up a ladder to mend the roof of the shed, and he came down without the ladder. He has told Kit not to tell you until after the race.',
    choices: [
      { text: 'I am driving there now. I will be back for practice.', hint: 'You lose time with the car',
        effects: { prep: -1, bond: 2 }, others: { mentor: 12 }, memory: 'Walt fell off a ladder. You drove to the hospital on the Thursday before a race.',
        reply: 'Take the small car. The big one is full of tyres. I will do your meetings, and I will be better at them than you are.' },
      { text: 'Get me the number of his room. I will ring him.', hint: 'It is something, and you keep your Thursday',
        effects: { pressure: 3 }, others: { mentor: 3 }, memory: 'Walt fell off a ladder. You rang him in the hospital on the Thursday before a race.',
        reply: 'Room nine. The nurse asked me if he always talks this much about tomatoes.' },
      { text: 'He said after the race. Then it is after the race.', hint: 'It is what he asked for',
        effects: { consistency: 0.006, pressure: 6 }, others: { mentor: -10 }, memory: 'Walt fell off a ladder. He had asked for you not to be told until after the race, and you waited.',
        reply: 'All right. That is what he said that he wanted. I am not sure that it is what he wanted.' },
    ],
  },
  {
    id: 'sunday-ward', arc: 'sunday', title: 'Room nine', speaker: 'mentor', phase: 'pre',
    when: { after: { 'sunday-quiet': [0] }, delay: 1 },
    text: 'You were asleep in the chair when I woke up. All that way, and with a race to go to. The nurse put a blanket on you. I will tell you what I should have said then. It is my hip. They have put a new one in, and it is made of the same stuff as a racing car, and I have never been so proud. But he says no ladders. No pushing karts. I said, who is going to open the gate on Saturdays? He said that is not a medical question.',
    choices: [
      { text: 'I will find somebody to open it.', hint: 'One of your mechanics gets a Saturday job',
        effects: { bond: 6, fans: 2 }, memory: 'Walt had a new hip and could not open the gate at the club. You said that you would find somebody.',
        reply: 'Do they know about the padlock? You have to talk to it. I will write it down.' },
      { text: 'Forget the gate. What do you need, Walt?', hint: 'Nobody has asked him that',
        effects: { bond: 11, pressure: -4 }, memory: 'Walt had a new hip and could not open the gate at the club. You asked him what he needed for himself.',
        reply: 'Me? I do not. Well. There is a stair at home that I do not like the look of. You could ring me when I am on the stair.' },
      { text: 'You should have told me yourself.', hint: 'He knows',
        effects: { bond: -2, pressure: -5 }, memory: 'Walt had a new hip, and you told him that he should have rung you himself.',
        reply: 'I know I should. I had the telephone in my hand. I told the nurse about the dog instead.' },
    ],
  },
  {
    id: 'sunday-phone', arc: 'sunday', title: 'Eleven minutes of tomatoes', speaker: 'mentor', phase: 'pre',
    when: { after: { 'sunday-quiet': [1] }, delay: 1 },
    text: 'About when you rang. I gave you eleven minutes on tomatoes, the nurse timed it, and then I said cheerio. I never said about the hip. They have put a new one in. That is only a part, I told them, the rest of me runs. But he says that I am not to go up a ladder or push a kart, and I said, who is going to open the gate on Saturdays, and he said that is not a medical question.',
    choices: [
      { text: 'I knew about the hip. I was waiting for you to say it.', hint: 'You make it easier for him',
        effects: { bond: 9, pressure: -3 }, memory: 'Walt could not bring himself to tell you about his new hip. You had known the whole time.',
        reply: 'You let me go on about greenfly for all that time? That is manners, that is. I taught you that.' },
      { text: 'I will find somebody to open the gate.', hint: 'One of your mechanics gets a Saturday job',
        effects: { bond: 6, fans: 2 }, memory: 'Walt had a new hip and could not open the gate at the club. You found somebody to do it.',
        reply: 'Do they know about the padlock? You have to talk to it. I will write it down.' },
    ],
  },
  {
    id: 'sunday-after', arc: 'sunday', title: 'Greenfly', speaker: 'mentor', phase: 'pre',
    when: { after: { 'sunday-quiet': [2] }, delay: 1 },
    text: 'There are greenfly on the tomatoes. Kit has been doing them with soapy water. I have not been able to get out to them, because I have been in a hospital. You knew that. Kit told your engineer, and your engineer told you, and I am not supposed to know. I said that nobody was to tell you, and you did just what I said. I have been lying here being cross about it, and I cannot work out who with.',
    choices: [
      { text: 'With me. I should have rung you that night.', hint: 'It costs something to say',
        effects: { bond: 13, pressure: 2 }, memory: 'You had known that Walt was in hospital, and had not rung. You told him that you were wrong.',
        reply: 'No. Well. Yes. A bit. Thank you. It is a hip, it is a new one. Do you want to hear about it? It has got a serial number.' },
      { text: 'You told me to wait, Walt.', hint: 'It is true, and it does not help',
        effects: { bond: -8, consistency: 0.004 }, memory: 'You had known that Walt was in hospital, and had not rung. You reminded him that he had asked you to wait.',
        reply: 'I did. Yes. You are quite right. Well, I will not keep you. You will be busy.' },
      { text: 'I am coming on Monday. Put the kettle on.', hint: 'Late is better than not at all',
        effects: { prep: -1, bond: 10 }, memory: 'You had known that Walt was in hospital, and had not rung. You went to see him on the Monday.',
        reply: 'They will not let me near the kettle. You can do it. I will tell you when it is boiling. I am very good at that.' },
    ],
  },
  {
    id: 'sunday-gate', arc: 'sunday', title: 'It opens without me', speaker: 'mentor', phase: 'pre',
    when: { after: { 'sunday-ward': true, 'sunday-phone': true, 'sunday-after': true }, delay: 2 },
    recall: [
      { when: { chose: { 'sunday-ward': [0] } }, text: 'I went down in a taxi to see who you had sent. It was a lad in your team jacket with a clipboard, and he had shaken hands with every child.' },
      { when: { chose: { 'sunday-phone': [1] } }, text: 'I went down in a taxi to see who you had sent. It was a lad in your team jacket with a clipboard, and he had shaken hands with every child.' },
      { when: {}, text: 'I went down in a taxi on Saturday, to say sorry to everybody that we were shut. We were not shut. Kit had the key, and there were seven mothers doing the cones.' },
    ],
    text: 'I sat in the taxi and watched for a bit. They did not see me. I have opened that gate since before you were born, and I have always thought that if I did not do it, it would not get done. It opens without me. I do not know if I am pleased or not. The driver had to turn the meter off.',
    choices: [
      { text: 'You are allowed to be both.', hint: 'He will think about that',
        effects: { bond: 7, pressure: -4 }, memory: 'Walt found out that the gate at the club opens without him. You told him that he was allowed to be pleased and cross.',
        reply: 'Pleased on Saturdays and cross on Sundays. Yes. I can do that. I have got the time.' },
      { text: 'It opens because you opened it every week, for all those years.', hint: 'Somebody had to say it',
        effects: { bond: 9 }, memory: 'Walt found out that the gate at the club opens without him. You told him why it does.',
        reply: 'I am going to pretend that this is a bad line.' },
      { text: 'Then you have a free weekend. Come to a race.', hint: 'He has never had one before',
        effects: { bond: 8, fans: 2 }, memory: 'Walt found out that the gate at the club opens without him. You told him to come to a race with the time.',
        reply: 'What, to it? In it? Where would I sit? I shall have to ask the hip.' },
    ],
  },
  {
    id: 'sunday-here', arc: 'sunday', title: 'It is LOUD', speaker: 'mentor', phase: 'post', place: 'garage', ends: true,
    when: { after: { 'sunday-gate': true }, delay: 2, finished: true },
    recall: [
      { when: { flag: 'walt-came' }, text: 'I came the once before, but I was at the back, and there was a tall man. This time they had a stool for me. Next to the car!' },
      { when: {}, text: 'I am in your garage! I have only ever seen it on the television, and on the television it is about as big as a shoe.' },
    ],
    facts: ['pos'],
    text: 'Nobody told me that it was LOUD. I could feel it in the hip. They gave me a pass with my face on it, and one of your mechanics let me hold a wheel nut. I saw you go past, and I shouted, and then you had gone. How do you all stand it? I have not sat down since the start, and I am not supposed to be standing up.',
    choices: [
      { text: 'Keep the wheel nut, Walt.', hint: 'He was going to ask',
        effects: { bond: 8, pressure: -8 }, memory: 'Walt came and stood in your garage for a whole race. He went home with a wheel nut.',
        reply: 'It is in my pocket already. I was going to own up on the way home.' },
      { text: 'There is a stool here for you whenever you want it.', hint: 'The garage has already said yes',
        effects: { bond: 9, trust: 4, morale: 4 }, memory: 'Walt came and stood in your garage for a whole race. The stool is his now.',
        reply: 'Whenever? You want to be careful. I have got nothing on. Kit has got the gate.' },
      { text: 'Will you still ring me at six?', hint: 'He is standing next to you',
        effects: { bond: 10, consistency: 0.005, pressure: -5 }, memory: 'Walt came and stood in your garage for a whole race. At six he rang you from the car park.',
        reply: 'It is Sunday, is it not? Go and stand over there. I will ring you from the car park.' },
    ],
  },
];

// --- One perfect weekend ------------------------------------------------------------------
const NUMBER: CareerEvent[] = [
  {
    id: 'number-ask', arc: 'number', title: 'What he does on Fridays', speaker: 'engineer', phase: 'pre',
    when: { minSeason: 2, minBond: 62, minLeft: 2 },
    facts: ['expected'],
    text: 'I am going to tell you something, and you are not going to make it into a thing. Every Friday night I write down where we will finish. I write which lap we will stop on, and how old the tyres will be. Then I fold it up, and I open it on Sunday night. I have done that since my first race. It has never all been right. It was once, until a seagull sat on the brake duct.',
    choices: [
      { text: 'What have you written for this one?', hint: 'He tells you, and then it does not count',
        effects: { bond: 4, racecraft: 0.004 }, memory: 'Every Friday Owen writes down where you will finish. You asked him what it said.',
        reply: 'There. That is the number. Now you know, so it does not count. I start again at the race after this one. Do not ask me then.' },
      { text: 'Do not tell me. Show me the one that is right.', hint: 'You both wait for it',
        effects: { bond: 8, consistency: 0.005 }, memory: 'Every Friday Owen writes down where you will finish. You asked to see it only when it was right.',
        reply: 'That is the correct answer. I did not know that there was one.' },
      { text: 'Write down one place better.', hint: 'You put something on yourself',
        effects: { skill: 0.005, pressure: 4, bond: 3 }, memory: 'Every Friday Owen writes down where you will finish. You told him to write one place better.',
        reply: 'Then it is a wish, and I do not do those. I will write it on the back, very small.' },
    ],
  },
  {
    id: 'number-near', arc: 'number', title: 'One car', speaker: 'engineer', phase: 'post', weight: 6,
    when: { after: { 'number-ask': true }, delay: 1, nearTarget: true },
    facts: ['expected', 'pos'],
    text: 'I have opened it. I was one place out. The stop was on the lap. The tyres were right to the lap. One car. I have been standing here looking at one car for twenty minutes, and the driver of it has gone home.',
    choices: [
      { text: 'Which car?', hint: 'You study it together',
        effects: { racecraft: 0.007, bond: 4 }, memory: 'The number that Owen wrote down on the Friday was wrong by one car.',
        reply: 'I will not say it in the garage. It is on the screen. That one. With the dirty front wing.' },
      { text: 'It would have been too easy.', hint: 'He does not think so',
        effects: { pressure: -5, bond: 5 }, memory: 'The number that Owen wrote down on the Friday was wrong by one place, and you were both still thinking about it on Tuesday.',
        reply: 'Easy. I was up until two. All right. It was a little bit funny. Do not tell anybody.' },
    ],
  },
  {
    id: 'number-right', arc: 'number', title: 'He has shut the door', speaker: 'engineer', phase: 'post', place: 'garage', weight: 60,
    when: { after: { 'number-ask': true, 'number-near': true }, delay: 1, onTarget: true },
    facts: ['expected', 'pos'],
    text: 'Read this. I have not touched it since Friday. The top line is where you finished. Now read the next line, that is the lap we stopped on. Now the one under it, that is how old the tyres were at the flag. Now look at the last line. It says that you will ask me if I have eaten. All of it is right. All of it. I do not know what I am meant to do now.',
    choices: [
      { text: 'Have you eaten?', hint: 'It was on the list',
        effects: { bond: 14, pressure: -9, consistency: 0.006 }, memory: 'Everything that Owen had written on the Friday was true on the Sunday. Even the last line.',
        reply: 'No.' },
      { text: 'Write "seagull" at the bottom, and cross it out.', hint: 'He has waited a long time for this one',
        effects: { bond: 12, pressure: -6, tyreManagement: 0.006 }, memory: 'Everything that Owen had written on the Friday was true on the Sunday. There was no seagull.',
        reply: 'There was one on the pit wall this morning. I looked at it, and it looked at me, and it left.' },
      { text: 'Nobody else is ever going to understand this, are they?', hint: 'There are two of you',
        effects: { bond: 13, trust: 4 }, memory: 'Everything that Owen had written on the Friday was true on the Sunday. The two of you did not tell anybody.',
        reply: 'No. They will write down where we finished. That is all right. Two is enough.' },
    ],
  },
  {
    id: 'number-wrong', arc: 'number', title: 'Always wrong the same way', speaker: 'engineer', phase: 'pre', ends: true,
    when: { after: { 'number-ask': true, 'number-near': true }, delay: 14, minLeft: 1 },
    text: 'I counted the pieces of paper. I have written a number every Friday since I told you about it, and I have opened every one on the Sunday, and I have not had one that was all right. So I checked my sums. The sums are good. I know what the car will do to a tenth of a second. I know the tyres to the lap. The part that I get wrong is you. I have left it out of the number for years, because I did not know what to write.',
    choices: [
      { text: 'Is that a complaint?', hint: 'He has to think about it',
        effects: { bond: 11, pressure: -5 }, memory: 'Owen never got the number right. The part of it that he always got wrong was you.',
        reply: 'No. I have been cross about it for so long that I thought it was. No. I think it is the reason I still open them.' },
      { text: 'Then stop writing it down.', hint: 'He will sleep on Fridays',
        effects: { bond: 7, consistency: 0.006, pressure: -4 }, memory: 'Owen never got the number right. You told him that he could stop writing it down.',
        reply: 'I tried that last Friday. I lay there and I knew what it was anyway. I will write it down. But I will stop minding.' },
      { text: 'Tell me what you had me down for. All of them.', hint: 'You learn what he sees',
        effects: { bond: 9, racecraft: 0.008 }, memory: 'Owen never got the number right. You went through all of them together, one Sunday at a time.',
        reply: 'All right. Sit down. This is the wet one. I had you four places away from where you were. I still do not know how you did that, and I have the data.' },
    ],
  },
  {
    id: 'number-after', arc: 'number', title: 'The boy with the batteries', speaker: 'engineer', phase: 'pre', ends: true,
    when: { after: { 'number-right': true }, delay: 2 },
    recall: [
      { when: { chose: { 'joss-first': [0, 1, 2] } }, text: 'You had Joss in your ear while I was away. He told me about every lap of it, and he only said sorry twice.' },
      { when: {}, text: 'There is a boy called Joss who changes the batteries in our radios. He knows every call I have made since he came here. He also knows the ones that I should have made.' },
    ],
    text: 'I have not written a number for two weeks. I got what I wanted, and now it is in a drawer, and I sleep very well, and I do not like it. So I have been thinking about what comes after. I would like to teach somebody to do this. I would like to do it before I am too old to be told that I am wrong.',
    choices: [
      { text: 'Give him a whole practice on the radio.', hint: 'You lose a little time, and he gains a lot',
        effects: { prep: -1, bond: 6 }, others: { standin: 14 }, memory: 'Owen wanted to teach somebody his job. You gave Joss a whole practice session on the radio.',
        reply: 'I am going to stand behind him with my hands in my pockets. It will be the hardest thing that I do this year.' },
      { text: 'Teach him to write the number.', hint: 'Then there will be three of you',
        effects: { bond: 8, consistency: 0.005 }, others: { standin: 8 }, memory: 'Owen wanted to teach somebody his job. You told him to start with the piece of paper.',
        reply: 'He has already started. He showed me. It was in a folder. He had us two places too high, because he likes you.' },
      { text: 'Are you planning to leave?', hint: 'You had to ask',
        effects: { bond: 5, pressure: -4 }, others: { standin: 6 }, memory: 'Owen wanted to teach somebody his job. You asked him if he was planning to leave.',
        reply: 'No. I checked. I went and looked at every other garage in the pit lane, and I did not like the chairs.' },
    ],
  },
];

// --- Nuno's daughter ---------------------------------------------------------------------------
const NOISE: CareerEvent[] = [
  {
    id: 'noise-ask', arc: 'noise', title: 'He does not ask for things', speaker: 'mechanic', phase: 'pre',
    when: { minSeason: 2, minBond: 56, minLeft: 2 },
    text: 'I have a question. It is not about the car. My daughter has a free Sunday. She is learning to be a vet, so it is the first one in a long time. She thinks that this is a silly way to wear out tyres. She is right. I would like her to come here once and hear it. I do not know who a person asks.',
    choices: [
      { text: 'You ask me. She can stand next to you.', hint: 'It is where he wants her',
        effects: { trust: 3, bond: 12 }, memory: 'Nuno wanted his daughter to hear the noise, only once. You said that she could stand next to him.',
        reply: 'Next to me. By the left rear. Yes. I have already washed a pair of ear protectors. I washed them on Tuesday, in case.' },
      { text: 'Give her my best pass. The one with the lunch.', hint: 'She will be suspicious',
        effects: { bond: 9 }, memory: 'Nuno wanted his daughter to hear the noise, only once. You gave her your best pass.',
        reply: 'There is a lunch? I have worked here for years. There is a LUNCH?' },
      { text: 'I would like to hear what she thinks of it afterwards.', hint: 'She will tell you',
        effects: { bond: 10, pressure: 2 }, memory: 'Nuno wanted his daughter to hear the noise, only once. You asked to hear what she thought.',
        reply: 'You will. You do not have to ask her. She tells people.' },
    ],
  },
  {
    id: 'noise-heard', arc: 'noise', title: 'Beatriz', speaker: 'mechanic', phase: 'post', weight: 30,
    when: { after: { 'noise-ask': true }, delay: 1, finished: true },
    facts: ['pos'],
    text: 'She came. Beatriz. She stood by the left rear. When the engines started she put her hands over her ears. When the lights went out she took them down again. She did not put them back. I told her where you finished. She asked me if that is good. I said that I would ask you.',
    choices: [
      { text: 'Tell her it was everything we had.', hint: 'He likes that answer',
        effects: { trust: 3, bond: 8 }, memory: 'Beatriz came to a race. She took her hands off her ears, and did not put them back.',
        reply: 'I told her. She said, "Then it is good." She is like that. It is very restful.' },
      { text: 'What did she say about the car?', hint: 'She looked at it for a long time',
        effects: { bond: 9, tyreManagement: 0.004 }, memory: 'Beatriz came to a race, and said that the car breathes badly when it is cold.',
        reply: 'That it breathes badly when it is cold. She says that horses do the same. I said that it is not a horse. She said, "No, a horse would tell you."' },
      { text: 'Ask her if she wants to come again.', hint: 'He has been afraid to',
        effects: { bond: 11 }, memory: 'Beatriz came to a race. You had Nuno ask her if she would come again.',
        reply: 'I asked. She looked at her diary. She turned some pages. She turned a lot of pages. Then she wrote something down.' },
    ],
  },
  {
    id: 'noise-stopped', arc: 'noise', title: 'Who looks after it now?', speaker: 'mechanic', phase: 'post', weight: 60,
    when: { after: { 'noise-ask': true }, delay: 1, retired: true },
    text: 'She came. Beatriz. She stood by the left rear, and we waited for you, and you did not come round. Then the truck came. She did not laugh. She walked round the car two times, as she does with a cow. She put her hand flat on the engine cover, and she left it there. Then she asked me who looks after it now.',
    choices: [
      { text: 'We do. Show her how.', hint: 'She stays until midnight',
        effects: { reliability: 0.003, bond: 13 }, memory: 'Beatriz came to a race, and the car stopped. She stayed until midnight and helped to take it apart.',
        reply: 'She held the lamp. She did not get bored. At ten o\'clock she said, "Oh, I see. It is a patient."' },
      { text: 'What does she think is wrong with it?', hint: 'She has an idea',
        effects: { bond: 9, reliability: 0.002 }, memory: 'Beatriz came to a race, and the car stopped. She had an idea about what was wrong with it.',
        reply: 'She says that it was tired, and that nobody had asked it. Do not tell the engineers. She may be right.' },
      { text: 'She picked a bad day for it.', hint: 'He does not agree',
        effects: { bond: 6, pressure: -3 }, memory: 'Beatriz came to a race, and the car stopped. Nuno said that it was the right day for her to see.',
        reply: 'No. On a good day she sees people clapping. Today she saw what we do.' },
    ],
  },
  {
    id: 'noise-ear', arc: 'noise', title: 'Listen to it cold', speaker: 'mechanic', phase: 'pre', ends: true,
    when: { after: { 'noise-heard': true, 'noise-stopped': true }, delay: 2 },
    text: 'She has sent me a parcel. It is a stethoscope, the thing that a doctor listens to a heart with. There is a note. "Listen to it cold, before anybody talks." So I did. Five in the morning, nobody here. There is a bearing at the back that clicks. Click. Click. It would have broken on Sunday, in the race. No computer had seen it. We have changed it.',
    choices: [
      { text: 'Send her the bearing. In a nice box.', hint: 'It costs nothing, and she keeps it',
        effects: { reliability: 0.006, bond: 9 }, memory: 'Nuno\'s daughter sent him a stethoscope, and he heard a bearing that was about to break. You sent it to her in a box.',
        news: { headline: 'The vet who heard it first', detail: 'A worn part on the car of {last} was found with a stethoscope, before it could break in a race.' },
        reply: 'It is next to her bed. She sent a photograph. She has tied a bow on it.' },
      { text: 'Offer her a job.', hint: 'He did not dare to say it',
        effects: { reliability: 0.006, bond: 11, morale: 3 }, memory: 'Nuno\'s daughter sent him a stethoscope, and he heard a bearing that was about to break. You offered her a job.',
        reply: 'She laughed for a long time. Then she asked what it pays. Then she said no. But she asked.' },
      { text: 'Buy one for everybody in the garage.', hint: 'Five in the morning gets very quiet',
        effects: { reliability: 0.009, trust: 3, bond: 6 }, memory: 'Nuno\'s daughter sent him a stethoscope, and he heard a bearing that was about to break. Now everybody in the garage has one.',
        reply: 'They look like doctors. Rui has listened to the kettle. He says that it has a month.' },
    ],
  },
];

// --- Hanne is offered an office ------------------------------------------------------------------
const DESK: CareerEvent[] = [
  {
    id: 'desk-offer', arc: 'desk', title: 'Two lists', speaker: 'journalist', phase: 'pre',
    when: { minSeason: 3, minBond: 55, minLeft: 3 },
    text: 'My editor is leaving. They have offered me his office. No travelling. I would be home at six every evening, and I own one chair. I made two lists. The one with the reasons to take it is long, and it is very sensible. The other one has one line on it. What would you do?',
    choices: [
      { text: 'What does the one line say?', hint: 'It is the right question, and she knows it',
        effects: { bond: 11 }, memory: 'Hanne was offered an office and a life at home. You asked what was on the short list.',
        reply: '"Sunday, ten past four, when nobody has said anything yet." I read it to my sister. She asked if I was unwell.' },
      { text: 'Take it. You are tired.', hint: 'She had hoped that it did not show',
        effects: { bond: 5 }, memory: 'Hanne was offered an office and a life at home. You told her to take it, because she was tired.',
        reply: 'You noticed. I have wondered for about three years if anybody would.' },
      { text: 'Then who would ask me the questions?', hint: 'You would miss her, in your way',
        effects: { bond: 8, pressure: 2 }, memory: 'Hanne was offered an office and a life at home. You asked her who would ask you the questions.',
        reply: 'Somebody young. They would be nicer to you, and you would be bored by June.' },
    ],
  },
  {
    id: 'desk-week', arc: 'desk', title: 'A car park in Aarhus', speaker: 'journalist', phase: 'pre',
    when: { after: { 'desk-offer': true }, delay: 2 },
    text: 'They let me try the office for a week, between the races. I corrected a great many commas. On the Friday I rang a man about a car park. I asked him one question, and then I waited. He told me about the car park, and then he told me about his divorce. It was a good story. I was home by six, and I sat in the chair, and I was good at it. What do you do when you are good at the wrong thing?',
    choices: [
      { text: 'How do you know that it is the wrong thing?', hint: 'She waits before she answers',
        effects: { bond: 10 }, memory: 'Hanne tried the office for a week, and was good at it. You asked how she knew that it was wrong.',
        reply: 'Because nobody came to tell me that the car park had won.' },
      { text: 'You could do it from here. Make them come to you.', hint: 'It had not occurred to her',
        effects: { bond: 9, reputation: 1 }, memory: 'Hanne tried the office for a week, and was good at it. You told her to do that job from the paddock.',
        reply: 'On a folding table, next to the coffee. I would correct commas until ten past four. They will say no. I am going to ask.' },
      { text: 'Buy a second chair first. Then decide.', hint: 'She laughs, and then she stops',
        effects: { bond: 11, pressure: -2 }, memory: 'Hanne tried the office for a week, and was good at it. You told her to buy a second chair before she decided.',
        reply: 'Who would sit in it? No. I see. That is what you are asking me.' },
    ],
  },
  {
    id: 'desk-answer', arc: 'desk', title: 'Ten past four', speaker: 'journalist', phase: 'post', ends: true,
    when: { after: { 'desk-week': true }, delay: 2 },
    recall: [
      { when: { chose: { 'desk-week': [1] } }, text: 'They said that is not how an office works. I said that then they had the wrong office. They have sent me a lamp for the folding table.' },
      { when: { chose: { 'desk-offer': [1] } }, text: 'I did what you said. I took it. I gave it back on the Tuesday, and I slept for eleven hours.' },
      { when: {}, text: 'I rang them on Friday and I said no. I had a whole speech, and I did not use it. I only said no.' },
    ],
    text: 'It is ten past four. Look. Everybody has stopped, and nobody has said anything yet. In a minute it will all start, and it will be the tyres, and the wind. But this is the bit that I would have missed. I have never shown it to anybody before. What do you hear?',
    choices: [
      { text: 'Nothing.', hint: 'You stand there together',
        effects: { bond: 12, pressure: -10 }, memory: 'Hanne turned the office down, and showed you the minute after a race when nobody has said anything yet.',
        reply: 'Yes. That is it.' },
      { text: 'Somebody is laughing in the next garage.', hint: 'She had not heard it',
        effects: { bond: 11, pressure: -6, fans: 2 }, memory: 'Hanne turned the office down, and you stood together and listened to somebody laugh in the next garage.',
        reply: 'Where? Oh. Yes. I am going to go and find out why. Do you see? This is what I mean.' },
      { text: 'What are you going to do about the chair?', hint: 'She has done something about it',
        effects: { bond: 13, pressure: -4 }, memory: 'Hanne turned the office down. She did buy a second chair.',
        reply: 'It came on Wednesday. My sister sat in it. She asked me one question, and then she waited. It runs in the family.' },
    ],
  },
];

// --- Dominic outside a door ----------------------------------------------------------------------------
const ROOM: CareerEvent[] = [
  {
    id: 'room-bench', arc: 'room', title: 'The bench', speaker: 'manager', phase: 'pre',
    when: { mode: 'driver', tiers: ['F1', 'F2'], minSeason: 3, minBond: 54, minLeft: 3 },
    text: 'I have to tell you something, and I have not ordered any food, so you know that it is serious. There is a meeting, once a year, where the big decisions get made. All the bosses. I have told you that I am in that meeting. I have told everybody. I have never been in it. There is a bench outside. I sit on the bench, and when they come out, I walk along with them, and it looks as if I was in there. It is an oak bench. It is four hours.',
    choices: [
      { text: 'I know. I saw you there once.', hint: 'You never said anything',
        effects: { bond: 13, pressure: -2 }, memory: 'Dominic told you that he had never been in the big meeting, only on the bench outside. You had known for years.',
        reply: 'You knew? And you let me tell the whole story about the jug of water? With the voices?' },
      { text: 'Next time you walk in with me.', hint: 'People will talk about it',
        effects: { reputation: 2, pressure: 4, bond: 9 }, memory: 'Dominic told you that he had never been in the big meeting, only on the bench outside. You said that he could walk in with you.',
        reply: 'With you? Through the front of the door? I am going to need another tie.' },
      { text: 'Why did you tell me that you were inside?', hint: 'He has to answer that one',
        effects: { bond: 5, trust: 2 }, memory: 'Dominic told you that he had never been in the big meeting, only on the bench outside. You asked him why he had lied.',
        reply: 'Because you looked at me as if I might be. Nobody had done that before. I did not want it to stop.' },
    ],
  },
  {
    id: 'room-door', arc: 'room', title: 'One chair, by the plant', speaker: 'manager', phase: 'pre',
    when: { after: { 'room-bench': true }, delay: 2 },
    text: 'They have let me in. Today! At two! There is one chair at the end, next to a plant, and it has my name on it. It says "Dominic Veil", but it is my name. I am allowed to raise one thing. One. I have a list of forty. I have not slept, and I have eaten nothing but mints. Quick, what do I say?',
    choices: [
      { text: 'Ask for more money for the small teams.', hint: 'The whole paddock hears about it',
        effects: { reputation: 5, fans: 4, bond: 5 }, memory: 'Dominic got a chair in the big meeting. You had him ask for more money for the small teams.',
        news: { headline: 'A new voice in the meeting', detail: 'The manager of {first} {last} asked for more money for the small teams. It is being talked about.' },
        reply: 'For the SMALL ones? They will throw the jug at me. All right. I like it. I am going in.' },
      { text: 'Ask for a better deal for us.', hint: 'Better pay, and some raised eyebrows',
        effects: { pay: 0.1, reputation: -2, bond: 5 }, memory: 'Dominic got a chair in the big meeting. You had him ask for a better deal for the two of you.',
        reply: 'Say no more. I was going to do that one anyway. I only wanted you to say it.' },
      { text: 'Say nothing. Listen.', hint: 'Nobody will expect that from him',
        effects: { bond: 10, consistency: 0.004, reputation: 2 }, memory: 'Dominic got a chair in the big meeting. You told him to say nothing, and to listen.',
        reply: 'Nothing. For four hours. ME. You are a cruel person, and I am going to do it.' },
    ],
  },
  {
    id: 'room-out', arc: 'room', title: 'The jug', speaker: 'manager', phase: 'pre', ends: true,
    when: { after: { 'room-door': true }, delay: 1 },
    recall: [
      { when: { chose: { 'room-door': [0] } }, text: 'They did not throw the jug. They went quiet, and then a very old man at the end said, "He is right, you know." It goes to a vote.' },
      { when: { chose: { 'room-door': [1] } }, text: 'I asked. They wrote it down. They wrote it down as if it was my order for lunch. But we got it.' },
      { when: {}, text: 'I did not say one word. By the third hour they were all looking at me. At the end two of them asked for my card. I have never been so frightening in my life.' },
    ],
    text: 'Now I will tell you the truth. It is a room. The jug has water in it. For twenty years I have wanted to be in there, and do you know what I was thinking about? You were in practice, and there was no window. I did not know if you were fast.',
    choices: [
      { text: 'I was. Where were you when I needed you?', hint: 'He will tell this story for years',
        effects: { bond: 10, pressure: -6 }, memory: 'Dominic spent four hours in the room he had always wanted to be in, and thought about your practice.',
        reply: 'By a PLANT! I was by a plant! Never again. Next year you will find me in the garage, being in the way.' },
      { text: 'Hang the pass on the nail.', hint: 'That is what it is for',
        effects: { bond: 11 }, memory: 'Dominic hung the pass from the big meeting on the nail in his office. The nail held.',
        reply: 'I have bought a bigger nail. I bought it years ago, if I am honest. I was keeping it.' },
      { text: 'Give the chair to somebody else on the bench.', hint: 'There was a young man out there',
        effects: { bond: 9, reputation: 2, fans: 2 }, memory: 'Dominic gave his chair in the big meeting to somebody who was waiting on the bench.',
        reply: 'There was one. A boy in his father\'s suit. I told him that the bench is oak, and he said that he knew. I thought, oh no. It is me.' },
    ],
  },
];

export const SECOND: CareerEvent[] = [...SUNDAY, ...NUMBER, ...NOISE, ...DESK, ...ROOM];
