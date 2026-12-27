import { ratingsFor } from '../career/DriverRatings';
import { helmetForDriver } from '../career/Identity';
import { DRIVER_PAGES, DRIVER_STORIES } from '../data/gridStories';
import { DRIVERS, getTeam, type Driver } from '../data/teams';
import { button, el } from './frontendKit';
import { driverPicture } from './people/Portrait';
import { teamLight } from './PeopleScreen';
import { card, framed, hero, meter, ordinal, plural } from './profileKit';

/**
 * One of the twenty invented drivers: who they are, what they are good at, and
 * how to race them. Career drivers have real names and a different page.
 */

/** What the AI drives with, in the words of somebody watching. */
const ABILITIES: { label: string; of: (d: Driver) => number }[] = [
  { label: 'Speed', of: (d) => d.skill },
  { label: 'Wheel to wheel', of: (d) => d.racecraft },
  { label: 'Few mistakes', of: (d) => d.consistency },
  { label: 'Rain', of: (d) => d.wetSkill },
  { label: 'Looking after tyres', of: (d) => d.tyreManagement },
  { label: 'Attacking', of: (d) => d.aggression },
];

export function buildDriverPage(body: HTMLElement, opts: { id: string; onDriver: (id: string) => void }): void {
  const d = DRIVERS.find((x) => x.id === opts.id)!;
  const team = getTeam(d.teamId);
  const words = DRIVER_PAGES[d.id];
  const mate = DRIVERS.find((x) => x.teamId === d.teamId && x.id !== d.id);

  const page = el('div', 'pf', body);
  const text = hero(page, {
    picture: framed(driverPicture(helmetForDriver(d.id), {
      suit: team.colour, accent: team.accent, number: d.raceNumber, alt: d.firstName + ' ' + d.lastName,
    })),
    colour: teamLight(team), number: d.raceNumber, tall: true,
  });
  el('p', 'pf-hero-line', text, DRIVER_STORIES[d.id]);
  const id = el('div', 'pf-id', text);
  const tag = el('span', 'pf-id-item', id);
  el('i', 'pf-swatch', tag);
  el('b', '', tag, team.name);
  el('span', 'pf-id-item', id, `${d.age} years old`);
  el('span', 'pf-id-item', id, 'From ' + d.nationality);
  el('span', 'pf-id-item', id, plural(d.experience, 'season'));
  el('span', 'pf-id-item', id, 'Rated ' + ratingsFor(d).rtg);
  el('blockquote', 'dp-quote', text, words.quote);

  const cols = el('div', 'pf-cols wide-left', page);
  const left = el('div', 'pf-stack', cols);
  const about = card(left, 'About ' + d.firstName);
  for (const p of words.about) el('p', 'pf-text', about, p);

  if (mate) {
    const next = card(left, 'Next door in the garage');
    const row = button('dp-mate', next, () => opts.onDriver(mate.id));
    row.setAttribute('aria-label', `${mate.firstName} ${mate.lastName}, teammate`);
    el('span', 'dp-mate-art', row).appendChild(framed(driverPicture(helmetForDriver(mate.id), {
      suit: team.colour, accent: team.accent, number: mate.raceNumber, crop: 'face',
    })));
    const side = el('span', 'dp-mate-text', row);
    el('b', '', side, mate.firstName + ' ' + mate.lastName);
    el('span', 'pf-small', side, 'Rated ' + ratingsFor(mate).rtg);
    el('p', 'pf-text', next, words.mate);
  }

  const right = el('div', 'pf-stack', cols);
  const beat = card(right, 'How to race ' + d.firstName);
  el('p', 'pf-text dp-beat', beat, words.beat);
  const good = card(right, 'What ' + d.firstName + ' is good at', 'Against the other nineteen drivers.');
  const list = el('div', 'dp-abilities', good);
  for (const a of ABILITIES) {
    const at = 1 + DRIVERS.filter((x) => a.of(x) > a.of(d) + 1e-9).length;
    meter(list, {
      label: a.label, value: 100 * (DRIVERS.length + 1 - at) / DRIVERS.length,
      word: at === 1 ? 'The best' : ordinal(at),
      tone: at <= 5 ? 'good' : at >= 15 ? 'bad' : 'mid',
    });
  }
}
