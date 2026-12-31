import type { StoryMoment } from '../career/Events';
import { breaths } from './careerLines';
import type { Beat, CastId, Light, Line, Mood, Shot } from './types';

/** Sentence numbers are local to the paragraph, starting at zero. Recollections
 * have their own shots so that even a different length of memory will cut back
 * to the same gesture at the same word. All speech comes from the career. */
type Cut = [from: number, shot: Shot, mood: Mood, action?: Pick<Line, 'wait' | 'gesture' | 'prop'>];
interface Direction {
  light: Light;
  memory?: Mood;
  cuts: Cut[];
  replies: Cut[][];
}

const phone = { prop: 'phone' } as const;
const direction: Record<string, Direction> = {
  'night-helmet': {
    light: 'night',
    cuts: [
      [0, 'over', 'dry'], [2, 'close', 'plain'], [3, 'two', 'plain', { gesture: 'steer' }],
      [5, 'close', 'amused'], [8, 'you', 'plain'], [10, 'close', 'quiet', { wait: 0.4 }],
    ],
    replies: [
      [[0, 'close', 'amused'], [2, 'over', 'dry'], [3, 'close', 'laugh']],
      [[0, 'medium', 'warm', { gesture: 'pat' }], [2, 'close', 'laugh']],
      [[0, 'close', 'quiet'], [1, 'over', 'warm'], [2, 'close', 'dry']],
    ],
  },
  'night-inlap': {
    light: 'dusk', memory: 'warm',
    cuts: [
      [0, 'medium', 'plain', { gesture: 'reset' }], [1, 'close', 'warm'],
      [3, 'over', 'amused'], [5, 'close', 'proud'], [6, 'close', 'warm', { wait: 0.3 }], [8, 'two', 'plain'],
      [10, 'over', 'urgent'], [11, 'close', 'worried', { wait: 0.45 }],
    ],
    replies: [
      [[0, 'over', 'proud'], [2, 'close', 'amused'], [3, 'close', 'dry', { wait: 0.3 }]],
      [[0, 'close', 'quiet', { gesture: 'lookaway' }], [1, 'over', 'dry']],
    ],
  },
  'night-together': {
    light: 'day',
    cuts: [
      [0, 'over', 'warm'], [2, 'close', 'proud'], [4, 'over', 'amused'],
      [6, 'medium', 'plain', { gesture: 'steer' }], [7, 'over', 'urgent'],
      [9, 'you', 'plain'], [10, 'close', 'worried', { wait: 0.45 }],
    ],
    replies: [
      [[0, 'over', 'proud'], [2, 'close', 'dry']],
      [[0, 'close', 'worried'], [1, 'two', 'laugh']],
    ],
  },
  'night-alone': {
    light: 'grey',
    cuts: [
      [0, 'two', 'tired'], [2, 'close', 'worried'], [3, 'close', 'quiet', { gesture: 'lookaway' }],
      [4, 'medium', 'plain', { gesture: 'steer', wait: 0.6 }], [5, 'over', 'urgent'],
      [7, 'close', 'dry'], [9, 'over', 'quiet'],
    ],
    replies: [
      [[0, 'two', 'urgent', { gesture: 'point' }], [3, 'close', 'worried']],
      [[0, 'close', 'laugh'], [1, 'over', 'amused'], [2, 'close', 'quiet']],
    ],
  },
  'night-rota': {
    light: 'day', memory: 'laugh',
    cuts: [
      [0, 'close', 'proud'], [2, 'two', 'proud', phone], [3, 'insert', 'amused', phone],
      [5, 'close', 'proud'], [6, 'over', 'plain'], [7, 'close', 'warm'],
    ],
    replies: [
      [[0, 'close', 'amused'], [1, 'two', 'warm']],
      [[0, 'close', 'proud'], [1, 'over', 'dry']],
    ],
  },
  'night-six': {
    light: 'dusk',
    cuts: [
      [0, 'over', 'plain'], [2, 'close', 'quiet', { wait: 0.6 }],
      [3, 'two', 'tired'], [5, 'close', 'sad', { gesture: 'lookaway' }],
      [7, 'over', 'hard'], [8, 'close', 'dry'], [9, 'close', 'worried', { wait: 0.45 }],
    ],
    replies: [
      [[0, 'over', 'plain'], [1, 'close', 'hard'], [3, 'close', 'amused']],
      [[0, 'close', 'warm'], [2, 'close', 'sad', { wait: 0.6 }]],
    ],
  },
  'night-start': {
    light: 'dusk', memory: 'amused',
    cuts: [
      [0, 'over', 'proud'], [3, 'close', 'worried'], [4, 'two', 'urgent'],
      [5, 'close', 'dry'], [6, 'close', 'quiet', { wait: 0.5 }],
    ],
    replies: [
      [[0, 'two', 'warm', { gesture: 'steer' }], [1, 'close', 'amused']],
      [[0, 'close', 'proud'], [1, 'over', 'warm'], [2, 'close', 'laugh']],
    ],
  },
  'night-finish': {
    light: 'night', memory: 'warm',
    cuts: [
      [0, 'close', 'proud'], [2, 'medium', 'plain', { gesture: 'reset' }],
      [3, 'over', 'dry', { gesture: 'lookaway' }], [4, 'close', 'quiet', { wait: 0.55 }],
    ],
    replies: [
      [[0, 'close', 'warm'], [1, 'two', 'amused', { gesture: 'wave' }], [3, 'over', 'warm']],
      [[0, 'close', 'dry'], [1, 'over', 'laugh']],
    ],
  },
  'night-test': {
    light: 'day', memory: 'amused',
    cuts: [
      [0, 'over', 'warm'], [1, 'two', 'proud'], [2, 'over', 'amused', phone],
      [3, 'insert', 'proud', phone], [5, 'insert', 'amused', phone],
      [6, 'close', 'dry'], [7, 'close', 'warm', { wait: 0.55 }],
    ],
    replies: [
      [[0, 'close', 'proud'], [2, 'over', 'amused'], [4, 'close', 'warm']],
      [[0, 'insert', 'laugh', phone], [2, 'close', 'warm']],
    ],
  },
  'night-off': {
    light: 'night', memory: 'tired',
    cuts: [
      [0, 'two', 'plain'], [2, 'over', 'worried'], [3, 'close', 'quiet', { wait: 0.4 }],
      [4, 'close', 'hard'], [5, 'two', 'sad', { gesture: 'lookaway' }],
      [6, 'close', 'quiet', { wait: 0.85 }],
    ],
    replies: [
      [[0, 'close', 'warm', { wait: 0.75 }]],
      [[0, 'close', 'urgent'], [1, 'close', 'sad', { wait: 0.4 }]],
    ],
  },
};

