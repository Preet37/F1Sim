import { F2_2026, F3_2026 } from '../../data/roster/junior';

/**
 * Who everybody is.
 *
 * ---------------------------------------------------------------------------
 * THE BUG THIS FILE EXISTS TO FIX
 * ---------------------------------------------------------------------------
 *
 * "why does it seem like the same person as the team principal for all the
 *  teams? that doesn't make sense."
 *
 * It did not, and it was worse than it looked. There were TWO faults stacked on
 * top of each other:
 *
 *   1. `Hud.principalSvg` drew one fixed silhouette — head, shoulders, headset,
 *      boom mic — and changed only the colour of the disc behind it. Eleven
 *      teams, one man.
 *   2. `Hud.PRINCIPALS` was keyed on the ids of the ten INVENTED teams this game
 *      shipped with — `apex`, `scuderia-rosso`, `meridian`. Career mode then
 *      replaced the grid with the real 2026 roster, whose ids are `mclaren`,
 *      `ferrari`, `red-bull`. Every lookup missed, every lookup fell through to
 *      the default, and every team's principal was literally named **"Pit
 *      wall"**. The player was not imagining the resemblance.
 *
 * So this file holds both halves — a name and a face — for every team in every
 * tier, and it never returns a shared fallback. An id it has never seen still
 * produces a specific person, because the alternative is how the bug happened.
 *
 * ---------------------------------------------------------------------------
 * WHY THE PRINCIPALS ARE INVENTED WHEN THE DRIVERS ARE REAL
 * ---------------------------------------------------------------------------
 *
 * `src/data/roster/` names the real 2026 grid, and the project's own rule
 * (documented there) is that it is the only module that names anything real. A
 * driver on an entry list is a matter of record. A team principal in this game
 * is something else: the press-conference system is going to put SENTENCES IN
 * THEIR MOUTH — opinions about your driving, about the board, about your
 * teammate — and attributing invented statements to a named living person is a
 * different act from listing them in a results table. It is also the one place
 * where getting it wrong is not a cosmetic problem.
 *
 * So the cast is fictional and the grid is real, and the two sit side by side
 * exactly as `teams.ts` and `roster/` already do.
 *
 * ONE LINE PER TEAM. If that call is ever reversed, it is eleven edits in the
 * table below and nothing else in the codebase has to move.
 */

export type PersonRole = 'principal' | 'journalist' | 'crew' | 'official' | 'guest';

/** The same number for the same words, every time. */
function hashOf(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 0x01000193);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  return (h ^ (h >>> 12)) >>> 0;
}

export interface Person {
  id: string;
  firstName: string;
  lastName: string;
  /** As it is printed under the name. Sentence case. */
  role: string;
  nationality: string;
  /** The picture of them, in `public/assets/people/`. */
  portrait: string;
}

export function fullName(p: Person): string {
  return p.firstName + ' ' + p.lastName;
}

// ===========================================================================
// The authored cast
// ===========================================================================

/**
 * A principal, as five facts and the handful of look fields that make them
 * themselves.
 *
 * The rest of the twenty-one comes off the hash of their id, which is what
 * keeps these entries down to a line each. Author what is characteristic, let
 * the generator do the proportions.
 */
interface CastEntry {
  first: string;
  last: string;
  nat: string;
  role?: string;
}

const cast = (first: string, last: string, nat: string, role?: string): CastEntry =>
  ({ first, last, nat, role });

/** The eleven Formula 1 principals. Each has a picture of their own. */
const F1_CAST: Readonly<Record<string, CastEntry>> = {
  mclaren: cast('Duncan', 'Reith', 'United Kingdom'),
  ferrari: cast('Giulia', 'Ranieri', 'Italy'),
  'red-bull': cast('Wolfgang', 'Reiter', 'Austria'),
  mercedes: cast('Katrin', 'Vosseler', 'Germany'),
  'aston-martin': cast('Miles', 'Fenwick', 'United Kingdom'),
  williams: cast('Siân', 'Merrick', 'United Kingdom'),
  'racing-bulls': cast('Matteo', 'Ferrante', 'Italy'),
  audi: cast('Lena', 'Brunner', 'Switzerland'),
  alpine: cast('Théo', 'Marchand', 'France'),
  haas: cast('Dale', 'Ostrander', 'United States'),
  cadillac: cast('Marisol', 'Vega', 'United States'),
};

/**
 * The ten invented teams the game shipped with.
 *
 * Still reachable: Quick Race runs them, and a save made before career mode
 * installed the real grid still has them in it. The names are the ones that
 * were already in `Hud.ts`, because a player who has been racing for Apex for a
 * month should not find that Marco Vidal has been replaced by a stranger.
 */
