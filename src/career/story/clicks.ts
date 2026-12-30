import type { CareerEvent } from './types';

/** How she practised and what she heard on the last lap both matter. */
const LAST_LAP: CareerEvent['recall'] = [
  { when: { chose: { 'clicks-thumb': [0], 'clicks-foot': [0] } },
    text: 'My club race. Last lap, and I’m leading. Click, click. Len goes, "Oh God, sorry, sorry, sorry." I’m flat. Just like we practised. I won my class, by a bonnet. I didn’t know. He’s still saying sorry on the slowing down lap and I’m screaming at him to tell me who won.' },
  { when: { chose: { 'clicks-thumb': [0], 'clicks-foot': [1] } },
    text: 'My club race. Last lap, and I’m leading. Len did it again. Click, click. I lifted and the lad got by. Then I heard Len clear as anything. "Go on then. Be the other car." I cut back under the lad like I did to you. I came second, by an inch. We’ve got the photo up in the kitchen.' },
  { when: { chose: { 'clicks-thumb': [1], 'clicks-foot': [0] } },
    text: 'My club race. Last lap, and I’m leading. Len’s board said zero. I covered the inside like we practised. The lad went round the outside, so I came second, fair and square. I made Len look at the throttle trace. Flat all the way down that straight. He’s had it printed on the van.' },
  { when: { chose: { 'clicks-thumb': [1], 'clicks-foot': [1] } },
    text: 'My club race. Last lap, and I’m leading. Len put up the gap. Zero. I left the inside open at the hairpin. The lad took it, ran wide and I cut back under him, just like I did to you. I won my class. Looked up and Len had turned the board round. His phone number, six inches high.' },
];

/** Two clicks. All five conversations happen on the way back from races, even
 * when a driver simulates the whole weekend. Give first wins and podiums
 * priority. The same head-to-head score is updated at the last meeting. */
