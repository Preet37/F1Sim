import './phone.css';
import { getCircuit } from '../data/tracks/circuits';
import type { Career } from '../career/Career';
import { ACCOUNTS, answersTo, feedOf, myMoment, myPost, postMine, type MyPost, type Picture, type Posted } from '../career/Feed';
import { MY_EFFECTS, type MyTone } from '../career/FeedMine';
import { circuitSvg } from './CircuitArt';
import { button, el } from './frontendKit';

/**
 * The player's phone: what eight people wrote after the last race, and one post
 * of their own before the next one. Read it, post, put it away. There is
 * nothing to like and nothing to scroll for.
 */

const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';

/** On the career page: the two loudest posts, and the way in. */
export function phoneTile(parent: HTMLElement, career: Career, open: () => void): void {
  const feed = feedOf(career), moment = myMoment(career), mine = myPost(career);
  if (!feed && !moment && !mine) return;
  const head = el('div', 'section-title', parent, 'Your phone');
  if (feed) el('span', 'section-count', head, feed.posts.length + ' posts about ' + getCircuit(feed.circuit).name);
  const tile = el('div', 'phonetile', parent);
  for (const p of (feed?.posts ?? []).filter((x) => !x.picture).slice(0, 2)) post(tile, career, p);
  const way = el('div', 'phonetile-way', tile);
  const next = getCircuit(career.currentCircuitId).name;
  el('div', 'phonetile-say', way, moment ? 'You have not posted anything before ' + next + '.'
    : mine ? 'Your post before ' + next + ' is out.' : 'The season is over.');
  button('btn', way, open).textContent = 'Open the phone';
}

/** The whole phone. `changed` is called when the player has posted. */
export function phonePage(body: HTMLElement, career: Career, changed: () => void): void {
  const phone = el('div', 'phone', body);
  const feed = feedOf(career);

  const read = el('section', 'phone-read', phone);
  if (feed) {
    el('h2', 'phone-head', read, 'After ' + getCircuit(feed.circuit).name);
    const list = el('div', 'phone-list', read);
    for (const p of feed.posts) post(list, career, p, feed.circuit);
  } else {
    el('h2', 'phone-head', read, 'No posts yet');
    el('p', 'phone-none', read, 'People will write about you after the first race of the season.');
  }

  const say = el('section', 'phone-say', phone);
  const paint = (): void => {
    say.textContent = '';
    const mine = myPost(career), moment = myMoment(career);
    const next = getCircuit(career.currentCircuitId).name;
    if (mine) { posted(say, career, mine, next); return; }
    if (!moment) { el('h2', 'phone-head', say, 'Nothing to post'); el('p', 'phone-none', say, 'The next race is a winter away.'); return; }
    el('h2', 'phone-head', say, 'Post one thing before ' + next);
    moment.choices.forEach((c, i) => {
      const b = button('phone-choice t-' + c.tone, say, () => {
        if (!postMine(career, i)) return;
        changed();
        paint();
      });
      el('span', 'phone-tone', b, MY_EFFECTS[c.tone].label);
      el('span', 'phone-text', b, c.text);
      moves(b, career, c.tone);
    });
  };
  paint();
}

/** What the player wrote, who answered, and what it did. */
function posted(say: HTMLElement, career: Career, mine: MyPost, next: string): void {
  const { player } = career.state;
  el('h2', 'phone-head', say, 'You posted before ' + next);
  const own = el('div', 'post mine', say);
  face(own, String(player.raceNumber), 'var(--team, #b3202a)');
  const words = el('div', 'post-words', own);
  el('div', 'post-name', words, player.firstName + ' ' + player.lastName);
  el('div', 'post-text', words, mine.text);
  moves(words, career, mine.tone);
  const answers = el('div', 'phone-answers', say);
  for (const a of answersTo(career.state, mine)) post(answers, career, a);
}

function moves(parent: HTMLElement, career: Career, tone: MyTone): void {
  const { effects, backer } = MY_EFFECTS[tone];
  const all = effects.map((e) => [e.label === 'Trust' ? (career.state.team ? 'Factory morale' : 'Team trust') : e.label === 'Fan rating' ? 'Fans' : e.label, e.value,
    e.label === 'Pressure' ? e.value < 0 : e.value > 0] as const);
  const row = el('span', 'phone-moves', parent);
  if (career.state.narrative.bonds?.backer !== undefined && backer) all.push(['Your backer', backer, backer > 0]);
  for (const [label, value, good] of all) el('span', good ? 'up' : 'down', row, `${label} ${value > 0 ? '+' : '−'}${Math.abs(value)}`);
}

function post(parent: HTMLElement, career: Career, p: Posted, circuit?: string): void {
  const account = ACCOUNTS[p.who];
  const item = el('article', 'post', parent);
  face(item, account.mark, account.tint);
  const words = el('div', 'post-words', item);
  el('div', 'post-name', words, account.name(career.state));
  el('div', 'post-about', words, account.about);
  if (p.picture) picture(words, p.picture, circuit);
  el('div', 'post-text', words, p.text);
}

function face(parent: HTMLElement, mark: string, tint: string): void {
  const f = el('div', 'post-face', parent, mark);
  f.style.setProperty('--tint', tint);
  f.setAttribute('aria-hidden', 'true');
}

function picture(parent: HTMLElement, of: Picture, circuit?: string): void {
  const frame = el('div', 'post-picture' + (of === 'circuit' ? ' drawn' : ''), parent);
  if (of === 'circuit') {
    if (circuit) frame.innerHTML = circuitSvg(getCircuit(circuit), { sectors: false, weight: 3.4 }); else frame.remove();
    return;
  }
  const img = document.createElement('img');
  img.alt = ''; img.width = 800; img.height = 450;
  img.src = base + 'assets/places/' + of + '.webp';
  img.onerror = () => { frame.remove(); };
  frame.append(img);
}
