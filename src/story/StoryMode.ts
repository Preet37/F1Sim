import './moments.css';
import type { AIDifficultyId } from '../ai/AIVehicleController';
import { ask } from '../ui/Dialog';
import { button, el } from '../ui/frontendKit';
import type { Hud } from '../ui/Hud';
import { CHAPTERS, PARTS, SEASON_TWO, STORY_TITLE } from './index';
import type { MomentResult, PlayScene, Speak, StorySave } from './contracts';
import type { MomentOptions, Say } from './MomentDirector';
import { headline } from './MomentHud';
import { frontPage } from './frontPages';
import { layPaper } from './frontPageView';
import { plainScenes } from './plainScene';
import {
  answered, finished, keepStory, loadStory, newSave, newStory, raced, rewind, turnPage, unlocked, type StoryFile,
} from './saveStory';
import { settleNeed, settleTable } from './season';
import { bridgeTo } from './bridge';
import { layBridge } from './bridgeView';
import { layYou, type You } from './youView';
import { StoryRun } from './StoryRun';
import type { Chapter, Which } from './types';

/**
 * Nineteen Letters, from the list of chapters to the last scene.
 *
 * A chapter is a scene, a race, and a scene that knows how the race went. This
 * keeps the order of it and the save; the scenes and the voices are handed in.
 *
 * For testing, the page takes a chapter in its address, and leaves the story on
 * the device alone:
 *
 *   ?story=3          chapter three, from its first scene
 *   ?story=3b         straight to its race
 *   ?story=3c         straight to the scene after it
 *   ?story=16e        the last scene of all
 *   ?story=3d&place=8 the front page after it, for a place at the flag (or place=out)
 *   ?story=8b&gap=4   ...with the team this many points behind eighth
 *   ?story=5b&flags=three-held,hand      ...and with these things remembered
 */

/** What the game does for the story. */
export interface StoryHost {
  app: HTMLElement;
  loading: HTMLElement;
  hud: () => Hud;
  difficulty: () => AIDifficultyId;
  /** The driver the player has made, when there is one. */
  name: () => MomentOptions['name'];
  /** Drawing them, and their voice. */
  you: Omit<You, 'name'>;
  /** The page where a driver is made or changed. */
  editDriver: (back: () => void) => void;
  paused: () => boolean;
  /** Stops the world, with the picture still up. */
  freeze: () => void;
  /** Takes the player out of whatever else was going on. */
  enter: () => void;
  /** Loads the circuit and starts driving. */
  launch: (run: StoryRun) => void;
  /** Lets the race go. */
  unload: () => void;
  page: (opts: { title: string; sub: string; where: string; back: () => void }) => { body: HTMLElement; actions: HTMLElement };
  settings: (back: () => void) => void;
  menu: () => void;
}

/** The parts that can be swapped: how a scene is played, and how anybody is heard. */
export interface StoryParts {
  /** Plays a scene and says which flags the answers set. Left out, the words alone. */
  playScene?: PlayScene;
  /** A recording of a line, for the radio and for plain scenes. Left out, or null, it is read. */
  speak?: Speak;
  /** Says radio lines, one after another. Left out: the radio card, with `speak` when it has something. */
  say?: Say;
}

export class StoryMode {
  private file: StoryFile;
  /** A chapter that is being played again. The real story waits until the player says which one to keep. */
  private trial: StoryFile | null = null;
  /** Opened from the address of the page. Nothing of it is kept. */
  private testing = false;
  private run: StoryRun | null = null;
  /** Counts up whenever the player goes somewhere else, so that an old scene cannot carry on. */
  private turn = 0;
  /** Takes away the card in front of a chapter. */
  private lift: () => void = () => undefined;

  constructor(private readonly host: StoryHost, private readonly parts: StoryParts = {}) {
    this.file = loadStory() ?? newStory();
  }

  /** For the tile on the main menu. */
  get progress(): string {
    const { save } = this.file;
    if (save.stage === 'done') return 'Finished';
    return save.chapter === 0 && save.stage === 'before' ? CHAPTERS.length + ' chapters' : 'Chapter ' + (save.chapter + 1) + ' of ' + CHAPTERS.length;
  }

  private get now(): StoryFile { return this.trial ?? this.file; }

  private keep(): void {
    if (this.testing) return;
    if (this.trial) this.file.best = this.trial.best;
    keepStory(this.file);
  }

  // -------------------------------------------------------------------------
  // The list
  // -------------------------------------------------------------------------

  /** From the menu. A story that has been put down for a while starts with the paper from the last chapter. */
  enter(): void {
    const { save, starts } = this.file;
    // How the last chapter ended is how this one began. What has been done since is not in the paper yet.
    const was = starts[save.chapter];
    if (save.chapter === 0 || save.stage === 'done' || !was) { this.open(); return; }
    this.leave();
    this.host.enter();
    void this.paper(save.chapter - 1, was, true).then((read) => { if (read) void this.play(); });
  }

