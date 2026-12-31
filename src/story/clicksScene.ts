import type { StoryMoment } from '../career/Events';
import { breaths } from './careerLines';
import type { Act, Beat, Line, Mood, Prop, Scene, Shot } from './types';

/**
 * Direct the same words the player would read. The opening varies with the
 * save. Count sentences only inside the fixed part, never across the join.
 * A cut can fall between two sentences the usual subtitle would run together.
 */
export function stageClicks(scene: Scene, moment: StoryMoment): Scene {
  const who = scene.there[0], question = scene.beats.at(-1)!;
  const join = moment.text.lastIndexOf(moment.event.text.split('{')[0]);
  if (join < 0) return scene;
  const before = moment.text.slice(0, join).trim();
  const beats: Beat[] = [];
  const speak = (words: string, shot: Shot, mood: Mood, extra: Partial<Line> = {}): void => {
    for (const [i, text] of breaths(words).entries()) {
      beats.push({ who, text, shot, mood, ...(i === 0 && extra) });
    }
  };
  const act = (act: Act['act'], shot: Shot, secs: number, prop?: Prop): void => {
    beats.push({ who, act, shot, secs, prop });
  };
  let words = breaths(moment.text.slice(join), 0);
  const say = (count: number, shot: Shot, mood: Mood, extra?: Partial<Line>): void =>
    speak(words.splice(0, count).join(' '), shot, mood, extra);
  const rest = (shot: Shot, mood: Mood): void => say(words.length, shot, mood);

  switch (scene.id) {
    case 'clicks-blue':
      scene.intercom = who;
      speak(before, 'wide', 'dry');
      say(2, 'over', 'plain');
      say(2, 'two', 'plain');
      say(2, 'close', 'amused');
      say(2, 'over', 'amused');
      say(1, 'close', 'quiet', { reaction: 'worried', wait: 0.35 });
      say(1, 'two', 'quiet');
      say(2, 'you', 'quiet', { radioClicks: true });
      act('point', 'two', 0.72);
      rest('close', 'urgent');
      break;
    case 'clicks-foot':
      scene.carrying = { who, prop: 'phone' };
      speak(before, 'two', 'dry');
      say(2, 'over', 'warm');
      say(2, 'close', 'proud');
      act('show', 'over', 0.85, 'phone');
      say(2, 'insert', 'plain', { prop: 'phone', radioClicks: true });
      say(1, 'close', 'worried');
      act('lookaway', 'close', 0.9);
      say(1, 'close', 'sad');
      rest('over', 'quiet');
      break;
    case 'clicks-impact':
      scene.carrying = { who, prop: 'trace' };
      speak(before, 'over', 'plain');
      say(3, 'close', 'hard');
      act('show', 'two', 0.85, 'trace');
      say(2, 'insert', 'hard', { prop: 'trace', reaction: 'hard' });
      say(1, 'you', 'hard');
      say(1, 'two', 'worried');
      say(2, 'over', 'quiet');
      rest('close', 'urgent');
      break;
    case 'clicks-thumb':
      scene.light = 'grey';
      speak(before, 'over', 'dry');
      say(2, 'two', 'warm');
      act('take', 'over', 1.9, 'phone');
      say(1, 'insert', 'worried', { prop: 'phone' });
      say(1, 'close', 'quiet', { wait: 0.38 });
      say(1, 'over', 'dry');
      rest('close', 'worried');
      break;
    case 'clicks-school':
    case 'clicks-key': {
      // Keep her hands below the frame until she gets to the result.
      const lap = moment.event.recall!.findIndex(r => r.text === before);
      if (lap < 0) return scene;
      const ending = words;
      words = breaths(before, 0);
      const won = lap === 0 || lap === 3;
      scene.carrying = { who, prop: won ? 'trophy' : 'phone' };
      scene.openingShot = 'close';
      scene.light = scene.id === 'clicks-school' ? 'day' : 'night';
      say(2, 'close', 'warm');
      if (lap === 0) say(1, 'close', 'worried', { radioClicks: true });
      if (lap === 1) say(2, 'close', 'worried', { radioClicks: true });
      if (lap === 0) say(3, 'close', 'urgent');
      if (lap === 1) {
        say(2, 'close', 'urgent');
        say(3, 'you', 'warm');
      }
      if (lap >= 2) say(lap === 2 ? 2 : 4, 'close', 'urgent');
      if (won) {
        act('show', 'two', 0.75, 'trophy');
        say(1, 'insert', 'proud', { prop: 'trophy' });
        rest('close', 'laugh');
      } else {
        act('show', 'over', 0.85, 'phone');
        say(1, 'insert', 'quiet', { prop: 'phone' });
        rest('close', 'proud');
      }
      words = ending;
      if (scene.id === 'clicks-school') {
        say(2, 'two', 'proud');
        say(2, 'over', 'warm');
        rest('close', 'amused');
      } else {
        say(3, 'two', 'tired');
        say(1, 'close', 'hard', { reaction: 'quiet' });
        say(1, 'you', 'quiet');
        say(1, 'over', 'dry');
        rest('close', 'warm');
      }
      break;
    }
    default: return scene;
  }
  scene.beats = [...beats, question];
  return scene;
}
