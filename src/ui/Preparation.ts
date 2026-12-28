import './myteam.css';
import { btn, card, el, meter, secs } from './teamKit';
import { trainingGain, type Career } from '../career/Career';
import {
  AMBITION, commercialIncomeAnnualUsd, projectCostUsd, openDepartments, DEPARTMENT_NAME,
} from '../career/MyTeam';
import { SECONDS_PER_SKILL } from '../career/CarPace';
import { driverWear, simulatorGainS, wetGrip } from '../career/OnTrack';
import { getCircuit } from '../data/tracks/circuits';

/**
 * The free days between two races.
 *
 * Two kinds of thing are on offer: getting better, and looking after the people
 * around you. Every card says what it gives in numbers, and those numbers come
 * from the code that applies them.
 */

export interface PreparationOptions {
  career: Career;
  /** Called after a day is spent, so the caller can save. */
  onChange: () => void;
}

type Skill = 'skill' | 'consistency' | 'tyreManagement' | 'wetSkill' | 'racecraft';

/**
 * What each rating really does, and it is not the same for all of them: two
 * change the car in your hands, three only count when you let a session run
 * without you. Saying so is the point of the sentence.
 */
const SKILLS: readonly { key: Skill; name: string; what: (now: number) => string }[] = [
  {
    key: 'tyreManagement', name: 'Looking after tyres',
    what: (v) => 'Your tyres last ' + percent(1 / driverWear(v) - 1, 'longer', 'less')
      + ' than the usual driver’s. This works when you drive.',
  },
  {
    key: 'wetSkill', name: 'Rain',
    what: (v) => 'On a wet road your car has ' + percent(wetGrip(v, 1) - 1, 'more grip', 'less grip')
      + ' than usual. This works when you drive.',
  },
  {
    key: 'skill', name: 'Speed',
    what: (v) => 'Counts in sessions you skip. The next day is worth '
      + secs(trainingGain(v) * SECONDS_PER_SKILL) + ' a lap there. When you drive, the speed is yours.',
  },
  {
    key: 'consistency', name: 'Few mistakes',
    what: () => 'Counts in sessions you skip: fewer crashes and steadier results.',
  },
  {
    key: 'racecraft', name: 'Overtaking',
    what: () => 'Counts in sessions you skip: better at passing and at holding a place.',
  },
];

const percent = (share: number, more: string, less: string): string => {
  const n = Math.abs(share * 100);
  return (n < 0.95 ? n.toFixed(1) : String(Math.round(n))) + '% ' + (share >= 0 ? more : less);
};

export function buildPreparation(
  root: HTMLElement, opts: PreparationOptions,
): { refresh(): void } {
  const { career } = opts;
  const host = el('div', 'tm tm-prep', root);

  const paint = (): void => {
    const at = [...host.querySelectorAll('button')].indexOf(document.activeElement as HTMLButtonElement);
    host.innerHTML = '';
    const left = career.state.prepSlotsLeft;
    const t = career.myTeam;
    const nextId = career.seasonComplete ? null : career.currentCircuitId;
    const where = nextId ? getCircuit(nextId).name : 'next season';

    const top = el('div', 'tm-days', host);
    const pips = el('div', 'tm-pips', top);
    for (let i = 0; i < Math.max(3, left); i++) el('i', i < left ? 'on' : '', pips);
    el('b', '', top, left === 0 ? 'No free days left before ' + where
      : left + (left === 1 ? ' free day' : ' free days') + ' before ' + where);
    if (left === 0) el('span', '', top, 'You get more after the race.');

    const spend = (kind: Parameters<Career['spendPrepSlot']>[0], skill?: Skill): void => {
      if (career.spendPrepSlot(kind, skill)) { opts.onChange(); paint(); }
    };

    const cols = el('div', 'tm-two', host);

    // --- Get better --------------------------------------------------------
    const train = card(cols, 'Train', '', 'Lasts for your whole career');
    for (const s of SKILLS) {
      const now = career.state.player[s.key];
      const r = el('div', 'tm-skill', train);
      const words = el('div', 'tm-goal-text', r);
      const head = el('div', 'tm-line-top', words);
      el('b', '', head, s.name);
      el('span', '', head, (now * 100).toFixed(0) + ' of 100');
      meter(words, now);
      el('div', 'tm-line-note', words, s.what(now));
      const b = btn(r, 'Train +' + (trainingGain(now) * 100).toFixed(1), 'btn', () => spend('train', s.key),
        'Train ' + s.name.toLowerCase() + ', plus ' + (trainingGain(now) * 100).toFixed(1));
      b.disabled = left === 0;
    }

    // --- Everything else ---------------------------------------------------
    const day = card(cols, 'Spend a day on something else');
    const option = (
      name: string, what: string, label: string, kind: Parameters<Career['spendPrepSlot']>[0], done = '',
    ): void => {
      const r = el('div', 'tm-skill', day);
      const words = el('div', 'tm-goal-text', r);
      el('b', '', words, name);
      el('div', 'tm-line-note', words, what);
      const b = btn(r, done || label, 'btn', () => spend(kind), name + ': ' + label);
      b.disabled = left === 0 || done !== '';
    };

    if (nextId) {
      option('Simulator', 'Learn ' + where + ' before you get there. Your car is about '
        + secs(simulatorGainS(nextId)) + ' a lap quicker there, for that one weekend.',
      'Book it', 'simulator', career.simulatorReady ? 'Done' : '');
    }
    if (t) {
      const mood = t.departments.aero.morale;
      const cost = (m: number): number => projectCostUsd(AMBITION.development, 'aero', m, false);
      const saves = 1 - cost(Math.min(100, mood + 5)) / cost(mood);
      option('Factory visit', 'Everybody there works harder: upgrades cost about '
        + Math.max(1, Math.round(saves * 100)) + '% less and fail less often. Mood now: '
        + openDepartments(t).map((d) => DEPARTMENT_NAME[d] + ' ' + Math.round(t.departments[d].morale)).join(', ')
        + '.', 'Go in', 'factory');
      const fans = career.state.narrative.fanRating;
      const more = commercialIncomeAnnualUsd(Math.min(100, fans + 4)) - commercialIncomeAnnualUsd(fans);
      option('Interviews', 'More fans, which is worth about $' + (more / 1e6).toFixed(1)
        + 'M a season from sponsors. The factory misses you a little.', 'Do them', 'media');
      option('Meet a sponsor', '$0.75M in the bank today.', 'Meet them', 'sponsor');
    } else {
      option('Factory visit', 'Your team trusts you a little more. They decide on your next contract.', 'Go in', 'factory');
      option('Interviews', 'More fans, and the bigger teams hear about you.', 'Do them', 'media');
    }
    option('A day off', 'Takes some pressure off. Pressure makes you less steady. Pressure now: '
      + Math.round(career.state.narrative.pressure) + ' of 100.', 'Rest', 'rest');

    if (at >= 0) {
      const all = host.querySelectorAll('button');
      [...all].slice(at).concat([...all]).find((b) => !b.disabled)?.focus({ preventScroll: true });
    }
  };

  paint();
  return { refresh: paint };
}
