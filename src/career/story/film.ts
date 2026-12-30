import type { CareerEvent, EventChoice } from './types';

/**
 * The film. Priya Raman wants to know what everybody else does on a Monday.
 *
 * She is making a series about the bottom of the table, and she says so. What
 * the player lets her have decides what it is about in the end: the two of
 * them, something that was taken out, or a man called Malcolm and his board.
 *
 * What is on her screen in the van and in the room with the projector is not
 * written here. It is put together from what really happened, in `Tape.ts`.
 */

const OUT = { 'film-out-ran': true, 'film-out-told': true, 'film-out-cut': true } as const;
/** Everything the last scene can follow, so a short season still gets its ending. */
const ANY = { 'film-question': true, 'film-red': true, 'film-edit': true, ...OUT, 'film-bad': true } as const;

const seen = (malcolm: string): NonNullable<CareerEvent['recall']> => [
  { when: { chose: { 'film-edit': [0] } }, text: 'I have seen your film. I have seen the two minutes in the van as well, and I have explained to four people this morning how a film is cut. ' + malcolm },
  { when: { chose: { 'film-edit': [1] } }, text: 'I have seen your film. She says at the end that you made her take something out, and that you were right. She sounded quite proud of you. ' + malcolm },
  { when: { chose: { 'film-edit': [2] } }, text: 'I have seen your film. I have seen the part where you talk about your Mondays. I did not know about your Mondays. You can tell me these things. ' + malcolm },
];

const outScene = (id: string, red: number, title: string, first: string, text: string, choices: EventChoice[]): CareerEvent => ({
  id, arc: 'film', title, speaker: 'principal', phase: 'pre', chapter: true,
  when: { after: { 'film-edit': true }, chose: { 'film-red': [red] }, minLeft: 1 },
  asOwner: { speaker: 'mechanic' },
  recall: seen(first), text, choices,
});

