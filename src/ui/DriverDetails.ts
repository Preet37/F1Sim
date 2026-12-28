import './driver.css';
import type { Career } from '../career/Career';
import { ORIGINS, TEMPERAMENTS, originOf, styleChoiceOf, temperamentOf } from '../career/Background';
import { bestResults, formOf, headToHead, milestonesOf, seasonsOf, titlesOf } from '../career/DriverRecords';
import {
  PLAYER_EFFECT, RATING_NAME, RECOGNITION_PERKS,
  accoladeRewardText, averageRatings, drivingProfile, marketValueUsd, buyoutUsd, ratingsFor,
  type AccoladeProgress, type RatingKey,
} from '../career/DriverRatings';
import { nationOf } from '../career/Identity';
import { TIER_CAR, findDriver, raceSeats, type WorldDriver } from '../career/World';
import { buildGoals, money } from './CareerStory';
import { nationPlateSvg } from './DriverPortrait';
import { driverPicture } from './people/Portrait';
import { driverArt, driverLine, driverLook } from './PeopleScreen';
import {
  button, card, chips, circuitName, el, facts, formChart, framed, headToHeadBar, hero, meter, milestoneItems,
  ordinal, plural, ratingBars, ratingChart, seasonTable, tabs, tiles, timeline, type Tone,
} from './profileKit';

/**
 * The player's own pages: who they are, their deal, and how they are getting on.
 *
 * Every figure comes from `Career`. `probe:ratings` fails the build if a screen
 * reads a raw driver attribute, because four of them once did and no two agreed.
 */

export type DetailTab =
  | 'profile' | 'contracts' | 'graph' | 'accolades' | 'rivals' | 'recognition' | 'comparison';

/** Tab id, and what it is called on the strip and at the top of the page. */
export const DETAIL_TABS: readonly [DetailTab, string][] = [
  ['profile', 'Profile'],
  ['contracts', 'Contract'],
  ['graph', 'Progress'],
  ['accolades', 'Accolades'],
  ['rivals', 'Rivals'],
  ['recognition', 'Recognition'],
  ['comparison', 'Compare'],
];

export interface DetailOptions {
  career: Career;
  tab: DetailTab;
  /** Who the comparison is against. */
  compareTo: string | null;
  onTab: (tab: DetailTab) => void;
  onCompareTo: (driverId: string) => void;
  /** Opens anybody's page. */
  onPerson: (id: string) => void;
  /** Called after anything that changes the save. */
  onChange: () => void;
}

export function buildDriverDetails(body: HTMLElement, opts: DetailOptions): void {
  const page = el('div', 'pf', body);
  tabs(page, DETAIL_TABS, opts.tab, opts.onTab, 'dd-subtab');
  switch (opts.tab) {
    case 'profile': profileTab(page, opts); break;
    case 'contracts': contractTab(page, opts); break;
    case 'graph': progressTab(page, opts); break;
    case 'accolades': accoladesTab(page, opts); break;
    case 'rivals': rivalsTab(page, opts); break;
    case 'recognition': recognitionTab(page, opts); break;
    case 'comparison': comparisonTab(page, opts); break;
  }
}

const me = (career: Career): WorldDriver => findDriver(career.world, career.state.playerDriverId)!;

/** The grid the player is measured against, themselves included. */
function grid(career: Career): WorldDriver[] {
  return raceSeats(career.world, career.tier);
}

// ===========================================================================
// Profile
// ===========================================================================

