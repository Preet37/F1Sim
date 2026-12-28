import { REAL_ROSTER } from '../data/roster/index';
import { TEAMS } from '../data/teams';
import { CIRCUITS } from '../data/tracks/circuits';
import { slug, type Fill } from './phrases';

/**
 * The words that go in the holes and are not people: places, teams, parts, offences.
 *
 * What the game writes and what a person says are often two things. "Senna S — Turn 1"
 * is "the first corner", and a stewards' notice is "track limits". Both the recordings and
 * the sentences are made from these lists, so they cannot disagree.
 */

export const CIRCUIT_NAMES: ReadonlyMap<string, string> = new Map(CIRCUITS.map((c) => [c.id, ({
  bahrain: 'Bahrain', jeddah: 'Jeddah', monaco: 'Monaco', silverstone: 'Silverstone', redbullring: 'the Red Bull Ring',
  spa: 'Spa', zandvoort: 'Zandvoort', monza: 'Monza', suzuka: 'Suzuka', cota: 'Austin', interlagos: 'Interlagos',
} as Record<string, string>)[c.id] ?? c.name]));

/** Every team that has a car on some grid, by the name people use for it. */
export const TEAM_NAMES: ReadonlyMap<string, string> = new Map([
  ...TEAMS.map((t) => t.shortName),
  ...Object.values(REAL_ROSTER.tiers).flatMap((t) => t.teams.map((x) => x.shortName)),
].map((n) => [slug(n), n]));

const CORNER_WORDS: Readonly<Record<string, string>> = {
  'Senna S — Turn 1': 'the first corner', 'Variante del Rettifilo': 'the first chicane',
  'Variante della Roggia': 'the Roggia chicane', 'Variante Ascari': 'Ascari', 'Curva Parabolica': 'the Parabolica',
  'Curva di Lesmo 1': 'the first Lesmo', 'Curva di Lesmo 2': 'the second Lesmo', 'Bus Stop Chicane': 'the Bus Stop',
  'Grand Hotel Hairpin': 'the hairpin', 'Hairpin': 'the hairpin', 'Piscine Entry': 'the swimming pool',
  'Piscine Exit': 'the swimming pool', 'La Rascasse': 'Rascasse', 'Casino': 'Casino Square', 'Nouvelle Chicane': 'the chicane',
  'Tabac': 'Tabac', 'S Curves 1': 'the S curves', 'S Curves 2': 'the S curves', 'S Curves 3': 'the S curves',
  'S Curves 4': 'the S curves', 'Degner 1': 'Degner', 'Degner 2': 'Degner', 'Spoon Entry': 'Spoon', 'Spoon Exit': 'Spoon',
  'Final Curve': 'the last corner', '130R': 'one-thirty R', 'Dunlop Curve': 'the Dunlop curve',
  'Hans Ernst 1': 'the Hans Ernst chicane', 'Hans Ernst 2': 'the Hans Ernst chicane', 'Kumho': 'the Kumho corner',
  'Arie Luyendyk entry': 'the last corner', 'Arie Luyendykbocht': 'the last corner', 'The Loop': 'the Loop',
  'Farm Curve': 'Farm', 'Club': 'Club corner', 'Vale': 'Vale', 'Subida dos Boxes': 'the climb to the line',
  'Arquibancadas': 'the last corner', 'Juncao': 'Junção',
};

const WRITTEN: Readonly<Record<string, string>> = { 'one-thirty R': '130R' };

/** A corner, as somebody says it. Null for the stretch between two of them. */
export function cornerFill(name: string): Fill | null {
  if (!name) return null;
  const said = CORNER_WORDS[name] ?? name;
  const key = slug(said);
  // Race control writes in capitals, and the radio card undoes them all.
  proper ??= new Map(CIRCUITS.flatMap((c) => c.corners ?? []).map((c) => CORNER_WORDS[c.name] ?? c.name).map((n) => [slug(n), n]));
  const known = proper.get(key) ?? said;
  return { key, show: WRITTEN[known] ?? known };
}
let proper: Map<string, string> | undefined;