const LEGACY_CAST: Readonly<Record<string, CastEntry>> = {
  apex: cast('Marco', 'Vidal', 'Italy'),
  'scuderia-rosso': cast('Elena', 'Brambilla', 'Italy'),
  meridian: cast('Tom', 'Ashcroft', 'United Kingdom'),
  albion: cast('Rhys', 'Gallagher', 'Ireland'),
  aurora: cast('Ingrid', 'Sandell', 'Sweden'),
  vantage: cast('Cato', 'Brenner', 'Norway'),
  northstar: cast('Dana', 'Whitlock', 'United States'),
  lumen: cast('Sofia', 'Reyes', 'Mexico'),
  kestrel: cast('Anders', 'Vike', 'Denmark'),
  brava: cast('Nino', 'Carbone', 'Italy'),
};

// ===========================================================================
// The generator, for everybody who is not in the table
// ===========================================================================

/**
 * Names for the people nobody wrote down.
 *
 * Thirty-two team ids exist across three tiers, more arrive whenever somebody
 * edits a roster, and a career invents teams of its own. Authoring a principal
 * for every one of them is a job nobody would keep up with, and the failure mode
 * of not doing it is the bug at the top of this file. So there is a generator,
 * and it is the DEFAULT rather than the exception.
 *
 * The pools are deliberately international and deliberately ordinary. Nothing
 * here is drawn from a list of real motorsport figures; they are the kind of
 * names a phone book is full of, which is the point — a principal called
 * "Storm Blackwood" tells the player they are reading generated text.
 */
export const WOMEN: readonly string[] = [
  'Adele', 'Alba', 'Anouk', 'Beatriz', 'Camille', 'Cecilia', 'Delphine', 'Emiko',
  'Esther', 'Farida', 'Gabriela', 'Hana', 'Helena', 'Ines', 'Joanna', 'Katja',
  'Lena', 'Lucia', 'Margot', 'Maya', 'Nadia', 'Nuria', 'Paula', 'Renata', 'Sanne',
  'Silvia', 'Simone', 'Sofia', 'Tessa', 'Valerie', 'Yuki', 'Zara',
];

export const MEN: readonly string[] = [
  'Adrian', 'Anders', 'Arne', 'Bruno', 'Carlos', 'Damien', 'Dario', 'Eduardo',
  'Elias', 'Enzo', 'Fabien', 'Felix', 'Gerrit', 'Gustav', 'Ignacio', 'Ivo',
  'Jasper', 'Jonas', 'Karel', 'Kwame', 'Lars', 'Laurent', 'Leon', 'Magnus',
  'Malik', 'Mateo', 'Nils', 'Olivier', 'Otto', 'Pieter', 'Rafael', 'Ravi', 'Ruben',
  'Stefan', 'Takumi', 'Thomas', 'Tomas', 'Viktor',
];

const FAMILY = [
  'Abrahams', 'Almeida', 'Andersen', 'Baptista', 'Barros', 'Bergqvist',
  'Blomqvist', 'Bocelli', 'Brandt', 'Caldeira', 'Castellan', 'Chevalier',
  'Cortese', 'Dahlberg', 'Delacroix', 'Doorn', 'Duarte', 'Eriksen', 'Falkner',
  'Ferreira', 'Fontaine', 'Gallardo', 'Garnier', 'Haugen', 'Hendriks',
  'Herrera', 'Ibarra', 'Janssen', 'Kaufmann', 'Keresztes', 'Kirchner',
  'Kovacs', 'Laurens', 'Lindholm', 'Maartens', 'Marchetti', 'Mbeki',
  'Molnar', 'Moreau', 'Nakamura', 'Navarro', 'Nordin', 'Okafor', 'Olsen',
  'Pereira', 'Petrova', 'Quintana', 'Reinholt', 'Ricci', 'Rosales', 'Sandberg',
  'Schuurman', 'Serrano', 'Sorensen', 'Steenkamp', 'Tavares', 'Terzi',
  'Vanhoutte', 'Varga', 'Vasilev', 'Verhoeven', 'Vicente', 'Vondracek',
  'Wagner', 'Weiss', 'Wijnand', 'Zaman', 'Zielinski',
];

/**
 * A name for an id.
 *
 * Two independent draws off the same hash, decorrelated by different constants,
 * so `dams-f2` and `hitech-f2` do not both come out as Nils somebody.
 */
function generatedName(id: string, portrait: string): { first: string; last: string } {
  const h = hashOf(id);
  const given = isWoman(portrait) ? WOMEN : MEN;
  return {
    first: given[h % given.length],
    last: FAMILY[hashOf(id + ' family') % FAMILY.length],
  };
}

// ===========================================================================
// Faces
// ===========================================================================

/** Pictures anybody without one of their own can be cast from. */
export const FACES: readonly string[] = [
  'm1', 'f1', 'm2', 'f2', 'm3', 'f3', 'm4', 'f4', 'm5', 'f5', 'm6', 'f6',
  'm7', 'f7', 'm8', 'f8', 'm9', 'f9', 'm10', 'f10', 'm11', 'm12',
];

