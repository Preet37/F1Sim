import { clamp } from '../core/MathUtils';
import { ratingsFor } from './DriverRatings';
import type { WorldDriver } from './World';

/**
 * The second driver: how they feel, what they want, and what they say to an offer.
 *
 * Some of the drivers here have the names of real people. So they never speak: every reason is a
 * plain fact out of the game ("Wants 2 years"), written by the game and not said by anybody.
 */

export interface Offer {
  /** For a year. */
  payUsd: number;
  /** Seasons after this one for a new deal, seasons with this one for a new driver. */
  years: number;
  /** They are told that they come first in the team. */
  numberOne: boolean;
}

export type Answer = { kind: 'yes' } | { kind: 'no'; reason: string } | { kind: 'counter'; reason: string; offer: Offer };

/** What the team and its second driver agreed, and how it is going. */
export interface DriverDeal {
  driverId: string;
  /** 0 to 100. */
  mood: number;
  numberOne: boolean;
  /** What was a fair price when they signed, and how good they were then. */
  fairUsd: number;
  rtg: number;
  /** What moved it lately, the newest first. */
  why: { text: string; by: number }[];
}

export const WHY_KEPT = 4;
/** Under this a driver does not stay once the contract is over. */
export const LEAVES_UNDER = 30;
export const START_MOOD = 60;
/** Nobody listens to a fourth offer in one week. */
export const TRIES = 3;
export const MAX_YEARS = 4;
export const PAY_STEP_USD = 100_000;

export const moodWord = (mood: number): string =>
  mood >= 75 ? 'Very happy' : mood >= 55 ? 'Happy' : mood >= 42 ? 'Fine' : mood >= LEAVES_UNDER ? 'Unhappy' : 'Wants to leave';

export const newDeal = (d: WorldDriver, fairUsd = d.salaryUsd, numberOne = false, mood = START_MOOD): DriverDeal =>
  ({ driverId: d.id, mood, numberOne, fairUsd, rtg: ratingsFor(d).rtg, why: [] });

/** What they are paid against what they are worth by now. Somebody who gets better notices. */
export const payShareOf = (deal: DriverDeal, d: WorldDriver): number =>
  d.salaryUsd / Math.max(1, deal.fairUsd * (1 + clamp((ratingsFor(d).rtg - deal.rtg) * 0.04, -0.2, 0.8)));

/** The same number between 0 and 1 every time it is asked in one season. */
function luck(seed: number, year: number, id: string, what: number): number {
  let h = (seed ^ Math.imul(year, 0x01000193) ^ Math.imul(what, 0x9e3779b9)) >>> 0;
  for (let i = 0; i < id.length; i++) { h = Math.imul(h ^ id.charCodeAt(i), 0x01000193) >>> 0; h ^= h >>> 13; }
  return (Math.imul(h ^ h >>> 16, 0x45d9f3b) >>> 0) / 2 ** 32;
}

/** How far the talks with one driver have come since the last race. */
export interface Talk { tries: number; offer: Offer; answer: Answer }

export interface Talks {
  driver: WorldDriver;
  seed: number;
  year: number;
  /** How much further away the team is than this driver would like, 0 or less when it is good enough. */
  short: number;
  /** The driver's mood when they are on the team already, or null for somebody new. */
  mood: number | null;
  /** The owner's own rating: a better driver would like to come first. */
  ownerRtg: number;
  /** Pay they have now and would be foolish to give up. */
  atLeastUsd?: number;
}

export interface Wish extends Offer { /** The least they say yes to for the years and the place they want. */ floorUsd: number }

const round = (usd: number): number => Math.ceil(usd / PAY_STEP_USD) * PAY_STEP_USD;

/** What this driver has in mind. Nobody shows it to the player. */
export function wishOf(t: Talks): Wish {
  const { driver: d } = t, r = (what: number): number => luck(t.seed, t.year, d.id, what);
  // The young want to be free again soon, and an older driver wants to be safe.
  const years = d.age <= 23 ? 1 + Math.round(r(1)) : d.age >= 33 ? 2 + Math.round(r(1)) : 1 + Math.round(r(1) * 2);
  const numberOne = ratingsFor(d).rtg > t.ownerRtg + 3 && r(2) < 0.6;
  const mult = t.mood === null ? 1 + clamp((t.short + 20) / 80, 0, 0.35) + r(3) * 0.08 : 1.30 - t.mood * 0.004;
  const payUsd = round(Math.max(d.salaryUsd * mult, t.atLeastUsd ?? 0));
  return { payUsd, years, numberOne, floorUsd: Math.round(payUsd * (0.93 + r(4) * 0.05)) };
}

/** What they want for these years and this place: a promise is worth money, and so is the wrong length. */
function priceOf(w: Wish, o: Offer, usd: number): number {
  const place = o.numberOne === w.numberOne ? 1 : o.numberOne ? 0.88 : 1.12;
  return usd * place * (1 + 0.07 * Math.abs(o.years - w.years));
}