const numberWords = ('One Two Three Four Five Six Seven Eight Nine Ten Eleven Twelve Thirteen Fourteen Fifteen Sixteen '
  + 'Seventeen Eighteen Nineteen Twenty').split(' ');

export const CORNERS: readonly { circuit: string; key: string; text: string }[] = (() => {
  const seen = new Set<string>();
  const out: { circuit: string; key: string; text: string }[] = [];
  for (const c of CIRCUITS) {
    for (const { name } of c.corners ?? []) {
      const said = CORNER_WORDS[name] ?? name;
      const key = slug(said);
      const id = /^turn\d+$/.test(key) ? key : c.id + key;
      if (seen.has(id)) continue;
      seen.add(id);
      const turn = /^Turn (\d+)$/.exec(said);
      const n = turn ? Number(turn[1]) : 0;
      out.push({
        circuit: c.id, key,
        text: turn ? 'Turn ' + (n <= 20 ? numberWords[n - 1] : 'Twenty-' + numberWords[n - 21]) : said,
      });
    }
  }
  return out;
})();

/** What can break or wear, for the engineer. */
export const PARTS: readonly (readonly [string, string])[] = [
  'front wing', 'rear wing', 'floor', 'sidepod', 'suspension', 'engine', 'gearbox', 'fronts', 'rears',
].map((p) => [slug(p), p] as const);

export function partFill(part: string): Fill {
  const said = part.toLowerCase().replace(/\s*\([a-z]+\)\s*$/, '').replace(/^(front|rear) suspension$/, 'suspension')
    .replace('power unit', 'engine');
  return { key: slug(said), show: said };
}

const OFFENCES: readonly (readonly [RegExp, string])[] = [
  [/track limits/i, 'track limits'],
  [/speeding|pit lane speed/i, 'speeding in the pit lane'],
  [/causing a collision/i, 'causing a collision'],
  [/forcing/i, 'forcing a car off the track'],
  [/gaining/i, 'leaving the track and gaining a place'],
  [/position back|give.*back/i, 'not giving a place back'],
  [/overtaking under/i, 'overtaking behind the safety car'],
  [/delta/i, 'going too fast under the safety car'],
  [/not served|serve/i, 'not serving a penalty'],
  [/blue flag/i, 'ignoring blue flags'],
  [/moving|weaving|block/i, 'moving across under braking'],
];
const OTHER_OFFENCE = 'breaking the rules';

const FAILURES: readonly (readonly [RegExp, string])[] = [
  [/power unit|engine/i, 'engine failure'], [/gearbox/i, 'gearbox failure'], [/hydraulic/i, 'hydraulic failure'],
  [/overheat/i, 'the engine is too hot'], [/drive/i, 'we have lost drive'], [/fuel/i, 'we are out of fuel'],
];
const OTHER_FAILURE = 'we have a problem with the car';

export const WHYS: readonly (readonly [string, string])[] = [
  ...OFFENCES.map(([, t]) => t), OTHER_OFFENCE, ...FAILURES.map(([, t]) => t), OTHER_FAILURE,
].map((t) => [slug(t), t] as const);

const why = (t: string): Fill => ({ key: slug(t), show: t });

/** What a penalty was for, from the stewards' wording. */
export const offenceFill = (reason: string): Fill => why(OFFENCES.find(([r]) => r.test(reason))?.[1] ?? OTHER_OFFENCE);
export const failureFill = (cause: string): Fill => why(FAILURES.find(([r]) => r.test(cause))?.[1] ?? OTHER_FAILURE);

export const teamFill = (shortName: string): Fill => ({ key: slug(shortName), show: shortName });
export const circuitFill = (id: string): Fill => ({ key: id, show: CIRCUIT_NAMES.get(id) ?? id });
