import './career.css';
import {
  DRIVING_STYLES, ORIGINS, TEMPERAMENTS, backgroundNotes,
  type Background, type BackgroundChoice,
} from '../career/Background';
import {
  HELMET_FAMILIES, HELMET_PIGMENTS, NATIONS, VISORS,
  availableNumbers, defaultHelmet, driverCode, hex, nationOf,
  type HelmetDesign, type HelmetFamilyId, type VisorTint,
} from '../career/Identity';
import { driverPortraitSvg, nationPlateSvg } from './DriverPortrait';
import type { DriverFace } from '../story/people/driver';
import { anyFace, buildDriverView, buildFacePicker } from './FacePicker';
import { driverPicture } from './people/Portrait';
import { framed } from './profileKit';
import { escapeHtml } from './TimingRow';

/**
 * Making the driver whose career this is.
 *
 * The driver stands on the left and changes as the choices on the right are
 * made: the name, the helmet, and the first lines of their story. Everything
 * has an answer already, so somebody in a hurry presses one button.
 *
 * The same screen edits a driver outside a career. There it asks only who they
 * are and what they wear, because where they came from belongs to a career.
 */

export interface CreatedIdentity {
  firstName: string;
  lastName: string;
  nationality: string;
  raceNumber: number;
  helmet: HelmetDesign;
  /** Who is under it, or null for a helmet that stays on. */
  face?: DriverFace | null;
  /** Who they were before this. Only asked when a career is being started. */
  background?: BackgroundChoice;
}

export interface CareerCreateOptions {
  /** Numbers already on the grid this player is joining. */
  takenNumbers?: Iterable<number>;
  /** Seed for the opening helmet, so two careers do not start identical. */
  seed?: number;
  /** The seat being offered: team name, colours, championship. */
  seat: {
    teamName: string;
    tierName: string;
    rounds: number;
    colour: number;
    accent: number;
    /** The player is founding this team, not signing for it. */
    own?: boolean;
  };
  /** False when the screen is making a driver and not starting a career. */
  showSeat?: boolean;
  /** The driver this screen opens on. Nobody, on a first run. */
  initial?: Partial<CreatedIdentity>;
  /** Called whenever anything changes, so the caller can repaint a car stage. */
  onChange?: (id: CreatedIdentity) => void;
  /** Called when the player commits. */
  onSubmit: (id: CreatedIdentity) => void;
}

export interface CareerCreateHandle {
  /** What the player has chosen, right now. */
  identity(): CreatedIdentity;
  /** Commits, as the page's own action button does. */
  submit(): void;
}

const DEFAULT_FIRST = 'Alex';
const DEFAULT_LAST = 'Carter';

