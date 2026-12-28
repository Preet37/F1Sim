import { Career } from '../src/career/Career';
import { HEADS, HEAD_IDS, LOW_MOOD, NEWS_KEPT, SAYS, TEO_SAYS, headToday, lineOf, type Topic } from '../src/career/Heads';
import { engineersPick } from '../src/career/Advice';
import { TREE, aeroShare, aeroUse, stepById, stepState, stepsOf } from '../src/career/DevTree';
import {
  AMBITION, COST_CAP_USD, DEPARTMENT_IDS, PRIZE_MONEY_USD, STARTING_BUDGET_USD, breachPenaltyFor, defaultDepartments, engineOffers,
  factoryAnnualCostUsd, prizeMoneyFor, projectRounds, qcFailureChance,
} from '../src/career/MyTeam';
import { SCOUT_USD, type Offer } from '../src/career/Contracts';
import { ratingsFor } from '../src/career/DriverRatings';
import { BEFORE_RULES, BUDGET_MIN_USD, PRESETS, REAL_SEASON, readRules, type TeamRules } from '../src/career/TeamRules';
import { decode, encode } from '../src/career/SaveCodec';
import { seasonComplete } from '../src/career/Season';

/**
 * Running the team from Team HQ: the people in charge, and what the owner decides.
 *
 *   HEADS   each has something to say in every situation, in words that can be recorded, and
 *           says the thing that is true today.
 *   TREE    every step can be reached, nothing is a dead end, the hours go by the table, and the
 *           other teams find something too.
 *   DRIVERS an offer can be won and lost, the money adds up, there are always two cars, and
 *           nobody knows how good a beginner is before a scout has been there.
 *   RULES   a career from before there was a choice goes on to the last dollar as it was, every
 *           choice does what it says, and nobody goes broke for having picked one.
 *
 *   npm run probe:team
 */
