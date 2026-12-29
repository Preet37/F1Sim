import './you.css';
import { button, el } from '../ui/frontendKit';

/**
 * The page before the first chapter: whose story this is.
 *
 * Everybody in it calls the driver Nineteen, and a player took that for somebody
 * else. So it starts with their own face and their own name, and says which part
 * of it has been written for them and which part has not.
 */
export interface You {
  /** The driver the player has made. Null: there is none yet. */
  name: { first: string; last: string } | null;
  /** Draws them in the team's colours. */
  draw: (at: HTMLElement) => void;
  voice: 'man' | 'woman' | 'off';
  setVoice: (v: 'man' | 'woman') => void;
}

export function layYou(body: HTMLElement, you: You): void {
  const page = el('div', 'you', body);
  const picture = el('div', 'you-picture', page);
  you.draw(picture);
  const text = el('div', 'you-text', page);
  el('div', 'you-who', text, 'You are');
  el('h2', 'you-name', text, you.name ? you.name.first + ' ' + you.name.last : 'The reserve driver');
  el('p', 'you-role', text, 'Reserve driver at Kestrel, the smallest team on the grid. Car number 19.');
  const part = (title: string, words: string): void => {
    const p = el('div', 'you-part', text);
    el('h3', '', p, title);
    el('p', '', p, words);
  };
  part('What has already happened', 'You learned to drive at Walt\'s kart track, next to a boy called Rory. Rory is a star now. You make the tea.');
  part('What is up to you', 'Everything you say, and every race you drive. People remember it. It changes what they say to you, what the paper writes and how the story ends.');
  part('Why nobody uses your name', 'Your engineer wants something short for the radio, so he calls you Nineteen.');
  const row = el('div', 'you-voice', text);
  el('span', 'you-voice-name', row, 'Your voice');
  const group = el('div', 'you-voices', row);
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'Your voice');
  const all = (['man', 'woman'] as const).map((v) => {
    const b = button('btn you-pick', group, () => { you.setVoice(v); press(v); });
    b.textContent = v === 'man' ? 'A man' : 'A woman';
    return [v, b] as const;
  });
  const press = (now: string): void => { for (const [v, b] of all) { b.classList.toggle('on', v === now); b.setAttribute('aria-pressed', String(v === now)); } };
  press(you.voice === 'woman' ? 'woman' : 'man');
}
