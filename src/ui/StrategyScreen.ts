import './strategy.css';
import type { Driver, Team } from '../data/teams';
import { getCompound, type CompoundId } from '../data/tires';
import type { TrackDefinition } from '../data/tracks/TrackDefinition';
import {
  pitLossS, plannedStrategy, stintLife, strategyOptions, type StintLife, type StrategyOption,
} from '../race/Strategy';
import { button, el } from './frontendKit';
import { weatherGlyphSvg } from './Hud';
import { principalNameOf } from './people/Cast';
import { personPicture } from './people/Portrait';

/**
 * The tyre plan, before the lights.
 *
 * Every number is read off the model the race then runs: how long a tyre lasts
 * from its wear, the team and the circuit, and what a stop costs from the pit
 * lane and the crew. There is no predicted race time, because nothing in the
 * game works one out and a made-up one would be believed.
 *
 * The player chooses for their own car. The team-mate's plan is shown and not
 * chosen: it decides who is in whose way later, and running the other car is
 * somebody else's job.
 */

export interface StrategyScreenOptions {
  team: Team;
  /** The two drivers of the team, the player first. */
  drivers: readonly Driver[];
  /** Which of `drivers` the player is. */
  playerIndex: number;
  track: TrackDefinition;
  laps: number;
  /** Chosen option id, by driver id. Only the player's is ever written. */
  chosen: Record<string, string>;
  onChoose: (driverId: string, optionId: string) => void;
}

/** The three plans in words. Keyed by the ids `strategyOptions` hands out. */
const PLAN: Record<string, { name: string; why: string }> = {
  'one-stop': { name: 'One stop', why: 'The least time in the pits. The second set has a long way to go, so be gentle with it.' },
  'two-stop': { name: 'Two stops', why: 'Fresh tyres twice, and twice the time in the pits.' },
  aggressive: { name: 'Fast start', why: 'Soft tyres to gain places early. They wear out first, so you stop soon.' },
};

export function buildStrategyScreen(parent: HTMLElement, opts: StrategyScreenOptions): void {
  const { team, drivers, track, laps } = opts;
  const me = drivers[opts.playerIndex];
  const life = stintLife(team, me, track, laps);
  const options = strategyOptions(team, me, track, laps);

  // --- The boss, and the sky ---
  const head = el('div', 'tp-head', parent);
  const face = el('div', 'tp-face', head);
  face.appendChild(personPicture('principal:' + team.id, { suit: team.colour, accent: team.accent, crop: 'face' }));
  const say = el('div', 'tp-say', head);
  el('div', 'tp-who', say, principalNameOf(team.id) + ', team principal');
  el('div', 'tp-line', say, principalLine(options, life));

  // The race keeps its weather to itself. The circuit's own chance of rain is
  // the only thing anybody really knows beforehand.
  const wet = track.rainChance;
  const sky = el('div', 'tp-sky', head);
  const glyph = el('div', 'tp-glyph ' + (wet > 0.15 ? 'is-wet' : 'is-dry'), sky);
  glyph.appendChild(weatherGlyphSvg());
  const words = el('div', '', sky);
  el('div', 'tp-sky-word', words, wet >= 0.5 ? 'Rain is likely' : wet > 0.15 ? 'It might rain' : 'It should stay dry');
  el('div', 'tp-sky-note', words, `${Math.round(wet * 100)}% chance here. Track ${Math.round(track.baseTrackTempC)}°.`);

  // --- The three tyres ---
  const tyres = el('div', 'tp-tyres', parent);
  for (const [id, what] of [['soft', 'Fastest'], ['medium', 'In between'], ['hard', 'Slowest']] as const) {
    const t = el('div', 'tp-tyre', tyres);
    disc(t, id);
    const w = el('div', '', t);
    el('div', 'tp-tyre-name', w, getCompound(id).name);
    const n = Math.round(life[id]);
    el('div', 'tp-tyre-note', w, what + (n >= laps ? '. Would last the race.' : `. Good for about ${n} laps.`));
  }
  const rule = el('div', 'tp-rule', tyres);
  el('p', '', rule, 'In a dry race you must use two kinds of tyre, so everybody stops at least once.');
  el('p', '', rule, `A stop costs about ${Math.round(pitLossS(team, track))} seconds here.`);

  const cols = el('div', 'tp-cols', parent);

  // --- Your plan ---
  const mine = el('section', '', cols);
  el('h2', 'tp-title', mine, 'Pick your plan');
  const cards = options.map((o) => {
    const b = button('tp-card', mine, () => { opts.onChoose(me.id, o.id); mark(o.id); });
    fillCard(b, o);
    return b;
  });
  const mark = (picked: string): void => {
    cards.forEach((c, i) => {
      c.classList.toggle('on', options[i].id === picked);
      c.setAttribute('aria-pressed', String(options[i].id === picked));
    });
  };
  // The same function that gives the car its plan, so what is lit here is what
  // the car gets even if nobody touches it.
  mark(plannedStrategy(team, me, track, laps, opts.chosen[me.id]).id);

  // --- Everybody else in the team ---
  for (const [i, driver] of drivers.entries()) {
    if (i === opts.playerIndex) continue;
    const theirs = el('section', 'tp-mate', cols);
    el('h2', 'tp-title', theirs, 'Your teammate');
    const card = el('div', 'tp-card', theirs);
    fillCard(card, plannedStrategy(team, driver, track, laps), `${driver.firstName} ${driver.lastName}`);
    el('p', 'tp-note', theirs, 'The team picks this one. If you are on different plans, one of you may be asked to let the other past.');
  }
}

