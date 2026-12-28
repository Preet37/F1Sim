import { getCircuit } from '../data/tracks/circuits';
import type { CareerState } from './CareerState';
import { saidThisSeason, type Said, type SaidKind } from './Said';
import { inner } from './Newsroom';
import { atCircuit } from './PressRoom';
import { roundPoints, sortedStandings, type RoundResult } from './Season';
import { ordinal, placeIn } from './story/facts';

/**
 * What is on Priya's screen.
 *
 * Twice she shows the player a piece of film: two minutes that she has cut to
 * lie, and three minutes that she has cut to tell the truth. Every picture in
 * both of them is a race that was run and every word is one the player said,
 * so there is nothing in here to write except the labels.
 */

export interface TapeFrame {
  /** Whose outline is behind it. */
  circuit?: string;
  /** Small, at the top: where and when. */
  label: string;
  line: string;
  /** The player's own words. */
  quote?: string;
}

/** Words that sound heartless over the wrong picture. Thanks and apologies do not. */
const CARELESS: ReadonlySet<SaidKind> = new Set(['boast', 'joke', 'mock', 'plain', 'promise', 'blame']);
const LOUDER: Record<string, number> = { boast: 5, joke: 4, mock: 3, promise: 2, blame: 1, plain: 0 };

const mateOf = (s: CareerState): string | undefined => s.world.tiers[s.tier].drivers
  .find((d) => d.teamId === s.teamId && d.id !== s.playerDriverId && !d.reserve && !d.retired)?.id;

export interface Edit { kind: 'mate' | 'crew' | 'plain'; race: RoundResult; quote?: Said }

/** The lie she could tell with this season so far. */
export function editOf(s: CareerState): Edit | null {
  const races = s.season.tiers[s.tier].results;
  if (races.length === 0) return null;
  const me = s.playerDriverId, mate = mateOf(s);
  const quotes = saidThisSeason(s).filter((q) => CARELESS.has(q.kind) && q.about === undefined)
    .sort((a, b) => LOUDER[b.kind] - LOUDER[a.kind] || b.round - a.round);
  const other = (r: RoundResult): Said | undefined => quotes.find((q) => q.round !== r.round + 1);
  const worst = races.slice().sort((a, b) => (placeIn(b, me) || 99) - (placeIn(a, me) || 99));
  const stopped = mate ? races.filter((r) => r.retired.includes(mate) && !r.retired.includes(me)).reverse() : [];
  for (const race of stopped) { const quote = other(race); if (quote) return { kind: 'mate', race, quote }; }
  for (const race of worst) { const quote = other(race); if (quote) return { kind: 'crew', race, quote }; }
  return { kind: 'plain', race: worst[0] };
}

const round = (r: number): string => 'Round ' + r;
const place = (p: number): string => (p > 0 ? `You finish ${ordinal(p)}.` : 'You do not finish.');

/** The piece of film that goes with a scene, or null for a scene without one. */
export function tapeFor(s: CareerState, scene: string): TapeFrame[] | null {
  if (scene === 'film-edit') return cutToLie(s);
  if (scene.startsWith('film-last-')) return lastCut(s, scene);
  return null;
}

function cutToLie(s: CareerState): TapeFrame[] | null {
  const e = editOf(s);
  if (!e) return null;
  const { name } = getCircuit(e.race.circuitId), label = `${name}. ${round(e.race.round + 1)}`;
  const mate = mateOf(s), teammate = s.world.tiers[s.tier].drivers.find((d) => d.id === mate)?.lastName ?? 'Your teammate';
  const scene = e.kind === 'mate' ? `${teammate} stops, and does not finish the race.` : `${place(placeIn(e.race, s.playerDriverId))} Later, your crew packs up.`;
  if (!e.quote) {
    return [{ circuit: e.race.circuitId, label, line: scene },
      { circuit: e.race.circuitId, label: 'The same picture', line: 'You walk past them with your bag, the other way.' },
      { label: 'What really happened', line: 'You were going to hold the door for them. That is the next picture. She had left it out.' }];
  }
  const q = e.quote;
  return [{ circuit: e.race.circuitId, label, line: scene },
    { circuit: e.race.circuitId, label: 'The same picture. Your voice over it', line: '', quote: q.text },
    { circuit: q.circuit, label: 'What really happened', line: `You did say it. You said it ${atCircuit(q.circuit)}, in round ${q.round}. The question was:`, quote: q.question }];
}

function lastCut(s: CareerState, scene: string): TapeFrame[] {
  const me = s.playerDriverId, ts = s.season.tiers[s.tier];
  const races = ts.results, at = (r: RoundResult): number => placeIn(r, me) || 99;
  const label = (r: RoundResult): string => `${getCircuit(r.circuitId).name}. ${round(r.round + 1)}`;
  const best = races.slice().sort((a, b) => at(a) - at(b))[0];
  const worst = races.slice().sort((a, b) => at(b) - at(a) || a.round - b.round)[0];
  const out: TapeFrame[] = [];
  const scored = roundPoints(s.tier, worst, me);
  out.push({ circuit: worst.circuitId, label: label(worst), line: `The worst of it. ${place(placeIn(worst, me))}` + (scored > 0 ? ' It was still worth points.' : '') });
  const quotes = saidThisSeason(s).filter((q) => q.about === undefined);
  const best2 = ['joke', 'own', 'promise', 'boast', 'crew', 'blame', 'plain', 'mock', 'kind'];
  const q = quotes.slice().sort((a, b) => best2.indexOf(a.kind) - best2.indexOf(b.kind) || b.round - a.round)[0];
  if (q) out.push({ circuit: q.circuit, label: `The press room, ${atCircuit(q.circuit)}`, line: `They ask: "${inner(q.question)}"`, quote: q.text });
  const radio = s.narrative.onRadio;
  if (radio && radio.year === s.season.year && radio.tier === s.tier) {
    out.push({ circuit: radio.circuit, label: `The radio, ${atCircuit(radio.circuit)}`, line: 'Only your voice, and the engine.', quote: radio.text });
  }
  if (at(best) < at(worst)) {
    const p = at(best);
    out.push({ circuit: best.circuitId, label: label(best), line: `The best of it. ${p === 1 ? 'You win.' : place(p)}` });
  }
  const table = sortedStandings(ts).findIndex((e) => e.driverId === me) + 1;
  const last = races[races.length - 1];
  out.push(scene === 'film-last-malcolm'
    ? { circuit: last.circuitId, label: `The last lap ${atCircuit(last.circuitId)}`, line: `Malcolm holds up his board. It says ${table}. That is where you finished the season. He holds it a little longer than he needs to.` }
    : { circuit: last.circuitId, label: `The last night ${atCircuit(last.circuitId)}`, line: `Number ${table} in the championship. You walk to the car park, and you do not know that anybody is filming.` });
  return out;
}
