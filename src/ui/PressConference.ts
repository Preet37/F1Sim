import './people/people.css';
import { driverPicture, personPicture } from './people/Portrait';
import { journalistsFor, personFor, type Journalist } from './people/Cast';
import { hex, helmetForDriver, type HelmetDesign } from '../career/Identity';
import type { DriverFace } from '../story/people/driver';

/**
 * The press conference.
 *
 * ---------------------------------------------------------------------------
 * WHAT THE PLAYER ASKED FOR
 * ---------------------------------------------------------------------------
 *
 * "renders of the players at the game like for press conferencing and all of
 *  that." It is the headline request of the whole people brief, and
 *  `docs/CAREER_MODE.md` independently calls it "the signature screen and the
 *  only one that gets the lit stage outside a results moment: a face, a
 *  question, and three answers whose consequences are stated plainly."
 *
 * This file is the room. The career system owns the questions, the answers and
 * what they cost; it hands them in through `PressConferenceSpec` and gets a
 * callback per answer. Nothing in here knows what morale is.
 *
 * ---------------------------------------------------------------------------
 * THE COMPOSITION, AND WHY IT IS A PHOTOGRAPH RATHER THAN A ROW OF PORTRAITS
 * ---------------------------------------------------------------------------
 *
 * Three layers in depth, and the whole thing lives or dies on the third:
 *
 *   1. THE BACKDROP. A step-and-repeat board. This is the single most
 *      recognisable object in the sport's media architecture — the wall of
 *      repeated marks behind every driver who has ever answered a question — and
 *      it is free, because it is TYPE. It carries the championship's own name
 *      and the round, set in the display face the rest of the interface uses.
 *      No real sponsor artwork anywhere, which `CAREER_MODE.md` calls out as
 *      precisely the layer to leave off.
 *   2. THE PANEL. Two to four people behind a desk, hands on it, a microphone
 *      each, a name plate each, and — the detail that ties this screen to the
 *      rest of the career — THEIR OWN HELMET sitting on the desk beside them,
 *      drawn by `DriverPortrait.ts` from the same six numbers the player chose
 *      on the create screen. It is the one object that says the person in the
 *      middle of this room is you.
 *   3. THE FOREGROUND. The backs of journalists' heads, cropped by the bottom
 *      edge, black, with one rim of the key light. Cost: about forty path nodes
 *      for the whole row. Take it away and this is three portraits on a
 *      wallpaper; leave it in and the viewer is sitting in the fourth row.
 *
 * ---------------------------------------------------------------------------
 * COST
 * ---------------------------------------------------------------------------
 *
 * One inline SVG, no filters, no animation, no WebGL context, nothing on a
 * timer. It is DOM, it is painted once, and it cannot run during a session
 * because a session does not open it. Measured numbers are in the report.
 */

// ===========================================================================
// The contract with the career system
// ===========================================================================

export interface PressPanelist {
  /** Driver id, or whatever the career calls the player. */
  id: string;
  firstName: string;
  lastName: string;
  /** Three-letter code, for the name plate. */
  code?: string;
  teamName: string;
  colour: number;
  accent: number;
  isPlayer?: boolean;
  raceNumber?: number;
  /**
   * The player's designed helmet. Omitted for the AI, which derives one from
   * its id exactly as the podium already does.
   */
  helmet?: HelmetDesign;
  /** The player's, if they chose one. */
  face?: DriverFace | null;
}

export type AnswerTone = 'warm' | 'cool' | 'sharp' | 'hot';

export interface PressEffect {
  /** "Chassis morale", "Fan rating", "Rivalry with Norris". */
  label: string;
  /** Rendered as +8 / -6, coloured. Omit for an effect with no number. */
  value?: number;
}

export interface PressAnswer {
  id: string;
  text: string;
  /**
   * The colour of the rail down the leading edge.
   *
   * It is the interface's existing signal vocabulary and it means what it means
   * everywhere else: green is the generous answer, white the neutral one,
   * yellow the pointed one, red the one that burns something down.
   */
  tone?: AnswerTone;
  /** Stated plainly. Not a hover, not a tooltip. */
  effects?: readonly PressEffect[];
  /** Greyed, with the reason, for an answer this career cannot give. */
  unavailable?: string;
}

