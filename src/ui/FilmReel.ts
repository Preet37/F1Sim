import './reel.css';
import { inner } from '../career/Newsroom';
import type { TapeFrame } from '../career/Tape';
import { getCircuit } from '../data/tracks/circuits';
import { circuitSvg } from './CircuitArt';
import { button, el } from './frontendKit';

/**
 * A piece of film on a screen in a dark room.
 *
 * It runs by itself, slowly enough to read, and a press goes on to the next
 * picture. Nothing is said out loud here: what is on it are the player's own
 * races and the player's own words.
 */
export function playFilm(host: HTMLElement, frames: readonly TapeFrame[], title: string, done: () => void): () => void {
  const room = el('div', 'reel', host);
  const screen = el('div', 'reel-screen', room);
  screen.setAttribute('aria-live', 'polite');
  const picture = el('div', 'reel-picture', screen);
  const words = el('div', 'reel-words', screen);
  const strip = el('div', 'reel-strip', room);
  const marks = frames.map(() => el('i', 'reel-mark', strip));
  const row = el('div', 'reel-actions', room);
  const skip = button('btn ghost', row, () => finish());
  skip.textContent = 'Skip the film';
  const next = button('btn primary', row, () => show(at + 1));
  let at = -1, timer = 0, over = false;

  function finish(): void {
    if (over) return;
    over = true;
    window.clearTimeout(timer);
    done();
  }

  function show(i: number): void {
    window.clearTimeout(timer);
    if (i >= frames.length) { finish(); return; }
    at = i;
    const f = frames[i];
    marks.forEach((m, k) => { m.classList.toggle('gone', k < i); m.classList.toggle('on', k === i); });
    picture.innerHTML = f.circuit ? circuitSvg(getCircuit(f.circuit), { sectors: false, weight: 3.4 }) : '';
    words.replaceChildren();
    // Written again rather than changed, so that each picture fades in.
    const card = el('div', 'reel-card', words);
    el('div', 'reel-label', card, f.label);
    if (f.line) el('p', 'reel-line', card, f.line);
    if (f.quote) el('blockquote', 'reel-quote', card, '“' + inner(f.quote) + '”');
    const last = i === frames.length - 1;
    next.textContent = last ? 'Lights on' : 'Next';
    skip.hidden = last;
    // The last picture stays until the player has finished with it.
    if (!last) {
      const letters = f.label.length + f.line.length + (f.quote?.length ?? 0);
      const s = 3.2 + letters / 17;
      marks[i].style.setProperty('--for', s.toFixed(1) + 's');
      timer = window.setTimeout(() => show(i + 1), s * 1000);
    }
  }

  el('div', 'reel-title', screen, title);
  show(0);
  next.focus({ preventScroll: true });
  return () => { over = true; window.clearTimeout(timer); };
}