function profileTab(page: HTMLElement, opts: DetailOptions): void {
  const { career } = opts;
  const s = career.state;
  const d = me(career);
  const look = driverLook(career, d);
  const rec = career.ratingsState.record;
  const n = s.narrative;
  const drives = drivingProfile(d, grid(career));

  const text = hero(page, { picture: driverArt(career, d, { pose: 'arms' }), colour: look.colour, number: d.raceNumber, tall: true });
  el('p', 'pf-hero-line', text, driverLine(s, d));
  const id = el('div', 'pf-id', text);
  const nat = el('span', 'pf-id-item', id);
  nat.appendChild(nationPlateSvg(s.player.nationality));
  el('b', '', nat, nationOf(s.player.nationality).name);
  const team = el('span', 'pf-id-item', id);
  el('i', 'pf-swatch', team);
  el('b', '', team, look.team);
  el('span', 'pf-id-item', id, `${s.player.age} years old`);
  tiles(text, [
    { value: String(rec.starts), label: rec.starts === 1 ? 'Race' : 'Races' },
    { value: rec.points.toLocaleString('en-GB'), label: 'Points' },
    { value: String(rec.podiums), label: 'Podiums' },
    { value: String(rec.wins), label: rec.wins === 1 ? 'Win' : 'Wins', best: rec.wins > 0 },
    { value: String(rec.poles), label: 'Poles' },
    { value: String(titlesOf(s, d.id).length), label: 'Titles', best: titlesOf(s, d.id).length > 0 },
  ]);

  // --- Who they are, and what is wanted of them -------------------------------
  const cols = el('div', 'pf-cols wide-left', page);
  const about = card(cols, 'About you');
  const origin = originOf(n.origin);
  const style = styleChoiceOf(n.drivingStyle);
  const temper = temperamentOf(n.temperament);
  if (origin) el('p', 'pf-text', about, origin.story);
  if (temper) el('p', 'pf-text', about, temper.story);
  el('p', 'pf-text', about, startedLine(career));
  const so = soFar(career);
  if (so) el('p', 'pf-text', about, so);
  const words = [origin?.name, style && style.id !== 'allround' ? style.name : null, temper?.name];
  chips(about, words.filter((w): w is string => !!w));
  if (!origin) askStory(about, 'Where do you come from?', ORIGINS, (id) => { n.origin = id; opts.onChange(); opts.onTab('profile'); });
  else if (!temper) askStory(about, 'And what are you like?', TEMPERAMENTS, (id) => { n.temperament = id; opts.onChange(); opts.onTab('profile'); });

  const wanted = card(cols, career.seasonComplete ? 'The season is over' : career.myTeam ? 'Your next targets' : 'What the team wants next');
  if (career.seasonComplete) el('p', 'pf-text', wanted, 'New targets come with the new season.');
  else buildGoals(wanted, career.raceGoals());
  if (!career.myTeam) {
    const goal = career.contractGoal();
    const now = career.ratings().rtg;
    el('p', 'pf-text dd-longgoal', wanted, now >= goal.targetRtg
      ? `They want to see you rated ${goal.targetRtg} by the end of the season. You are already at ${now}.`
      : `By the end of the season they want to see you rated ${goal.targetRtg}. You are at ${now}.`);
  }

  // --- What everybody thinks ---------------------------------------------------
  const stands = card(page, 'How things stand');
  const list = el('div', 'pf-meters', stands);
  for (const m of standings(career)) meter(list, m);

  // --- The season --------------------------------------------------------------
  // Two free-standing columns: a long list on one side must not leave a hole on the other.
  const lower = el('div', 'pf-cols wide-left', page);
  const mid = el('div', 'pf-stack', lower);
  const side = el('div', 'pf-stack', lower);
  const season = card(mid, 'This season', 'Where you finished, race by race. First place is at the top.');
  formChart(season, formOf(s, d.id), career.calendar.length, career.displayName(d.id));
  const all = bestResults(s);
  // Results were not always kept race by race, so an old save knows of wins it cannot place.
  const lost = all.filter((x) => x.position === 1).length < Math.min(rec.wins, 5);
  const best = card(side, 'Your best results', lost ? 'Earlier races were not written down one by one.' : '');
  // Thirteenth is only a best result until there is a better one.
  const results = all.some((x) => x.position <= 10) ? all.filter((x) => x.position <= 10) : all.slice(0, 1);
  if (results.length === 0) el('p', 'pf-empty', best, 'Finish a race and it goes here.');
  else {
    const rows = el('ol', 'dd-best', best);
    for (const r of results) {
      const row = el('li', '', rows);
      el('span', 'dd-best-pos' + (r.position === 1 ? ' won' : ''), row, ordinal(r.position));
      const what = el('span', 'dd-best-what', row);
      el('b', '', what, circuitName(r.circuitId).name);
      el('span', '', what, `${TIER_CAR[r.tier].shortName}, ${r.year}`);
    }
  }

  // --- How they drive ------------------------------------------------------------
  const skills = card(mid, `Your ratings: ${career.ratings().rtg} overall`,
    `What stands out most, against the rest of ${TIER_CAR[career.tier].shortName}: ${drives.style.toLowerCase()}.`);
  ratingBars(skills, career.ratings(), {
    against: averageRatings(grid(career).map((x) => ratingsFor(x))),
    againstName: TIER_CAR[career.tier].shortName + ' average',
    effects: PLAYER_EFFECT, order: ['pac', 'rac', 'foc', 'awa', 'exp'],
  }).classList.add('two');

  // --- The record -------------------------------------------------------------------
  const record = card(mid, 'Season by season');
  seasonTable(record, seasonsOf(s, d.id), (t) => career.teamNameOf(t));
  const firsts = card(side, 'Milestones');
  const items = milestoneItems(milestonesOf(s));
  if (items.length === 0) el('p', 'pf-empty', firsts, 'Your first race will be the first thing here.');
  else timeline(firsts, items.reverse());
}