let bad = 0;
const check = (ok: boolean, what: string, how = ''): void => {
  if (!ok) bad++;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${what}${how ? ' — ' + how : ''}`);
};

export function found(seed: number, rules?: Readonly<TeamRules>, cheap = false): Career {
  const agents = Career.freeAgentsFor(seed);
  return Career.createMyTeam({
    firstName: 'Probe', lastName: 'Owner', nationality: 'United Kingdom', raceNumber: 47, seed,
    team: {
      name: 'Probe Racing', shortName: 'Probe', code: 'PRB', baseCountry: 'United Kingdom', colour: 0x0f4d35, accent: 0xe0a72c,
      trim: 0xe8e0d0, liveryFamily: 'halo', liveryFinish: 'satin', liveryMark: 3,
    },
    teammate: cheap ? agents.slice().sort((a, b) => a.salaryUsd - b.salaryUsd)[0] : agents[2], powerUnitId: 'redbull-ford', rules,
  });
}
const race = (c: Career): void => { c.recordPlayerRound(c.simulatePlayerRound()); };
const reload = (c: Career): Career => { const r = decode(encode(c.state)); if (!r.ok) throw new Error(r.reason); return new Career(r.state); };

// ---------------------------------------------------------------------------
console.log('\nHEADS');
{
  const all: [string, string][] = [];
  const need: Topic[] = ['hello', 'soon', 'value', 'big', 'opens', 'ready', 'failed', 'moved', 'busy', 'broke', 'cap', 'mood'];
  const missing = HEAD_IDS.flatMap((id) => need.filter((k) => !SAYS[id][k]?.length).map((k) => id + ' ' + k));
  for (const id of HEAD_IDS) for (const ways of Object.values(SAYS[id])) for (const [, text] of ways!) all.push([id, text]);
  for (const [, text] of Object.values(TEO_SAYS)) all.push(['teo', text]);
  check(missing.length === 0, 'everybody has a line for everything', missing.join(', ') || all.length + ' lines');
  const odd = all.filter(([, t]) => /[{}\d$%]/.test(t) || t.length > 117 || !/[.!?]$/.test(t));
  check(odd.length === 0, 'every line can be recorded in one go', odd.map(([, t]) => t).join(' | '));
  check(new Set(all.map(([, t]) => t)).size === all.length, 'and nobody says what somebody else says');
  check(new Set(HEAD_IDS.map((id) => HEADS[id].portrait)).size === HEAD_IDS.length, 'four people have four faces');
}
{
  const c = found(11), t = c.myTeam!;
  check(headToday(c, 'aero')?.topic === 'hello', 'the first visit starts with a name');
  for (const id of HEAD_IDS) c.metHead(id);
  check(['soon', 'value', 'big', 'opens'].includes(headToday(c, 'aero')!.topic), 'then with what they want to build', headToday(c, 'aero')!.text);
  t.departments.chassis.morale = LOW_MOOD - 1;
  check(headToday(c, 'chassis')?.topic === 'mood', 'a tired department says so');
  const cash = t.cashUsd;
  t.cashUsd = 1_000_000;
  check(headToday(c, 'aero')?.topic === 'broke', 'with no money they say so');
  t.cashUsd = 400_000_000;
  t.ledger.developmentUsd = c.capHeadroomUsd() - 1;
  check(headToday(c, 'aero')?.topic === 'cap', 'at the spending limit they say so');
  t.cashUsd = cash; t.ledger.developmentUsd = 0;

  c.startProject('aero', 'refinement');
  c.startProject('powertrain', 'refinement');
  t.projects.find((p) => p.department === 'powertrain')!.willFailQc = true;
  t.projects.find((p) => p.department === 'aero')!.willFailQc = false;
  check(headToday(c, 'aero')?.topic === 'busy', 'while they are building they say so');
  while (t.projects.length) race(c);
  const word = reload(c).myTeam!.word!;
  const ready = word.find((w) => w.from === 'aero'), failed = word.find((w) => w.from === 'powertrain');
  check(ready?.kind === 'ready' && (ready.lapS ?? 0) > 0, 'a part that works is reported with what it is worth', ready?.lapS?.toFixed(3) + ' s');
  check(failed?.kind === 'failed' && !!lineOf('powertrain', 'failed'), 'and one that fails is reported too');
  c.heardNews(); c.heardNews();
  check(c.myTeam!.word!.length === 0, 'what was heard does not come back');
}
{
  const c = found(12);
  while (!seasonComplete(c.world, c.season, c.tier)) {
    c.myTeam!.cashUsd = 200_000_000;
    for (const d of DEPARTMENT_IDS) c.startProject(d, 'refinement', false, { allowBreach: true });
    race(c);
  }
  check(c.myTeam!.word!.length <= NEWS_KEPT, 'nobody comes home to a queue', c.myTeam!.word!.length + ' waiting after a season');
}

// ---------------------------------------------------------------------------
console.log('\nRULES');
{
  check(REAL_SEASON.budgetUsd === 150_000_000 && REAL_SEASON.capUsd === 135_000_000 && STARTING_BUDGET_USD === 150_000_000 && COST_CAP_USD === 135_000_000,
    'a real season has the numbers it always had');
  // The same career twice: one is saved the way the last version did, without any rules.
  const now = found(21, BEFORE_RULES), text = JSON.parse(encode(found(21, BEFORE_RULES).state)) as { saveMinor: number; team: Record<string, unknown> };
  text.saveMinor = 7;
  for (const k of ['rules', 'word', 'met', 'works']) delete text.team[k];
  const r = decode(JSON.stringify(text));
  if (!r.ok) throw new Error(r.reason);
  const old = new Career(r.state);
  for (const c of [now, old]) {
    for (let s = 0; s < 2; s++) {
      while (!seasonComplete(c.world, c.season, c.tier)) {
        for (const d of DEPARTMENT_IDS) c.startProject(d, s ? 'development' : 'refinement');
        race(c);
      }
      c.endSeason();
    }
  }
  const sum = (c: Career): string => JSON.stringify([c.myTeam!.cashUsd, c.myTeam!.ledger, c.myTeam!.departments, c.myTeamRecord()!.upgrades, c.state.history]);
  check(sum(now) === sum(old), 'a save from before the choice plays on exactly the same', '2 seasons, $' + (old.myTeam!.cashUsd / 1e6).toFixed(2) + 'M in the bank in both');
  const odd = readRules({ budgetUsd: 'x', capUsd: 'no', speed: 'warp', preset: 3 });
  check(odd.budgetUsd === REAL_SEASON.budgetUsd && odd.capUsd === REAL_SEASON.capUsd && odd.speed === 'normal', 'nonsense in a file becomes a normal season');
}
{
  const pot = (rules: TeamRules): number => PRIZE_MONEY_USD.reduce((a, _, i) => a + prizeMoneyFor(i + 1, rules), 0);
  const own = (part: Partial<TeamRules>): TeamRules => ({ ...REAL_SEASON, preset: 'own', ...part });
  const pots = (['equal', 'normal', 'winners'] as const).map((prize) => pot(own({ prize })));
  check(Math.max(...pots) - Math.min(...pots) < 1_500_000, 'the prize pot is the same size however it is shared', pots.map((p) => '$' + (p / 1e6).toFixed(1) + 'M').join(', '));
  check(prizeMoneyFor(1, own({ prize: 'equal' })) === prizeMoneyFor(12, own({ prize: 'equal' })) && prizeMoneyFor(1, own({ prize: 'winners' })) > prizeMoneyFor(1), 'and it is shared the way it says');
  const dept = defaultDepartments().aero, job = AMBITION.development;
  const days = (['slow', 'normal', 'fast'] as const).map((speed) => projectRounds(job, dept, own({ speed })));
  check(days[0] > days[1] && days[1] > days[2] && days[2] >= 1, 'a slow factory is slow and a fast one is fast', days.join(', ') + ' races');
  const fail = (['relaxed', 'normal', 'strict'] as const).map((inspectors) => qcFailureChance(job, dept, own({ inspectors })));
  const fine = (['relaxed', 'normal', 'strict'] as const).map((inspectors) => breachPenaltyFor(150e6, own({ inspectors })));
  check(fail[0] < fail[1] && fail[1] < fail[2] && fine[0].fineUsd < fine[1].fineUsd && fine[1].pointsDeducted < fine[2].pointsDeducted, 'strict inspectors are strict',
    fail.map((f) => (f * 100).toFixed(0) + '%').join(', ') + ' fail');

  const free = found(22, own({ budgetUsd: 500e6, capUsd: null })), low = found(22, own({ budgetUsd: 500e6, capUsd: 90e6 }));
  for (const c of [free, low]) for (let i = 0; i < 40; i++) c.upgradeFacility(DEPARTMENT_IDS[i % 3]), c.changeStaff(DEPARTMENT_IDS[i % 3], 10);
  const spent = (c: Career): number => c.capCommittedUsd() / 1e6;
  check(spent(low) <= 90 && spent(free) > 135, 'the limit is where it was put, or nowhere', `$${spent(low).toFixed(0)}M of $90M, and $${spent(free).toFixed(0)}M with none`);
  check(breachPenaltyFor(900e6, free.rules).severity === 'none', 'without a limit there is no fine');
}
{
  const f = factoryAnnualCostUsd(defaultDepartments()), engine = Math.min(...engineOffers('myteam', 2026, 25).filter((o) => o.available).map((o) => o.costUsd));
  const pay = Math.max(...[1, 2, 3, 4, 5, 6].map((s) => Math.min(...Career.freeAgentsFor(s).map((d) => d.salaryUsd))));
  const left = BUDGET_MIN_USD - f.staffUsd - f.facilityUsd - engine - pay;
  check(left > 5_000_000, 'the smallest budget still pays for a team', '$' + (left / 1e6).toFixed(1) + 'M left for the car');
  for (const p of Object.values(PRESETS)) {
    const ends: string[] = [];
    let ok = true;
    for (const seed of [31, 32, 33]) {
      const c = found(seed, p.rules, true);
      for (let s = 0; s < 4 && !c.state.endedReason; s++) {
        while (!seasonComplete(c.world, c.season, c.tier)) {
          for (let i = 0; i < 3; i++) { const k = engineersPick(c); if (!k || !(k.step ? c.startStep(k.step.id) : c.startProject(k.department, k.ambition)).ok) break; }
          if (!Number.isFinite(c.myTeam!.cashUsd)) ok = false;
          race(c);
        }
        const report = c.endSeason();
        ends.push((report.team!.closingCashUsd / 1e6).toFixed(0));
        if (report.team!.bailout) ok = false;
      }
    }
    check(ok, p.name + ': a team that listens to its heads never goes broke', '$' + ends.join(', ') + 'M at the end of each season');
  }
}

// ---------------------------------------------------------------------------
console.log('\nTREE');
{
  const wrong: string[] = [];
  for (const s of TREE) {
    for (const n of s.needs) {
      const from = stepById(n);
      if (!from || from.department !== s.department || from.at[0] >= s.at[0]) wrong.push(s.id + ' needs ' + n);
    }
    if (TREE.some((o) => o !== s && (o.id === s.id || (o.department === s.department && o.at.join() === s.at.join())))) wrong.push(s.id + ' is there twice');
  }
  check(wrong.length === 0 && DEPARTMENT_IDS.every((d) => stepsOf(d).length === 8), 'four trees, and every line goes forward', wrong.join(', ') || TREE.length + ' steps');

  // A team with all the time in the world, to walk every tree to the end.
  const c = found(41, { ...REAL_SEASON, preset: 'own', budgetUsd: 500e6, capUsd: null }), t = c.myTeam!;
  let stuck = 0, seasons = 0, reopened = 0, dearest = 0;
  while (seasons < 12 && reopened < 1) {
    while (!seasonComplete(c.world, c.season, c.tier)) {
      t.cashUsd = 900e6;
      for (const d of DEPARTMENT_IDS) {
        if (t.departments[d].level < 3) c.upgradeFacility(d);
        if (t.departments[d].level < 1 || t.projects.some((p) => p.department === d)) continue;
        const next = stepsOf(d).find((s) => stepState(t, s) === 'open'), cash = t.cashUsd, spent = t.ledger.developmentUsd;
        const r = next ? c.startStep(next.id) : c.startProject(d, 'refinement');
        if (!r.ok && c.hoursFor(aeroUse('refinement'))) stuck++;
        dearest = Math.max(dearest, Math.abs((cash - t.cashUsd) - (t.ledger.developmentUsd - spent)));
      }
      race(c);
      const a = c.aeroHours();
      if (a.hoursLeft < 0 || a.hoursLeft > a.hours || a.runsLeft > a.runs) stuck++;
    }
    const full = DEPARTMENT_IDS.filter((d) => stepsOf(d).every((s) => t.done?.includes(s.id)));
    c.endSeason();
    seasons++;
    if (full.length === DEPARTMENT_IDS.length) reopened = full.filter((d) => stepsOf(d).every((s) => !t.done!.includes(s.id))).length;
    else for (const d of full) if (stepsOf(d).some((s) => t.done!.includes(s.id))) stuck++;
    if (full.length > 0) reopened = Math.max(reopened, full.length);
  }
  check(stuck === 0 && reopened > 0, 'every tree can be walked to the end, and the winter opens it again', seasons + ' seasons');
  check(dearest === 0, 'what a step costs leaves the bank once and is in the books once');

  const n = found(42), team = n.myTeam!;
  check(!n.startStep('floor').ok && !n.startStep('shape').ok && !n.startStep('count').ok && !n.startStep('nothing').ok, 'nothing can be built before what it needs');
  const first = n.startStep('wing');
  first.project!.willFailQc = true;
  while (team.projects.length) race(n);
  check(!team.done?.includes('wing') && stepState(team, stepById('wing')!) === 'open', 'a step that failed can be tried again');
  n.startStep('wing').project!.willFailQc = false;
  while (team.projects.length) race(n);
  check(team.done!.includes('wing') && stepState(team, stepById('floor')!) === 'open' && !n.startStep('wing').ok, 'one that worked opens the next, and is done');
  check(JSON.stringify(reload(n).myTeam) === JSON.stringify(team), 'and all of it is in the save');
}
{
  const shares = [1, 2, 7, 10, 12, null].map((p) => Math.round(aeroShare(p) * 100));
  check(shares.join() === '70,75,100,115,115,115', 'the hours go by the table, as in the real rules', shares.join('%, ') + '%');
  const most = TREE.filter((s) => s.department === 'aero').map((s) => aeroUse(s.size, s.computer));
  check(most.every((u) => u.hours <= 80 * 0.7 && u.runs <= 2000 * 0.7), 'even the champions have the hours for every step');
  const c = found(43, PRESETS.rich.rules), t = c.myTeam!;
  c.metHead('aero');
  let used = 0;
  while (c.startProject('aero', 'refinement').ok) { used++; t.projects = []; }
  check(used === 2 && headToday(c, 'aero')?.topic === 'hours', 'when the hours are gone nothing starts, and she says so', used + ' small updates');
  for (let i = 0; i < 4; i++) race(c);
  check(c.aeroHours().hoursLeft === c.aeroHours().hours && c.startProject('aero', 'refinement').ok, 'four races later there are new ones');
  t.lastPosition = 1;
  check(c.aeroHours().hours === 56, 'a champion gets the fewest');
}
{
  const c = found(44), t = c.myTeam!, before = c.stopsWith('durability'), risk = c.quoteProject('aero', 'concept').qcFailure;
  const bill = factoryAnnualCostUsd(t.departments);
  check(t.departments.durability.level === 0 && bill.staffUsd === 235 * 130_000 && bill.facilityUsd === 5 * 3_400_000, 'an empty plot costs nothing');
  const cash = t.cashUsd, spent = c.capCommittedUsd();
  check(c.upgradeFacility('durability').ok && cash - t.cashUsd === c.capCommittedUsd() - spent, 'the test house can be built', '$' + ((cash - t.cashUsd) / 1e6).toFixed(1) + 'M with its first people');
  race(c); race(c);
  check(t.departments.durability.level === 1 && t.departments.durability.staff === 40 && t.word!.some((w) => w.from === 'durability' && w.kind === 'moved'), 'two races later it is open');
  check(c.quoteProject('aero', 'concept').qcFailure < risk, 'fewer parts from the others fail');
  c.startStep('count').project!.willFailQc = false;
  while (t.projects.length) race(c);
  check(c.stopsWith('durability') < before, 'and the car stops less often', (before * 100).toFixed(1) + '% to ' + (c.stopsWith('durability') * 100).toFixed(1) + '% of races');

  // A save from before anybody tested anything.
  const old = JSON.parse(encode(c.state)) as { team: Record<string, unknown> & { departments: Record<string, unknown> }; world: { tiers: { F1: { teams: { id: string; upgrades?: Record<string, number> }[] } } } };
  delete old.team.departments.durability; delete old.team.done; delete old.team.aeroLog;
  for (const x of old.world.tiers.F1.teams) if (x.upgrades) delete x.upgrades.durability;
  const r = decode(JSON.stringify(old));
  if (!r.ok) throw new Error(r.reason);
  const again = new Career(r.state);
  check(Number.isFinite(again.stopsWith('durability')) && Math.abs(again.stopsWith('durability') - before) < 0.01 && again.myTeam!.departments.durability.level === 0, 'a team from before has an empty plot and the same car');
}
{
  const after = (rivals: 'still' | 'normal' | 'fast', seasons: number): number[] => {
    const c = found(45, { ...REAL_SEASON, preset: 'own', rivals });
    for (let s = 0; s < seasons && !c.state.endedReason; s++) { while (!seasonComplete(c.world, c.season, c.tier)) race(c); if (s < seasons - 1) c.endSeason(); }
    return c.world.tiers.F1.teams.filter((x) => x.id !== 'myteam').map((x) => x.development);
  };
  const mean = (a: number[]): number => a.reduce((p, q) => p + q, 0) / a.length;
  const still = after('still', 1), one = after('normal', 1), quick = after('fast', 1), long = after('fast', 12);
  check(still.every((d) => d === 0) && mean(one) > 0 && mean(quick) > mean(one), 'the others stand still, improve, or improve fast, as chosen', (mean(one) * 52).toFixed(2) + ' s and ' + (mean(quick) * 52).toFixed(2) + ' s a lap in a season');
  check(Math.max(...long) < 0.04, 'and they never run away', (Math.max(...long) * 52).toFixed(1) + ' s at most after twelve seasons');
}

// ---------------------------------------------------------------------------
console.log('\nDRIVERS');
{
  const say = { yes: 0, no: 0, counter: 0 };
  let agreed = 0, again = 0, books = 0, refused = 0;
  const quoted: string[] = [];
  for (let seed = 51; seed < 57; seed++) {
    const c = found(seed, PRESETS.rich.rules), t = c.myTeam!;
    const tries = [[[0.5, 2, false], [0.95, 1, false], [1.05, 3, true]], [[1.45, 2, false], [1.6, 2, true]]] as const;
    for (const [i, d] of c.driverMarket().entries()) {
      for (const [much, years, numberOne] of tries[i % 2]) {
        if (t.teammateDriverId === d.id) break;
        const offer: Offer = { payUsd: Math.round(d.salaryUsd * much / 1e5) * 1e5, years, numberOne }, cash = t.cashUsd, paid = t.ledger.salariesUsd;
        const r = c.makeOffer(d, offer);
        books = Math.max(books, Math.abs((cash - t.cashUsd) - (t.ledger.salariesUsd - paid)));
        if (!r.ok) { refused++; continue; }
        say[r.answer!.kind]++;
        if (r.answer!.kind !== 'yes') quoted.push(r.answer!.reason);
        if (r.answer!.kind === 'counter') { if (c.makeOffer(d, r.answer!.offer).answer?.kind === 'yes') agreed++; else again++; }
      }
    }
    const f1 = c.world.tiers.F1, seats = f1.teams.map((x) => f1.drivers.filter((d) => d.teamId === x.id && !d.reserve && !d.retired).length);
    if (seats.some((n) => n !== 2)) again++;
  }
  check(say.yes > 0 && say.no > 0 && say.counter > 0, 'an offer can be won, lost, or answered with another one', `${say.yes} yes, ${say.no} no, ${say.counter} counter-offers`);
  check(agreed > 0 && again === 0, 'what they ask for is always accepted, and every team keeps two drivers', agreed + ' times');
  check(books === 0, 'what a driver costs leaves the bank once and is in the books once');
  check(quoted.every((q) => !/["\u201c\u201d]|\bI\b|\bmy\b/.test(q)), 'no driver is ever quoted', [...new Set(quoted)].join(' '));
}
{
  const c = found(58, PRESETS.rich.rules), d = c.driverMarket().find((x) => !c.unscouted(x))!, low: Offer = { payUsd: 100_000, years: 2, numberOne: false };
  const kinds = [1, 2, 3, 4].map(() => c.makeOffer(d, low).ok);
  check(kinds.join() === 'true,true,true,false', 'after three offers nobody listens');
  race(c);
  check(c.makeOffer(d, low).ok && JSON.stringify(reload(c).myTeam) === JSON.stringify(c.myTeam), 'until the next race, and the talks are in the save');
}
{
  const end = (payUsd: number, numberOne: boolean): number => {
    const c = found(59), mate = c.teammate()!;
    mate.salaryUsd = payUsd;
    c.driverDeal()!.fairUsd = 5_000_000;
    c.driverDeal()!.numberOne = numberOne;
    for (let i = 0; i < 12; i++) {
      const r = c.simulatePlayerRound(), me = c.state.playerDriverId;
      // The owner drives in front of them every time.
      r.order = [me, ...r.order.filter((id) => id !== me)];
      r.retired = r.retired.filter((id) => id !== me);
      c.recordPlayerRound(r);
    }
    return c.driverDeal()!.mood;
  };
  const fair = end(5_000_000, false), poor = end(2_500_000, false), promised = end(5_000_000, true);
  check(poor < fair && promised < fair, 'mood goes by results, pay and promises', `fair pay ${fair.toFixed(0)}, half pay ${poor.toFixed(0)}, a broken promise ${promised.toFixed(0)}`);

  const seen = (mood: number, year: boolean): { stays: boolean; two: boolean; left: boolean } => {
    const c = found(60), was = c.teammate()!.id;
    while (!seasonComplete(c.world, c.season, c.tier)) race(c);
    c.teammate()!.contractYears = year ? 1 : 2;
    c.driverDeal()!.mood = mood;
    const out = c.endSeason(), f1 = c.world.tiers.F1;
    return { stays: c.teammate()!.id === was, two: f1.drivers.filter((x) => x.teamId === c.myTeam!.teamId && !x.reserve && !x.retired).length === 2, left: out.stories.some((s) => /has left the team/.test(s.headline)) };
  };
  const angry = seen(10, true), bound = seen(10, false), happy = seen(70, true);
  check(!angry.stays && angry.two && angry.left && bound.stays && happy.stays, 'an unhappy driver leaves when the contract is over, and never leaves an empty car');
}
{
  const c = found(61), t = c.myTeam!, young = c.driverMarket().filter((d) => c.unscouted(d)), where = (): string => '';
  const rows = c.freeDrivers('rating', where).filter((r) => r.guess);
  check(young.length >= 3 && rows.length === young.length && rows.every((r) => { const real = ratingsFor(r.driver).rtg; return r.guess![0] <= real && real <= r.guess![1] && r.ratings.rtg === Math.round((r.guess![0] + r.guess![1]) / 2); }),
    'a beginner is a range, and the real number is somewhere in it', rows.map((r) => r.guess!.join('-') + ' is ' + ratingsFor(r.driver).rtg).join(', '));
  const cash = t.cashUsd, d = young[0];
  check(c.scout(d).ok && !c.unscouted(d) && cash - t.cashUsd === SCOUT_USD && !c.scout(d).ok, 'a scout makes it one number, once');
  check(!reload(c).unscouted(d), 'and that is in the save');
  let best = 0, worst = 99;
  for (let s = 100; s < 160; s++) for (const x of found(s).driverMarket()) if (x.experience === 0) { best = Math.max(best, ratingsFor(x).rtg); worst = Math.min(worst, ratingsFor(x).rtg); }
  check(best - worst >= 20, 'and it is worth knowing: they are not all the same', worst + ' to ' + best);
}

console.log(bad ? `\n${bad} FAILED` : '\nprobe:team OK');
process.exit(bad ? 1 : 0);
