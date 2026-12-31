import './story.css';
import type { Career } from '../career/Career';
import type { EffectNote, StoryMoment } from '../career/Events';
import { mainRival, teamsByPace, type GoalResult, type RaceGoal, type SeatOffer } from '../career/Goals';
import { findDriver, TIER_CAR } from '../career/World';
import { getDriver, getTeam } from '../data/teams';
import { el } from './frontendKit';
import { fullName, principalFor } from './people/Cast';
import { driverPicture, personPicture } from './people/Portrait';
import { helmetForDriver } from '../career/Identity';

/** The career screens that are about people: a conversation, a contract, a target. */

const hex = (c: number): string => '#' + (c >>> 0).toString(16).padStart(6, '0').slice(-6);

const ORDINAL = ['', '1st', '2nd', '3rd'];
const nth = (n: number): string => ORDINAL[n] ?? n + 'th';

/** Money as a person says it. */
export const money = (usd: number): string =>
  usd >= 1e6 ? '$' + (usd / 1e6).toFixed(usd % 1e6 === 0 || usd >= 1e7 ? 0 : 1) + 'M'
    : '$' + Math.round(usd / 1000) + 'k';

/** Where it happens. A scene may say; otherwise people are found where they work. */
export function placeOf(moment: StoryMoment): NonNullable<StoryMoment['place']> {
  if (moment.place) return moment.place;
  switch (moment.speaker.id) {
    case 'principal': case 'f1principal': case 'backer': return 'office';
    case 'producer': return 'paddock';
    case 'chauffeur': return 'road';
    case 'manager': return moment.phase === 'closing' ? 'office' : 'paddock';
    case 'journalist': case 'tabloid': return 'press';
    case 'mentor': return 'kart';
    case 'designer': return 'garage';
    default: return moment.phase === 'post' ? 'pitwall' : 'garage';
  }
}

/** What to call each place at the top of the page. */
export const PLACE_NAME: Record<NonNullable<StoryMoment['place']>, string> = {
  garage: 'Garage', paddock: 'Paddock', office: 'Office', pitwall: 'Pit lane', press: 'Press room', kart: 'Kart track', road: 'On the road', stop: 'Bus stop', carpark: 'Car park',
};

/**
 * A conversation: who, what they said, and what you say back.
 *
 * Their answer and what changed appear in the same place, so a choice and its
 * consequence are read together.
 */
export function buildStory(
  host: HTMLElement, moment: StoryMoment,
  onAnswer: (index: number) => { reply: string; notes: EffectNote[] },
): void {
  const team = getTeam(moment.speaker.teamId ?? '');
  const scene = el('div', 'talk', host);
  scene.style.setProperty('--team', hex(team.colour));
  scene.style.setProperty('--place', `url("${import.meta.env.BASE_URL}assets/places/${placeOf(moment)}.webp")`);

  const who = el('div', 'story-who', scene);
  const art = el('div', 'story-art', who);
  art.appendChild(personPicture(moment.speaker.portrait, { suit: team.colour, accent: team.accent }));
  const plate = el('div', 'story-plate', who);
  el('div', 'story-name', plate, moment.speaker.name);
  el('div', 'story-role', plate, moment.speaker.role);

  const talk = el('div', 'story-talk', scene);
  // What was said last time, so a story picked up races later still makes sense.
  if (moment.said) el('p', 'story-before', talk, moment.said);
  else if (moment.recap) el('p', 'story-before', talk, 'Before: ' + moment.recap);
  if (moment.slips.length > 0) {
    const slips = el('dl', 'story-slips', talk);
    for (const s of moment.slips) { const d = el('div', '', slips); el('dt', '', d, s.label); el('dd', '', d, s.value); }
  }
  el('div', 'story-line them', talk, moment.text);
  const choices = el('div', 'story-choices', talk);
  el('div', 'story-ask', choices, 'What do you say?');
  moment.choices.forEach((c, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'choice story-choice';
    el('span', 'choice-text', b, c.text);
    if (c.hint) el('span', 'choice-hint', b, c.hint);
    b.addEventListener('click', () => {
      const { reply, notes } = onAnswer(i);
      choices.remove();
      el('div', 'story-line me', talk, c.text);
      if (reply) el('div', 'story-line them', talk, reply);
      effectChips(talk, notes);
    });
    choices.appendChild(b);
  });
}

export function effectChips(host: HTMLElement, notes: readonly EffectNote[]): void {
  if (notes.length === 0) return;
  const row = el('div', 'story-effects', host);
  for (const n of notes) el('span', 'story-effect ' + (n.good ? 'good' : 'bad'), row, n.label);
}

// ---------------------------------------------------------------------------
// Targets for a race
// ---------------------------------------------------------------------------

/** What the team wants from the weekend. */
export function buildGoals(host: HTMLElement, goals: readonly RaceGoal[]): void {
  const list = el('div', 'goals', host);
  for (const g of goals) {
    const row = el('div', 'goal', list);
    el('span', 'goal-mark', row);
    el('span', 'goal-text', row, g.label);
  }
}