/** A career from before the story questions existed can still answer them. It moves no numbers. */
function askStory(parent: HTMLElement, title: string, options: readonly { id: string; name: string }[], pick: (id: string) => void): void {
  el('h3', 'dd-ask', parent, title);
  const row = el('div', 'pf-row', parent);
  for (const o of options) button('dd-ask-pick', row, () => pick(o.id)).textContent = o.name;
  el('p', 'pf-small', parent, 'This changes what people say to you, not how fast you are.');
}

/** The career in a sentence, once there is something to say. */
function soFar(career: Career): string {
  const r = career.ratingsState.record;
  if (r.starts < 5) return '';
  const got = [r.wins > 0 ? plural(r.wins, 'win') : '', r.podiums > r.wins ? plural(r.podiums, 'podium') : ''].filter(Boolean);
  return `${plural(r.starts, 'race')} in, you have ${got.length > 0 ? got.join(' and ') : r.points > 0 ? `${r.points} points and no podium yet` : 'still to score a point'}.`;
}

function startedLine(career: Career): string {
  const s = career.state;
  const first = s.history[0];
  const year = first?.year ?? s.season.year;
  const tier = first?.playerTier ?? s.tier;
  const team = career.teamNameOf(first?.playerTeamId ?? s.teamId);
  const now = s.season.year - year;
  if (career.myTeam) {
    return now === 0 ? `You own the team you drive for, and ${year} is its first season.`
      : `You own the team you drive for. It has been racing since ${year}.`;
  }
  return now === 0
    ? `This is your first season in a race car that somebody else pays for: ${team}, in ${TIER_CAR[tier].shortName}.`
    : `You started with ${team} in ${TIER_CAR[tier].shortName} in ${year}.`;
}

