/**
 * The pause menu.
 *
 * Every way out says what it costs, because the player reads this with a race
 * waiting. In a championship leaving keeps the weekend, retiring counts, and a
 * second go is limited; outside one, nothing is at stake and it says less.
 *
 * It sits over the picture rather than replacing it, so a paused race still
 * shows the corner it stopped in.
 */

export interface PauseMenuInfo {
  sessionName: string;
  circuitName: string;
  /** A line of state — position, lap, flag — shown under the title. */
  status: string;
  /** Second goes left this weekend, or null when they are not counted. */
  restartsLeft: number | null;
  kind: 'practice' | 'qualifying' | 'race';
  /** True when leaving keeps the weekend, so the session can be run later. */
  keeps: boolean;
  /** In the story: what there is to do here. The race can be had again, and leaving keeps the place in the story. */
  story?: string;
  /** The driving-help quick choice, so nobody has to leave the race to find it. */
  help: { value: string; options: readonly { id: string; label: string; note: string }[] };
}

export interface PauseMenuActions {
  onResume: () => void;
  onRestart: () => void;
  onSettings: () => void;
  onQuit: () => void;
  /** Puts the car back on the road. Absent when it cannot be done now. */
  onRecover?: () => void;
  /** Stops practice here and goes on with the weekend. Absent anywhere else. */
  onEndPractice?: () => void;
  /** Ends the player's race for good. Absent outside a race. */
  onRetire?: () => void;
  onPhoto: () => void;
  /** Absent until there is something to watch. */
  onReplay?: () => void;
  onHelp: (id: string) => void;
  /** Opens Settings on the driving-help page. */
  onHelpDetail: () => void;
}

export class PauseMenu {
  readonly root: HTMLElement;
  private readonly title: HTMLElement;
  private readonly subtitle: HTMLElement;
  private readonly status: HTMLElement;
  private readonly buttons: HTMLElement;
  private readonly help: HTMLElement;
  private shown = false;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'pause-overlay hidden';

    const card = document.createElement('div');
    card.className = 'pause-card';
    this.root.appendChild(card);

    this.title = document.createElement('div');
    this.title.className = 'pause-title';
    this.title.textContent = 'Paused';
    card.appendChild(this.title);

    this.subtitle = document.createElement('div');
    this.subtitle.className = 'pause-subtitle';
    card.appendChild(this.subtitle);

    this.status = document.createElement('div');
    this.status.className = 'pause-status';
    card.appendChild(this.status);

    this.buttons = document.createElement('div');
    this.buttons.className = 'pause-buttons';
    card.appendChild(this.buttons);

    this.help = document.createElement('div');
    this.help.className = 'pause-help';
    card.appendChild(this.help);

    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', 'Paused');
    // Up and down walk the menu, and Tab stays inside it.
    this.root.addEventListener('keydown', (e) => {
      const step = e.key === 'ArrowDown' || (e.key === 'Tab' && !e.shiftKey) ? 1
        : e.key === 'ArrowUp' || e.key === 'Tab' ? -1 : 0;
      if (!step) return;
      e.preventDefault();
      const all = [...this.root.querySelectorAll('button')].filter((b) => !b.disabled);
      const at = all.indexOf(document.activeElement as HTMLButtonElement);
      all[(at + step + all.length) % all.length]?.focus();
    });

    parent.appendChild(this.root);
  }

  get visible(): boolean {
    return this.shown;
  }

  show(info: PauseMenuInfo, actions: PauseMenuActions): void {
    this.subtitle.textContent = info.sessionName + ' · ' + info.circuitName;
    this.status.textContent = info.status;
    this.buttons.textContent = '';

    const add = (label: string, meta: string, onClick: () => void, cls = 'btn') => {
      const b = document.createElement('button');
      b.className = cls;
      b.innerHTML = '<span class="pause-btn-label"></span><span class="pause-btn-meta"></span>';
      (b.firstChild as HTMLElement).textContent = label;
      (b.lastChild as HTMLElement).textContent = meta;
      b.addEventListener('click', (e) => { e.stopPropagation(); onClick(); });
      this.buttons.appendChild(b);
      return b;
    };

    const resume = add('Resume', info.story ?? 'Back to the car', actions.onResume);
    if (actions.onRecover) {
      add('Call the marshals', 'They push a stuck car back to the edge of the road, and it takes them a while',
        actions.onRecover, 'btn secondary');
    }
    if (actions.onEndPractice) {
      add('End practice', 'Go on with the weekend. What you have earned is kept', actions.onEndPractice, 'btn secondary');
    }
    const again = info.restartsLeft;
    const restart = add(info.story ? 'Try again' : 'Restart session',
      info.story ? 'This race from the beginning' : again === null ? 'From the start, with nothing lost'
        : again === 0 ? 'You have used both restarts this weekend'
          : 'From the start. ' + (again === 1 ? 'This is your last one' : again + ' left') + ' this weekend',
      actions.onRestart, 'btn secondary');
    restart.disabled = again === 0;
    add('Settings', 'Driving help, difficulty, camera and sound',
      actions.onSettings, 'btn secondary');
    if (actions.onReplay) add('Replay', 'Watch the last half minute from any camera, in slow motion if you like', actions.onReplay, 'btn secondary');
    add('Photo mode', 'Move the camera anywhere and save the picture', actions.onPhoto, 'btn secondary');
    if (actions.onRetire) {
      add('Retire the car', 'Your race is over and scores nothing. The result counts',
        actions.onRetire, 'btn secondary danger');
    }
    if (info.story) {
      add('Leave', 'Your story is kept. This race starts again when you come back', actions.onQuit, 'btn secondary danger');
    } else if (info.keeps) {
      const race = info.kind === 'race';
      add('Save and leave', again === null ? 'Everything you have done is kept'
        : again === 0 ? 'You have no restarts left, so ' + (race ? 'the rest is worked out from where you are'
          : 'this session is run without you')
          : 'Your place is kept. Coming back to ' + (race ? 'race' : 'drive') + ' it again uses one restart',
        actions.onQuit, 'btn secondary');
    } else {
      add('Leave', 'Nothing from this session is kept', actions.onQuit, 'btn secondary danger');
    }

    this.drawHelp(info.help, actions);
    this.root.classList.remove('hidden');
    this.shown = true;
    resume.focus({ preventScroll: true });
  }

  private drawHelp(help: PauseMenuInfo['help'], actions: PauseMenuActions): void {
    this.help.textContent = '';
    const add = (cls: string, tag: 'div' | 'button', text: string, to = this.help): HTMLElement => {
      const e = document.createElement(tag);
      e.className = cls;
      e.textContent = text;
      to.appendChild(e);
      return e;
    };
    add('pause-help-name', 'div', 'Driving help');
    const row = add('pause-help-row', 'div', '');
    for (const o of help.options) {
      const on = o.id === help.value;
      const b = add('pause-help-choice' + (on ? ' on' : ''), 'button', o.label, row);
      b.setAttribute('aria-pressed', String(on));
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        actions.onHelp(o.id);
        this.drawHelp({ ...help, value: o.id }, actions);
        this.help.querySelector<HTMLElement>('.on')?.focus({ preventScroll: true });
      });
    }
    add('pause-help-note', 'div', help.options.find((o) => o.id === help.value)?.note
      ?? 'Your own mix of helps, chosen in Settings.');
    const more = add('pause-help-more', 'button', 'Turn single helps on or off');
    more.addEventListener('click', (e) => { e.stopPropagation(); actions.onHelpDetail(); });
  }

  hide(): void {
    this.root.classList.add('hidden');
    this.shown = false;
  }
}
