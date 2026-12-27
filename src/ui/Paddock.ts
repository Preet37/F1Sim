import './paddock.css';
import { ratingsFor } from '../career/DriverRatings';
import { helmetForDriver } from '../career/Identity';
import { DRIVER_STORIES, TEAM_STORIES } from '../data/gridStories';
import { DRIVERS, TEAMS, type Driver, type Team } from '../data/teams';
import { button, el } from './frontendKit';
import { fullName, principalFor } from './people/Cast';
import { driverPicture, personPicture } from './people/Portrait';
import { framed, ordinal } from './profileKit';

/**
 * The paddock: one team at a time, its car on the stage, and the people in it.
 *
 * This builds the page and reports which team is showing. The car belongs to
 * `main.ts`, which is what knows when a screen is torn down and is therefore the
 * only safe place to give a graphics context back.
 */

/** What a car is good at. Every one of these is a number the physics uses. */
const STRENGTHS: { label: string; of: (t: Team) => number }[] = [
  { label: 'Straights', of: (t) => t.performance.powerMult / t.performance.dragMult },
  { label: 'Corners', of: (t) => t.performance.downforceMult * 0.6 + t.performance.mechanicalGripMult * 0.4 },
  { label: 'Looking after tyres', of: (t) => -t.performance.tireWearMult },
  { label: 'Reaching the finish', of: (t) => -t.performance.failureRate },
  { label: 'Pit stops', of: (t) => -t.performance.pitCrewTimeS },
];

export function hexColour(colour: number): string {
  return '#' + colour.toString(16).padStart(6, '0');
}

/** A pale team colour needs a darker nameplate behind white type. */
function isLight(colour: number): boolean {
  const r = (colour >> 16) & 255, g = (colour >> 8) & 255, b = colour & 255;
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.55;
}

/** Drivers for a team, in race-number order. */
const driversFor = (teamId: string): Driver[] =>
  DRIVERS.filter((d) => d.teamId === teamId).sort((a, b) => a.raceNumber - b.raceNumber);

/** Roughly how quick a car is, weighting each multiplier by the lap time in it. */
function strengthOf(t: Team): number {
  const p = t.performance;
  return p.powerMult * 1.0 + p.downforceMult * 0.9 + p.mechanicalGripMult * 0.7
    - p.dragMult * 0.45 - p.tireWearMult * 0.3 - p.failureRate * 1.2;
}

/** The field, quickest car first: the order the paddock walks in. */
export const PADDOCK_ORDER: Team[] = [...TEAMS].sort((a, b) => strengthOf(b) - strengthOf(a));

export interface PaddockOptions {
  /** Who the player is in a quick race. */
  driverId: string;
  /** The player wants to race as somebody else. */
  onDriver: (id: string) => void;
  /** The player wants to read about somebody. */
  onRead: (id: string) => void;
  /** The team to open on, when that is not the player's. */
  teamId?: string;
  /** Called whenever the shown team changes, once on build included. The stage fits its livery. */
  onShow?: (team: Team) => void;
}

export interface PaddockHandle {
  /** Steps the shown team by `delta` places, wrapping at both ends. */
  step(delta: number): void;
  /** The team currently on the stage. */
  current(): Team;
}

export function buildPaddock(parent: HTMLElement, opts: PaddockOptions): PaddockHandle {
  const order = PADDOCK_ORDER;
  let driverId = opts.driverId;
  let index = Math.max(0, order.findIndex((t) => (opts.teamId ? t.id === opts.teamId : driversFor(t.id).some((d) => d.id === driverId))));

  const root = el('div', 'showcase', parent);
  // Room for the car on the layouts where it is a band across the top.
  el('div', 'showcase-spacer', root).setAttribute('aria-hidden', 'true');
  const show = el('div', 'pk', root);

  const strip = el('div', 'pk-strip', root);
  const tabs = order.map((team, i) => {
    const b = button('pk-tab', strip, () => go(i));
    b.style.setProperty('--team', hexColour(team.colour));
    el('span', 'pk-tab-name', b, team.shortName);
    return b;
  });

  const draw = (): void => {
    const team = order[index];
    const story = TEAM_STORIES[team.id];
    const boss = principalFor(team.id);
    root.style.setProperty('--team', hexColour(team.colour));
    parent.style.setProperty('--team', hexColour(team.colour));
    show.replaceChildren();

    const head = el('div', 'pk-head', show);
    const plate = el('div', 'nameplate' + (isLight(team.colour) ? ' on-light' : ''), head);
    el('span', 'nameplate-name', plate, team.name);
    if (story) el('p', 'pk-about', head, story.about);

    const row = el('div', 'pk-row', show);

    // --- The boss ---
    const card = el('section', 'pk-boss', row);
    el('div', 'pk-boss-art', card).appendChild(
      framed(personPicture(boss.portrait, { suit: team.colour, accent: team.accent })));
    const words = el('div', 'pk-words', card);
    if (story) el('blockquote', 'pk-quote', words, story.quote);
    el('div', 'pk-name', words, fullName(boss));
    el('div', 'pk-small', words, 'Team principal');

    // --- The two drivers ---
    for (const d of driversFor(team.id)) {
      const mine = d.id === driverId;
      const box = el('section', 'pk-driver' + (mine ? ' on' : ''), row);
      el('div', 'pk-driver-art', box).appendChild(framed(
        driverPicture(helmetForDriver(d.id), { suit: team.colour, accent: team.accent, number: d.raceNumber })));
      const text = el('div', 'pk-words', box);
      el('div', 'pk-name', text, d.firstName + ' ' + d.lastName);
      el('div', 'pk-small', text, `${d.nationality}, ${d.age}. Rated ${ratingsFor(d).rtg}`);
      el('p', 'pk-line', text, DRIVER_STORIES[d.id]);
      const acts = el('div', 'pk-acts', text);
      const pick = button('pk-pick' + (mine ? ' on' : ''), acts, () => {
        driverId = d.id;
        opts.onDriver(d.id);
        draw();
        show.querySelector<HTMLElement>('.pk-pick.on')?.focus();
      });
      pick.textContent = mine ? 'Your driver' : 'Race as ' + d.firstName;
      pick.setAttribute('aria-pressed', String(mine));
      const read = button('pk-pick', acts, () => opts.onRead(d.id));
      read.textContent = 'Profile';
      read.setAttribute('aria-label', 'Profile of ' + d.firstName + ' ' + d.lastName);
    }

    // --- The car, against the other nine ---
    const car = el('section', 'pk-car', row);
    el('h2', 'pk-name', car, 'The car');
    for (const s of STRENGTHS) {
      const mine = s.of(team);
      const place = 1 + order.filter((t) => s.of(t) > mine + 1e-9).length;
      const line = el('div', 'pk-stat', car);
      el('span', '', line, s.label);
      const track = el('span', 'pk-track', line);
      el('span', '', track).style.width = Math.round(100 * (order.length + 1 - place) / order.length) + '%';
      el('b', '', line, place === 1 ? 'Best' : ordinal(place));
    }

    tabs.forEach((b, i) => {
      b.classList.toggle('on', i === index);
      b.setAttribute('aria-current', String(i === index));
    });
    // The strip only. Asking for the tab itself would scroll a short page past the team.
    strip.scrollLeft = tabs[index].offsetLeft - (strip.clientWidth - tabs[index].offsetWidth) / 2;
    opts.onShow?.(team);
  };

  const go = (next: number): void => {
    index = ((next % order.length) + order.length) % order.length;
    draw();
  };
  draw();

  return { step: (delta) => go(index + delta), current: () => order[index] };
}
