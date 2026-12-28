import { card, el, meter, nth, races, usd } from './teamKit';
import type { Career } from '../career/Career';
import { outlook } from '../career/Advice';
import { capSpent } from '../career/MyTeam';

/** The team's money, in the order a person asks about it. */

export function paintMoney(host: HTMLElement, career: Career): void {
  const t = career.myTeam;
  if (!t) return;
  const o = outlook(career);
  const l = t.ledger;
  const left = Math.max(0, career.calendar.length - career.round);

  // --- The answer first ----------------------------------------------------
  const top = el('div', 'tm-sums', host);
  sum(top, 'In the bank', usd(t.cashUsd), 'What you can spend today', t.cashUsd < 0 ? 'bad' : '');
  sum(top, 'Still to come', '+' + usd(o.sponsorsLeftUsd + o.prizeUsd),
    left > 0 ? 'Over the next ' + races(left) + ', and prize money at the end' : 'Prize money, at the end of the season');
  const spare = o.yearEndUsd - o.nextSeasonUsd;
  sum(top, 'Left after next year’s bills', usd(spare),
    spare >= 0 ? 'What you have, plus what is to come, less what next year costs to run.'
      : 'You will not cover next year’s running costs. Spend less, or score points.',
    spare < 0 ? 'bad' : 'good');

  const cols = el('div', 'tm-two', host);
  const left1 = el('div', 'tm-col', cols);
  const right1 = el('div', 'tm-col', cols);

  // --- In and out ----------------------------------------------------------
  const income = card(left1, 'Money coming in', '', 'This season');
  const inTotal = l.commercialUsd + o.sponsorsLeftUsd + Math.max(l.prizeUsd, o.prizeUsd);
  bar(income, 'Sponsors and TV', l.commercialUsd, o.sponsorsLeftUsd, inTotal,
    'Paid after every race. More fans, more money.');
  bar(income, 'Prize money', l.prizeUsd, l.prizeUsd > 0 ? 0 : o.prizeUsd, inTotal,
    'Paid once, for where the team finishes. This is for ' + nth(o.position) + ', where you are now.');
  el('div', 'tm-key', income, 'The faded part has not been paid yet.');

  const out = card(right1, 'Money going out', '', 'This season');
  const rows: [string, number, string][] = [
    ['Wages', l.staffUsd, 'Everybody at the factory. Paid at the start of the year.'],
    ['Upgrades', l.developmentUsd, 'What you have spent on the car.'],
    ['Buildings', l.facilityUsd, 'Running them, and making them better.'],
    ['Engine', l.engineUsd, 'Your supplier’s yearly fee.'],
    ['Drivers', l.salariesUsd, 'Your teammate’s pay. You drive for free.'],
    ['Fines', l.fineUsd, 'For breaking the spending limit.'],
  ];
  const outTotal = rows.reduce((a, [, v]) => a + v, 0);
  for (const [name, value, note] of rows) {
    if (value > 0) bar(out, name, value, 0, outTotal, note);
  }

  // --- The rule everybody races under --------------------------------------
  const spent = capSpent(l), cap = career.rules.capUsd;
  const limit = card(left1, 'The spending limit', '', cap === null ? 'None' : usd(spent) + ' of ' + usd(cap) + ' used');
  if (cap === null) el('p', 'tm-text', limit, 'You chose to race without one. You may spend everything you have.');
  else {
    const room = cap - spent;
    meter(limit, spent / cap, room < 0 ? 'bad' : room < 12_000_000 ? 'warn' : '');
    el('p', 'tm-text', limit, room >= 0
      ? 'You may spend another ' + usd(room) + ' this season on wages, buildings and upgrades. '
        + 'Drivers and the engine do not count, so a rich team spends its extra money there.'
      : 'You are ' + usd(-room) + ' over. There will be a fine and lost points at the end of the season.');
  }

  const goals = card(left1, 'Sponsor bonuses', '', 'Paid at the end of the season');
  for (const g of career.teamObjectives()) {
    const row = el('div', 'tm-goal' + (g.met ? ' met' : ''), goals);
    el('span', 'goal-mark', row, g.met ? '✓' : '');
    const text = el('div', 'tm-goal-text', row);
    el('div', 'tm-goal-name', text, g.label);
    el('div', 'tm-goal-how', text, g.id === 'position'
      ? 'You are ' + nth(Math.max(1, g.done)) + ' now'
      : g.met ? 'Done' : g.done + ' so far');
    el('b', 'tm-goal-pay', row, '+' + usd(g.rewardUsd));
  }

  el('p', 'tm-text', host, 'Next season starts with a bill of ' + usd(o.nextSeasonUsd)
    + ' for wages, buildings, the engine and your teammate. It is paid on the first day.');
}

function sum(host: HTMLElement, label: string, value: string, note: string, tone = ''): void {
  const c = el('div', 'tm-sum' + (tone ? ' ' + tone : ''), host);
  el('div', 'tm-sum-label', c, label);
  el('div', 'tm-sum-value', c, value);
  el('div', 'tm-sum-note', c, note);
}

function bar(
  host: HTMLElement, name: string, paid: number, due: number, total: number, note: string,
): void {
  const row = el('div', 'tm-bar', host);
  const top = el('div', 'tm-line-top', row);
  el('span', '', top, name);
  el('b', '', top, usd(paid + due));
  const track = el('div', 'tm-meter', row);
  for (const [cls, v] of [['', paid], ['due', due]] as const) {
    if (v > 0) el('span', cls, track).style.width = v / Math.max(1, total) * 100 + '%';
  }
  el('div', 'tm-line-note', row, note);
}