/** The four numbers people keep on the player, each with what it is good for. */
function standings(career: Career): { label: string; value: number; word: string; text: string; tone: Tone }[] {
  const n = career.state.narrative;
  const owner = career.myTeam !== null;
  const trust = n.trust ?? 50;
  const say = (v: number, words: [number, string][]): string => words.find(([at]) => v >= at)?.[1] ?? '';
  const out: ReturnType<typeof standings> = [
    {
      label: 'Reputation', value: n.reputation, tone: 'plain',
      word: say(n.reputation, [[80, 'A star'], [60, 'Well known'], [35, 'Known'], [15, 'Heard of'], [0, 'Unknown']]),
      text: owner ? 'What the paddock thinks of you. Better engines and better drivers become possible as it grows.'
        : 'What the paddock thinks of you. The higher it is, the better the teams that call at the end of a season.',
    },
    {
      label: 'Fans', value: n.fanRating, tone: 'plain',
      word: say(n.fanRating, [[80, 'Adored'], [55, 'Loved'], [30, 'Liked'], [12, 'A small crowd'], [0, 'Your family']]),
      text: owner ? 'How many people have come for you. Sponsors pay your team more when there are more of them.'
        : 'How many people have come for you. It changes what the press asks you, and which conversations come your way.',
    },
    {
      label: 'Pressure', value: n.pressure, tone: n.pressure >= 60 ? 'bad' : n.pressure >= 35 ? 'mid' : 'good',
      word: say(n.pressure, [[75, 'Too much'], [50, 'Heavy'], [30, 'You feel it'], [0, 'Under control']]),
      text: 'It takes points off your focus: slower starts, and more mistakes in races you simulate. Good results bring it down.',
    },
  ];
  if (!owner) {
    out.push({
      label: 'Team trust', value: trust, tone: trust >= 60 ? 'good' : trust >= 38 ? 'mid' : 'bad',
      word: say(trust, [[78, 'They would back you'], [58, 'Solid'], [38, 'Wait and see'], [0, 'Your seat is at risk']]),
      text: 'It goes up when you meet the team’s targets and down when you miss them. If it is too low when your contract ends, they will not renew it.',
    });
  }
  return out;
}

// ===========================================================================
// Contract
// ===========================================================================

function contractTab(page: HTMLElement, opts: DetailOptions): void {
  const { career } = opts;
  const s = career.state;
  const goal = career.contractGoal();
  const now = career.ratings();
  const d = me(career);
  // The first deal covers everything. A later one is signed between seasons, so it
  // is in force from the first race after that.
  const moved = s.history.some((h) => h.playerTeamId !== s.teamId);
  const samples = career.ratingsState.history;
  const since = moved ? samples.filter((x) => x.year > goal.signedYear) : samples;
  const sinceTitle = career.myTeam ? 'Your rating so far' : 'Your rating since you signed';
  const cols = el('div', 'pf-cols', page);
  const left = el('div', 'pf-stack', cols);

  if (career.myTeam) {
    const own = card(left, 'You own the team');
    el('p', 'pf-text', own, 'There is nobody here to sack you, and nobody to give you a rise. Your rating is still what everybody else judges you by.');
  } else {
    const deal = card(left, career.teamNameOf(s.teamId));
    const last = s.season.year + Math.max(1, s.contractYears) - 1;
    facts(deal, [
      ['Your contract runs to', `the end of ${last}`],
      ['Seasons left', s.contractYears <= 1 ? 'This is the last one' : String(s.contractYears)],
      ['Pay for a year', money(d.salaryUsd)],
      ['Signed in', String(goal.signedYear)],
    ]);
    const target = card(left, now.rtg >= goal.targetRtg ? 'Target reached' : `${plural(goal.targetRtg - now.rtg, 'point')} to go`,
      `They want you rated ${goal.targetRtg} by the end of this season.`);
    facts(target, [
      ['Your rating now', String(now.rtg)],
      ['When you signed', String(goal.signedRtg)],
      ['Target', String(goal.targetRtg)],
      ['Your seat is at risk below', String(goal.retainRtg)],
    ]);
  }
  const right = el('div', 'pf-stack', cols);
  const chart = card(right, sinceTitle, 'It moves after every race: how you did against what the car was worth.');
  ratingChart(chart, {
    samples: since, of: 'rtg', name: 'Overall rating', height: 300,
    lines: career.myTeam ? [] : [{ at: goal.targetRtg, label: 'Target' }, { at: goal.retainRtg, label: 'Seat at risk' }],
  });
  const worth = card(career.myTeam ? left : right, 'What you are worth');
  facts(worth, [
    ['Market value', money(marketValueUsd(d, now))],
    ...(career.myTeam ? [] : [['Price for another team to buy you out', money(buyoutUsd(d))] as [string, string]]),
  ]);
}

