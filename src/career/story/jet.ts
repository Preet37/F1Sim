import type { CareerEvent } from './types';

/**
 * Not yet. Jet Kuiper drives the player from the hotel to the track.
 *
 * She drove an ambulance for most of her life, and she never once found out how
 * anybody was afterwards. She learns two roads before every race and only ever
 * talks about one of them. What the player does about a stranger at a bus stop,
 * and about his hat, decides whether she can stand to know how page one ends.
 *
 * The paddock's own driving firm sends her, not a team, so she is still there
 * when the player has changed teams over a winter.
 */
export const JET: CareerEvent[] = [
  {
    id: 'jet-lift', arc: 'jet', title: 'Two roads', speaker: 'chauffeur', phase: 'pre', chapter: true,
    // The first year has a story of its own already, for everybody who is in one.
    when: { minRound: 3, minLeft: 3, guest: true, notDuring: ['film'] },
    text: 'You are early. Good. Get in the front, please. The people I know get in the back, and they are lying down. I am Jet. You say it "yet". I drove an ambulance for thirty-one years, and now I drive you, from the hotel to the track. There was a list, and I asked for you. It is fourteen minutes. It is always fourteen, I drive it so that it is. Before every race I learn two roads, and this is one of them. And you can lift your right foot now. There is no brake on that side.',
    choices: [
      { text: 'What is the other road?', hint: 'She looks out of her own window',
        effects: { bond: 6, pressure: 1 }, memory: 'Jet learns two roads before every race. You asked about the second one, and she showed you a heron.',
        reply: 'The other one goes from the track to the hospital. It is for you, if you crash. I have never needed it, and I would like it to stay like that. Look, there is a heron. They stand like that all day, and nobody asks them anything.' },
      { text: 'Can I drive?', hint: 'You had to ask',
        effects: { bond: 9, pressure: -3 }, memory: 'You asked Jet if you could drive. She said that you only ever go round and come back.',
        reply: 'No. I have seen what you do. You go round, and you go round, and you come back to where you were. I have to actually get somewhere.' },
      { text: 'I do not talk much in the mornings. Is that all right?', hint: 'It is, and she does the talking',
        effects: { pressure: -6, bond: 5 }, memory: 'You told Jet that you do not talk in the mornings. She told you what was out of the window instead.',
        reply: 'It is all right. I had a lot of people in the back who did not talk. I told them what was out of the window. Sheep. Church. Bigger church. You do not have to answer.' },
    ],
  },
  {
    id: 'jet-book', arc: 'jet', title: 'The last column', speaker: 'chauffeur', phase: 'pre', chapter: true,
    when: { after: { 'jet-lift': true }, delay: 1 },
    recall: [
      { when: { chose: { 'jet-lift': [0] } }, text: 'No heron today. I looked.' },
      { when: { chose: { 'jet-lift': [1] } }, text: 'No. I can see you thinking it. No.' },
      { when: { chose: { 'jet-lift': [2] } }, text: 'Sheep. Church. Man with a ladder. Good morning.' },
    ],
    text: 'You are sitting on my book. Thank you. No, look at it, everybody does. It is one line for every time I drove. The day, the road, the minutes, and what I said at the hospital doors. Man, sixty, chest, worried about his roof. Boy, nine, swallowed a whistle, you could hear him coming. Four thousand lines. The last column is called After, and it is empty. You hand them over, the doors shut, the radio goes, and nobody ever tells you. Page one has a clip on it. That stays on.',
    choices: [
      { text: 'Pick one. We will find out how they are.', hint: 'She has never tried',
        effects: { bond: 10, pressure: 2 }, memory: 'Jet has a book of everybody she ever drove, and she never found out how one of them was. You told her to pick one.',
        reply: 'The whistle. No. The roof. No, the whistle. And if it is a bad one? You did not think of that. I did, four thousand times. Give me a few days with the whistle.' },
      { text: 'What is on page one?', hint: 'The clip stays on',
        effects: { bond: 6, pressure: 1 }, memory: 'Jet has a book of everybody she ever drove. You asked what was on page one, and she took the book back.',
        reply: 'A wet night. That is all that you get. Now give it back, please, before I have to use the brake. I have one, on this side.' },
      { text: 'Maybe it is better empty. Then they all got home.', hint: 'She has told herself that as well',
        effects: { bond: 7, pressure: -4 }, memory: 'Jet has a book of everybody she ever drove, and an empty column. You said that it might be better empty.',
        reply: 'I say that too. I say it at night, and it works quite well. Then it is morning, and I can count.' },
    ],
  },
  {
    id: 'jet-hat', arc: 'jet', title: 'Get in the back', speaker: 'chauffeur', phase: 'pre', chapter: true,
    when: { after: { 'jet-book': true } },
    text: 'Get in. Not the front! The back, with him. He was at the bus stop, and he sat down in the road. I rang them, and they are twenty-five minutes away, and I am not. I know the way. It is the other road, the one to the hospital. Hold his hand. He has got your number on his hat, in felt pen, he was coming to see you. Do not tell him that it is you, his heart has enough to do. You talk to him, and you do not stop, and if he stops, you shout. I know that you have to be in your car in an hour. So are you coming? Quick!',
    choices: [
      { text: 'I am in. Sir? Tell me about this driver that you like.', hint: 'You will be late, and he has a lot to say',
        effects: { prep: -1, bond: 15, fans: 3 }, memory: 'A man fell ill at a bus stop. You held his hand all the way to the hospital, and he told you that you brake too early.',
        reply: 'What does he say? You brake too early? Argue with him! Louder! Look at his face, he is furious, that is a lovely colour. Do not stop! Left here. Lights. Hold on to him. Nine minutes. There are the doors.' },
      { text: 'I am in. That lorry is going to move over. Go right. Now!', hint: 'You will be late, and you read the road for her',
        effects: { prep: -1, bond: 13, racecraft: 0.007 }, memory: 'A man fell ill at a bus stop. You held on to him with one hand and found Jet the gaps in the traffic with the other.',
        reply: 'I see it! I would not have seen it! Where now? Behind the bus? Yes! Thirty-one years, and nobody in the back was ever any use to the front. Is he still talking? Good. Eight minutes. There are the doors.' },
      { text: 'I cannot. They need me in the car. Take somebody else.', hint: 'You will be in the car on time',
        effects: { trust: 4, bond: -7, pressure: 6 }, memory: 'A man fell ill at a bus stop. You had to be in your car, so a waiter went with him, and you walked to the track.',
        reply: 'All right. That was quick, and quick is what he needs. You! With the tray! Put it down and get in! You will have to walk. It is that way, about four kilometres. Mind your fingers, I am shutting the door.' },
    ],
  },

  // --- You went with him ---------------------------------------------------------------------
  {
    id: 'jet-doors', arc: 'jet', title: 'The second doors', speaker: 'chauffeur', phase: 'pre', chapter: true,
    when: { after: { 'jet-hat': [0, 1] }, delay: 1 },
    recall: [
      { when: { chose: { 'jet-book': [0] } }, text: 'I found the boy with the whistle. I have a telephone number, and I have not rung it.' },
      { when: { chose: { 'jet-book': [1] } }, text: 'The clip is still on. I saw you look.' },
      { when: {}, text: 'You said that it was better empty. I have been trying to agree with you all week.' },
    ],
    text: 'This is his hat. It was under your seat. I handed him over at the doors. Man, seventy, sat down in the road, arguing. Then they shut, and I drove you back, and I wrote him in the book. I do not know if he is alive. A hospital has two sets of doors, and I stop at the first. Everybody thinks that it is a rule. It is not a rule. In thirty-one years I have never gone through the second ones, because then I would know. So. What do I do with a hat?',
    choices: [
      { text: 'We take it back to him. You and me, through both doors.', hint: 'It costs you a day',
        effects: { prep: -1, bond: 16 }, others: { engineer: -2 }, memory: 'The man from the bus stop had left his hat. You and Jet took it back, through both sets of doors.',
        reply: 'Both of us. All right. You go first. No. I go first, and you hold the hat, and if I stop walking, you push. I mean it. I am heavier than I look.' },
      { text: 'Ring them. I will stand here while you do it.', hint: 'It rings for a long time',
        effects: { bond: 14, pressure: -5 }, memory: 'The man from the bus stop had left his hat. Jet rang the hospital while you stood next to her.',
        reply: 'It is ringing. Hello. Yes. I have a hat. He what? He went home. He went home on Thursday! He is there now, he has come back for his glasses, I can hear him shouting. Have you got a pen? It has to be a pen. I have to write it under After.' },
      { text: 'Keep it. If you do not know, then he got home.', hint: 'She puts it in the back window',
        effects: { bond: 4, pressure: -5, consistency: 0.004 }, memory: 'The man from the bus stop had left his hat. You told Jet to keep it, and not to ask.',
        reply: 'Yes. That is how I do it. Then he is at home, and he is shouting at the television, and nobody can tell me that he is not. It can go in the back window. It can look at the road.' },
    ],
  },

  // --- You did not ---------------------------------------------------------------------------
  {
    id: 'jet-letter', arc: 'jet', title: 'To the lady with the van', speaker: 'chauffeur', phase: 'pre', chapter: true,
    when: { after: { 'jet-hat': [2] }, delay: 1 },
    text: 'There was a letter. It says on the front, "To the lady with the van." He is alive. He is at home, he has a new pipe in his heart, and he may not have cheese. Four thousand people, and he is the first one who ever told me. I had to get out and walk round the van. But there is another page, and it is for you. He thinks that you gave him your lift. He thinks that you walked to the track so that he could live, and he has told the newspaper. And you did walk. That is the trouble. What do I write back?',
    choices: [
      { text: 'The truth. I had to be in the car, and I did not come.', hint: 'It is a harder letter',
        effects: { bond: 13, pressure: -4, reputation: 1 }, memory: 'The man from the bus stop thought that you had given up your lift for him. You wrote and told him the truth.',
        reply: 'Then you write it, and I will post it, and I will not read it. No. I will read it. I read everything. It is a good thing to do, and you are going to hate every word of it.' },
      { text: 'Say thank you, and leave it there.', hint: 'He is happy, and it is nearly true',
        effects: { fans: 6, bond: -6, pressure: 3 }, memory: 'The man from the bus stop thought that you had given up your lift for him. You let him think it.',
        news: { headline: '{first} {last} walked to the track so that a fan could get to hospital', detail: 'The fan is at home and doing well. The driver has not said anything about it.' },
        reply: 'I can write that you walked. That is true. He will be happy, and you will be a nice person in a newspaper. It is only that you know, and I know, and we have fourteen minutes together every morning.' },
      { text: 'Send him two tickets. I will tell him to his face.', hint: 'He will come, and he will bring a friend',
        effects: { fans: 3, bond: 12, pressure: 3 }, memory: 'The man from the bus stop thought that you had given up your lift for him. You sent him tickets, to tell him the truth yourself.',
        reply: 'To his face. You know that he can shout? He shouted at the waiter the whole way. All right. Two tickets. I will find him a chair that is not near any cheese.' },
    ],
  },

  // --- Page one, if she has found out how somebody was and it did not kill her --------------------
  {
    id: 'jet-page', arc: 'jet', title: 'Page one', speaker: 'chauffeur', phase: 'pre', chapter: true, ends: true,
    when: { after: { 'jet-doors': [0, 1], 'jet-letter': [0, 2] } },
    recall: [
      { when: { chose: { 'jet-doors': [0] } }, text: 'It was only a corridor. Thirty-one years, and behind the second doors there is a corridor and a fish tank. And he saw the hat, and then he saw you, and at last that man had nothing to say.' },
      { when: { chose: { 'jet-doors': [1], 'jet-book': [0] } }, text: 'I rang the whistle too. He is a grown man. He teaches the trumpet. I laughed so much that I had to stop the van.' },
      { when: { chose: { 'jet-doors': [1] } }, text: 'It says "Went home" under After. One line out of four thousand. I have looked at it every day, in case it changes.' },
      { when: { chose: { 'jet-letter': [0] } }, text: 'He wrote back to you. He is very angry, and he has put your letter in a frame.' },
      { when: {}, text: 'He came, and you told him, and he shouted at you for ten minutes, and then he asked you to sign the hat.' },
    ],
    text: 'So I have taken the clip off. Page one. Rain, four in the morning, two people in a hire car, lost. One had the map upside down. The other one was having a baby. My partner was a big man, and he fainted, so it was me, with a torch in my teeth. You know that story. You were there. You were early, and you were very loud. Later I saw your name on a screen, and I asked for this job. The other road goes from the track to the hospital. I learn it in case you crash. On Sundays I wait at the start of it with the engine on, and I have never once seen you race. I want to fill in After. What do I put?',
    choices: [
      { text: 'Put "not yet".', hint: 'You say it like her name',
        effects: { bond: 20, pressure: -12, consistency: 0.008 }, memory: 'Jet drove the ambulance on the night that you were born. Under After, on page one, it says "not yet".',
        reply: 'They all asked me, in the back, is this it? And I said, not yet. They thought that I was telling them my name. All right. Not yet. In pen. On Sunday I will turn the engine off, and I will leave the key in. Now get in. It is fourteen minutes. That night it was fourteen as well.' },
      { text: 'Come and see for yourself. Sunday, in the garage.', hint: 'She will have to turn the engine off',
        effects: { bond: 18, fans: 4, pressure: -5, skill: 0.006 }, memory: 'Jet drove the ambulance on the night that you were born. You asked her to come and watch you race, and she said yes.',
        news: { headline: 'There is a new chair in {last}\'s garage', detail: 'It is for the woman who drives {first} to the track. She has asked if it can face the wall.' },
        reply: 'And who is on the road, if I am in there? Nobody. Nobody is on the road. Oh, that is horrible. Yes. I will come. I will need a hand to hold, and it has to be the left one. I have had no feeling in the right one since the night you were born. Somebody has a very strong grip.' },
      { text: 'Put "got there". Then go and ask about the others.', hint: 'You will need another driver', flag: 'jet-gone',
        effects: { bond: 20, reputation: 2, pressure: -4 }, memory: 'Jet drove the ambulance on the night that you were born. You sent her off to find out about all of the others.',
        reply: 'All four thousand? That is years. I would have to start tomorrow. I would have to start with the roof. Oh. You mean it. Then this is our last fourteen minutes, so I am going to hand you over properly. One baby. Early. Loud. Got there. I did that. Go on, go, you will be late.' },
    ],
  },

  // --- She never did find out, or not honestly --------------------------------------------------------
  {
    id: 'jet-key', arc: 'jet', title: 'Somebody else tomorrow', speaker: 'chauffeur', phase: 'pre', chapter: true, ends: true,
    when: { after: { 'jet-doors': [2], 'jet-letter': [1] } },
    recall: [
      { when: { chose: { 'jet-doors': [2] } }, text: 'The hat is still in the back window. It has seen more of the world than he has. If he is anywhere.' },
      { when: {}, text: 'He has written again. He tells everybody how you walked. I have three of his letters now, and I have not answered one.' },
    ],
    text: 'Tomorrow you have somebody else. He is young, and he brakes early, you will like him. I have given back the key. You can know why. I learn two roads. One goes to the track. The other goes from the track to the hospital, in case you crash, and on Sundays I wait at the start of it with the engine on, and I listen. I count you round. When you are late I put it in gear. I thought that I could do it, and I cannot. I have been frightened for you since before you could walk. So. There we are. Fourteen minutes.',
    choices: [
      { text: 'Before I could walk? Jet, what is on page one?', hint: 'She takes the clip off', flag: 'jet-gone',
        effects: { bond: 16, pressure: -4, consistency: 0.006 }, memory: 'Jet drove the ambulance on the night that you were born. She gave you page one, and After is still empty.',
        reply: 'Rain. Four in the morning. Two people in a hire car, lost, and a baby who did not wait for the doctor. You know that story. They tell it on your birthday, and they always forget to say who was driving. Here. No, take it, it is your page. After is empty. You will have to do that one yourself.' },
      { text: 'Stay. Turn the engine off, and come and watch one race.', hint: 'She does not answer for a whole minute',
        effects: { bond: 14, pressure: 3, fans: 2 }, memory: 'Jet wanted to stop, because she could not bear Sundays. You asked her to come and watch one, and she asked for her key back.',
        reply: 'Watch. Then I would know. Every lap, I would know. That is worse. Is it worse? I have never tried. One, then. I will watch one, and I will hold on to something. I have to go and ask for my key back. And on the way home I have to show you a page. Do not look at me like that. Go.' },
      { text: 'Thank you for the lifts, Jet.', hint: 'She waits until you are inside', flag: 'jet-gone',
        effects: { bond: 3, pressure: 4 }, memory: 'Jet gave back her key. She said that you had been quicker the first time, and you did not know what she meant.',
        reply: 'It was no trouble. Fourteen minutes. You were quicker than that the first time. No, it does not matter. Ask somebody who was there. Shut the door hard, please. It sticks when it rains.' },
    ],
  },
];