export const FILM: CareerEvent[] = [
  {
    id: 'film-question', arc: 'film', title: 'The woman with the stick', speaker: 'producer', phase: 'pre', chapter: true,
    when: { bottom: true, minRound: 2, minLeft: 5, maxWins: 0, laterFor: ['late', 'mechanic', 'simracer'] },
    text: 'Priya Raman. That is Col, he has the camera, and that is Bess, she has the microphone on a stick. Please do not walk into the stick. We are making a series about the bottom of the table. It is called The Other End. I am not here to make you look bad. I am here to make you interesting. Sometimes that is the same day. Everybody films the winner. I want to know what the rest of you do on a Monday. So. How far in may we come?',
    choices: [
      { text: 'Everywhere. If there is a door, you can open it.', hint: 'They will see everything',
        effects: { bond: 9, fans: 3, pressure: 4 }, memory: 'Priya asked how far in her camera could come. You said everywhere.',
        reply: 'Everywhere. Col, did you get that? The last team said everywhere, and then they put up a curtain. I have eleven hours of a curtain.' },
      { text: 'Where the public can go. Not the garage.', hint: 'She is good at fences',
        effects: { bond: 3, pressure: 1 }, memory: 'Priya asked how far in her camera could come. You said only where the public can go.',
        reply: 'That is fair. You will see us at every fence that you walk past. Do not feel bad about it. I have done some of my best work at a fence.' },
      { text: 'Not at all. Sorry.', hint: 'She does not go home', flag: 'film-no',
        effects: { pressure: -3, trust: 2 }, memory: 'Priya asked how far in her camera could come. You said no.',
        reply: 'No, that is all right. I have a ticket. Grandstand, row J. I can see your garage from there, and I can talk to everybody who is not you. People say such interesting things about somebody who has said no.' },
    ],
  },
  {
    id: 'film-red', arc: 'film', title: 'The red light', speaker: 'producer', phase: 'pre', chapter: true,
    when: { after: { 'film-question': true }, delay: 1, minLeft: 1 },
    recall: [
      { when: { chose: { 'film-question': [0] } }, text: 'You said everywhere, so yesterday we were under your workbench.' },
      { when: { chose: { 'film-question': [1] } }, text: 'You said only in public, so yesterday we were at the fence behind your garage. The fence is two metres high. The stick is four.' },
      { when: { chose: { 'film-question': [2] } }, text: 'You said no, and I was in row J, I promise. But Bess was in the queue for ice cream with the stick, and your engineer was in front of her.' },
    ],
    text: 'The red light was on, and your engineer did not see it. You know the new pit board? The one that they hold over the wall, with your place on it? Your engineer said, "It is lovely. Has anybody told the man who made it about the radio?" It is a very good line. The man is called Malcolm. He worked on that board for five months, and he has shown it to his mother. I could just use it. I would rather that you knew first. What do I do?',
    choices: [
      { text: 'Cut it out. Please.', hint: 'Malcolm never hears it', flag: 'film-gone',
        effects: { trust: 3, bond: -2 }, others: { engineer: 6 }, memory: 'Your engineer made a joke about Malcolm and his pit board, and the light was on. You asked Priya to cut it.',
        reply: 'Fine. It is gone. Those were the best nine seconds that I have had since I got here, so I am going to stand next to them for a moment.' },
      { text: 'Let it run. It was said, and it is funny.', hint: 'Your engineer will not thank you',
        effects: { fans: 4, bond: 4, trust: -3 }, others: { engineer: -8 }, memory: 'Your engineer made a joke about Malcolm and his pit board, and the light was on. You let Priya use it.',
        reply: 'It is. I will show the board first, so that people know what it is. Then your engineer. Then four seconds of nobody saying anything.' },
      { text: 'Let me tell Malcolm first. Then you can have it.', hint: 'A long walk to a small room',
        effects: { trust: 4, bond: 7, pressure: 2 }, memory: 'Your engineer made a joke about Malcolm and his pit board, and the light was on. You went and told him yourself.',
        reply: 'You would do that? Today? Right. I am not going to film that one. I am going to want to, and I am not going to.' },
    ],
  },
  {
    id: 'film-edit', arc: 'film', title: 'Two minutes in a van', speaker: 'producer', phase: 'pre', chapter: true,
    when: { after: { 'film-red': true }, minLeft: 1 },
    recall: [
      { when: { tape: 'mate' }, text: 'Shut the door, please. That is your teammate\'s car, and it has stopped. And that is your voice. You sound as if you could not care less.' },
      { when: { tape: 'crew' }, text: 'Shut the door, please. Those are your people, packing up late on a Sunday. And that is your voice. You sound as if you could not care less.' },
      { when: {}, text: 'Shut the door, please. Those are your people, packing up late on a Sunday. And that is you, walking the other way with your bag. You look as if you had a train to catch.' },
    ],
    text: 'Everything in it is real. I only moved it. It took me four minutes. I could send it like this, and people would talk about you for a week. I did not have to show you. I am showing you because I like to be able to buy a coffee in the place where I work. What do you want to do about it?',
    choices: [
      { text: 'That is dreadful. Leave it in.', hint: 'People will talk about you for a week',
        effects: { fans: 5, pressure: 5, bond: 4 }, memory: 'Priya moved your words so that you sounded awful, and showed you how. You laughed, and told her to leave it in.',
        reply: 'People who say that usually ring me on the Monday. Here is my number. Please do not ring me on the Monday.' },
      { text: 'That is not what happened. Take it out.', hint: 'She puts it back in the right order', flag: 'film-gone',
        effects: { reputation: 2, pressure: -2, bond: 2 }, memory: 'Priya moved your words so that you sounded awful, and showed you how. You made her put them back.',
        reply: 'No. It is not what happened. Good. I will put it back in the right order, and then it will be true and a little bit dull. So now I need something that is true and not dull. Have a think.' },
      { text: 'Take it out, and ask me a real question. Is that thing on?', hint: 'Something true, in its place',
        effects: { fans: 3, pressure: -5, bond: 10 }, memory: 'Priya moved your words so that you sounded awful, and showed you how. You told her to ask you something real instead.',
        reply: 'It has been on since you sat down. All right. What do you do on the Monday, when you came nowhere on the Sunday? Take your time. That is all that I have ever wanted to know about anybody.' },
    ],
  },

  // --- It is out. Whether Malcolm was told, and by whom -------------------------------------
  outScene('film-out-ran', 1, 'He washed his cup', 'And Malcolm has seen it.',
    'He watched it in the canteen with everybody else. When his board came on, he was smiling. Then your engineer said the thing about the radio, and he stopped. He got up, he washed his cup, and he went back to work. He has not said a word about it. He has made a new board. It is enormous. What do we do?',
    [
      { text: 'I will go and see him now. I should have gone before.', hint: 'He will pretend to be busy',
        effects: { fans: 9, trust: 5, morale: 4 }, memory: 'The film came out, and Malcolm heard the joke about his board in front of everybody. You went to see him.',
        reply: 'He is in the small room behind the lorries. Knock first. He will pretend that he is busy. Let him.' },
      { text: 'Hold up the enormous one.', hint: 'It takes two people',
        effects: { fans: 11, trust: 2, morale: 3 }, memory: 'The film came out, and Malcolm heard the joke about his board in front of everybody. You asked for the enormous one.',
        reply: 'It takes two people, and I am not sure about the wall. I will tell him that you asked for it. Those exact words. I want to see his face.' },
      { text: 'It was a joke. It was quite a good one.', hint: 'It was',
        effects: { fans: 9, trust: -5, morale: -4 }, memory: 'The film came out, and Malcolm heard the joke about his board in front of everybody. You said that it was a good joke.',
        reply: 'It was. I laughed. Then I saw him wash the cup.' },
    ]),
  outScene('film-out-told', 2, 'He took a bow', 'And Malcolm brought his mother in to watch it.',
    'When your engineer said the thing about the radio, the whole canteen looked at Malcolm. And he stood up and he took a bow. He told everybody that you had been down to see him first. They clapped for so long that we missed the next part. His mother would like to know if you are eating properly.',
    [
      { text: 'Tell her yes. Mostly.', hint: 'Something will arrive in foil',
        effects: { fans: 9, trust: 4, morale: 4 }, memory: 'The film came out, and Malcolm took a bow, because you had told him first. His mother asked if you were eating.',
        reply: 'I will tell her "mostly". She will send something. It will be in foil, and it will weigh four kilos.' },
      { text: 'He took it better than I would have.', hint: 'There is a reason for that',
        effects: { fans: 9, trust: 5, pressure: -3 }, memory: 'The film came out, and Malcolm took a bow, because you had told him first. You said that he took it better than you would have.',
        reply: 'He says that it was easy. Somebody had come down and knocked, so he already knew how it ended.' },
      { text: 'Can we watch the part that you missed?', hint: 'It is mostly you',
        effects: { fans: 10, trust: 3 }, memory: 'The film came out, and Malcolm took a bow, because you had told him first. You watched the rest of it with your team.',
        reply: 'We can. I have been back to it twice since. Sit down. It is mostly you, and you are not bad in it.' },
    ]),
  outScene('film-out-cut', 0, 'Where is the board?', 'And Malcolm has been to see me.',
    'He has watched it twice, all the way through, and he wants to know why his board is not in it. The woman with the stick had told him that it would be, so he had told his mother. I said that I would find out. And now I am looking at you, and I think that you know.',
    [
      { text: 'I do. I had it cut. I will tell him what was said.', hint: 'Down the stairs, and knock',
        effects: { fans: 8, trust: 6, morale: 4 }, memory: 'The film came out without Malcolm\'s board in it. You went and told him why.',
        reply: 'He will be all right. People can take nearly anything, if somebody comes down the stairs to say it.' },
      { text: 'Tell him that the film was too long.', hint: 'He will ask how much too long',
        effects: { fans: 8, trust: -3 }, memory: 'The film came out without Malcolm\'s board in it. You had him told that the film was too long.',
        reply: 'I will. And he will ask me how much too long. He is that sort of man. He will want it in seconds.' },
      { text: 'I will ask her to put the board back. Only the board.', hint: 'Nobody talking',
        effects: { fans: 9, trust: 4, morale: 5 }, others: { producer: 5 }, memory: 'The film came out without Malcolm\'s board in it. You asked Priya to put the board back, with nobody talking.',
        reply: 'Only the board, and nobody talking. Do you know, I think that he would like that best of all.' },
    ]),

  {
    id: 'film-bad', arc: 'film', title: 'Do we stop?', speaker: 'producer', phase: 'post', chapter: true,
    when: { after: OUT, delay: 1, bad: 'any', minLeft: 1 },
    recall: [
      { when: { bad: 'out' }, text: 'You did not finish. I know that you know.' },
      { when: { bad: 'last' }, text: 'Last. Somebody has to be, and nobody ever films it.' },
      { when: {}, text: 'That was a long way down from where that car should be. I looked it up.' },
    ],
    text: 'Col has got the camera on his shoulder, and he is looking at me. I have not said a word to you for ten minutes. Bess says that is a record. This is the part that everybody else leaves out. It is the only part that I came for. But it is your face, and not mine. Do we stop?',
    choices: [
      { text: 'Yes. Stop. Not today.', hint: 'She keeps her word',
        effects: { pressure: -6, bond: 4 }, memory: 'On a bad day, Priya asked if she should stop filming. You said yes, and she stopped.',
        reply: 'Col. Down. That is all right. We are going to go and sit by the van, and we have biscuits. That is not a trick. They are only biscuits.' },
      { text: 'Keep going. It is easier if I talk.', hint: 'All of it, in the wrong order',
        effects: { fans: 6, pressure: -4, bond: 7 }, memory: 'On a bad day, Priya asked if she should stop filming. You kept talking, for eleven minutes.',
        reply: 'That was eleven minutes. You said it all in the wrong order, and I am not going to move one word of it.' },
      { text: 'Film it.', hint: 'You say nothing else',
        effects: { fans: 7, reputation: 2, pressure: 2, bond: 9 }, memory: 'On a bad day, Priya asked if she should stop filming. You told her to film it.',
        reply: 'All right. No questions. I have made nine of these, and nobody has ever said that to me. I am going to go and sit in the van for a bit.' },
    ],
  },
];