/** The same list afterwards. */
export function buildGoalResults(host: HTMLElement, goals: readonly GoalResult[]): void {
  const list = el('div', 'goals', host);
  for (const g of goals) {
    const row = el('div', 'goal ' + (g.met ? 'met' : 'missed'), list);
    el('span', 'goal-mark', row, g.met ? '✓' : '✕');
    el('span', 'goal-text', row, g.label);
    el('span', 'goal-out', row, g.met ? 'Done' : 'Missed');
  }
}

/** The driver this season is about, and how it stands between the two of you. */
export function buildRival(host: HTMLElement, career: Career): boolean {
  const s = career.state;
  const r = mainRival(s);
  const d = r && findDriver(s.world, r.driverId);
  if (!r || !d) return false;
  const team = getTeam(d.teamId);
  const card = el('div', 'rival', host);
  card.style.setProperty('--team', hex(team.colour));
  const face = el('div', 'rival-face', card);
  face.appendChild(driverPicture(helmetForDriver(d.id), { suit: team.colour, accent: team.accent, crop: 'face' }));
  const text = el('div', 'rival-text', card);
  el('div', 'rival-label', text, 'Your rival');
  el('div', 'rival-name', text, d.firstName + ' ' + d.lastName);
  el('div', 'rival-team', text, team.shortName);

  let you = 0; let them = 0;
  for (const res of s.season.tiers[s.tier].results) {
    const gone = new Set([...res.retired, ...(res.disqualified ?? [])]);
    const a = gone.has(s.playerDriverId) ? 99 : res.order.indexOf(s.playerDriverId) + 1;
    const b = gone.has(d.id) ? 99 : res.order.indexOf(d.id) + 1;
    if (a === b || a === 0 || b === 0) continue;
    if (a < b) you++; else them++;
  }
  const score = el('div', 'rival-score', card);
  el('div', 'rival-count', score, you + ' – ' + them);
  el('div', 'rival-label', score, 'ahead this season');
  return true;
}

// ---------------------------------------------------------------------------
// Offers for next season
// ---------------------------------------------------------------------------

/** Every seat on the table. Choosing one starts the winter. */
export function buildOffers(
  host: HTMLElement, career: Career, offers: readonly SeatOffer[], onPick: (o: SeatOffer) => void,
): void {
  const grid = el('div', 'offers', host);
  const world = career.state.world;
  for (const o of offers) {
    const team = getTeam(o.teamId);
    const rank = teamsByPace(world, o.tier).findIndex((t) => t.id === o.teamId) + 1;
    const of = world.tiers[o.tier].teams.length;
    const card = el('div', 'offer' + (o.tier !== career.tier ? ' up' : ''), grid);
    card.style.setProperty('--team', hex(team.colour));

    // Whoever runs the team makes the offer. If that is the player, nobody does.
    const boss = career.myTeam && o.teamId === career.state.teamId ? null : principalFor(o.teamId);
    const top = el('div', 'offer-top', card);
    const head = el('div', 'offer-head', top);
    el('span', 'offer-tier', head, TIER_CAR[o.tier].shortName);
    if (o.renewal) el('span', 'offer-tag', head, 'Your team');
    el('div', 'offer-team', top, team.name);
    if (boss) {
      el('div', 'offer-boss', top, fullName(boss));
      el('div', 'offer-post', top, 'Team principal');
      const art = el('div', 'offer-art', top);
      art.appendChild(personPicture(boss.portrait, { suit: team.colour, accent: team.accent }));
    }
    el('blockquote', 'offer-note', card, o.note + ' ' + o.target);

    const facts = el('div', 'offer-facts', card);
    const fact = (label: string, value: string): void => {
      const f = el('div', 'offer-fact', facts);
      el('div', 'offer-label', f, label);
      el('div', 'offer-value', f, value);
    };
    // The junior championships race identical cars, so a rank there means nothing.
    fact('Car', o.tier === 'F1' ? nth(rank) + ' fastest of ' + of : 'Same as everybody');
    fact('Your place', o.role);
    fact('Contract', o.years + (o.years === 1 ? ' year' : ' years'));
    fact('Pay', money(o.salaryUsd) + ' a year');
    const mate = world.tiers[o.tier].drivers
      .filter((d) => d.teamId === o.teamId && !d.reserve && !d.retired && d.id !== career.state.playerDriverId)
      .sort((a, b) => a.raceNumber - b.raceNumber)[0];
    if (mate) fact('Teammate', getDriver(mate.id).firstName + ' ' + mate.lastName);

    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn primary offer-go';
    b.textContent = o.renewal ? 'Stay' : 'Sign';
    b.setAttribute('aria-label', (o.renewal ? 'Stay with ' : 'Sign for ') + team.name);
    b.addEventListener('click', () => onPick(o));
    card.appendChild(b);
  }
}