// ===========================================================================
// Progress
// ===========================================================================

function progressTab(page: HTMLElement, opts: DetailOptions): void {
  const samples = opts.career.ratingsState.history;
  const now = opts.career.ratings();
  if (samples.length === 0) {
    // Six empty charts say nothing. The numbers they will start from do.
    const start = card(page, `You start at ${now.rtg}`, 'After every race this page shows what moved, and why.');
    ratingBars(start, now, { effects: PLAYER_EFFECT, order: ['pac', 'rac', 'foc', 'awa', 'exp'] }).classList.add('two');
    return;
  }
  const main = card(page, `Overall: ${now.rtg}`, 'Your last thirty races at most.');
  ratingChart(main, { samples, of: 'rtg', name: 'Overall rating' });
  const notes = opts.career.lastRatingMove?.notes ?? [];
  if (notes.length > 0) {
    const last = card(page, 'After your last race');
    for (const note of notes) el('p', 'pf-text', last, note);
  }
  const small = el('div', 'dd-small', page);
  for (const k of ['pac', 'rac', 'foc', 'awa', 'exp'] as RatingKey[]) {
    const c = card(small, `${RATING_NAME[k]}: ${now[k]}`);
    ratingChart(c, { samples, of: k, name: RATING_NAME[k], height: 170 });
  }
}

// ===========================================================================
// Accolades
// ===========================================================================

function accoladesTab(page: HTMLElement, opts: DetailOptions): void {
  const all = opts.career.accolades();
  el('p', 'pf-text', page, 'Five things counted over your whole career. Each has three steps, and every step makes you a slightly better driver for good.');
  const list = el('div', 'dd-accolades', page);
  for (const a of all) accolade(list, a);
}

function accolade(parent: HTMLElement, a: AccoladeProgress): void {
  const c = card(parent, '', '', 'dd-acc' + (a.complete ? ' done' : ''));
  const head = el('div', 'dd-acc-head', c);
  const steps = el('div', 'dd-acc-steps', head);
  const finished = a.complete ? a.accolade.tiers.length : a.tier - 1;
  steps.setAttribute('role', 'img');
  steps.setAttribute('aria-label', `${finished} of ${a.accolade.tiers.length} steps done`);
  a.accolade.tiers.forEach((_, i) => el('i', i < finished ? 'on' : '', steps));
  el('h2', 'pf-card-title', head, a.accolade.name);
  el('p', 'pf-card-note', c, a.accolade.note);
  const count = el('p', 'dd-acc-count', c);
  el('b', '', count, a.count.toLocaleString('en-GB'));
  count.append(a.complete ? ' and every step finished' : ` of ${a.target.toLocaleString('en-GB')}`);
  const track = el('div', 'pf-meter-track', c);
  el('i', '', track).style.width = Math.max(2, (a.count / a.target) * 100).toFixed(1) + '%';
  el('p', 'dd-acc-reward', c, a.complete
    ? 'You have had everything this one gives.'
    : `Step ${a.tier} gives: ${accoladeRewardText(a.accolade)}`);
}

// ===========================================================================
// Rivals
// ===========================================================================

