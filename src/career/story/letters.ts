import type { CareerEvent } from './types';

/**
 * Yours sincerely. Neil Purdy answers the player's post, and he has been doing it too well.
 *
 * Every line here leans on one thing: Neil knows about wipers and a racing driver would
 * not. He says why in the third scene, Carol says it back in the fourth, and in one of the
 * endings it is up to the player whether he ever hears it.
 *
 * What the player says about the last minute before a race goes into a letter, word for
 * word, and is used. What they say to Carol decides which of the three endings it is.
 *
 * The first scene and Carol's always happen. The others wait their turn with the rest of
 * the long stories: five more weekends that are always taken is more than a season has.
 * The last one goes to the front of that queue, so that Carol is not forgotten first.
 */
export const LETTERS: CareerEvent[] = [
  {
    id: 'purdy-card', arc: 'letters', title: 'The signature is printed', speaker: 'clerk', phase: 'pre', place: 'office', chapter: true,
    // By then there has been a winter for somebody to write letters in.
    when: { mode: 'driver', minRound: 3, minLeft: 3, guest: true, notDuring: ['film'] },
    text: 'Neil Purdy. This went much better on the bus. I do your post. People write to you, and I send them a card with your photograph on it. The signature is printed. It takes nine seconds. Then a nurse called Carol wrote. A van had put her car in a hedge, and she had not driven since. She said, "You must have crashed, and you must have got back in. How?" I could not send her a card. So I wrote back, as you. That was eleven letters ago. I am very sorry. They are quite good.',
    choices: [
      { text: 'Let me read them.', hint: 'He has them with him, in order',
        effects: { bond: 9, pressure: 2 }, memory: 'Neil does your post, and he had been writing to a nurse, Carol, in your name. You asked to read the letters.',
        reply: 'All of them? The blue ones are hers. I should warn you that you come across as a very patient person. I hope that is all right.' },
      { text: 'That is my name, Neil. It stops today.', hint: 'He nods before you have finished',
        effects: { reputation: 2, bond: -8 }, memory: 'Neil does your post, and he had been writing to a nurse, Carol, in your name. You told him to stop.',
        reply: 'Yes. No, of course. I brought a card for her with me, in case you said that. I will post it on the way home.' },
      { text: 'Is it working?', hint: 'He had not expected that question',
        effects: { bond: 7, consistency: 0.004 }, memory: 'Neil does your post, and he had been writing to a nurse, Carol, in your name. You asked if it was working.',
        reply: 'I had an answer ready for everything except that. Yes. A bit. She can sit in it with the door shut. On Tuesday she put the radio on, and she stayed for a whole play.' },
    ],
  },
  {
    id: 'purdy-minute', arc: 'letters', title: 'There is a van for that', speaker: 'clerk', phase: 'pre', chapter: true,
    when: { after: { 'purdy-card': true } },
    recall: [
      { when: { chose: { 'purdy-card': [0] } }, text: 'You have put the fourth one on top. That is the one that I would have put on top.' },
      { when: { chose: { 'purdy-card': [1] } }, text: 'I did stop. I sent her the card. She wrote back to the card. She said that it was a nice photograph, and that she had not been out to the car this week.' },
      { when: { chose: { 'purdy-card': [2] } }, text: 'You asked me if it was working. She has turned the engine on. She did not go anywhere. She listened to it, and then she went in and did the ironing.' },
    ],
    text: 'I have brought your post. I did not need to, there is a van for that. It is only that she has asked you something, and I have been looking at it for three nights. "What do you do in the last minute, before you go?" I could work out all the others. I do not know that one, and you do it every Sunday. I would like this one to be really from you.',
    choices: [
      { text: 'I am frightened. I give it one minute, and then I go.', hint: 'You have not said that to anybody before',
        effects: { pressure: -9, bond: 10 }, memory: 'Carol asked what you do in the last minute before you go. You said that you are frightened for one minute, and then you go.',
        reply: 'Every time? I would never have put that. I had you down as somebody who breathes slowly. I am going to write it exactly like that. If I touch it, I will only make it tidy.' },
      { text: 'I find one thing that I know how to do, and I do that.', hint: 'It is usually your gloves',
        effects: { consistency: 0.008, bond: 8 }, memory: 'Carol asked what you do in the last minute before you go. You said that you find one thing that you know how to do.',
        reply: 'One thing. That is so much shorter than mine. I had a page and a half, and a bit about the sea. She will know what hers is. Nurses always know where to start.' },
      { text: 'Nothing. Somebody does up my belts, and then it is too late to go home.', hint: 'It is true, and it is not very grand',
        effects: { fans: 2, pressure: -5, bond: 9 }, memory: 'Carol asked what you do in the last minute before you go. You said that somebody does up your belts, and then it is too late to go home.',
        reply: 'That is it? That is the whole secret? She is going to laugh at that. She has not laughed since the hedge, or not in writing.' },
    ],
  },
  {
    id: 'purdy-box', arc: 'letters', title: 'To the end of the road', speaker: 'clerk', phase: 'pre', place: 'stop', chapter: true,
    when: { after: { 'purdy-minute': true }, delay: 1 },
    recall: [
      { when: { chose: { 'purdy-minute': [0] } }, text: 'She was frightened, and she gave it one minute. She timed it, on the watch that she uses for pulses. And then she went.' },
      { when: { chose: { 'purdy-minute': [1] } }, text: 'She found her one thing. It was the mirror. She did the mirror, and then she did the next thing, and then she was in the road.' },
      { when: { chose: { 'purdy-minute': [2] } }, text: 'She did up her belt, and she said, out loud, that it was too late to go home. She was in her own drive. And then she went.' },
    ],
    text: 'To the post box, and back. She posted this herself. You are the only person that I can tell. I have not driven for six years, you see. I knocked a man off his bicycle, in the rain. He was fine. He shook my hand and he rode away. I did try again, once. I turned the key, and the wipers were still on from that day, and I got out. One day she is going to come and shake your hand. If she finds out that it was only me, I think that she will stop. So you wrote them. Will you promise?',
    choices: [
      { text: 'I promise.', hint: 'You may have to look her in the eye',
        effects: { bond: 10, pressure: 4 }, memory: 'Carol drove to the post box. Neil has not driven for six years. You promised him that you would say the letters were yours.',
        reply: 'Thank you. You will not have to say much. I have always written you as somebody who does not say much.' },
      { text: 'I am not going to lie to her, Neil.', hint: 'He was afraid of that',
        effects: { reputation: 3, bond: -4 }, memory: 'Carol drove to the post box. Neil has not driven for six years. You told him that you would not lie to her about the letters.',
        reply: 'No. That is my own fault. In the letters you never tell a lie. I should have made you a little bit worse.' },
      { text: 'Have you read your own letters?', hint: 'Everything that he needs is in them',
        effects: { bond: 7, pressure: -3 }, memory: 'Carol drove to the post box. Neil has not driven for six years. You asked him if he had read his own letters.',
        reply: 'That is not the same. She had a hedge. I had a man who was fine. You cannot write to somebody and say, please help me, nothing happened.' },
    ],
  },
  {
    id: 'purdy-carol', arc: 'letters', title: 'Three days', speaker: 'nurse', phase: 'post', place: 'paddock', chapter: true,
    when: { after: { 'purdy-box': true }, delay: 1, byRoad: true },
    recall: [
      { when: { retired: true }, text: 'I am sorry about your car. I said a word on that bank that I have never said on my round.' },
      { when: { maxFinish: 3 }, text: 'Everybody will have told you about the race, so I am not going to. I shouted. I have lost a glove.' },
      { when: {}, text: 'I could not tell you who won. I only looked at the one car.' },
    ],
    text: 'Carol Denny. I drove here. It took me three days, because I do not do motorways yet. I have got all fourteen letters in my bag. I said that I would shake your hand, so there it is, and you will have to excuse it, it has been holding on to a wheel since Friday. I have been a nurse for thirty-one years. People thank me all day long, and I have never known what to do with my face. So now it is your turn. Thank you for writing to me.',
    choices: [
      { text: 'I did not write them, Carol.', hint: 'She has still got hold of your hand',
        effects: { reputation: 2, bond: 12, pressure: -3 }, others: { clerk: -8 }, memory: 'Carol drove for three days to thank you for the letters. You told her that you did not write them.',
        reply: 'No. I know you did not, love. The fourth one said that the wipers would make me jump. Racing cars have not got wipers. I went and looked. It is a very nice hand, and I am glad that I have shaken it, but I did not drive for three days to meet you. Who was it?' },
      { text: 'You are welcome, Carol.', hint: 'It is what Neil asked you for',
        effects: { fans: 2, bond: 2, pressure: 5 }, others: { clerk: 8 }, memory: 'Carol drove for three days to thank you for the letters. You said that she was welcome.',
        reply: 'Well. That is kind. I can see that you are kind. I had better be off, if I want to be somewhere before it is dark. Would you do one thing for me? Would you tell whoever does your post that the wipers did make me jump?' },
      { text: 'Somebody asked me to say yes to that.', hint: 'It is not a yes, and it is not a no',
        effects: { bond: 9, consistency: 0.005 }, others: { clerk: 3 }, memory: 'Carol drove for three days to thank you for the letters. You said that somebody had asked you to say yes to that.',
        reply: 'Did they? Then you have not told me anything, and I have not asked. Half of my job is like that. The fourth one said that the wipers would make me jump. Racing cars have not got wipers. I went and looked. If I sent something to your office, would it get to them?' },
    ],
  },

  // --- She was told, so she went and found him ------------------------------------------
  {
    id: 'purdy-keys', arc: 'letters', title: 'Across two spaces', speaker: 'clerk', phase: 'pre', place: 'carpark', chapter: true, ends: true,
    when: { after: { 'purdy-carol': [0] }, delay: 1 },
    recall: [
      { when: { chose: { 'purdy-box': [0] } }, text: 'You promised me. I wrote you a letter about that. It was very good, and I did not post it.' },
      { when: { chose: { 'purdy-box': [1] } }, text: 'You did say that you would not lie to her. I was too busy asking to hear it.' },
      { when: { chose: { 'purdy-box': [2] } }, text: 'You asked me if I had read my own letters. She brought them with her, so now I have.' },
    ],
    text: 'She came to where I work. She walked past eleven desks, and she put her car keys down on mine, and she said, "Now it is your turn." So I drove her round the car park, at nine miles an hour. It was not raining. We had the wipers on, because neither of us wanted to be the one to touch them. Then I went back in, and they gave me a box for my things. That is fair. It is the first rule. I drove here, by the way. I am parked across two of your spaces, and I am not moving it.',
    choices: [
      { text: 'Come and do my post. Sign it with your own name.', hint: 'You pay him, and people get real answers',
        effects: { pay: -0.02, fans: 6, bond: 16 }, memory: 'Carol found Neil, and he drove again. He lost his job, and you gave him a new one, with his own name on it.',
        reply: 'My own name. It is going to look very short. I will have to practise, I have only ever done yours. Yes. Yes, please. Can I start with the boy who wants to know what you have for breakfast?' },
      { text: 'I am sorry about your job.', hint: 'He has thought about that on the way',
        effects: { bond: 9, pressure: -5 }, memory: 'Carol found Neil, and he drove again. He lost his job, and you told him that you were sorry.',
        reply: 'I put nine thousand cards into envelopes in that room, and I could not tell you one name. And then there were fourteen letters. I know which ones I would do again.' },
      { text: 'How was the drive?', hint: 'He was hoping that you would ask',
        effects: { bond: 12, pressure: -9 }, memory: 'Carol found Neil, and he drove again. He lost his job, and you asked him about the drive.',
        reply: 'It is fifty minutes on the bus. It took me four hours. I went past a tractor, and then the tractor went past me. I had forgotten that you can just stop somewhere, and get out, and look at it.' },
    ],
  },

  // --- She was told yes, so Neil does not know what she said ------------------------------
  {
    id: 'purdy-bus', arc: 'letters', title: 'The last one', speaker: 'clerk', phase: 'pre', chapter: true, ends: true, place: 'stop',
    when: { after: { 'purdy-carol': [1] }, delay: 1 },
    recall: [
      { when: { chose: { 'purdy-box': [0] } }, text: 'You promised, and then you really did it. I have not got a card for that.' },
      { when: { chose: { 'purdy-box': [1] } }, text: 'You said that you would not lie to her, and then you did. That was for me. I do not know where to put that.' },
      { when: { chose: { 'purdy-box': [2] } }, text: 'You never did say that you would promise. And then there she was, and you did it anyway.' },
    ],
    text: 'She has written to you. It is the last one. She has got her round back, all forty of them, and one of them was standing at his gate, because he had heard the car. She says that she does not need any more letters. So it worked, and nobody got into trouble, and I am back on the cards. I have been trying, on the bus, to make this next part sound like nothing. Did she say anything? About the letters?',
    choices: [
      { text: 'She said that the wipers did make her jump.', hint: 'Give him a moment',
        effects: { bond: 16, pressure: -7 }, memory: 'Carol never met Neil. You told him what she had said about the wipers, and he worked out that she knew.',
        reply: 'Did they? Good. I did say that they would. No. Wait. You have not got wipers. She knew. She stood there and she knew, and she gave it to you to carry. Can I borrow a pen? I would like to write her one more. I know how it starts. It starts with my name.' },
      { text: 'She said thank you. That was all.', hint: 'It is nearly true',
        effects: { reputation: 1, pressure: 4 }, memory: 'Carol never met Neil. He asked if she had said anything about the letters, and you told him that she had said thank you.',
        reply: 'That was all? No, that is good. That is what I asked you for. Thank you. I had better go, there is a bus at ten past. It is a nice bus. You can see into everybody\'s gardens.' },
      { text: 'Go and ask her. You know where she lives.', hint: 'He knows the address by heart',
        effects: { bond: 9, racecraft: 0.004 }, memory: 'Carol never met Neil. He asked if she had said anything about the letters, and you told him to go and ask her.',
        reply: 'I know it better than I know mine. I could say that I was passing. It is two trains and three buses, so I would have to be passing quite hard. No. I would have to tell her who I am. I have looked up the first train. I have only looked it up.' },
    ],
  },

  // --- She was told nothing, and she heard it ----------------------------------------------
  {
    id: 'purdy-soup', arc: 'letters', title: 'Take a cup of tea', speaker: 'clerk', phase: 'pre', place: 'carpark', chapter: true, ends: true,
    when: { after: { 'purdy-carol': [2] }, delay: 1 },
    recall: [
      { when: { chose: { 'purdy-minute': [0] } }, text: 'You told me that you are frightened, and you give it one minute, and then you go. That was for Carol. I kept a copy.' },
      { when: { chose: { 'purdy-minute': [1] } }, text: 'You told me that you find one thing that you know how to do. That was for Carol. I kept a copy.' },
      { when: { chose: { 'purdy-minute': [2] } }, text: 'You told me that somebody does up your belts, and then it is too late to go home. That was for Carol. I kept a copy.' },
    ],
    text: 'This came to your office, and it is for me. It says, "To whoever knows about the wipers." It is the first letter that I ever wrote to her. She has copied it out, in her own writing, and sent it back. "Do not drive it. Go and sit in it. Take a cup of tea." I cannot even argue with it, because it is me. My mother has brought the car. She is in your canteen, having the soup, and I have got the key. This is not for a letter. How do you get back in?',
    choices: [
      { text: 'I will come and sit next to you. We do not have to go anywhere.', hint: 'It takes time, and the car smells of dog',
        effects: { prep: -1, bond: 18, pressure: -6 }, memory: 'Carol sent Neil his own first letter. He asked you how to get back in, and you went and sat next to him.',
        reply: 'You would hate it. You would be looking at my feet the whole time. All right. Yes. Could you bring the tea? I am going to need both hands.' },
      { text: 'You know how. You have written it down fourteen times.', hint: 'He has, and it worked',
        effects: { bond: 14, consistency: 0.007 }, memory: 'Carol sent Neil his own first letter. He asked you how to get back in, and you told him that he had already written it down.',
        reply: 'Thirteen. One of them was yours. All right. I am going to go down there now, before I think of a better way to put it. If you hear wipers, that is only me.' },
      { text: 'Frightened. It still counts.', hint: 'Nobody has ever told him that',
        effects: { bond: 15, pressure: -9 }, memory: 'Carol sent Neil his own first letter. He asked you how to get back in, and you told him that frightened still counts.',
        reply: 'Does it? I thought that you had to wait for it to stop. I have been waiting for six years for it to stop. Will you tell my mother to have the pudding? I may be a little while.' },
    ],
  },
];