export const CLICKS: CareerEvent[] = [
  {
    id: 'clicks-blue', arc: 'clicks', title: 'The blue car', speaker: 'sparring', mood: 'dry', phase: 'post', place: 'paddock', chapter: true,
    when: {
      mode: 'driver', minRound: 3, minLeft: 3, finished: true, guest: true, notDuring: ['film', 'crew'],
    },
    recall: [
      { when: { origin: ['simracer'] }, text: 'You got here by racing from your bedroom. So you of all people ought to hear this.' },
      { when: { maxFinish: 1 }, text: 'You won! So it’s a rotten day to tell you this. I’ve been putting it off for a month.' },
      { when: { wet: true }, text: 'All that rain. I was watching through my fingers every time you pulled out of the spray.' },
      { when: { minFinish: 11, teammateAhead: true, maxMateLead: -2 }, facts: ['teammate', 'matescore'], text: 'No points today, and your teammate ahead again. Do you ever wonder why it’s so much easier to pass somebody on the simulator?' },
      { when: {}, text: 'Hello. This is going to sound odd. Do you ever wonder why it’s so much easier to pass somebody on the simulator?' },
    ],
    text: 'I’m Mara Venn. You and I race each other every week, only we’ve never met. You know the simulator your team has you practise in? And the blue car that’s always in front of you? That isn’t a computer. That’s me, in a second simulator, behind the curtain. On Friday, last lap, you faked left and dived past me from three car lengths back. Lovely move. I let you do it. Your team likes you to go home feeling good, so when it’s time for you to win, they click the radio twice in my ear. Click, click. And I lift off. Please don’t try that move out here, with real cars.',
    choices: [
      { text: 'I rang home about that pass.', hint: 'Tell her what it cost you',
        effects: { pressure: 4, bond: 7 }, memory: 'Mara let you by in the simulator. You had rung home about the pass.',
        replyMood: 'quiet', reply: 'Oh, hell. Look, before the clicks, you had me looking in the wrong mirror. You can still tell them that bit.' },
      { text: 'How many of the others were mine?', hint: 'Go through the laps together',
        effects: { consistency: 0.004, bond: 4 }, memory: 'You asked Mara which passes you had earned in the simulator.',
        replyMood: 'amused', reply: 'Round the outside, all yours. The one where you got underneath me on the exit, yours. Twice, actually. I hit reset because I was cross.' },
      { text: 'Ten laps. No clicks. I can get you from there.', hint: 'Make her defend it',
        effects: { aggression: 0.006, pressure: 3, bond: -3 }, memory: 'You challenged Mara to defend the inside without lifting.',
        replyMood: 'dry', reply: 'Right. If you’re coming from that far back again, bring a book.' },
    ],
  },
  {
    id: 'clicks-foot', arc: 'clicks', title: 'The thing about my foot', speaker: 'sparring', mood: 'worried', phase: 'post', place: 'garage', chapter: true,
    when: { after: { 'clicks-blue': true }, delay: 1 },
    recall: [
      { when: { chose: { 'clicks-blue': [0] } }, text: 'I keep thinking about you on the phone. Did you ring back? Don’t. I haven’t told my lot either.' },
      { when: { chose: { 'clicks-blue': [1] } }, text: 'We counted up your passes. I went home and counted how many times I’ve lifted for somebody. Just under nine hundred.' },
      { when: { chose: { 'clicks-blue': [2] } }, text: 'Ten laps you asked for. Took you eleven. I’d have given you the one on lap six but strictly speaking you do have to stay on the road.' },
    ],
    text: 'Here’s why I told you. My brother Len and I race an old saloon car at weekends, a real one, on real tracks. Last time out I was leading my class. First time in six years. Len pressed the radio button twice. Nervous thumb. By the time he got the words out I was second. My foot had come up all by itself. That’s what letting people win has done to me. We’ve got one race left. Can I borrow some of your sim time?',
    choices: [
      { text: 'Take an hour. I’ll chase you. We’ll play those clicks till you’re sick of them.', hint: 'Spend one of your prep days',
        effects: { prep: -1, racecraft: 0.006, bond: 10 }, memory: 'You gave up an hour to chase Mara and play the clicks over and over.',
        replyMood: 'urgent', reply: 'Can we do it with the mirrors full? That’s when it happens. So close I can tell what colour your gloves are.' },
      { text: 'I need the time. But swap cars for the warm-up. You’re going to pass me.', hint: 'Keep your time and practise defending',
        effects: { consistency: 0.005, bond: 3 }, memory: 'You kept your sim time but let Mara practise taking a place back.',
        replyMood: 'amused', reply: 'Me in your car? You’ll have to show me where the reset is. Ours is a big red button with your name on it.' },
    ],
  },
  {
    id: 'clicks-impact', arc: 'clicks', title: 'Your front wheel', speaker: 'sparring', mood: 'hard', phase: 'post', place: 'office', chapter: true,
    when: { after: { 'clicks-foot': true }, delay: 2 },
    recall: [
      { when: { chose: { 'clicks-foot': [0] } }, text: 'We ran that hairpin thirty times in your hour. On the last one I heard both clicks, kept my foot down and took the inside.' },
      { when: { chose: { 'clicks-foot': [1] } }, text: 'I loved being you. You covered the inside so early I could cut back under you on the way out. Then we swapped back for the hairpin.' },
    ],
    text: 'Bang. Your front wheel in my side. Only in the simulator, so nobody’s hurt. Look at the steering trace. You’re going for the gap before I’ve even moved. That’s how sure you are I’ll let you through. Your boss wants to know what happened. I can say I pinched a bit of your session for my club race. That’s true. Do we go into what it’s doing to you?',
    choices: [
      { text: 'All of it. I’ve started banking on the car ahead getting out of my way.', hint: 'Put your mistake on the record and challenge the drill',
        effects: { pressure: 6, trust: 4, bond: 8 }, memory: 'You told the team you had started counting on the car ahead to move.',
        replyMood: 'warm', reply: 'Hang on. I want to sit next to you for this. Last time I went in there I got a rise for making the passes look harder.' },
      { text: 'Keep it between us. I want to fix it before they see it.', hint: 'Protect your standing and leave Mara to explain',
        effects: { pressure: -5, bond: -7 }, memory: 'You let Mara say the extra practice was for her.',
        replyMood: 'hard', reply: 'Right. I’ll go in. If they ask which of us needed the practice I’m going to say yes.' },
    ],
  },
  {
    id: 'clicks-thumb', arc: 'clicks', title: 'Radio check', speaker: 'sparring', mood: 'quiet', phase: 'post', chapter: true,
    when: { after: { 'clicks-impact': true }, delay: 1 },
    recall: [
      { when: { chose: { 'clicks-impact': [0] }, maxFinish: 10 }, text: 'That was a good race. Your boss wanted to know what we’d changed. I said I was finally allowed to beat you. They want to see me on Monday.' },
      { when: { chose: { 'clicks-impact': [0] } }, text: 'They ran six more drivers through that hairpin. Five hit me. One of them hit me twice. We’ve got a meeting about my job on Monday.' },
      { when: { chose: { 'clicks-impact': [1] }, maxFinish: 10 }, text: 'That was a good race. They asked if I saw what you could do when I left your practice time alone. I said I did.' },
      { when: { chose: { 'clicks-impact': [1] } }, text: 'They bought it. I got a warning for using the kit for my own racing. You’re in the clear.' },
    ],
    text: 'My last club race is on Saturday. Len’s spent the week soldering a new switch onto his radio. He thinks the old one cost us the win. I let him think that. He’s had the kitchen in bits. What would you want in your ear on the last lap?',
    choices: [
      { text: 'Len. Tell him about the clicks. Let him talk you home.', hint: 'Keep Len on the radio',
        effects: { pressure: -4, bond: 7 }, memory: 'You asked Mara to tell Len why she lifted and keep him on the radio.',
        replyMood: 'dry', reply: 'I’ll ring him now. If I leave it till tonight he’ll have the dashboard out and the steering column on the draining board.' },
      { text: 'Nothing. Give him a pit board. Just the gap, as big as he can get it.', hint: 'Let her drive in peace',
        effects: { consistency: 0.004, bond: 3 }, memory: 'You told Mara to have Len put the gap on a board and leave the radio off.',
        replyMood: 'amused', reply: 'He does signs for a living. He’ll love that. We’ll have to get him to promise he won’t put his number along the bottom.' },
    ],
  },
  {
    id: 'clicks-school', arc: 'clicks', title: 'Lesson one', speaker: 'sparring', mood: 'proud', phase: 'post', place: 'paddock', chapter: true, ends: true,
    when: { after: { 'clicks-thumb': true }, chose: { 'clicks-impact': [0] }, delay: 1 },
    facts: ['matescore'],
    recall: LAST_LAP,
    text: 'And I’ve still got a job. On Monday they put me in charge of both simulators. No more clicks. I get to teach. I want the new lot to see what happens when you let a driver win. Will you talk them through a lap? Your pick.',
    choices: [
      { text: 'The crash. Stop it where I decide you’re going to move.', hint: 'Teach them to spot your mistake',
        effects: { racecraft: 0.009, trust: 5, bond: 6 }, memory: 'Mara took over the simulators. Your crash is the first thing you teach together.',
        replyMood: 'proud', reply: 'Then I’ll stop it where I finally lift. Seven frames after you hit me. I’m quite proud of those seven frames.' },
      { text: 'That first pass. Let me try it again, in front of them.', hint: 'Risk looking slow',
        effects: { pressure: 3, skill: 0.006, bond: 9 }, memory: 'Mara took over the simulators. You made her defend the first pass in front of the class.',
        replyMood: 'amused', reply: 'Go on then. From three car lengths back. And if you get past me this time I’ll ring your lot myself.' },
    ],
  },
  {
    id: 'clicks-key', arc: 'clicks', title: 'Half a saloon car', speaker: 'sparring', mood: 'quiet', phase: 'post', place: 'garage', chapter: true, ends: true,
    when: { after: { 'clicks-thumb': true }, chose: { 'clicks-impact': [1] }, delay: 1 },
    facts: ['matescore'],
    recall: LAST_LAP,
    text: 'And I’ve left the simulator job. I handed in my pass this morning. They’ve put a computer in the blue car. I’m still cross you let me walk into that office on my own. Thing is, I need a second driver for the winter series. Somebody I can call an idiot to their face. Fancy half a saloon car?',
    choices: [
      { text: 'I’m in. Who gets to start?', hint: 'Put part of your pay into the car',
        effects: { pay: -0.04, pressure: -9, bond: 12 }, memory: 'Mara left the simulator job. You paid your share for a winter in the saloon.',
        replyMood: 'warm', reply: 'Me. Then you. Len’s done the names for the windows already. He’s put yours underneath mine. Said you’d be used to it.' },
      { text: 'I can’t. I’ve got to learn to pass that blue car properly.', hint: 'Stay and put the work in',
        effects: { racecraft: 0.007, bond: -3 }, memory: 'Mara left the simulator job. You stayed to practise against the computer.',
        replyMood: 'quiet', reply: 'Fake left on it. If it looks in the wrong mirror, that’s me. I did a lot of laps for them before I went.' },
    ],
  },
];