  /** The front page after a chapter. Resolves when it has been read, or false when the player has gone somewhere else. */
  private paper(chapter: number, save: StorySave, last = false): Promise<boolean> {
    const turn = this.turn;
    return new Promise((resolve) => {
      const { body, actions } = this.host.page({
        title: last ? 'Last time' : CHAPTERS[chapter].title, where: 'Story', sub: '', back: () => { resolve(false); this.host.menu(); },
      });
      layPaper(body, frontPage(chapter, save, this.host.name()));
      const list = button('btn ghost', actions, () => { resolve(false); this.open(); });
      list.textContent = 'All chapters';
      el('div', 'actionbar-spacer', actions);
      const go = button('btn primary', actions, () => resolve(turn === this.turn));
      go.textContent = 'Continue';
      go.focus({ preventScroll: true });
    });
  }

  /** The chapters, and the way on. */
  open(): void {
    this.leave();
    this.host.enter();
    const { file, host } = this;
    const { save } = file;
    const fresh = save.chapter === 0 && save.stage === 'before';
    const over = save.stage === 'done';
    const { body, actions } = host.page({
      title: STORY_TITLE, where: 'Story',
      sub: fresh ? 'A small team, an old letter, and the only seat left. Two seasons of eight chapters, with a race in each.'
        : over ? 'That is the whole story. Any chapter can be played again.'
          : 'Chapter ' + (save.chapter + 1) + ' of ' + CHAPTERS.length + '. Finished chapters can be played again.',
      back: () => host.menu(),
    });
    const list = el('div', 'story-list', body);
    CHAPTERS.forEach((c, i) => {
      const part = PARTS.find((p) => p.from === i);
      if (part) el('h3', 'story-part' + (unlocked(file, i) ? '' : ' is-shut'), list, i < SEASON_TWO || unlocked(file, i) ? part.title : 'Part Two');
      this.card(list, c, i);
    });
    list.querySelector('.is-next')?.scrollIntoView({ block: 'nearest' });

    const settings = button('btn ghost', actions, () => host.settings(() => this.open()));
    settings.textContent = 'Settings';
    el('div', 'actionbar-spacer', actions);
    if (over) return;
    const go = button('btn primary', actions, () => { if (fresh) this.whose(); else void this.play(); });
    go.textContent = fresh ? 'Start the story' : 'Continue';
    go.focus({ preventScroll: true });
  }

  /** Before the first chapter: whose story it is. */
  private whose(): void {
    const { host } = this, name = host.name();
    const { body, actions } = host.page({ title: 'This story is about you', where: 'Story', sub: '', back: () => this.open() });
    layYou(body, { ...host.you, name: name ? { first: name.firstName, last: name.lastName } : null });
    const edit = button('btn ghost', actions, () => host.editDriver(() => this.whose()));
    edit.textContent = name ? 'Change driver' : 'Make your driver';
    el('div', 'actionbar-spacer', actions);
    const go = button('btn primary', actions, () => void this.play());
    go.textContent = 'Start chapter one';
    go.focus({ preventScroll: true });
  }