function cut(who: CastId, text: string, cuts: Cut[]): Line[] {
  const sentences = breaths(text, 0);
  return cuts.flatMap(([from, shot, mood, action], i) => {
    const words = sentences.slice(from, cuts[i + 1]?.[0]).join(' ');
    return breaths(words).map((text, n) => ({ who, text, shot, mood, ...(n === 0 && action) }));
  });
}

export function nightScene(moment: Pick<StoryMoment, 'event' | 'text'>, who: CastId): { light: Light; beats: Beat[] } | undefined {
  const d = direction[moment.event.id];
  if (!d) return;
  const { event, text } = moment;
  const paragraph = text.endsWith(event.text) ? event.text : text;
  const recall = text.slice(0, -paragraph.length).trim();
  const beats: Beat[] = [];
  if (recall) {
    const memory: Cut[] = [[0, 'over', d.memory ?? 'plain']];
    // Repeat the thumb movement she learnt in the garage. At the test
    // she first tells us how many laps she got.
    const remembered = event.recall?.find((r) => r.text === recall);
    if (event.id !== 'night-off' && remembered?.when.chose?.['night-helmet']?.includes(1)) {
      const first = event.id === 'night-test' ? 1 : 0;
      memory[first] = [first, 'medium', 'warm', { gesture: 'pat' }];
      memory.push([first + 1, 'close', 'amused']);
    }
    beats.push(...cut(who, recall, memory));
  }
  let before: Line['shot'] | undefined;
  for (const line of cut(who, paragraph, d.cuts)) {
    // Let her get the phone out before going in for the photograph.
    if (line.prop && line.shot !== 'insert') beats.push({ who, act: 'take', prop: line.prop, shot: before === 'two' ? 'over' : 'two', secs: 1.35 });
    beats.push(line); before = line.shot;
  }
  return { light: d.light, beats };
}

export function nightReply(id: string, who: CastId, reply: string, answer: number): Line[] | undefined {
  const shots = direction[id]?.replies[answer];
  if (shots) return cut(who, reply, shots);
}