/** After the last race, in an empty room with a projector. These go before anything else that day. */
export const FILM_LAST: CareerEvent[] = [
  {
    id: 'film-last-malcolm', arc: 'film', title: 'The man with the board', speaker: 'producer', phase: 'post', place: 'press', chapter: true, ends: true,
    when: { after: ANY, delay: 1, maxLeft: 0, flag: 'film-no' },
    text: 'So it is about Malcolm. I did not plan that. You said no, and I had to point the camera at somebody, and there he was, with his board. He did not miss a race. And every time that he holds it up, there is somebody behind him at the end of the day, reading it and smiling. You did not know that we had that. You said no to me, and you are in nearly every shot. Are you cross?',
    choices: [
      { text: 'No. It is the best film about a board that I have seen.', hint: 'It is the only one',
        effects: { fans: 6, bond: 10, pressure: -5 }, memory: 'Priya\'s film was about Malcolm and his pit board. You were in the background, smiling, and you did not mind.',
        news: { headline: 'The film about the back of the grid is about a man called Malcolm', detail: '{last} said no to the camera, and is in nearly every shot.' },
        reply: 'It is the only one. I checked. I came to find out what people do on a Monday, and he sands the edges so that nobody gets a splinter. That was worth a year.' },
      { text: 'Has Malcolm seen it?', hint: 'Turn round',
        effects: { fans: 6, trust: 4, bond: 9 }, memory: 'Priya\'s film was about Malcolm and his pit board. He was standing behind you while you watched it.',
        news: { headline: 'The film about the back of the grid is about a man called Malcolm', detail: '{last} said no to the camera, and is in nearly every shot.' },
        reply: 'He is behind you. He has been there since the beginning. Say something nice. He has brought the board.' },
      { text: 'You could have asked me again.', hint: 'She thought about it',
        effects: { fans: 5, bond: 5 }, memory: 'Priya\'s film was about Malcolm and his pit board. You told her that she could have asked you twice.',
        news: { headline: 'The film about the back of the grid is about a man called Malcolm', detail: '{last} said no to the camera, and is in nearly every shot.' },
        reply: 'I could have. You had given me a proper answer, and I do not get many of those. I did not want to spoil it. Next time I will ask twice.' },
    ],
  },
  {
    id: 'film-last-tape', arc: 'film', title: 'The only copy', speaker: 'producer', phase: 'post', place: 'press', chapter: true, ends: true,
    when: { after: ANY, delay: 1, maxLeft: 0, flag: 'film-gone', notFlag: 'film-no' },
    text: 'That is the film. And this is yours. It is the piece that you made me take out. There is one copy, and you are holding it. I would like to tell you that it was easy. I came here for what people do when it goes wrong, and that was the best of it. But you asked me, and I said yes, and I have not kept another one. You can watch it. You can put it in the sea. You do not have to tell me which.',
    choices: [
      { text: 'I am going to put it in a drawer.', hint: 'And know that it is there',
        effects: { fans: 5, bond: 7, pressure: -6 }, memory: 'Priya gave you the only copy of the piece that you had made her cut. You put it in a drawer.',
        reply: 'Everybody has a drawer. That would be a good series. No. No, I am going home. Goodbye. It would, though.' },
      { text: 'Get the biscuits. We are watching it now.', hint: 'Both of you, with the lights off',
        effects: { fans: 5, bond: 12, pressure: -3 }, memory: 'Priya gave you the only copy of the piece that you had made her cut. You watched it together, once.',
        reply: 'Now? With me sitting here? All right. Nobody has ever let me watch them watch it. Col, go home. Leave the biscuits.' },
      { text: 'Put it back in.', hint: 'It is a long night for Priya',
        effects: { fans: 9, bond: 6, pressure: 5 }, memory: 'Priya gave you the only copy of the piece that you had made her cut. You told her to put it back in.',
        news: { headline: '{last} asked for one more scene in The Other End, and it is not a kind one', detail: 'The producer says that it was the driver\'s idea.' },
        reply: 'It is finished. It has music on it. You are a terrible person to make a film about. Give it here. Give it here, before you change your mind.' },
    ],
  },
  {
    id: 'film-last-back', arc: 'film', title: 'The last three minutes', speaker: 'producer', phase: 'post', place: 'press', chapter: true, ends: true,
    when: { after: ANY, delay: 1, maxLeft: 0, notFlag: ['film-no', 'film-gone'] },
    recall: [
      { when: { minWins: 1 }, text: 'You won a race, by the way. In a film about people who do not. I had to put it in the middle and hope.' },
      { when: { maxPosition: 5 }, text: 'You finished in the top five, by the way. In a film about the bottom of the table. I am not cross. I am a little bit cross.' },
    ],
    text: 'So that is it. This is where I say thank you, and next year I am somewhere else with other people. I have always liked that part. I have a hundred and forty hours of you. I know what you do on a Sunday, and I know what you do on a Monday, and I still want to know about the Tuesday. That has not happened to me before. Can I come back?',
    choices: [
      { text: 'Yes. Bring the stick.', hint: 'She will bring two',
        effects: { fans: 7, bond: 12, pressure: 2 }, memory: 'Priya asked if she could come back. You told her to bring the stick.',
        reply: 'I will bring two. Bess has been asking for a longer one. Do not tell your engineer.' },
      { text: 'Yes. Without the camera.', hint: 'She has to think about that',
        effects: { bond: 14, pressure: -6, fans: 4 }, memory: 'Priya asked if she could come back. You said yes, without the camera.',
        reply: 'Without it. I would not know what to do with my hands. I could hold a cup. I have seen people do that. Yes. All right. I would like that.' },
      { text: 'No. Go and find somebody who needs it more.', hint: 'She knows that you are right',
        effects: { fans: 5, reputation: 3, bond: 6 }, memory: 'Priya asked if she could come back. You sent her to somebody who needed it more.',
        reply: 'That is annoying, because you are right. There is always somebody further down, and nobody has asked them anything. That is the whole idea. You have just explained my own programme to me.' },
    ],
  },
];