function rivalsTab(page: HTMLElement, opts: DetailOptions): void {
  const { career } = opts;
  const s = career.state;
  el('p', 'pf-text', page, 'A rivalry grows when you keep finishing close to somebody and cools when you do not. '
    + 'Name one yourself and the press will ask about it, and beating them becomes one of your targets.');
  const list = el('div', 'dd-rivals', page);
  const all = s.narrative.rivalries
    .map((r) => ({ r, d: findDriver(s.world, r.driverId) }))
    .filter((x): x is { r: typeof x.r; d: WorldDriver } => !!x.d)
    .sort((a, b) => b.r.heat - a.r.heat);
  if (all.length === 0) el('p', 'pf-empty', list, 'Nobody has taken an interest in you yet. Race somebody.');
  for (const { r, d } of all) {
    const look = driverLook(career, d);
    const c = card(list, '', '', 'dd-rival');
    c.style.setProperty('--team', look.colour);
    const who = button('dd-rival-who', c, () => opts.onPerson(d.id));
    el('span', 'dd-rival-pic', who).appendChild(driverArt(career, d, { crop: 'face' }));
    const name = el('span', 'dd-rival-name', who);
    el('b', '', name, career.displayName(d.id));
    el('span', '', name, look.team || 'Without a seat');
    const word = r.heat >= 75 ? 'It is personal now' : r.heat >= 50 ? 'Rivals' : r.heat >= 25 ? 'Watching each other' : 'Not much in it yet';
    meter(c, { label: r.declared ? 'Your named rival' : 'Rivalry', value: r.heat, word,
      tone: r.heat >= 75 ? 'bad' : r.heat >= 50 ? 'mid' : 'plain' });
    headToHeadBar(c, headToHead(s, d.id), d.lastName);
    if (!r.declared) {
      const b = button('btn ghost', c, () => {
        career.declareRivalry(r.driverId);
        opts.onChange();
        opts.onTab('rivals');
      });
      b.textContent = 'Name as your rival';
    }
  }
}

// ===========================================================================
// Recognition
// ===========================================================================

function recognitionTab(page: HTMLElement, opts: DetailOptions): void {
  const { career } = opts;
  const rec = career.recognition();
  if (!rec) {
    el('p', 'pf-empty', page, 'This is about you and the other driver in your team, and at the moment there is not one.');
    return;
  }
  const mate = rec.teammate;
  const split = card(page, 'Whose team is it?', 'How much of the garage is behind you, and how much is behind the other car.');
  const row = el('div', 'dd-split', split);
  splitSide(row, career, me(career), rec.mine, 'You', () => opts.onTab('profile'));
  const bar = el('div', 'dd-split-bar', row);
  el('i', 'me', bar).style.flexGrow = String(rec.mine);
  el('i', 'them', bar).style.flexGrow = String(rec.theirs);
  splitSide(row, career, mate, rec.theirs, career.displayName(mate.id), () => opts.onPerson(mate.id));

  const cols = el('div', 'pf-cols', page);
  const gives = card(cols, 'What it gets you');
  const perks = el('div', 'pf-points', gives);
  for (const p of RECOGNITION_PERKS) {
    const on = rec.mine >= p.at;
    const item = el('div', 'pf-point dd-perk' + (on ? '' : ' off'), perks);
    el('span', 'pf-point-mark', item, on ? '✓' : '').setAttribute('aria-label', on ? 'You have this' : 'Not yet');
    el('div', 'pf-point-name', item, p.name);
    el('div', 'pf-point-text', item, p.effect + (on ? '' : ` Needs ${p.at}%.`));
  }

  const why = card(cols, 'Where your share comes from');
  const mine = career.ratings().rtg;
  const theirs = ratingsFor(mate).rtg;
  facts(why, [
    [`Your rating of ${mine} against ${theirs}`, (rec.mine - rec.bonusPct).toFixed(0) + '%'],
    ...rec.breakdown.filter((b) => b.pct > 0 || b.label !== 'It is your own team')
      .map((b) => [b.label, '+' + +b.pct.toFixed(1) + '%'] as [string, string]),
  ]);
  const left = career.state.prepSlotsLeft;
  const go = button('btn ghost dd-meet', why, () => {
    const r = career.takeMeeting();
    if (r.ok) { opts.onChange(); opts.onTab('recognition'); }
  });
  go.textContent = 'Spend a morning at the factory';
  go.disabled = left <= 0;
  el('p', 'pf-small', why, left <= 0 ? 'You have no free days left before the next race.'
    : `Uses one of your ${plural(left, 'free day')}. It also lifts the mood in every department.`);
}