export interface PressQuestion {
  id: string;
  text: string;
  /** What they say before they ask. */
  lead?: string;
  /** Who asked. Generated from the round's seed when omitted. */
  askedBy?: { name: string; outlet: string; portrait?: string };
  answers: readonly PressAnswer[];
}

export interface PressConferenceSpec {
  circuitName: string;
  tierName: string;
  /** Printed across the backdrop. Defaults to the tier. */
  seriesName?: string;
  /** "Round 4", "Post-race". Printed on the desk. */
  round?: string;
  /** Two to four. More than four and nobody's face is bigger than a stamp. */
  panel: readonly PressPanelist[];
  /** Anything at all, so the room is the same room every time it is opened. */
  seed?: number;
  questions: readonly PressQuestion[];
  /** Called as each answer is taken. The career applies the consequences. */
  onAnswer?(question: PressQuestion, answer: PressAnswer, index: number): void;
  /** Called after the last question is answered. */
  onDone?(): void;
}

export interface PressConferenceHandle {
  el: HTMLElement;
  /** Advances without an answer. Returns false when there is nothing left. */
  next(): boolean;
  destroy(): void;
}

// ===========================================================================
// The room
// ===========================================================================

function div(cls: string, parent: HTMLElement, text?: string): HTMLElement {
  const d = document.createElement('div');
  d.className = cls;
  if (text !== undefined) d.textContent = text;
  parent.appendChild(d);
  return d;
}

/**
 * The room: a lit wall, the drivers behind a desk, a name and a microphone in
 * front of each. The desk is a layer over the pictures, so it crops them.
 */
export function pressRoom(spec: PressConferenceSpec): HTMLElement {
  const panel = spec.panel.slice(0, 4);
  const stage = document.createElement('div');
  stage.className = 'pc-stage of-' + panel.length;
  stage.setAttribute('role', 'img');
  stage.setAttribute('aria-label',
    'Press conference at ' + spec.circuitName + ', '
    + panel.map((p) => p.firstName + ' ' + p.lastName).join(', ') + ' on the panel.');

  const wall = div('pc-wall', stage);
  const series = spec.seriesName || spec.tierName;
  for (let row = 0; row < 7; row++) div('pc-wall-row', wall, Array(36).fill(series).join('   ·   '));
  if (spec.round) div('pc-round', stage, spec.round);

  const seats = div('pc-seats', stage);
  for (const p of panel) {
    const seat = div('pc-seat' + (p.isPlayer ? ' me' : ''), seats);
    seat.style.setProperty('--team', hex(p.colour));
    const art = div('pc-art', seat);
    art.appendChild(driverPicture(p.helmet ?? helmetForDriver(p.id), {
      suit: p.colour, accent: p.accent, number: p.raceNumber, pose: 'desk', face: p.face,
    }));
  }
  const desk = div('pc-desk', stage);
  for (const p of panel) {
    const place = div('pc-place' + (p.isPlayer ? ' me' : ''), desk);
    place.style.setProperty('--team', hex(p.colour));
    div('pc-mic', place);
    const plate = div('pc-plate', place);
    div('pc-plate-name', plate, p.isPlayer ? 'You' : p.lastName);
    div('pc-plate-team', plate, p.teamName);
  }
  return stage;
}

// ===========================================================================
// The screen
// ===========================================================================

/**
 * The whole thing: the room, a question, and the answers.
 *
 * One question at a time. A press conference that put all three on the screen
 * would be a form, and the reason this is the signature screen is that it is a
 * conversation — you say a thing, it lands, somebody else asks the next one.
 */