/** What the others made of it, later. */
export const FILM_AFTER: CareerEvent[] = [
  {
    id: 'film-sheet', title: 'With a flower on your forehead', speaker: 'mentor', phase: 'pre', once: 'career', weight: 120,
    when: { after: OUT, delay: 1, notFlag: 'club-lost', notDuring: ['walt'] },
    text: 'We had it on at the club. The film. Nobody has a big television, so we hung up a sheet, and it was one of my sister\'s, and there was a flower on it. So you had a flower on your forehead for fifty minutes. Nobody said anything. There were thirty of us, and a dog. I have never known that lot to be so quiet. Then somebody asked if we could have it on again.',
    choices: [
      { text: 'Did you have it on again?', hint: 'He has to think about the time',
        effects: { bond: 7, pressure: -4 }, memory: 'The kart club watched the film on a bedsheet. They watched it twice.',
        reply: 'We did. And the second time they talked all the way through it, so I could tell that they had liked it.' },
      { text: 'What did the dog think?', hint: 'He has given it some thought',
        effects: { bond: 6, fans: 2 }, memory: 'The kart club watched the film on a bedsheet. The dog barked at the pit board.',
        reply: 'He barked at the man with the pit board. He does that with anything that says a number. We have never got to the bottom of it.' },
      { text: 'I am sorry that you had to see some of that.', hint: 'He is not',
        effects: { bond: 9, pressure: -5 }, memory: 'The kart club watched the film on a bedsheet. You were sorry about some of it, and Walt was not.',
        reply: 'Do not be daft. I have seen you sick in a bucket in Rotherham. I was rather proud.' },
    ],
  },
  {
    id: 'film-stick', title: 'Four metres long', speaker: 'engineer', anyEngineer: true, phase: 'pre', weight: 120, once: 'career',
    when: { after: { 'film-red': true }, delay: 1 },
    recall: [
      { when: { chose: { 'film-red': [0] } }, text: 'I hear that I was nearly on the television, and that you had me taken off it.' },
      { when: { chose: { 'film-red': [1] } }, text: 'I hear that I am going to be on the television, and that you were asked, and that you said yes.' },
      { when: {}, text: 'I hear that I am going to be on the television. I also hear that you went down to see Malcolm before I did.' },
    ],
    text: 'I said a thing about a pit board. I thought that I was only talking to a man with a sandwich. I have been to look at the board. The numbers have little feet on them, so that a six does not look like an eight in the rain. He thought of that. I did not. I have been trying to work out what to say to him since Tuesday.',
    choices: [
      { text: 'Tell him about the feet.', hint: 'The short way',
        effects: { bond: 7, trust: 3 }, memory: 'Your engineer wanted to say sorry to Malcolm about the pit board. You said to tell him about the feet on the numbers.',
        reply: 'Just the feet. Yes. I can do that. I had written two pages.' },
      { text: 'Ask him to teach you how to hold it.', hint: 'It is heavier than it looks',
        effects: { bond: 5, trust: 4, pressure: -2 }, memory: 'Your engineer wanted to say sorry to Malcolm about the pit board. You said to ask him for a lesson.',
        reply: 'On the wall? In front of everybody? I would be terrible at it. Oh. That is the idea. I see.' },
      { text: 'Say nothing. He may not have heard.', hint: 'He may have',
        effects: { bond: 2, pressure: 3 }, memory: 'Your engineer wanted to say sorry to Malcolm about the pit board. You said to leave it.',
        reply: 'He may not. He gave me the good biscuits this morning, so either he has not heard, or he has.' },
    ],
  },
  {
    id: 'film-hanne', title: 'Somebody else\'s notebook', speaker: 'journalist', phase: 'pre', once: 'career', weight: 120,
    when: { after: OUT, delay: 1 },
    text: 'I have watched your film. I did not want to like it. I have been coming here for years with a notebook, and she comes for one season with a stick, and she gets you to stand still. So I asked her how she does it. She says that she lets people be boring until they forget that she is there. I have never let anybody be boring. I interrupt. I am doing it now, in a way.',
    choices: [
      { text: 'You ask better questions.', hint: 'She writes that down',
        effects: { bond: 9, fans: 1 }, memory: 'Hanne was jealous of the film. You told her that she asks better questions.',
        reply: 'I do, do I not? I am going to write that down, and I am going to put the date next to it.' },
      { text: 'Go on, then. Let me be boring.', hint: 'She lasts nine seconds',
        effects: { bond: 10, pressure: -4 }, memory: 'Hanne was jealous of the film. She tried to let you be boring, and she lasted nine seconds.',
        reply: 'All right. I am not going to say anything. Take as long as you like. Did you have the soup? No. Sorry. I heard it as well.' },
      { text: 'Watch the part with the board again.', hint: 'She had missed something',
        effects: { bond: 7, reputation: 1 }, memory: 'Hanne was jealous of the film. You sent her to watch Malcolm again, and she wrote about him.',
        reply: 'The man with the board? He is on for a minute. Is he? Wait. How long did he say that he had worked on it?' },
    ],
  },
  {
    id: 'film-calls', title: 'Nineteen calls', speaker: 'manager', phase: 'pre', once: 'career', weight: 120,
    when: { after: { ...OUT, 'film-bad': true }, delay: 1 },
    text: 'Since that film I have had nineteen calls. One was a man who sells beds. Two were about a quiz. The other sixteen were for Malcolm. I do not represent Malcolm. I have never met Malcolm. A company that makes signs would like to give him a prize. I said that I would ask you if he has got anybody.',
    choices: [
      { text: 'He has got his mother.', hint: 'She would be hard to beat',
        effects: { bond: 6, fans: 3 }, memory: 'Dominic had nineteen calls after the film, and sixteen were for Malcolm. You told him that Malcolm had his mother.',
        reply: 'I have spoken to her. She wants twenty per cent, and she wants to know if I have eaten.' },
      { text: 'Take him on. No fee.', hint: 'Dominic goes quiet',
        effects: { bond: 5, trust: 4 }, memory: 'Dominic had nineteen calls after the film, and sixteen were for Malcolm. You talked him into helping for nothing.',
        reply: 'No fee. Say that again, slowly. I want to know what it feels like. No. It feels like a cold bath. All right. For Malcolm.' },
      { text: 'What about the man who sells beds?', hint: 'He is still waiting',
        effects: { bond: 5, money: 200_000, pay: 0.02, pressure: 1 }, memory: 'Dominic had nineteen calls after the film. You took the one about beds.',
        reply: 'I was hoping that you would ask. You lie on it, you say that it is a good bed, and you do not fall asleep. The last one fell asleep. They used it anyway.' },
    ],
  },
];