export const sameDeal = (a: Offer, b: Offer): boolean => a.payUsd >= b.payUsd && a.years === b.years && (a.numberOne || !b.numberOne);

/**
 * Yes, no, or something else.
 *
 * `asked` is what they asked for the last time, and that is always good enough. A little under the
 * price is a yes, clearly under it is a counter-offer, and far under it is a no.
 */
export function answerTo(t: Talks, o: Offer, asked?: Offer): Answer {
  if (asked && sameDeal(o, asked)) return { kind: 'yes' };
  const w = wishOf(t);
  if (t.short > (o.numberOne ? 8 : 0)) return { kind: 'no', reason: 'Wants a faster car, or a team with a bigger name.' };
  const floor = priceOf(w, o, w.floorUsd), full = priceOf(w, o, w.payUsd);
  if (o.payUsd >= floor) return { kind: 'yes' };
  if (o.payUsd < full * 0.62) return { kind: 'no', reason: 'The pay is far too low.' };
  const offer: Offer = { payUsd: w.payUsd, years: w.years, numberOne: w.numberOne || o.numberOne };
  // What they were promised already stays promised, and then it costs less.
  offer.payUsd = round(priceOf(w, offer, w.payUsd));
  const reason = o.years !== w.years ? 'Wants ' + w.years + (w.years === 1 ? ' year' : ' years') + (offer.payUsd > o.payUsd ? ' and more pay.' : '.')
    : w.numberOne && !o.numberOne ? 'Wants to be the number one driver.' : 'Wants more pay.';
  return { kind: 'counter', reason, offer };
}

/** How pleased somebody is with what they have just signed. */
export function moodAfter(t: Talks, o: Offer): number {
  const w = wishOf(t);
  return clamp((t.mood ?? START_MOOD) + (o.payUsd / priceOf(w, o, w.payUsd) - 1) * 60 + (o.numberOne ? 8 : 0) + (t.mood === null ? 0 : 6), 20, 95);
}

export interface RaceForMood {
  /** Where they finished, or null when the car or the driver stopped. */
  place: number | null;
  /** Where a car of this speed normally finishes. */
  expected: number;
  /** The last place that scores. */
  scoring: number;
  /** The owner finished in front of them. */
  behindOwner: boolean;
  /** What the job is worth against what it pays, 1 for a fair price. */
  payShare: number;
}

/** One race: the largest thing that happened is what they remember. */
export function moodAfterRace(deal: DriverDeal, r: RaceForMood): void {
  const said: { text: string; by: number }[] = [];
  if (r.place === null) said.push({ text: 'Did not finish', by: -2 });
  else if (r.place <= 3) said.push({ text: 'On the podium', by: 6 });
  else if (r.place <= r.scoring) said.push({ text: 'In the points', by: 3 });
  else {
    const by = Math.round(clamp((r.expected - r.place) / 3, -2, 2));
    if (by !== 0) said.push({ text: by > 0 ? 'Finished higher than the car should' : 'Finished lower than the car should', by });
  }
  if (deal.numberOne && r.place !== null) {
    said.push(r.behindOwner ? { text: 'You finished ahead of your number one', by: -3 } : { text: 'Finished ahead of you, as promised', by: 1 });
  }
  // Feelings fade, and what is left of them is about money.
  const rest = 50 + clamp((r.payShare - 1) * 40, -20, 20);
  deal.mood = clamp(deal.mood + said.reduce((n, s) => n + s.by, 0) + (rest - deal.mood) * 0.04, 0, 100);
  deal.why = [...said, ...deal.why].slice(0, WHY_KEPT);
}

// ===========================================================================
// Scouting
// ===========================================================================

export const SCOUT_USD = 400_000;
const RANGE = 16;

/** What is known about somebody nobody has watched: their rating is somewhere in here. */
export function guessOf(d: WorldDriver, seed: number): readonly [number, number] {
  const rtg = ratingsFor(d).rtg, low = Math.round(rtg - RANGE * (0.12 + 0.76 * luck(seed, 0, d.id, 7)));
  const from = clamp(low, 1, 99 - RANGE);
  return [from, from + RANGE];
}

/**
 * Somebody new to racing at this level. Most are ordinary, and a few are very good. What they ask
 * for says nothing about which, because they do not know it either.
 */
export function beginner(d: WorldDriver, seed: number): WorldDriver {
  const by = (luck(seed, 0, d.id, 9) - 0.40) * 0.26, up = (v: number): number => clamp(v + by, 0, 1);
  return {
    ...d, skill: up(d.skill), consistency: up(d.consistency), racecraft: up(d.racecraft), tyreManagement: up(d.tyreManagement), wetSkill: up(d.wetSkill),
    salaryUsd: round(1_800_000 + luck(seed, 0, d.id, 8) * 1_400_000),
  };
}
export const isBeginner = (d: WorldDriver): boolean => d.experience === 0 && d.age <= 22;
