import './driver.css';
import { RATING_NAME, type DriverRatings, type RatingKey } from '../career/DriverRatings';
import { card, el, framed } from './profileKit';

/**
 * What the last race did to the player's ratings.
 *
 * Every number is `Career.ratingsReveal()`; nothing is worked out here.
 */
export interface RevealSpec {
  now: DriverRatings;
  previous: DriverRatings | null;
  caps: Record<RatingKey, number>;
  deltaPoints: Record<RatingKey, number>;
  /** The driver, drawn by whoever knows what they wear. */
  picture: HTMLElement;
  /** Team colour, behind the picture. */
  colour: string;
  /** What moved, and why, in sentences. */
  notes: readonly string[];
}

const ORDER: readonly RatingKey[] = ['pac', 'rac', 'foc', 'awa', 'exp'];

export function buildRatingsReveal(parent: HTMLElement, spec: RevealSpec): HTMLElement {
  const wrap = el('div', 'pf rv', parent);
  const art = el('div', 'rv-art', wrap);
  art.style.setProperty('--team', spec.colour);
  art.appendChild(framed(spec.picture));

  const box = card(wrap, '', '', 'rv-panel');
  const top = el('div', 'rv-top', box);
  el('div', 'rv-overall', top, String(spec.now.rtg));
  const text = el('div', 'rv-top-text', top);
  el('div', 'rv-top-name', text, 'Overall rating');
  const moved = spec.previous ? spec.now.rtg - spec.previous.rtg : 0;
  // Why comes first. At the foot of the card it was under the button on a laptop,
  // and it is the one line that says what the weekend did.
  if (spec.previous || spec.notes.length === 0) {
    el('div', 'rv-top-note', text, !spec.previous ? 'This is where you start.'
      : moved > 0 ? `Up ${moved} since you last looked.`
        : moved < 0 ? `Down ${-moved} since you last looked.` : 'No change since you last looked.');
  }
  for (const n of spec.notes) el('p', 'pf-text rv-note', text, n);

  const rows = el('div', 'rv-rows', box);
  ORDER.forEach((k, i) => {
    const now = spec.now[k];
    const by = spec.previous ? now - spec.previous[k] : 0;
    const row = el('div', 'rv-row', rows);
    row.style.setProperty('--i', String(i));
    el('span', 'rv-name', row, RATING_NAME[k]);
    if (by !== 0) el('span', 'rv-by ' + (by > 0 ? 'up' : 'down'), row, (by > 0 ? '+' : '−') + Math.abs(by));
    el('b', 'rv-value', row, String(now));
    const track = el('span', 'rv-track', row);
    el('i', '', track).style.width = now + '%';
    if (k !== 'exp' && spec.caps[k] > now) {
      const cap = el('u', '', track);
      cap.style.left = spec.caps[k] + '%';
      cap.title = 'The best you could become: ' + spec.caps[k];
    }
  });
  el('p', 'pf-small rv-key', box, 'The mark is the best you could become. One race is often less than a point, so it can take a few to show.');
  return wrap;
}
