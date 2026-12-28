import type { StoryFacts } from './facts';

/**
 * The names and numbers behind what somebody is saying.
 *
 * People in a career are recorded, and a name or a score in the middle of a sentence
 * cannot be. So they say "your rival", and this puts who that is on the screen beside
 * them, with the score. A scene lists the words it is about in `facts`, and like a word
 * in the text, one with nothing true to say keeps the scene from being played.
 */
export interface Slip { label: string; value: string }

/** More than this is a table, and nobody reads a table while somebody talks. */
const MOST = 3;

/** "4 to 3" as "You 4, Halvorsen 3". */
const score = (s: string, them: string): string => { const [a, b] = s.split(' to '); return `You ${a}, ${them} ${b}`; };

export function slipsFor(names: readonly string[], f: StoryFacts): Slip[] {
  const w = f.words, has = (...k: string[]): boolean => k.some((n) => names.includes(n) && !!w[n]);
  const out: Slip[] = [];
  const add = (label: string, value: string): void => { if (value) out.push({ label, value }); };

  if (has('aim', 'aimnow')) { add('You said you would', w.aim); add('So far', w.aimnow); }
  if (has('rival', 'rivalscore', 'rivalgap')) {
    add('Your rival', w.rival);
    if (has('rivalscore') && w.rivalscore !== '0 to 0') add('Races in front', score(w.rivalscore, w.rival));
    if (has('rivalgap')) add('Between you', w.rivalgap);
  }
  if (has('teammate', 'matescore', 'matescoreback')) {
    add('Your teammate', w.teammate);
    if (has('matescore', 'matescoreback') && w.matescore !== '0 to 0') add('Races in front', score(w.matescore, w.teammate));
  }
  if (has('oldmate')) add('Your old teammate', w.oldmate);
  // Somebody who has left. Saying goodbye to them without a name would be saying it to anybody.
  if (has('exrival')) add('Your old rival', w.exrival);
  if (has('exmate')) add('Your old teammate', w.exmate);
  if (has('bigteam')) add('The other team', w.bigteam);
  if (has('pos')) add('Today', 'P' + w.pos);
  if (has('sprint')) add('Sprint', 'P' + w.sprint);
  if (has('expected')) add('Expected', w.expected);
  if (has('table', 'points')) add('Championship', [has('table') && w.table && 'P' + w.table, w.points].filter(Boolean).join(', '));
  if (has('leader', 'gap') && w.leader && w.gap) add(w.table === '1' ? 'Ahead of ' + w.leader : 'Behind ' + w.leader, w.gap);
  if (has('cons')) add('The team', w.cons);
  if (has('lastpos', 'lastpoints', 'lastteam')) {
    add('Last season', [has('lastpos') && w.lastpos && 'P' + w.lastpos, has('lastpoints') && w.lastpoints, has('lastteam') && w.lastteam].filter(Boolean).join(', '));
  }
  if (has('lastcons')) add('The team last season', w.lastcons);
  if (has('best', 'bestat')) add('Best result', [w.best, w.bestat].filter(Boolean).join(', '));
  if (has('wins', 'podiums')) add('This season', [has('wins') && w.wins, has('podiums') && w.podiums].filter(Boolean).join(', '));
  if (has('dnfs')) add('This season', w.dnfs);
  if (has('starts', 'careerwins')) add('Your career', [w.starts && w.starts + ' races', w.careerwins].filter(Boolean).join(', '));
  if (has('leftraces')) add('To go', w.leftraces);
  return out.slice(0, MOST);
}