/** The invented teams, cast to match how their principals were written. */
const LEGACY_FACES: Readonly<Record<string, string>> = {
  apex: 'm1', 'scuderia-rosso': 'f6', meridian: 'm2', albion: 'm3', aurora: 'f1',
  vantage: 'm4', northstar: 'f8', lumen: 'f5', kestrel: 'm9', brava: 'm7',
};

/** In roster order, so that no two junior teams are ever run by the same face. */
const JUNIOR_TEAMS = [...F3_2026.teams, ...F2_2026.teams].map((t) => t.id);

export function isWoman(portrait: string): boolean {
  return /^f\d/.test(portrait);
}

function faceFor(teamId: string): string {
  const i = JUNIOR_TEAMS.indexOf(teamId);
  return FACES[(i >= 0 ? i : hashOf(teamId)) % FACES.length];
}

// ===========================================================================
// The lookups
// ===========================================================================

const PRINCIPAL_CACHE = new Map<string, Person>();

/**
 * The person who runs a team.
 *
 * NEVER returns a shared fallback and never returns undefined. Whatever id is
 * handed in — a real team, an invented one, a team the player created for My
 * Team, an id from a save file written by a version that has not been built yet
 * — a specific principal comes back. That is the property whose absence
 * produced eleven identical "Pit wall" principals, and it is worth more than
 * any amount of authored detail.
 */
export function principalFor(teamId: string): Person {
  const hit = PRINCIPAL_CACHE.get(teamId);
  if (hit) return hit;

  const real = Object.hasOwn(F1_CAST, teamId);
  const entry = real ? F1_CAST[teamId] : Object.hasOwn(LEGACY_CAST, teamId) ? LEGACY_CAST[teamId] : undefined;
  const id = 'principal:' + teamId;
  let p: Person;
  if (entry) {
    p = {
      id,
      firstName: entry.first,
      lastName: entry.last,
      role: entry.role ?? 'Team principal',
      nationality: entry.nat,
      portrait: real ? teamId : LEGACY_FACES[teamId],
    };
  } else {
    const portrait = faceFor(teamId);
    const n = generatedName(id, portrait);
    p = {
      id,
      firstName: n.first,
      lastName: n.last,
      role: 'Team principal',
      // Unknown, and honestly so: the plate falls back to the FIA code rather
      // than claiming a nationality nobody wrote down.
      nationality: '',
      portrait,
    };
  }
  PRINCIPAL_CACHE.set(teamId, p);
  return p;
}

/**
 * The principal's name, for a byline.
 *
 * A DROP-IN for `Hud.principalOf`, with the same signature and the same return
 * type, so the two call sites in `Hud.ts` and `StrategyScreen.ts` are a one-line
 * import change each. It differs in exactly one way: it is never "Pit wall".
 */
export function principalNameOf(teamId: string): string {
  return fullName(principalFor(teamId));
}

const PERSON_CACHE = new Map<string, Person>();

/**
 * Anybody else: a journalist, a marshal, a photographer, a mechanic.
 *
 * Same contract as `principalFor` — deterministic from the id, cached, never
 * stored in a save, never shared between two ids.
 */
export function personFor(id: string, role: PersonRole = 'guest', face?: string): Person {
  const key = role + ':' + id;
  const hit = PERSON_CACHE.get(key);
  if (hit) return hit;
  const portrait = face ?? FACES[hashOf(key) % FACES.length];
  const n = generatedName(key, portrait);
  const p: Person = {
    id: key,
    firstName: n.first,
    lastName: n.last,
    role: ROLE_TITLES[role],
    nationality: '',
    portrait,
  };
  PERSON_CACHE.set(key, p);
  return p;
}

const ROLE_TITLES: Readonly<Record<PersonRole, string>> = {
  principal: 'Team principal',
  journalist: 'Paddock press',
  crew: 'Race team',
  official: 'Race control',
  guest: 'Paddock',
};

/**
 * A room full of journalists.
 *
 * The outlets are invented, for the same reason the sponsors in
 * `docs/CAREER_MODE.md` are: a masthead is a wordmark. They are also written to
 * sound like the trade rather than like a newspaper — a press room is wire
 * services, a handful of specialist sites and two broadcasters, and it is the
 * one detail that makes the room read as a paddock rather than as a town hall.
 */
const OUTLETS = [
  'Pitlane Wire', 'Apex Report', 'Racing Digest', 'The Slipstream',
  'Grid Report', 'Chicane', 'Motor Weekly', 'Sector Three', 'Paddock Notes',
  'Full Course', 'Undercut', 'The Long Run',
];

export interface Journalist extends Person {
  outlet: string;
}

export function journalistsFor(seed: string, count: number): Journalist[] {
  const out: Journalist[] = [];
  for (let i = 0; i < count; i++) {
    // One after another round the pool, so nobody sits in two seats at once.
    const face = FACES[(hashOf(seed) + i) % FACES.length];
    const p = personFor(seed + ':press:' + i, 'journalist', face);
    out.push({ ...p, outlet: OUTLETS[hashOf(p.id) % OUTLETS.length] });
  }
  return out;
}
