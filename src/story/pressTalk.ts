import { WELCOME } from '../career/MediaDay';
import { REPORTERS, type ReporterId } from '../career/Reporters';
import { pressRail } from './pressRail';
import { actorAt, MANNER, pressScene, type PressTalk } from './pressScene';
import { playStaged, type SceneOptions } from './ScenePlayer';
import type { Line } from './types';

/** Plays the questions over the rail. Ends when they have all been answered, or the player has walked away. */
export function playPress(app: HTMLElement, talk: PressTalk, options: SceneOptions): Promise<unknown> {
  let at = 0;
  const names = new Map((Object.keys(REPORTERS) as ReporterId[]).map((by) => [actorAt(by) as string, `${REPORTERS[by].name}, ${REPORTERS[by].outlet}`]));
  return playStaged(app, pressScene(talk), [], {
    ...options,
    ...(talk.room ? {} : { arrange: pressRail }),
    name: (id) => names.get(id),
    answered: (i) => {
      const { notes, last } = talk.answer(at++, i);
      const lines: Line[] = last ? [{ who: actorAt(last.by), text: last.text, shot: 'close', mood: MANNER[last.by] }] : [];
      if (talk.room && at === talk.questions.length) lines.push({ who: 'hanne', off: 'Press officer', text: WELCOME.close, shot: 'wide' });
      return { lines, notes };
    },
  });
}
