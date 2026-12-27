import type { CareerEvent } from './types';

/**
 * Last every time. A letter from a girl called Pia, who is ten and has never
 * beaten anybody. She is always heard through somebody else.
 */
export const KID: CareerEvent[] = [
  {
    id: 'fan-letter', arc: 'kid', title: 'A letter', speaker: 'mentor', phase: 'pre',
    when: { minRound: 3 },
    text: 'Somebody has written to you care of me, because mine was the only address they could find. Her name is Pia and she is ten. She has been racing karts for a year and she has finished last every single time. Shall I read you the end? It says: "when does it start working?"',
    choices: [
      { text: 'Write back. Tell her about your first season, Walt.', hint: 'It does all three of you good',
        effects: { pressure: -9, fans: 3, bond: 6 }, memory: 'A girl called Pia wrote to ask when it starts working. Walt told her about his first season.',
        reply: 'Twelve races, twelve last places and a wasp. I will put the wasp in.' },
      { text: 'Invite her to a race.', hint: 'The story gets around',
        effects: { fans: 6, bond: 4 }, memory: 'A girl called Pia wrote to ask when it starts working. You invited her to a race.',
        news: { headline: 'A letter that got an answer', detail: 'A young fan wrote to {first} {last}, and has been invited to a race.' },
        reply: 'I rang her dad. I could not understand a word he said, he was that pleased.' },
      { text: 'I do not know when it starts working. Tell her that.', hint: 'The honest answer',
        effects: { consistency: 0.006, bond: 5 }, memory: 'A girl called Pia wrote to ask when it starts working. You told her that you did not know.',
        reply: 'Is that all? "I do not know"? You know what, I think that might be the best letter she ever gets.' },
    ],
  },
  {
    id: 'kid-reply', arc: 'kid', title: 'In purple pen', speaker: 'mentor', phase: 'pre',
    when: { after: { 'fan-letter': [0, 2] } },
    text: 'Pia has written back. It is in purple. She came last again on Saturday, but she has worked out that she is only slow in two of the corners, and she would like to know if that is good news. She has drawn the two corners. She has drawn herself in them, frowning.',
    choices: [
      { text: 'It is the best news there is. Two corners can be fixed.', hint: 'You believe it as you say it',
        effects: { racecraft: 0.007, pressure: -5, bond: 4 }, memory: 'Pia found out that she was only slow in two corners. You told her that was good news.',
        reply: 'I will write that. I am going to write it in green, so that she knows it is important.' },
      { text: 'Send her a drawing back. I will show her the line.', hint: 'It takes you all evening',
        effects: { fans: 4, tyreManagement: 0.008, bond: 6 }, memory: 'Pia sent you a drawing of two corners. You sent one back with the line on it.',
        reply: 'You have drawn a tree in it. Is the tree important? No? It is a very nice tree.' },
    ],
  },
  {
    id: 'kid-visit', arc: 'kid', title: 'There is a child under your car', speaker: 'engineer', anyEngineer: true, phase: 'pre',
    when: { after: { 'fan-letter': [1] }, delay: 1 },
    text: 'There is a ten-year-old under your car. She says that you invited her. She has asked me what the floor is for, and I told her, and then she asked me why it is not lower at the back, and I had to go and check. Can you come and get her before she finds something?',
    choices: [
      { text: 'Give her a headset. She can listen to the briefing.', hint: 'The garage adopts her',
        effects: { trust: 5, fans: 4, bond: 5 }, memory: 'Pia came to a race and ended up in the briefing with a headset on.',
        reply: 'She put her hand up. Twice. The second time, two of the engineers wrote it down.' },
      { text: 'Walk the track with me, Pia.', hint: 'She shows you something',
        effects: { racecraft: 0.008, pressure: -7 }, memory: 'Pia came to a race, and you walked the whole lap with her.',
        reply: 'She has been telling everybody that you brake at the tree. You do not brake at the tree. But I looked, and I think that you should.' },
      { text: 'Is she right about the floor?', hint: 'She was a little bit right',
        effects: { car: 0.003, bond: 6 }, memory: 'Pia came to a race, looked at the floor of your car, and was right about it.',
        reply: 'I am not going to say yes. I am going to say that it is now two millimetres lower at the back.' },
    ],
  },
  {
    id: 'kid-wall', arc: 'kid', title: 'She has stopped', speaker: 'mentor', phase: 'pre',
    when: { after: { 'kid-reply': true, 'kid-visit': true }, delay: 3 },
    text: 'Pia\'s dad rang. She has stopped. Last again, by a long way, and some of the others laughed. She has put her helmet in the cupboard under the stairs. He did not want anything. He only thought that you would want to know. I did not know what to say to him, so I am ringing you.',
    choices: [
      { text: 'Give me the number. I will ring her.', hint: 'You are on the phone for an hour',
        effects: { pressure: -6, fans: 2, bond: 7 }, memory: 'Pia stopped racing. You rang her, and stayed on the phone for an hour.',
        reply: 'What did you talk about? Dinosaurs? For an hour? And did you say anything about the helmet? No. No, that is right.' },
      { text: 'Send her my gloves. No note.', hint: 'She will understand',
        effects: { consistency: 0.006, bond: 6 }, memory: 'Pia stopped racing. You sent her your gloves and no note.',
        reply: 'They will be enormous on her. I will wrap them up properly. I have got some paper with stars on it.' },
      { text: 'Let her stop. It has to be fun first.', hint: 'Not everybody would say it',
        effects: { pressure: -9, bond: 5 }, memory: 'Pia stopped racing. You said it had to be fun first.',
        reply: 'I thought you would tell me to talk her round. I was going to argue with you. I have got nothing to do now.' },
    ],
  },
  {
    id: 'kid-ninth', arc: 'kid', title: 'Ninth', speaker: 'mentor', phase: 'pre', ends: true,
    when: { after: { 'kid-wall': [0, 1] }, delay: 3 },
    text: 'Are you sitting down? Ninth. She was ninth. Out of ten, and the one behind her had a wheel come off, but listen to me. Ninth. Her dad sent a film of it. She did not stop at the end. She went round twice more, because nobody had told her what you do when you are not last.',
    choices: [
      { text: 'Play it again.', hint: 'You watch it eleven times',
        effects: { pressure: -14, fans: 4, bond: 9 }, memory: 'Pia finished ninth out of ten. You and Walt watched the film eleven times.',
        reply: 'Look at her go past that one! It has only got three wheels on it, but look at her go past!' },
      { text: 'Tell her it has started working.', hint: 'The answer to her letter',
        effects: { consistency: 0.009, pressure: -8, bond: 11 }, memory: 'Pia finished ninth out of ten. You told her that it had started working.',
        reply: 'Oh. Oh, that is good. That is the end of the letter. I am going to need the green pen.' },
    ],
  },
  {
    id: 'kid-spanner', arc: 'kid', title: 'She has taken it apart', speaker: 'mentor', phase: 'pre', ends: true,
    when: { after: { 'kid-wall': [2] }, delay: 3 },
    text: 'News from Pia. She has not gone back to racing. She has taken the kart apart instead. All of it, on the living room carpet. Then she put it back together, and her cousin drove it on Saturday, and it won. She has written to ask if it still counts when somebody else is driving.',
    choices: [
      { text: 'Ask Inés if it counts.', hint: 'Inés has an opinion about that',
        effects: { bond: 5, trust: 3 }, others: { engineer: 7 }, memory: 'Pia rebuilt her kart on the carpet and it won. Inés told her that it counts.',
        reply: 'I did. She said "it counts more". Then she asked for the girl\'s address, and she would not tell me why.' },
      { text: 'Tell her there is a job here when she is old enough.', hint: 'You mean it',
        effects: { reputation: 2, fans: 4, bond: 6 }, memory: 'Pia rebuilt her kart on the carpet and it won. You offered her a job for when she is older.',
        reply: 'She wants it in writing. She has asked what the holidays are like, and if there is a dog.' },
    ],
  },

  // Years later.
  {
    id: 'kid-grown', title: 'You will not remember me', speaker: 'mentor', phase: 'pre', once: 'career', chapter: true,
    when: { after: { 'kid-ninth': true }, delay: 118 },
    text: 'Do you remember Pia? Ninth out of ten, and the wheel came off the other one? She won the national karting final on Sunday. She is taller than me. They asked her on the microphone who taught her, and she said, "Somebody who told me the truth." Then she waved at a pair of gloves that somebody was holding up.',
    choices: [
      { text: 'Send her the next pair. The right size this time.', hint: 'The whole sport reads about it',
        effects: { fans: 7, reputation: 3, bond: 8 }, memory: 'Years after her letter, Pia won the national karting final.',
        news: { headline: 'The girl who was always last is a champion', detail: 'Pia, who once wrote to {first} {last} to ask when it starts working, has won the national karting final.' },
        reply: 'She has got bigger hands than you now. I will ask.' },
      { text: 'How long have I got before she is on my grid?', hint: 'Not that long',
        effects: { skill: 0.005, pressure: 2, fans: 3, bond: 5 }, memory: 'Years after her letter, Pia won the national karting final, and you worked out how long you had.',
        reply: 'Four years. Maybe three. I would start training now, if I were you.' },
    ],
  },
  {
    id: 'kid-overalls', title: 'The girl with the carpet', speaker: 'mentor', phase: 'pre', once: 'career', chapter: true,
    when: { after: { 'kid-spanner': true }, delay: 118 },
    text: 'Do you remember Pia? She took the kart apart on the carpet. She has got a place at a summer school for engineers, and she is the youngest one they have ever had. They asked her for a letter from somebody she had worked with. She sent them the one that you and I wrote. It has got my spelling in it. They let her in anyway.',
    choices: [
      { text: 'She can come and work for us in the holidays.', hint: 'You mean it',
        effects: { reputation: 3, trust: 5, morale: 5, bond: 8 }, memory: 'Years after her letter, Pia got into a school for engineers, and you gave her a holiday job.',
        reply: 'Two weeks in August, sweeping up. She has already sent a list of things that are wrong with the car.' },
      { text: 'What did she build to get in?', hint: 'It is on your car by the weekend',
        effects: { car: 0.004, fans: 3, bond: 5 }, memory: 'Years after her letter, Pia got into a school for engineers. The idea that got her in went on your car.',
        reply: 'A little flap that goes on the floor. She says she had the idea when she was ten. Your engineers have gone very quiet.' },
    ],
  },
];