export function buildCareerCreate(
  root: HTMLElement, opts: CareerCreateOptions,
): CareerCreateHandle {
  const seed = opts.seed ?? ((Math.random() * 0x7fffffff) | 0);
  const numbers = availableNumbers(opts.takenNumbers ?? []);

  const from = opts.initial;
  // The number has to survive the taken-numbers filter: a driver who already
  // races as 63 must still be 63 when they open this screen, even though 63 is
  // "taken" — by them.
  const wanted = from?.raceNumber;
  const state: CreatedIdentity = {
    firstName: from?.firstName || DEFAULT_FIRST,
    lastName: from?.lastName || DEFAULT_LAST,
    nationality: from?.nationality || 'United Kingdom',
    raceNumber: wanted !== undefined ? wanted
      : numbers.includes(47) ? 47 : (numbers[0] ?? 47),
    helmet: from?.helmet ? { ...from.helmet } : defaultHelmet(seed),
    // Somebody who has been driving in a helmet keeps it until they say otherwise.
    face: from?.face !== undefined ? from.face : from?.helmet ? null : anyFace(),
  };
  if (wanted !== undefined && !numbers.includes(wanted)) {
    numbers.push(wanted);
    numbers.sort((a, b) => a - b);
  }

  const starting = opts.showSeat !== false;
  if (starting) state.background = { origin: 'karting', drivingStyle: 'allround', temperament: 'calm' };

  root.classList.add('signing');

  // =========================================================================
  // Left: the driver, live
  // =========================================================================

  const showcase = el('div', 'sg-showcase', root);
  const plinth = el('div', 'sg-plinth', showcase);
  const portraitHost = el('div', 'sg-portrait', plinth);
  const view = buildDriverView(portraitHost, () => {
    const picture = framed(driverPicture(state.helmet, {
      suit: opts.seat.colour, accent: opts.seat.accent, number: state.raceNumber, pose: 'arms',
    }));
    picture.classList.add('portrait');
    return picture;
  });

  const idcard = el('div', 'sg-idcard', showcase);
  const codeEl = el('div', 'sg-code', idcard);
  const nameEl = el('div', 'sg-name', idcard);
  const belowName = el('div', 'sg-below', idcard);
  const natHost = el('div', 'sg-nat', belowName);
  const numEl = el('div', 'sg-num', belowName);
  const storyEl = starting ? el('div', 'sg-story', idcard) : null;

  // =========================================================================
  // Right: the controls
  // =========================================================================

  const panel = el('div', 'sg-panel', root);

  // --- You ---------------------------------------------------------------
  const you = sheet(panel, 'You', 'The first three letters of your surname go on the timing tower.');
  const names = el('div', 'sg-fields', you);
  const first = textField(names, 'Given name', state.firstName, (v) => {
    state.firstName = v; repaint();
  });
  const last = textField(names, 'Surname', state.lastName, (v) => {
    state.lastName = v; repaint();
  });

  // A list, because everything downstream needs a country it knows.
  const picks = el('div', 'sg-fields', you);
  selectField(picks, 'Nationality', NATIONS.map((n) => [n.name, n.name]),
    state.nationality, (v) => { state.nationality = v; repaint(); });
  selectField(picks, 'Race number',
    numbers.map((n) => [String(n), String(n)]),
    String(state.raceNumber), (v) => { state.raceNumber = Number(v); repaint(); });

  const faces = buildFacePicker(
    sheet(panel, 'Your face', 'It is what people see when they talk to you, and who stands on the podium.'),
    (face) => { state.face = face; repaint(); });

  // --- Their story ---------------------------------------------------------
  const answers: { key: keyof BackgroundChoice; buttons: Map<string, HTMLButtonElement> }[] = [];
  const ask = <T extends string>(
    key: keyof BackgroundChoice, title: string, note: string, options: readonly Background<T>[],
  ): void => {
    const box = sheet(panel, title, note);
    const list = el('div', 'sg-answers' + (options.length === 5 ? ' five' : ''), box);
    list.setAttribute('role', 'group');
    list.setAttribute('aria-label', title);
    const buttons = new Map<string, HTMLButtonElement>();
    for (const o of options) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sg-answer';
      el('span', 'sg-answer-name', b, o.name);
      el('span', 'sg-answer-text', b, o.text);
      const does = el('span', 'sg-answer-does', b);
      for (const n of backgroundNotes(o)) {
        el('span', n.good ? 'good' : 'bad', does, n.label + (n.up ? ' up' : ' down'));
      }
      if (does.childElementCount === 0) el('span', '', does, 'Changes nothing');
      b.addEventListener('click', () => {
        state.background = { ...state.background, [key]: o.id };
        repaint();
      });
      list.appendChild(b);
      buttons.set(o.id, b);
    }
    answers.push({ key, buttons });
  };
  if (starting) {
    ask('origin', 'Where you come from', 'People will bring it up for years.', ORIGINS);
    ask('drivingStyle', 'How you drive', 'Where you start from. It changes with every race.', DRIVING_STYLES);
    ask('temperament', 'What you are like', 'It is the first thing the paddock will notice.', TEMPERAMENTS);
  }

  // --- The helmet --------------------------------------------------------
  const helmetBox = sheet(panel, 'Your helmet', 'The one thing on this grid that is yours.');
  const familyRow = el('div', 'sg-families', helmetBox);
  const familyButtons = new Map<HelmetFamilyId, HTMLButtonElement>();
  for (const f of HELMET_FAMILIES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sg-family';
    b.title = f.note;
    b.setAttribute('aria-label', f.name + '. ' + f.note);
    const art = el('span', 'sg-family-art', b);
    el('span', 'sg-family-name', b, f.name);
    b.addEventListener('click', () => { state.helmet.family = f.id; repaint(); });
    familyRow.appendChild(b);
    familyButtons.set(f.id, b);
    // The real drawing, so what is on the button is what lands on the helmet.
    art.appendChild(driverPortraitSvg(
      { ...state.helmet, family: f.id }, { bust: false, uid: 'fam-' + f.id }));
  }
  const familyNote = el('div', 'sg-note', helmetBox);

  const paints = el('div', 'sg-paints', helmetBox);
  const pigmentRows: { key: 'base' | 'stripe' | 'trim'; swatches: HTMLElement[] }[] = [];
  for (const [key, label] of [
    ['base', 'Main'], ['stripe', 'Pattern'], ['trim', 'Trim'],
  ] as const) {
    const row = el('div', 'sg-paintrow', paints);
    el('div', 'sg-paintlabel', row, label);
    const strip = el('div', 'sg-pigments', row);
    const swatches: HTMLElement[] = [];
    for (const p of HELMET_PIGMENTS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sg-pigment';
      b.style.setProperty('--pig', hex(p.hex));
      b.title = p.name;
      b.setAttribute('aria-label', label + ': ' + p.name);
      b.addEventListener('click', () => { state.helmet[key] = p.hex; repaint(); });
      strip.appendChild(b);
      swatches.push(b);
    }
    pigmentRows.push({ key, swatches });
  }

  const visorRow = el('div', 'sg-paintrow', paints);
  el('div', 'sg-paintlabel', visorRow, 'Visor');
  const visorStrip = el('div', 'sg-visors', visorRow);
  const visorButtons = new Map<VisorTint, HTMLButtonElement>();
  for (const v of VISORS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sg-visor';
    b.textContent = v.name;
    b.style.setProperty('--visor', v.fill);
    b.addEventListener('click', () => { state.helmet.visor = v.id; repaint(); });
    visorStrip.appendChild(b);
    visorButtons.set(v.id, b);
  }

  const dice = document.createElement('button');
  dice.type = 'button';
  dice.className = 'sg-dice';
  dice.textContent = 'Paint me another';
  dice.addEventListener('click', () => {
    state.helmet = defaultHelmet((Math.random() * 0x7fffffff) | 0);
    repaint();
  });
  paints.appendChild(dice);

  // --- The seat ----------------------------------------------------------
  if (starting) {
    const own = opts.seat.own === true;
    const box = sheet(panel, own ? 'Your seat' : 'The seat on offer', '');
    box.classList.add('sg-seat');
    box.style.setProperty('--team', hex(opts.seat.colour));
    const head = el('div', 'sg-seat-head', box);
    el('div', 'sg-seat-team', head, opts.seat.teamName);
    el('div', 'sg-seat-tier', head, `${opts.seat.tierName}, ${opts.seat.rounds} races`);
    el('p', 'sg-seat-line', box, own
      ? 'You own it and you drive for it. You start with a new car, an empty factory and other people’s money.'
      : 'It is the slowest car in the championship. Finish the season in the top two and you go up. '
        + 'Four seasons without that and the seat is gone.');
  }

  // =========================================================================
  // Painting
  // =========================================================================

  function repaint(): void {
    const code = driverCode(state.lastName || DEFAULT_LAST);
    const nation = nationOf(state.nationality);

    view.show(state.face ?? null, {
      colour: opts.seat.colour, accent: opts.seat.accent, name: opts.seat.teamName, number: state.raceNumber,
    }, state.helmet);
    faces.repaint(state.face ?? null, state.helmet);

    codeEl.textContent = code;
    nameEl.innerHTML =
      '<i>' + escapeHtml(state.firstName || DEFAULT_FIRST) + '</i>'
      + '<b>' + escapeHtml(state.lastName || DEFAULT_LAST) + '</b>';
    natHost.innerHTML = '';
    natHost.appendChild(nationPlateSvg(state.nationality));
    el('span', 'sg-natname', natHost, nation.name);
    numEl.textContent = String(state.raceNumber);

    if (storyEl) {
      storyEl.innerHTML = '';
      el('p', '', storyEl, ORIGINS.find((o) => o.id === state.background?.origin)?.story ?? '');
      el('p', '', storyEl, TEMPERAMENTS.find((o) => o.id === state.background?.temperament)?.story ?? '');
    }
    for (const { key, buttons } of answers) {
      for (const [id, b] of buttons) press(b, id === state.background?.[key]);
    }

    // The player's own colour, for anything on the screen that means "you".
    root.style.setProperty('--me', hex(state.helmet.base));
    root.style.setProperty('--me-2', hex(state.helmet.stripe));

    for (const [id, b] of familyButtons) {
      press(b, id === state.helmet.family);
      const art = b.querySelector('.sg-family-art');
      if (art) {
        art.innerHTML = '';
        art.appendChild(driverPortraitSvg(
          { ...state.helmet, family: id }, { bust: false, uid: 'fam-' + id }));
      }
    }
    familyNote.textContent =
      HELMET_FAMILIES.find((f) => f.id === state.helmet.family)?.note ?? '';

    for (const row of pigmentRows) {
      for (const [i, b] of row.swatches.entries()) {
        press(b, HELMET_PIGMENTS[i].hex === state.helmet[row.key]);
      }
    }
    for (const [id, b] of visorButtons) press(b, id === state.helmet.visor);

    opts.onChange?.({ ...state, helmet: { ...state.helmet } });
  }

  repaint();

  // Enter in either name field signs, so nobody needs the mouse to start.
  for (const f of [first, last]) {
    f.addEventListener('keydown', (e) => {
      if ((e as KeyboardEvent).key === 'Enter') submit();
    });
  }

  function submit(): void {
    opts.onSubmit({
      firstName: state.firstName.trim() || DEFAULT_FIRST,
      lastName: state.lastName.trim() || DEFAULT_LAST,
      nationality: state.nationality,
      raceNumber: state.raceNumber,
      helmet: { ...state.helmet },
      face: state.face ?? null,
      ...(state.background ? { background: { ...state.background } } : {}),
    });
  }

  return {
    identity: () => ({ ...state, helmet: { ...state.helmet } }),
    submit,
  };
}