function splitSide(parent: HTMLElement, career: Career, d: WorldDriver, share: number, name: string, go: () => void): void {
  const look = driverLook(career, d);
  const b = button('dd-split-side', parent, go);
  b.style.setProperty('--team', look.colour);
  el('span', 'dd-split-pic', b).appendChild(driverArt(career, d));
  el('span', 'dd-split-share', b, Math.round(share) + '%');
  el('span', 'dd-split-name', b, name);
}

// ===========================================================================
// Compare
// ===========================================================================

function comparisonTab(page: HTMLElement, opts: DetailOptions): void {
  const { career } = opts;
  const market = career.market('rating');
  const themId = opts.compareTo ?? career.teammate()?.id ?? market.find((r) => !r.isPlayer)?.driver.id ?? '';
  const them = findDriver(career.world, themId);
  if (!them) { el('p', 'pf-empty', page, 'There is nobody to compare with.'); return; }
  const mine = career.ratings();
  const theirs = ratingsFor(them);

  const pick = el('label', 'dd-pick', page);
  el('span', '', pick, 'Compare yourself with');
  const select = el('select', '', pick);
  const names = market.filter((r) => !r.isPlayer).map((r) => r.driver);
  if (!names.some((d) => d.id === them.id)) names.unshift(them);
  for (const d of names) {
    const o = el('option', '', select, d.firstName + ' ' + d.lastName);
    o.value = d.id;
    o.selected = d.id === them.id;
  }
  select.addEventListener('change', () => opts.onCompareTo(select.value));

  const box = card(page, '', '', 'dd-versus');
  const heads = el('div', 'dd-versus-heads', box);
  versusHead(heads, career, me(career), mine.rtg, () => opts.onTab('profile'));
  versusHead(heads, career, them, theirs.rtg, () => opts.onPerson(them.id), true);
  const rows = el('div', 'dd-versus-rows', box);
  for (const k of ['pac', 'rac', 'foc', 'awa', 'exp'] as const satisfies readonly RatingKey[]) {
    const row = el('div', 'dd-versus-row', rows);
    const lead = Math.sign(mine[k] - theirs[k]);
    el('b', lead >= 0 ? 'up' : '', row, String(mine[k]));
    const left = el('span', 'dd-versus-bar mine', row);
    el('i', lead >= 0 ? 'up' : '', left).style.width = mine[k] + '%';
    el('span', 'dd-versus-name', row, RATING_NAME[k]);
    const right = el('span', 'dd-versus-bar', row);
    el('i', lead <= 0 ? 'up' : '', right).style.width = theirs[k] + '%';
    el('b', lead <= 0 ? 'up' : '', row, String(theirs[k]));
  }
  const cols = el('div', 'pf-cols', page);
  const h2h = card(cols, 'On the track');
  headToHeadBar(h2h, headToHead(career.state, them.id), them.lastName);
  const cash = card(cols, 'Off it');
  const d = me(career);
  facts(cash, [
    ['Your market value', money(marketValueUsd(d, mine))],
    [`${them.lastName}’s market value`, money(marketValueUsd(them, theirs))],
    ['Your pay for a year', money(d.salaryUsd)],
    // For a junior this is the price of hiring them, not what they are paid.
    ...(them.tier === 'F1' ? [[`${them.lastName}’s pay for a year`, money(them.salaryUsd)] as [string, string]] : []),
  ]);
}

function versusHead(parent: HTMLElement, career: Career, d: WorldDriver, rtg: number, go: () => void, mirrored = false): void {
  const look = driverLook(career, d);
  const b = button('dd-versus-head', parent, go);
  b.style.setProperty('--team', look.colour);
  el('span', 'dd-versus-pic' + (mirrored ? ' mirrored' : ''), b).appendChild(framed(driverPicture(look.helmet, {
    suit: look.suit, accent: look.accent, number: d.raceNumber, pose: 'arms', mirrored, face: look.face,
  })));
  const t = el('span', 'dd-versus-text', b);
  el('b', '', t, career.displayName(d.id));
  el('span', '', t, look.team || 'Without a seat');
  el('span', 'dd-versus-rtg', b, String(rtg)).title = 'Overall rating';
}
