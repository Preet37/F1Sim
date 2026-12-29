import { CHAPTERS, GAP_AT_START, SEASON_TWO } from './index';
import type { MomentResult, StorySave } from './contracts';
import { gapAfter } from './season';
import type { Flag } from './types';

/**
 * The story on disk: one, under its own key. Careers and settings are not touched.
 *
 * Besides where the story is now, it keeps how it stood at the start of every
 * chapter, so that any of them can be played again.
 */

const KEY = 'f1sim.story';

/** The best anybody has done in a chapter, for the list. */
export interface Best { goal: boolean; extra: boolean[]; place: number | null }

export interface StoryFile {
  version: 1;
  /** The story being played. */
  save: StorySave;
  /** The story as it was when each chapter began. */
  starts: StorySave[];
  best: (Best | null)[];
}

const memory: { text: string | null } = { text: null };

export const newSave = (): StorySave => ({
  version: 1, chapter: 0, stage: 'before', flags: [], points: 0, gap: GAP_AT_START, places: [],
});

export const newStory = (): StoryFile => ({ version: 1, save: newSave(), starts: [newSave()], best: CHAPTERS.map(() => null) });

const isSave = (s: unknown): s is StorySave => {
  const x = s as StorySave | null;
  return !!x && x.version === 1 && Number.isInteger(x.chapter) && x.chapter >= 0 && x.chapter < CHAPTERS.length
    && ['before', 'moment', 'after', 'coda', 'done'].includes(x.stage) && Array.isArray(x.flags) && x.flags.every((f) => typeof f === 'string')
    && Number.isFinite(x.points) && Number.isFinite(x.gap) && Array.isArray(x.places);
};

/** The story that is on this device, or null when there is none, or none that can be read. */
export function loadStory(): StoryFile | null {
  let text = memory.text;
  try { text = window.localStorage.getItem(KEY) ?? text; } catch { /* Blocked. What is in memory will do. */ }
  if (!text) return null;
  try {
    const f = JSON.parse(text) as StoryFile;
    if (f.version !== 1 || !isSave(f.save)) return null;
    const starts = Array.isArray(f.starts) ? f.starts.filter(isSave) : [];
    const file: StoryFile = {
      version: 1, save: f.save, starts: starts.length ? starts : [newSave()],
      best: CHAPTERS.map((_, i) => (Array.isArray(f.best) ? f.best[i] ?? null : null)),
    };
    // It was finished when there was one season. There are two now, and the next chapter is open.
    if (file.save.stage === 'done' && file.save.chapter === SEASON_TWO - 1) turnPage(file);
    return file;
  } catch {
    return null;
  }
}

export function keepStory(file: StoryFile): void {
  memory.text = JSON.stringify(file);
  try { window.localStorage.setItem(KEY, memory.text); } catch { /* Full or blocked. It lasts until the page is closed. */ }
}

/** Whether a chapter can be opened: every one before it has been finished. */
export const unlocked = (f: StoryFile, chapter: number): boolean => chapter < f.starts.length;
export const finished = (f: StoryFile, chapter: number): boolean =>
  chapter < f.save.chapter || (chapter === f.save.chapter && f.save.stage === 'done');

const add = (flags: Flag[], more: readonly Flag[]): Flag[] => [...flags, ...more.filter((x) => !flags.includes(x))];

/** Answers given in a scene. */
export function answered(f: StoryFile, flags: readonly Flag[]): void {
  f.save.flags = add(f.save.flags, flags);
}

/** What a race did to the season. */
export function raced(f: StoryFile, r: MomentResult): void {
  const { save } = f;
  const i = save.chapter;
  answered(f, r.flags);
  save.places[i] = r.place;
  // The table was read out after the first race, so its points are in it already.
  if (i > 0) save.points += r.points;
  save.gap = gapAfter(i + 1, save.points);
  const was = f.best[i];
  const better = !was || rank(r) > rank(was);
  if (better) f.best[i] = { goal: r.goal, extra: r.extra.slice(), place: r.place };
}

const rank = (b: Best): number =>
  (b.goal ? 100 : 0) + b.extra.filter(Boolean).length * 30 + (b.place === null ? 0 : 21 - b.place);

/** The chapter is over: the next one is open. */
export function turnPage(f: StoryFile): void {
  const { save } = f;
  if (save.chapter >= CHAPTERS.length - 1) { save.stage = 'done'; return; }
  save.chapter++;
  save.stage = 'before';
  f.starts[save.chapter] = structuredClone(save);
  f.starts.length = save.chapter + 1;
}

/**
 * Back to the start of a chapter. Everything after it is written again, but the
 * later chapters' best results stay on the list.
 */
export function rewind(f: StoryFile, chapter: number): void {
  const at = f.starts[chapter];
  if (!at) return;
  f.save = structuredClone(at);
  f.starts.length = chapter + 1;
}
