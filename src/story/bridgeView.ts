import { button, el } from '../ui/frontendKit';
import type { BridgeCard } from './bridge';

/** The card in front of a chapter. `read` is over when the player has gone on; the card is then on its way out. */
export function layBridge(app: HTMLElement, card: BridgeCard): { read: Promise<void>; focus: () => void; close: () => void } {
  const root = el('div', 'bridge screen', app);
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', card.chapter);
  const box = el('div', 'bridge-box', root);
  el('div', 'bridge-n', box, card.chapter);
  el('h2', 'bridge-title', box, card.title);
  el('div', 'bridge-when', box, card.when);
  for (const l of card.lines) el('p', '', box, l);
  if (card.stands) el('div', 'bridge-stands', box, card.stands);
  let go!: () => void;
  const read = new Promise<void>((r) => { go = r; });
  const next = button('btn primary', box, () => leave());
  next.textContent = 'Continue';
  const key = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    leave();
  };
  const close = (): void => { window.removeEventListener('keydown', key, true); root.remove(); };
  const leave = (): void => {
    next.disabled = true;
    window.removeEventListener('keydown', key, true);
    root.classList.add('is-gone');
    window.setTimeout(close, 700);
    go();
  };
  return {
    read, close,
    // The scene behind it takes the keyboard when it is made. This takes it back.
    focus: () => { window.addEventListener('keydown', key, true); next.focus({ preventScroll: true }); },
  };
}