// ===========================================================================
// Small builders
// ===========================================================================

function el(tag: string, cls: string, parent: HTMLElement, text = ''): HTMLElement {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  parent.appendChild(e);
  return e;
}

/** A card with a question at the top of it. */
function sheet(parent: HTMLElement, title: string, note: string): HTMLElement {
  const box = el('section', 'sg-sheet', parent);
  el('h2', 'sg-sheet-title', box, title);
  if (note) el('p', 'sg-sheet-note', box, note);
  return box;
}

/** Marks a choice, for the eye and for a screen reader. */
function press(b: HTMLElement, on: boolean): void {
  b.classList.toggle('on', on);
  b.setAttribute('aria-pressed', String(on));
}

function textField(
  parent: HTMLElement, label: string, value: string, onInput: (v: string) => void,
): HTMLInputElement {
  const f = el('div', 'sg-field', parent);
  const id = 'sg-' + label.replace(/\W+/g, '-').toLowerCase();
  const l = document.createElement('label');
  l.textContent = label;
  l.htmlFor = id;
  f.appendChild(l);
  const i = document.createElement('input');
  i.id = id;
  i.type = 'text';
  i.value = value;
  i.maxLength = 24;
  // Named off, so a password manager and a mobile autocomplete leave them be.
  i.autocomplete = 'off';
  i.spellcheck = false;
  i.addEventListener('input', () => onInput(i.value));
  f.appendChild(i);
  return i;
}

function selectField(
  parent: HTMLElement, label: string, options: [string, string][],
  value: string, onChange: (v: string) => void,
): HTMLSelectElement {
  const f = el('div', 'sg-field', parent);
  const id = 'sg-' + label.replace(/\W+/g, '-').toLowerCase();
  const l = document.createElement('label');
  l.textContent = label;
  l.htmlFor = id;
  f.appendChild(l);
  const s = document.createElement('select');
  s.id = id;
  for (const [v, text] of options) {
    const o = document.createElement('option');
    o.value = v;
    o.textContent = text;
    s.appendChild(o);
  }
  s.value = value;
  s.addEventListener('change', () => onChange(s.value));
  f.appendChild(s);
  return s;
}
