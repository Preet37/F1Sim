import './frontPage.css';
import { el } from '../ui/frontendKit';
import { PAPER_NAME, type FrontPage } from './frontPages';

/** Lays a front page on the table. */
export function layPaper(body: HTMLElement, page: FrontPage): void {
  const table = el('div', 'paper-table', body);
  const sheet = el('article', 'paper', table);
  sheet.setAttribute('aria-label', PAPER_NAME + ', front page');
  const head = el('div', 'paper-head', sheet);
  el('div', 'paper-name', head, PAPER_NAME);
  el('div', 'paper-day', head, page.day);
  el('h2', 'paper-headline', sheet, page.headline);
  const cols = el('div', 'paper-body', sheet);
  const figure = el('figure', 'paper-photo', cols), frame = el('div', 'paper-frame', figure);
  const img = document.createElement('img');
  img.alt = ''; img.width = 640; img.height = 360;
  img.src = ((import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/') + page.photo;
  img.onerror = () => { frame.remove(); };
  frame.append(img);
  el('figcaption', '', figure, page.caption);
  if (page.aside) {
    const aside = el('aside', 'paper-aside', figure);
    el('h3', '', aside, page.aside.headline);
    el('p', '', aside, page.aside.text);
  }
  const text = el('div', 'paper-text', cols);
  for (const p of page.pieces) el('p', '', text, p);
  el('div', 'paper-by', text, 'Hanne Lund');
  el('div', 'paper-foot', sheet, page.foot);
}