function disc(parent: HTMLElement, id: CompoundId): void {
  const c = getCompound(id);
  const d = el('span', 'tp-disc', parent, c.code);
  d.style.setProperty('--compound', '#' + c.colour.toString(16).padStart(6, '0'));
}

/** One plan: what it is called, the race as a bar, and what to do in words. */
function fillCard(card: HTMLElement, o: StrategyOption, driver = ''): void {
  const plan = PLAN[o.id] ?? { name: o.stops + ' stops', why: o.why };
  const top = el('span', 'tp-card-top', card);
  el('span', 'tp-card-name', top, driver || plan.name);
  if (driver) el('span', 'tp-card-tag quiet', top, plan.name);
  else if (o.label === 'RECOMMENDED') el('span', 'tp-card-tag', top, 'Recommended');

  const bar = el('span', 'tp-bar', card);
  bar.setAttribute('aria-hidden', 'true');
  for (const s of o.stints) {
    const c = getCompound(s.compound);
    const leg = el('span', 'tp-leg is-' + s.compound, bar);
    leg.style.flexGrow = String(s.laps);
    el('b', '', leg, c.name);
    el('span', '', leg, s.laps + ' laps');
  }

  el('span', 'tp-card-do', card, inWords(o));
  if (driver) return;
  el('span', 'tp-card-why', card, plan.why);
  if (o.strain > 1) {
    el('span', 'tp-card-warn', card, `One set has to last longer than it should. Expect the last laps before a stop to be slow.`);
  }
}

/** "Start on Medium. Stop around lap 11 for Hard." */
function inWords(o: StrategyOption): string {
  const name = (i: number): string => getCompound(o.stints[i].compound).name;
  return `Start on ${name(0)}. ` + o.stints.slice(0, -1)
    .map((s, i) => `${i === 0 ? 'Stop' : 'Stop again'} around lap ${s.pitOnLap} for ${name(i + 1)}.`).join(' ');
}

/** The call, and the reason for it. Both are worked out, not written for the circuit. */
function principalLine(options: readonly StrategyOption[], life: StintLife): string {
  const best = options.find((o) => o.label === 'RECOMMENDED') ?? options[0];
  const n = Math.round(life.medium);
  const surface = n < 20 ? `This road eats tyres. A set of mediums is finished after about ${n} laps.`
    : n < 30 ? `The mediums are good for about ${n} laps here.`
      : `This road is kind to tyres. The mediums last about ${n} laps.`;
  return surface + (best.stops === 1
    ? ' I would stop once and keep the car on the road.'
    : ` I would stop ${best.stops === 2 ? 'twice' : best.stops + ' times'} and overtake on fresh tyres.`);
}