export function buildPressConference(
  parent: HTMLElement, spec: PressConferenceSpec,
): PressConferenceHandle {
  const root = document.createElement('div');
  root.className = 'presser';
  parent.appendChild(root);

  const room = document.createElement('div');
  room.className = 'presser-room';
  room.appendChild(pressRoom(spec));
  root.appendChild(room);

  const step = document.createElement('div');
  step.className = 'presser-step';
  root.appendChild(step);

  const ask = document.createElement('div');
  ask.className = 'presser-ask';
  root.appendChild(ask);

  const answers = document.createElement('div');
  answers.className = 'presser-answers';
  root.appendChild(answers);

  const room3 = journalistsFor(String(spec.seed ?? 1) + spec.circuitName, spec.questions.length);
  let index = 0;

  function render(): void {
    const q = spec.questions[index];
    ask.replaceChildren();
    answers.replaceChildren();
    if (!q) {
      step.textContent = 'Media session complete';
      const done = document.createElement('div');
      done.className = 'presser-picked';
      done.textContent = 'That is the room done with you. '
        + 'What was said here reaches the factory before you do.';
      answers.appendChild(done);
      return;
    }

    step.textContent = `Question ${index + 1} of ${spec.questions.length} · `
      + `${spec.circuitName} · ${spec.tierName}`;

    // Who is asking. A named journalist when the career supplied one, otherwise
    // one of this round's own room — the same person every time it is opened.
    const j: Asker = q.askedBy
      ? {
        name: q.askedBy.name,
        outlet: q.askedBy.outlet,
        portrait: q.askedBy.portrait ?? personFor(q.askedBy.name, 'journalist').portrait,
      }
      : askerFrom(room3[index] ?? room3[0]);

    const facewrap = document.createElement('div');
    facewrap.className = 'presser-ask-face';
    facewrap.appendChild(personPicture(j.portrait, { crop: 'face' }));
    ask.appendChild(facewrap);

    const body = document.createElement('div');
    body.className = 'presser-ask-body';
    const who = document.createElement('div');
    who.className = 'presser-ask-who';
    const b = document.createElement('b');
    b.textContent = j.name;
    who.append(b, document.createTextNode(' · ' + j.outlet));
    body.appendChild(who);
    const text = document.createElement('div');
    text.className = 'presser-q';
    text.textContent = q.text;
    if (q.lead) div('presser-lead', body, q.lead);
    body.appendChild(text);
    ask.appendChild(body);

    for (const a of q.answers) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'presser-answer tone-' + (a.tone ?? 'cool');
      const line = document.createElement('div');
      line.textContent = a.text;
      btn.appendChild(line);

      if (a.effects && a.effects.length > 0) {
        const cost = document.createElement('div');
        cost.className = 'presser-cost';
        for (const e of a.effects) {
          const chip = document.createElement('span');
          if (e.value !== undefined) {
            // Less pressure is good news. Everything else is better when there is more of it.
            chip.className = (e.value >= 0) === (e.label !== 'Pressure') ? 'up' : 'down';
            chip.textContent = (e.label === 'Fan rating' ? 'Fans' : e.label) + (e.value >= 0 ? ' up' : ' down') + (Math.abs(e.value) >= 6 ? ' a lot' : '');
          } else {
            chip.textContent = e.label;
          }
          cost.appendChild(chip);
        }
        btn.appendChild(cost);
      }

      if (a.unavailable) {
        btn.disabled = true;
        const why = document.createElement('div');
        why.className = 'presser-cost';
        why.textContent = a.unavailable;
        btn.appendChild(why);
      } else {
        btn.addEventListener('click', () => {
          spec.onAnswer?.(q, a, index);
          index += 1;
          render();
          // The button that had the focus has gone, and a pad was left with nothing.
          answers.querySelector('button')?.focus({ preventScroll: true });
          if (index >= spec.questions.length) spec.onDone?.();
        });
      }
      answers.appendChild(btn);
    }
  }

  render();

  return {
    el: root,
    next(): boolean {
      if (index >= spec.questions.length) return false;
      index += 1;
      render();
      if (index >= spec.questions.length) spec.onDone?.();
      return true;
    },
    destroy(): void { root.remove(); },
  };
}

interface Asker { name: string; outlet: string; portrait: string }

function askerFrom(j: Journalist | undefined): Asker {
  const p = j ?? personFor('press:fallback', 'journalist');
  return {
    name: p.firstName + ' ' + p.lastName,
    outlet: (p as Journalist).outlet ?? 'Paddock press',
    portrait: p.portrait,
  };
}
