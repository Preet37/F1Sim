import type { Papers, Print } from './people/papers';
import { letter } from './people/papers';
import type { Act, Light, Mood, Prop, Shot } from './types';

/**
 * How a conversation from the career is played, for those that need more than
 * somebody standing there and saying it: the light, who comes in and goes, what
 * they hold, and where the camera is when a thing is said.
 *
 * The words stay where they are, in `career/story`. A cue is the words it begins
 * at, and it lasts until the next one. Those words have to begin a sentence.
 */
export interface Cue {
  at: string;
  mood?: Mood; shot?: Shot; prop?: Prop;
  /** Seconds of silence before it. */
  wait?: number;
  /** Said to the car, and not to anybody. */
  car?: true;
  /** Something done just before it is said. */
  first?: Omit<Act, 'who'>;
}
export interface Staging {
  light?: Light;
  /** How they come in. Left out, they are there already. */
  enters?: Omit<Act, 'who' | 'act'>;
  cues: readonly Cue[];
  /** The answers after which they go. */
  goes?: readonly number[];
  papers: Papers;
}

/** The camera looks at a page from where its first line is out of the picture, so that one is left empty. */
const hers = (words: string[]): Print => letter({ words: ['', ...words], ink: '#152a5c', paint: '', paper: '#8dbdeb', grown: true }, 'carol' + words[0]);
const his = (words: string[]): Print => letter({ words: ['', ...words], ink: '#2a2a2e', paint: '', paper: '#f3efe4', grown: true }, 'neil' + words[0]);

/** What goes to everybody who writes: a helmet, a car's worth of colour and a signature from a machine. */
const FAN_CARD: Print = {
  key: 'fan card', draw: (c) => {
    const g = c.getContext('2d')!, W = c.width, H = c.height, back = g.createLinearGradient(0, 0, W, H); back.addColorStop(0, '#3f8fd0'); back.addColorStop(1, '#174a7c');
    g.fillStyle = '#f7f5ef'; g.fillRect(0, 0, W, H); g.fillStyle = back; g.fillRect(16, 16, W - 32, H - 32); g.fillStyle = 'rgba(143,214,255,.30)'; for (let i = 0; i < 5; i++) g.fillRect(16, 70 + i * 40, W - 32, 5);
    g.fillStyle = '#d9dee6'; g.beginPath(); g.moveTo(70, 304); g.quadraticCurveTo(76, 236, 140, 226); g.lineTo(196, 226); g.quadraticCurveTo(262, 236, 268, 304); g.fill();
    g.fillStyle = '#f2f4f7'; g.beginPath(); g.ellipse(168, 146, 78, 86, 0, 0, 7); g.fill(); g.fillStyle = '#11151b'; g.beginPath(); g.ellipse(180, 146, 66, 27, 0.04, 0, 7); g.fill(); g.fillStyle = 'rgba(160,205,240,.45)'; g.beginPath(); g.ellipse(196, 137, 40, 9, 0.04, 0, 7); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = 6; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(290, 250); g.bezierCurveTo(300, 130, 350, 130, 336, 210); g.bezierCurveTo(328, 262, 306, 226, 352, 204); g.bezierCurveTo(384, 190, 366, 250, 392, 226); g.bezierCurveTo(414, 206, 404, 252, 430, 224); g.bezierCurveTo(446, 208, 446, 236, 474, 214); g.moveTo(296, 272); g.quadraticCurveTo(390, 252, 480, 262); g.stroke();
  },
};

