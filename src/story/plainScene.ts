import './moments.css';
import { estimateSpeechMs } from '../audio/TeamRadio';
import { button, el } from '../ui/frontendKit';
import { CAST } from './cast';
import type { PlayScene, Speak } from './contracts';
import { allowed } from './only';
import type { Answer, Beat, Flag, Line } from './types';

/**
 * A scene with nothing but its words: who says it, what they say, and the
 * answers. It is here so that the story can be played without the sets and the
 * people, and it is what a device that cannot draw them gets.
 *
 * Lines go on by themselves. Enter, Space, a tap or A on a pad goes on sooner,
 * Escape goes to the next thing to answer, or to the end.
 */

export function plainScenes(app: HTMLElement, speak?: Speak): PlayScene {
  return (chapter, which, save, hold) => new Promise((resolve) => {
    const scene = chapter[which];
    if (!scene) { resolve([]); return; }
    const flags = new Set<Flag>(save.flags);
    const given: Flag[] = [];
    const root = el('div', 'plain-scene screen', app);
    root.dataset.light = scene.light;
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', scene.caption);
    el('div', 'plain-caption', root, scene.caption);
    const talk = el('div', 'plain-talk', root);
    talk.setAttribute('aria-live', 'polite');
    const foot = el('div', 'plain-foot', root);
    const skip = button('btn ghost', foot, () => { skipping = true; go(); });
    skip.textContent = 'Skip';
    const next = button('btn primary', foot, () => go());
    next.textContent = 'Next';

    let skipping = false;
    let goOn: (() => void) | null = null;
    const go = (): void => { const f = goOn; goOn = null; f?.(); };
    /** Until the time is up, or the player has had enough. */
    const wait = (ms: number): Promise<void> => new Promise((r) => {
      const timer = window.setTimeout(go, ms);
      goOn = () => { window.clearTimeout(timer); r(); };
    });
    const key = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      skip.click();
    };
    window.addEventListener('keydown', key, true);
    root.addEventListener('click', (e) => { if (!(e.target as HTMLElement).closest('button')) go(); });

    const met = new Set<string>();
    const inside = (role: string): string => (role.startsWith('Rory') ? role : role.charAt(0).toLowerCase() + role.slice(1));
    let last: Line | null = null;
    const write = (l: Line): void => {
      talk.replaceChildren();
      talk.classList.toggle('is-you', l.who === 'you');
      el('div', 'plain-who', talk, CAST[l.who].name + (met.has(l.who) || l.who === 'you' ? '' : ', ' + inside(CAST[l.who].role)));
      met.add(l.who);
      el('div', 'plain-line', talk, l.text);
    };
    const line = async (l: Line): Promise<void> => {
      if (!allowed(l.only, flags)) return;
      last = l;
      if (!skipping && l.wait) { talk.replaceChildren(); await wait(l.wait * 1000); }
      if (skipping) return;
      const voice = await speak?.(l).catch(() => null) ?? null;
      write(l);
      const playing = voice?.play();
      await wait((voice ? voice.seconds * 1000 : estimateSpeechMs(l.text) * 1.1) + 650);
      playing?.stop();
    };

    const ask = (answers: Answer[]): Promise<Answer> => new Promise((r) => {
      foot.hidden = true;
      // What is being answered stays up, also for somebody who skipped to it.
      if (last) write(last);
      const list = el('div', 'plain-answers', root);
      const say = answers.map((a) => {
        const b = button('plain-answer', list, () => { list.remove(); foot.hidden = false; r(a); });
        b.textContent = a.say;
        return b;
      });
      say[0].focus({ preventScroll: true });
    });

    const play = async (beats: readonly Beat[]): Promise<void> => {
      for (const b of beats) {
        if ('text' in b) await line(b);
        else if ('ask' in b && allowed(b.only, flags)) {
          skipping = false;
          const a = await ask(b.ask);
          // A second Escape was for the question, not for what is said back.
          skipping = false;
          for (const f of a.sets ?? []) { flags.add(f); given.push(f); }
          next.focus({ preventScroll: true });
          await play([{ who: 'you', text: a.say }, ...a.then]);
        }
      }
    };

    next.focus({ preventScroll: true });
    void (hold ?? Promise.resolve()).then(() => play(scene.beats)).then(() => {
      window.removeEventListener('keydown', key, true);
      root.remove();
      resolve(given);
    });
  });
}
