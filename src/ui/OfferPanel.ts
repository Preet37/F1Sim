import './myteam.css';
import { btn, el, meter, usd } from './teamKit';
import { ask } from './Dialog';
import { fact } from './TeamUpgrades';
import type { Career } from '../career/Career';
import { LEAVES_UNDER, MAX_YEARS, PAY_STEP_USD, TRIES, moodWord, type Offer } from '../career/Contracts';
import type { WorldDriver } from '../career/World';

/**
 * An offer to a driver: the pay, the years, and who comes first. The same box for the driver the
 * team has and for one it would like to have. The answer is written by the game, as a fact.
 */

/** What was being offered, kept while the page is painted again. */
const drafts = new Map<string, Offer>();

const yearsText = (n: number): string => n + (n === 1 ? ' year' : ' years');

export function offerPanel(host: HTMLElement, career: Career, d: WorldDriver, onChange: () => void): void {
  const mine = career.teammate()?.id === d.id, year = career.season.year, key = career.state.seed + '/' + year + '/' + d.id;
  const draft = drafts.get(key) ?? { payUsd: Math.round(d.salaryUsd / PAY_STEP_USD) * PAY_STEP_USD, years: 2, numberOne: mine && !!career.driverDeal()?.numberOne };
  drafts.set(key, draft);
  const talk = career.talkWith(d), left = TRIES - (talk?.tries ?? 0), wants = talk?.answer.kind === 'counter' ? talk.answer.offer : null;
  const root = el('div', 'tm of', host);
  el('h3', 'of-title', root, mine ? 'A new deal' : 'Your offer');

  // --- What they said the last time ----------------------------------------
  const said = el('div', 'of-said', root);
  said.setAttribute('role', 'status');
  const send = (offer: Offer): void => {
    const r = career.makeOffer(d, offer);
    if (!r.ok) { said.textContent = r.reason; said.className = 'of-said no'; return; }
    if (r.answer?.kind === 'yes') drafts.delete(key);
    onChange();
  };
  const make = (offer: Offer): void => {
    const mate = career.teammate();
    if (mine || !mate) { send(offer); return; }
    void ask('Offer the second car to ' + d.firstName + ' ' + d.lastName + '?', 'If the answer is yes, you pay '
      + usd(career.offerCost(d, offer.payUsd).totalUsd) + ' today, and ' + mate.firstName + ' ' + mate.lastName + ' loses the seat and becomes a reserve.', 'Make the offer')
      .then((yes) => { if (yes) send(offer); });
  };
  if (talk && talk.answer.kind !== 'yes') {
    said.classList.add(talk.answer.kind);
    el('b', '', said, talk.answer.kind === 'no' ? 'The answer is no' : 'Not yet');
    el('span', '', said, talk.answer.reason);
    if (wants) {
      el('span', '', said, 'Would sign for ' + usd(wants.payUsd) + ' a year, ' + yearsText(wants.years) + (wants.numberOne ? ', as number one.' : '.'));
      const cost = career.offerCost(d, wants.payUsd).totalUsd;
      const yes = btn(said, 'Agree to that', 'btn primary tm-start', () => send(wants));
      yes.disabled = cost > (career.myTeam?.cashUsd ?? 0);
    }
  }
  if (left <= 0) { el('p', 'tm-line-note', root, 'You can talk again after the next race.'); return; }

  // --- The offer -------------------------------------------------------------
  const top = el('div', 'tm-line-top', root);
  el('span', '', top, 'Pay for a year');
  const pay = el('b', 'of-pay', top), slider = document.createElement('input');
  const low = Math.floor(d.salaryUsd * 0.5 / PAY_STEP_USD), high = Math.ceil(Math.max(d.salaryUsd * 2, wants?.payUsd ?? 0) / PAY_STEP_USD);
  slider.type = 'range';
  slider.className = 'tr-slider';
  Object.assign(slider, { min: String(low), max: String(high), step: '1', value: String(Math.round(draft.payUsd / PAY_STEP_USD)) });
  slider.setAttribute('aria-label', 'Pay for a year');
  root.appendChild(slider);
  el('div', 'tm-line-note', root, (mine ? 'Paid now: ' : 'Usual pay: ') + usd(d.salaryUsd) + ' a year.');

  const pick = <T,>(name: string, of: readonly (readonly [T, string])[], now: () => T, take: (v: T) => void): void => {
    const seg = el('div', 'tm-seg', root), all: HTMLButtonElement[] = [];
    seg.setAttribute('role', 'group');
    seg.setAttribute('aria-label', name);
    const show = (): void => all.forEach((b, i) => { b.classList.toggle('on', of[i][0] === now()); b.setAttribute('aria-pressed', String(of[i][0] === now())); });
    for (const [v, label] of of) all.push(btn(seg, label, '', () => { take(v); show(); paint(); }, name + ': ' + label));
    show();
  };
  pick('Length', Array.from({ length: MAX_YEARS }, (_, i) => [i + 1, yearsText(i + 1)] as const), () => draft.years, (v) => { draft.years = v; });
  pick('Place in the team', [[false, 'Equal to you'], [true, 'Number one']] as const, () => draft.numberOne, (v) => { draft.numberOne = v; });
  const place = el('div', 'tm-line-note', root), facts = el('div', 'tm-facts', root);
  const go = btn(root, 'Make this offer', 'btn tm-start' + (wants ? '' : ' primary'), () => make({ ...draft }));
  el('div', 'tm-line-note', root, left === TRIES ? 'You can make three offers between two races.' : left === 1 ? 'This is the last try before the next race.' : left + ' tries left before the next race.');

  function paint(): void {
    const cost = career.offerCost(d, draft.payUsd), cash = career.myTeam?.cashUsd ?? 0;
    pay.textContent = usd(draft.payUsd);
    slider.style.setProperty('--at', (draft.payUsd / PAY_STEP_USD - low) / Math.max(1, high - low) * 100 + '%');
    slider.setAttribute('aria-valuetext', usd(draft.payUsd));
    place.textContent = draft.numberOne ? 'They ask for less, but every time you finish ahead of them their mood drops.' : 'Whoever is faster is in front.';
    facts.innerHTML = '';
    fact(facts, 'To the end of', String(year + draft.years - (mine ? 0 : 1)));
    if (cost.buyoutUsd > 0) fact(facts, 'Their old team gets', usd(cost.buyoutUsd));
    fact(facts, 'You pay today', cost.totalUsd > 0 ? usd(cost.totalUsd) : 'Nothing');
    if (cost.totalUsd > cash) fact(facts, 'In the bank', usd(cash));
    go.disabled = cost.totalUsd > cash;
  }
  slider.addEventListener('input', () => { draft.payUsd = Number(slider.value) * PAY_STEP_USD; paint(); });
  paint();
}

/** How the second driver feels, and the last things that made it so. */
export function moodOf(host: HTMLElement, career: Career): void {
  const deal = career.driverDeal(), mate = career.teammate();
  if (!deal || !mate) return;
  const box = el('div', 'tm-line', host), top = el('div', 'tm-line-top', box);
  el('span', '', top, 'Mood');
  el('b', '', top, moodWord(deal.mood));
  meter(box, deal.mood / 100, deal.mood >= 55 ? 'good' : deal.mood >= LEAVES_UNDER ? 'warn' : 'bad');
  for (const w of deal.why) {
    const row = el('div', 'of-why', box);
    el('span', '', row, w.text);
    if (w.by !== 0) el('b', w.by > 0 ? 'up' : 'down', row, (w.by > 0 ? '+' : '−') + Math.abs(w.by));
  }
  if (deal.mood < LEAVES_UNDER) el('div', 'tm-warn', box, 'Leaves when the contract is over, unless there is a better deal.');
  else if (deal.numberOne) el('div', 'tm-line-note', box, 'You promised that they come first.');
}