export const STAGED: Readonly<Record<string, Staging>> = {
  // He has rehearsed it, and he has a box in his arms, so that nobody can shake his hand.
  'purdy-card': {
    enters: { prop: 'box', shot: 'wide' }, goes: [1],
    papers: { box: { inside: 'post' }, card: FAN_CARD, letter: hers(['You must have crashed,', 'and you must have got', 'back in. How?', '', 'Carol']) },
    cues: [
      { at: 'Neil Purdy.', mood: 'worried', shot: 'over' }, { at: 'People write to you', mood: 'plain', shot: 'insert', prop: 'card' }, { at: 'It takes nine seconds.', mood: 'dry', shot: 'close' },
      { at: 'Then a nurse called Carol', mood: 'quiet', shot: 'close' }, { at: 'She said, "You must', mood: 'quiet', shot: 'insert', prop: 'letter', wait: 0.3 }, { at: 'I could not send her a card.', mood: 'worried', shot: 'close' },
      { at: 'So I wrote back, as you.', mood: 'worried', shot: 'close', wait: 0.7 }, { at: 'I am very sorry.', mood: 'sad', shot: 'two' }, { at: 'They are quite good.', mood: 'proud', shot: 'close', wait: 0.5 },
      { at: 'All of them?', mood: 'amused', shot: 'close' }, { at: 'I should warn you', mood: 'warm', shot: 'over' },
      { at: 'Yes. No, of course.', mood: 'sad', shot: 'close' }, { at: 'I brought a card for her', mood: 'quiet', shot: 'insert', prop: 'card' },
      { at: 'I had an answer ready', mood: 'amused', shot: 'close' }, { at: 'She can sit in it', mood: 'warm', shot: 'over' }, { at: 'On Tuesday', mood: 'proud', shot: 'close' },
    ],
  },
  // Next to the car, because that is where the last minute is.
  'purdy-minute': {
    light: 'grey', enters: { prop: 'box', shot: 'wide' },
    papers: { box: { inside: 'post' }, letter: hers(['What do you do in the', 'last minute, before', 'you go?', '', 'Carol']) },
    cues: [
      { at: 'I have brought your post.', mood: 'quiet', shot: 'two' }, { at: 'It is only that she has asked', mood: 'worried', shot: 'close' }, { at: '"What do you do in the last minute', mood: 'quiet', shot: 'insert', prop: 'letter', wait: 0.4 },
      { at: 'I could work out all the others.', mood: 'worried', shot: 'close' }, { at: 'I do not know that one', mood: 'plain', shot: 'wide', car: true }, { at: 'I would like this one', mood: 'warm', shot: 'close', wait: 0.5 },
      { at: 'Every time?', mood: 'quiet', shot: 'close', wait: 0.8 }, { at: 'I am going to write it', mood: 'warm', shot: 'insert', prop: 'pen' }, { at: 'If I touch it', mood: 'amused', shot: 'close' },
      { at: 'One thing.', mood: 'quiet', shot: 'close', wait: 0.6 }, { at: 'I had a page and a half', mood: 'amused', shot: 'over' }, { at: 'She will know what hers is.', mood: 'warm', shot: 'close' },
      { at: 'That is it?', mood: 'amused', shot: 'close' }, { at: 'She is going to laugh', mood: 'laugh', shot: 'over' }, { at: 'She has not laughed', mood: 'warm', shot: 'close', wait: 0.4 },
    ],
  },
  // The first time that he has sat down.
  'purdy-box': {
    light: 'dusk',
    papers: { letter: hers(['To the post box,', 'and back.', '', 'Carol']) },
    cues: [
      { at: 'She was frightened, and she gave', mood: 'warm', shot: 'wide' }, { at: 'She found her one thing.', mood: 'warm', shot: 'wide' }, { at: 'She did up her belt', mood: 'warm', shot: 'wide' }, { at: 'And then she went.', mood: 'proud', shot: 'close', wait: 0.4 },
      { at: 'She posted this herself.', mood: 'proud', shot: 'insert', prop: 'letter' }, { at: 'You are the only person', mood: 'warm', shot: 'over' }, { at: 'I have not driven for six years', mood: 'quiet', shot: 'close', wait: 0.9 },
      { at: 'He was fine.', mood: 'sad', shot: 'close' }, { at: 'I did try again, once.', mood: 'quiet', shot: 'over', wait: 0.4 }, { at: 'I turned the key', mood: 'sad', shot: 'close' },
      { at: 'One day she is going to come', mood: 'worried', shot: 'two' }, { at: 'So you wrote them.', mood: 'worried', shot: 'close', wait: 0.5 },
      { at: 'Thank you. You will not', mood: 'warm', shot: 'over', wait: 0.5 }, { at: 'I have always written you', mood: 'amused', shot: 'over' },
      { at: 'No. That is my own fault.', mood: 'sad', shot: 'over', wait: 0.5 }, { at: 'In the letters you never', mood: 'dry', shot: 'over' },
      { at: 'That is not the same.', mood: 'hard', shot: 'over', wait: 0.4 }, { at: 'You cannot write to somebody', mood: 'sad', shot: 'over' },
    ],
  },
  // The end of the day, and she has still got to drive. She does not come to be looked at.
  'purdy-carol': {
    light: 'dusk', enters: { shot: 'wide' }, goes: [1],
    papers: { letter: his(['The wipers will make', 'you jump.']) },
    cues: [
      { at: 'I am sorry about your car.', mood: 'warm', shot: 'over' }, { at: 'Everybody will have told you', mood: 'dry', shot: 'over' }, { at: 'I could not tell you who won.', mood: 'dry', shot: 'over' },
      { at: 'Carol Denny.', mood: 'warm', shot: 'close' }, { at: 'I have got all fourteen letters', mood: 'proud', shot: 'insert', prop: 'letter' }, { at: 'I said that I would shake your hand', mood: 'warm', shot: 'two', first: { act: 'handshake', shot: 'two' } },
      { at: 'I have been a nurse', mood: 'dry', shot: 'close' }, { at: 'So now it is your turn.', mood: 'warm', shot: 'over' }, { at: 'Thank you for writing to me.', mood: 'warm', shot: 'close', wait: 0.7 },
      { at: 'No. I know you did not, love.', mood: 'warm', shot: 'close', wait: 0.8 }, { at: 'The fourth one said', mood: 'dry', shot: 'insert', prop: 'letter' }, { at: 'Racing cars have not got wipers.', mood: 'amused', shot: 'close', wait: 0.3 },
      { at: 'It is a very nice hand', mood: 'warm', shot: 'two' }, { at: 'Who was it?', mood: 'quiet', shot: 'close', wait: 0.7 },
      { at: 'Well. That is kind.', mood: 'quiet', shot: 'close', wait: 0.8 }, { at: 'I had better be off', mood: 'plain', shot: 'two' }, { at: 'Would you do one thing', mood: 'quiet', shot: 'close', wait: 0.5 }, { at: 'Would you tell whoever', mood: 'warm', shot: 'close' },
      { at: 'Did they?', mood: 'amused', shot: 'close', wait: 0.5 }, { at: 'Half of my job', mood: 'dry', shot: 'over' }, { at: 'If I sent something', mood: 'warm', shot: 'close', wait: 0.5 },
    ],
  },
  // Out of doors, in daylight, with everything that was on his desk.
  'purdy-keys': {
    light: 'day', enters: { prop: 'box', shot: 'wide' },
    papers: { box: { inside: 'desk', name: 'N. PURDY' } },
    cues: [
      { at: 'You promised me.', mood: 'dry', shot: 'over' }, { at: 'You did say that you', mood: 'dry', shot: 'over' }, { at: 'You asked me if I had read', mood: 'dry', shot: 'over' },
      { at: 'She came to where I work.', mood: 'amused', shot: 'close' }, { at: 'So I drove her round', mood: 'proud', shot: 'two', wait: 0.5 }, { at: 'We had the wipers on', mood: 'laugh', shot: 'close' },
      { at: 'Then I went back in', mood: 'dry', shot: 'insert', prop: 'box' }, { at: 'That is fair.', mood: 'quiet', shot: 'close' }, { at: 'I drove here, by the way.', mood: 'proud', shot: 'insert', prop: 'key', wait: 0.5 }, { at: 'I am parked across two', mood: 'amused', shot: 'close' },
      { at: 'My own name.', mood: 'quiet', shot: 'close', wait: 0.8 }, { at: 'Yes. Yes, please.', mood: 'warm', shot: 'two', first: { act: 'handshake', shot: 'two' } }, { at: 'Can I start with the boy', mood: 'amused', shot: 'close' },
      { at: 'I put nine thousand cards', mood: 'dry', shot: 'close' }, { at: 'And then there were fourteen', mood: 'proud', shot: 'close', wait: 0.5 },
      { at: 'It is fifty minutes', mood: 'amused', shot: 'close' }, { at: 'I went past a tractor', mood: 'laugh', shot: 'over' }, { at: 'I had forgotten', mood: 'warm', shot: 'close', wait: 0.5 },
    ],
  },
  // There is a racing car behind him the whole time. It has not got wipers either.
  'purdy-bus': {
    light: 'dusk', goes: [1],
    papers: { letter: hers(['I do not need any', 'more letters.', '', 'Carol']) },
    cues: [
      { at: 'You promised, and then', mood: 'quiet', shot: 'wide' }, { at: 'You said that you would not lie', mood: 'quiet', shot: 'wide' }, { at: 'You never did say', mood: 'quiet', shot: 'wide' },
      { at: 'She has written to you.', mood: 'warm', shot: 'two', prop: 'letter' }, { at: 'She has got her round back', mood: 'proud', shot: 'close' }, { at: 'She says that she does not need', mood: 'quiet', shot: 'insert', prop: 'letter' },
      { at: 'So it worked', mood: 'dry', shot: 'close' }, { at: 'I have been trying, on the bus', mood: 'worried', shot: 'over' }, { at: 'Did she say anything?', mood: 'quiet', shot: 'close', wait: 0.8 },
      { at: 'Did they? Good.', mood: 'warm', shot: 'close', wait: 0.4 }, { at: 'No. Wait.', mood: 'plain', shot: 'close', wait: 0.9 }, { at: 'You have not got wipers.', mood: 'urgent', shot: 'wide', car: true, wait: 0.5 }, { at: 'She knew. She stood there', mood: 'quiet', shot: 'close', wait: 0.7 },
      { at: 'Can I borrow a pen?', mood: 'laugh', shot: 'over' }, { at: 'I would like to write her', mood: 'warm', shot: 'insert', prop: 'pen' }, { at: 'It starts with my name.', mood: 'proud', shot: 'close', wait: 0.6 },
      { at: 'That was all?', mood: 'sad', shot: 'close', wait: 0.6 }, { at: 'No, that is good.', mood: 'quiet', shot: 'close' }, { at: 'I had better go', mood: 'plain', shot: 'two' }, { at: 'It is a nice bus.', mood: 'quiet', shot: 'close' },
      { at: 'I know it better', mood: 'quiet', shot: 'close' }, { at: 'I could say that I was passing.', mood: 'amused', shot: 'over' }, { at: 'No. I would have to tell', mood: 'worried', shot: 'close' }, { at: 'I have looked up the first train.', mood: 'warm', shot: 'close', wait: 0.6 },
    ],
  },
  // The letter in one hand, and then the key.
  'purdy-soup': {
    light: 'dusk', enters: { prop: 'letter', shot: 'wide' }, goes: [0, 1, 2],
    papers: { letter: hers(['To whoever knows about', 'the wipers.', 'Do not drive it. Go and', 'sit in it. Take a cup', 'of tea.']) },
    cues: [
      { at: 'You told me that', mood: 'quiet', shot: 'over' }, { at: 'This came to your office', mood: 'worried', shot: 'close' }, { at: 'It says, "To whoever', mood: 'quiet', shot: 'insert', prop: 'letter' }, { at: 'It is the first letter', mood: 'quiet', shot: 'close' },
      { at: '"Do not drive it.', mood: 'quiet', shot: 'insert', prop: 'letter', wait: 0.5 }, { at: 'I cannot even argue', mood: 'amused', shot: 'close' }, { at: 'My mother has brought the car.', mood: 'worried', shot: 'over' }, { at: 'She is in your canteen', mood: 'worried', shot: 'insert', prop: 'key' },
      { at: 'This is not for a letter.', mood: 'quiet', shot: 'close', wait: 0.8 },
      { at: 'You would hate it.', mood: 'amused', shot: 'close' }, { at: 'All right. Yes.', mood: 'warm', shot: 'close', wait: 0.7 },
      { at: 'Thirteen.', mood: 'amused', shot: 'close' }, { at: 'All right. I am going to go', mood: 'proud', shot: 'over', wait: 0.7 }, { at: 'If you hear wipers', mood: 'warm', shot: 'close' },
      { at: 'Does it?', mood: 'quiet', shot: 'close', wait: 0.9 }, { at: 'I have been waiting', mood: 'sad', shot: 'close' }, { at: 'Will you tell my mother', mood: 'warm', shot: 'over', wait: 0.5 },
    ],
  },
};
