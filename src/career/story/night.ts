import type { CareerEvent } from './types';

/**
 * The long way in. Nell has two attempts at a ten-lap average. So do you.
 * Practising together puts her 0.11 behind instead of 0.18. Her tip is
 * worth 0.08 to you, which only one of those margins can stand. Leave
 * room for first wins and podiums. A simulated weekend also gets a post.
 */
const helmet: CareerEvent['recall'] = [
  { when: { chose: { 'night-helmet': [0] } }, text: 'First time I missed an apex I went, "Idiot. Idiot." Twice, like you. Then I thought, hang on, what are YOU doing in here?' },
  { when: { chose: { 'night-helmet': [1] } }, text: 'I got up on a kerb and gave the wheel that little pat of yours. Caught the headlight switch. I flashed a man who was already getting out of my way.' },
  { when: { chose: { 'night-helmet': [2] } }, text: 'I ran wide once and said "Gone" in my helmet, like you taught me. And for once it was.' },
];

export const NIGHT: CareerEvent[] = [
  {
    id: 'night-helmet', arc: 'night', title: 'The bit inside the helmet', speaker: 'simulator', phase: 'post', place: 'garage', chapter: true,
    when: { mode: 'driver', minRound: 3, minLeft: 3, guest: true, notDuring: ['film'] },
    text: 'Nell Duffy. We have not met, but I have been you all week. I am a simulator driver. Your team hires a machine like a very big video game. From ten at night till six in the morning I sit in it and drive your car, so that they can try things on it while you are asleep. It only works if I drive exactly like you. I have got your feet. It is the bit inside the helmet I am after. Say you miss a corner by a mile. Radio off, nobody listening. What do you say to yourself?',
    choices: [
      { text: 'Idiot. Idiot.', hint: 'She gets the emphasis right',
        effects: { bond: 6, pressure: -3 }, memory: 'Nell drives like you in the simulator. You taught her to call herself an idiot twice.',
        reply: 'Idiot. IDIOT. The first one is for missing it. The second one is because you knew you were going to, halfway down the straight.' },
      { text: 'I say sorry to the car. Give the wheel a little pat.', hint: 'This stays in the garage',
        effects: { bond: 8, pressure: -2 }, memory: 'You told Nell that you give the wheel a little pat when you owe the car an apology.',
        reply: 'With your thumb? Here? Oh, that is lovely. All this time I have been calling it a steering correction.' },
      { text: 'Gone. I have to say it out loud or I take it into the next corner.', hint: 'Something she can use',
        effects: { bond: 5, consistency: 0.004 }, memory: 'You taught Nell the word you use to leave a bad corner behind. Gone.',
        reply: 'Gone. That would save me some time. I am still taking a corner in a little red saloon in front of my entire family, and I sold that car years ago.' },
    ],
  },
  {
    id: 'night-inlap', arc: 'night', title: 'The long way in', speaker: 'simulator', phase: 'post', place: 'paddock', chapter: true,
    when: { after: { 'night-helmet': true }, delay: 2 },
    recall: [
      { when: { origin: ['simracer'] }, text: 'You won a test in a real car from your bedroom. I used to tell people that story. Listen to this.' },
    ],
    text: 'There is a button on the simulator that puts you straight back in the pits. End of my shift, I take the long way in. Nearly a whole lap when I can drive like me. Somebody saw me do it. A sports car team that hires the place. They have a six-hour race, a real one, three drivers in one car, and they need a third. Not you. Me. You are only the ruler. We both drive their car on the simulator, two runs each, ten laps a run. If my best average is within two tenths of yours, I get the seat. I could do with a lesson. What are you doing on Monday?',
    choices: [
      { text: 'Getting you inside two tenths. You can have my afternoon.', hint: 'You give up time to prepare',
        effects: { prep: -1, bond: 10 }, memory: 'Nell can win a seat in a six-hour race if she gets within two tenths of you. You gave her an afternoon to practise.',
        reply: 'Right. Meet me at the side door at two. If you come in the front they make you do the tour. I know because I have to give it.' },
      { text: 'I need Monday. I have a race to get ready for too.', hint: 'You keep your time to prepare',
        effects: { pressure: -4, bond: -3 }, memory: 'Nell can win a seat in a six-hour race if she gets within two tenths of you. You kept Monday for your own race.',
        reply: 'I suppose I do know a bit about the opposition. Goes to bed early. Very good left foot.' },
    ],
  },
  {
    id: 'night-together', arc: 'night', title: 'My half of Monday', speaker: 'simulator', phase: 'post', place: 'garage', chapter: true,
    when: { after: { 'night-inlap': [0] }, delay: 1 },
    text: 'You were right about staying off the paint. I had front tyres left on lap ten. Both my runs done, eleven hundredths behind your first go. I am inside the two tenths. If it stays like that, I am in the six-hour race. Now for my half of Monday. See that kick you get going into the hairpin? Leave it in third. You can get on the power so early it will frighten you. You have one run left if you want it. I reckon I have just given you most of a tenth.',
    choices: [
      { text: 'Third gear. I want that last run.', hint: 'You get quicker. She has nine hundredths to spare',
        effects: { skill: 0.006, pressure: 4, bond: 5 }, memory: 'Nell was eleven hundredths behind. She showed you where to find more time and you took your last run.',
        reply: 'Good. I want you to try to beat me. If you could do it without going any quicker that would be lovely.' },
      { text: 'No. That first run was good. Put my time in.', hint: 'She has the drive',
        effects: { pressure: -4, bond: 2 }, memory: 'Nell was eleven hundredths behind. You let your first time stand.',
        reply: 'You mean it? Then I am going to let you go before you remember what a nice noise that thing makes in third.' },
    ],
  },
  {
    id: 'night-alone', arc: 'night', title: 'Third gear', speaker: 'simulator', phase: 'post', place: 'garage', chapter: true,
    when: { after: { 'night-inlap': [1] }, delay: 1 },
    text: 'Both my runs done. Eighteen hundredths behind your first go. Two hundredths to spare, and I am in the six-hour race. I ought to walk out of here now. See that kick you get going into the hairpin? Leave it in third. You can get back on the power yards earlier. There. I have been biting the inside of my cheek since breakfast. You have one run left if you want it.',
    choices: [
      { text: 'I want it. Show me where you get on the power.', hint: 'You get quicker. She has two hundredths to spare',
        effects: { skill: 0.006, pressure: 5, bond: -4 }, memory: 'With two hundredths to spare, Nell showed you how to take the hairpin faster. You took your last run.',
        reply: 'See the join in the tarmac? There. Yes, with that much lock on. Go on. Do it before I tell you the wrong join.' },
      { text: 'You did it on your own. My first time stands.', hint: 'She has the drive',
        effects: { pressure: -4, bond: 7 }, memory: 'Nell got within eighteen hundredths on her own. You let your first time stand.',
        reply: 'I could kiss you. I could also put you back in that seat and belt you in myself. I wanted to see what you could do with it.' },
    ],
  },

  // The two ways out of the test.
  {
    id: 'night-rota', arc: 'night', title: 'Three names', speaker: 'simulator', phase: 'post', place: 'paddock', chapter: true,
    when: { after: { 'night-together': true, 'night-alone': [1] }, delay: 1 },
    recall: [
      { when: { chose: { 'night-together': [0] } }, text: 'That hairpin found you eight hundredths. Nineteen between us. I made it by one. I am going to find the man who painted that kerb and buy him a drink.' },
      { when: {}, text: 'They asked me why you only did one run. I said you were happy with it. I did not say how happy I was with it.' },
    ],
    text: 'I got it. I am in the six-hour race. Look at this picture. Three names on the roof over the door. I stood on a tyre to get mine in. The other two have done this race for years. One of them likes the middle stint, so I can have the start or I can bring it home in the dark. Where would you put me?',
    choices: [
      { text: 'On the grid. Get your elbows out.', hint: 'She takes the start',
        effects: { aggression: 0.005, bond: 6 }, memory: 'Nell got the drive. You put her on the grid for the start of the six-hour race.',
        reply: 'I was hoping you would say that. I have missed sitting there with my foot on the brake and feeling the whole row shake.' },
      { text: 'Last two hours. You know how to drive at night.', hint: 'She takes the flag',
        effects: { pressure: -5, bond: 8 }, memory: 'Nell got the drive. You told her to bring the car home in the dark.',
        reply: 'I do. Mind you, where I usually do it there is a little green light over the fire exit that tells you which way up you are.' },
    ],
  },
  {
    id: 'night-six', arc: 'night', title: 'Six hundredths', speaker: 'simulator', phase: 'post', place: 'office', chapter: true,
    when: { after: { 'night-alone': [0] }, delay: 1 },
    text: 'Third gear found you eight hundredths. That puts me twenty-six behind. Six too many, so I am not in the six-hour race. I went down to see who got the drive. There was a man on a step putting the other name on the roof of the car. They had printed both, to be ready. He had mine stuck down the leg of his jeans. Now they want me to teach the lad who got the drive how to take the hairpin. Tonight. What would you charge them for that?',
    choices: [
      { text: 'A turn in the car. Make them pay you in laps.', hint: 'She names her price',
        effects: { bond: 6, reputation: 1 }, memory: 'Nell missed the drive by six hundredths. You told her to ask for laps in return for teaching the driver who got it.',
        reply: 'They are testing the morning after the race. Right. I want the whole morning. And I want my name back off that man\'s trousers.' },
      { text: 'You can say no. I should have said it when you offered me that corner.', hint: 'She turns the work down',
        effects: { bond: 10, pressure: 3 }, memory: 'Nell missed the drive by six hundredths. You told her you wished you had turned down her tip.',
        reply: 'Oh, I wanted you to take it. I stood up when you got it right. I was on my feet, clapping you, and then I did the sum.' },
    ],
  },

  // The fifth conversation, after the six hours.
  {
    id: 'night-start', arc: 'night', title: 'The first change', speaker: 'simulator', phase: 'post', place: 'garage', chapter: true, ends: true,
    when: { after: { 'night-rota': [0] }, delay: 2 },
    recall: helmet,
    text: 'So that was my six-hour race. I made up four places in my two hours. Gave the car to the second driver. I had got as far as taking my left boot off when I looked up at the screen and there he was in the gravel. I ran the length of the garage in one boot. No idea where I was going. How do you sit and watch somebody else race your car?',
    choices: [
      { text: 'You tell me. You do it every Sunday.', hint: 'She lets you in on it',
        effects: { pressure: -7, bond: 11 }, memory: 'Nell made up four places and had to watch somebody else race her car. You found out how she watches you.',
        reply: 'I pull my chair right up to the screen and drive the whole thing with you. There are two black marks on the skirting board where the pedals ought to be.' },
      { text: 'Can I tell the press who made up those four places?', hint: 'Her name goes in the paper',
        effects: { fans: 3, bond: 6 }, memory: 'Nell took the start. You told the press about the four places she made up.',
        news: { headline: 'Four places in two hours for Nell Duffy', detail: 'The simulator driver took the first stint of a six-hour race. Her crew finished seventh.' },
        reply: 'Tell them we came seventh as well. We got up on the podium after everybody went home to get a picture. My brother rang to ask how big the podium was if they let seventh up.' },
    ],
  },
  {
    id: 'night-finish', arc: 'night', title: 'The button', speaker: 'simulator', phase: 'post', place: 'garage', chapter: true, ends: true,
    when: { after: { 'night-rota': [1] }, delay: 2 },
    recall: helmet,
    text: 'So that was my six-hour race. I brought it home fifth. Crossed the line in the dark and my hand went out to the left, like this. Feel like a fool telling you. I was reaching for the button. The one that puts you back in the pits.',
    choices: [
      { text: 'Tell me about the long way in.', hint: 'She takes you round with her',
        effects: { pressure: -9, bond: 12 }, memory: 'Nell took the flag in fifth. The marshals stayed out for her lap back to the pits.',
        reply: 'There was a marshal waving at me. I waved back. Then there were two more. I tried to do the whole lap with one hand up, in case I missed one in the dark.' },
      { text: 'I thought you never used that button.', hint: 'She tells you when she does',
        effects: { consistency: 0.006, bond: 9 }, memory: 'Nell took the flag in fifth. She told you what makes her hurry back to the pits.',
        reply: 'I do if I want to catch the six ten. You have no idea how many buses I have missed for one lap.' },
    ],
  },
  {
    id: 'night-test', arc: 'night', title: 'The morning rate', speaker: 'simulator', phase: 'post', place: 'paddock', chapter: true, ends: true,
    when: { after: { 'night-six': [0] }, delay: 2 },
    recall: helmet.map(({ when, text }) => ({ when, text: 'We settled on ten laps at the test. ' + text })),
    text: 'The lad I taught came back the day after the race just to watch me. On lap nine he hung a board out over the wall. Look at the photo. DUFFY. He had made the letters out of numbers. Bits of black tape over a pair of eights for the Fs. A dreadful job. I could read it from a quarter of a mile away.',
    choices: [
      { text: 'How close were you?', hint: 'She has the times',
        effects: { skill: 0.004, bond: 7 }, memory: 'Nell earned ten laps in the real car. She was faster than the man who got the drive.',
        reply: 'Three hundredths quicker than him. On old tyres. I waited for him to mention the tyres. He did. I like him enormously.' },
      { text: 'Can I put that picture up? Hang on. What did he use for the Y?', hint: 'You share the photograph',
        effects: { fans: 3, bond: 12 }, memory: 'You shared the picture of the driver Nell taught holding out a pit board with her name on it.',
        news: { headline: 'Nell Duffy gets her name on the pit wall', detail: 'At her ten-lap test the driver she coached spelt it out with numbers, black tape and one hand.' },
        reply: 'His hand. Two fingers up out of the top of the board. Yes, put it up. Use the wide one, will you? I want him in it too.' },
    ],
  },
  {
    id: 'night-off', arc: 'night', title: 'A night off', speaker: 'simulator', phase: 'post', place: 'paddock', chapter: true, ends: true,
    when: { after: { 'night-six': [1] }, delay: 2 },
    recall: [
      { when: { chose: { 'night-helmet': [0] } }, text: 'I have been doing your "Idiot. Idiot." Only the second one has been going on for days.' },
      { when: { chose: { 'night-helmet': [1] } }, text: 'Remember telling me you say sorry to the car? I owe a lad an apology and he has no idea.' },
      { when: { chose: { 'night-helmet': [2] } }, text: 'I have tried saying "Gone" out loud. I can still see the corner.' },
    ],
    text: 'I turned the job down. Went home to watch the race with my brother. Every time that car came to the hairpin I wanted the lad to miss it. Just once. Last lap he stuck it in the gravel and I shouted so loud the dog went for me. My brother turned the sound down and we watched them dig him out. I have been trying to decide if I can tell you that.',
    choices: [
      { text: 'I have been that person on the sofa, Nell.', hint: 'You keep each other company',
        effects: { pressure: -8, bond: 14 }, memory: 'Nell trusted you with the worst part of her night off. You told her you had been there too.',
        reply: 'Move over a bit, then.' },
      { text: 'Did you want him to get out again?', hint: 'She thinks about it',
        effects: { bond: 8, consistency: 0.004 }, memory: 'You asked Nell what she wanted after the car went off. She wanted it back on again.',
        reply: 'Oh, desperately. I was sitting there with both feet flat to the floor trying to get him out.' },
    ],
  },
];