  private card(list: HTMLElement, c: Chapter, i: number): void {
    const { file } = this;
    const open = unlocked(file, i), done = finished(file, i);
    const here = open && !done;
    const card = button('story-chapter' + (done ? ' is-done' : here ? ' is-next' : ''), list, () => {
      if (here && i === 0) this.whose();
      else if (here) void this.play();
      else void this.replay(i);
    });
    card.disabled = !open;
    const still = document.createElement('img');
    still.className = 'story-chapter-still'; still.alt = ''; still.width = 480; still.height = 270;
    still.src = ((import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/') + 'assets/story/cards/' + c.id + '.webp';
    still.onerror = () => { still.style.visibility = 'hidden'; };
    card.append(still);
    el('span', 'story-chapter-n', card, String(i + 1));
    const text = el('span', 'story-chapter-text', card);
    el('span', 'story-chapter-title', text, c.title);
    const best = file.best[i];
    el('span', 'story-chapter-note', text, best ? headline({ ...best, flags: [], points: 0 }, c.moment.start === 'lap', '')
      : here ? c.moment.title : 'Not open yet');
    const marks = el('span', 'story-chapter-marks', card);
    const goals = [c.moment.goal, ...c.moment.extra];
    const met = best ? [best.goal, ...best.extra] : [];
    marks.setAttribute('aria-label', best ? met.filter(Boolean).length + ' of ' + goals.length + ' done' : '');
    if (open) goals.forEach((_, g) => { el('span', met[g] ? 'is-met' : '', marks); });
    if (done) card.title = 'Play it again';
  }

  /** Any finished chapter, from its first scene. */
  private async replay(i: number): Promise<void> {
    const trial = structuredClone(this.file);
    rewind(trial, i);
    this.trial = trial;
    await this.play();
  }

  /** From the address of the page. False when it asks for nothing. */
  openFromAddress(q: URLSearchParams): boolean {
    const m = /^([1-9]|1[0-6])([bcde]?)$/.exec(q.get('story') ?? '');
    if (!m) return false;
    const i = Number(m[1]) - 1;
    const trial = structuredClone(this.file);
    if (!trial.starts[i]) trial.starts[i] = { ...newSave(), chapter: i };
    rewind(trial, i);
    const gap = Number(q.get('gap') ?? NaN);
    if (Number.isFinite(gap)) trial.save.gap = gap;
    answered(trial, (q.get('flags') ?? '').split(',').filter(Boolean));
    if (m[2]) trial.save.stage = m[2] === 'b' ? 'moment' : m[2] === 'e' ? 'coda' : 'after';
    const place = q.get('place');
    if (place) trial.save.places[i] = Number(place) || null;
    this.trial = trial;
    this.testing = true;
    this.host.enter();
    void (m[2] === 'd' ? this.finish() : this.play());
    return true;
  }

  // -------------------------------------------------------------------------
  // A chapter
  // -------------------------------------------------------------------------

  private async play(): Promise<void> {
    const turn = ++this.turn;
    const gone = (): boolean => turn !== this.turn;
    const { now } = this;
    const { save } = now;
    const chapter = CHAPTERS[save.chapter];
    if (chapter.moment.goal.kind === 'need') settleNeed(save);
    if (save.stage === 'before') settleTable(save);

    if (save.stage === 'before') {
      // The room is built behind the card, so that nobody waits for it twice.
      const card = layBridge(this.host.app, bridgeTo(save));
      this.lift = card.close;
      const scene = this.scene(chapter, 'before', save, card.read);
      card.focus();
      const flags = await scene;
      if (gone()) return;
      answered(now, flags);
      save.stage = 'moment';
      this.keep();
    }
    if (save.stage === 'moment') {
      const result = await this.race(chapter, save);
      if (gone()) return;
      raced(now, result);
      save.stage = 'after';
      this.keep();
      this.endRun();
    }
    if (save.stage === 'after') {
      const flags = await this.scene(chapter, 'after', save);
      if (gone()) return;
      answered(now, flags);
      if (chapter.coda) { save.stage = 'coda'; this.keep(); }
    }
    if (save.stage === 'coda') {
      const flags = await this.scene(chapter, 'coda', save);
      if (gone()) return;
      answered(now, flags);
    }
    await this.finish();
  }

  private async finish(): Promise<void> {
    const { trial, now } = this;
    const { chapter } = now.save, ended = structuredClone(now.save);
    // Kept before the paper is read, so that nobody plays a chapter twice for closing the page on it.
    turnPage(now);
    this.keep();
    if (!await this.paper(chapter, ended)) return;
    if (trial) {
      if (!this.testing && await ask('Go on from here?',
        'The chapters after this one will be new again. If you keep your story, it stays as it was.',
        'Go on from here', 'Keep my story')) this.file = trial;
      this.keep();
      this.trial = null;
    }
    const on = !trial && now.save.stage !== 'done';
    this.testing = false;
    this.keep();
    // Straight on. The list is one press away, on the paper.
    if (on) await this.play(); else this.open();
  }

  private scene(chapter: Chapter, which: Which, save: StorySave, hold?: Promise<void>): ReturnType<PlayScene> {
    const { playScene, speak } = this.parts;
    const plain = plainScenes(this.host.app, speak);
    // Whatever goes wrong with a picture, the words are still there.
    return (playScene ?? plain)(chapter, which, save, hold).catch((e: unknown) => {
      console.error(e);
      return plain(chapter, which, save, hold);
    });
  }

  private race(chapter: Chapter, save: StorySave): Promise<MomentResult> {
    const { host, parts } = this;
    return new Promise((resolve) => {
      const start = (): void => {
        this.endRun();
        this.run = new StoryRun({
          number: save.chapter + 1, chapter, save,
          difficulty: host.difficulty(), name: host.name(),
          app: host.app, loading: host.loading, hud: host.hud(),
          paused: host.paused, freeze: host.freeze,
          speak: parts.speak, say: parts.say,
          onDone: resolve, onAgain: start,
        });
        this.again = start;
        host.launch(this.run);
      };
      start();
    });
  }

  /** The same race once more, from its start. For the pause menu. */
  again: () => void = () => undefined;

  private endRun(): void {
    if (!this.run) return;
    this.run.dispose();
    this.run = null;
    this.host.unload();
  }

  /** The player has gone somewhere else. What was finished is kept. */
  leave(): void {
    this.turn++;
    this.lift();
    this.trial = null;
    this.testing = false;
    this.endRun();
  }
}
