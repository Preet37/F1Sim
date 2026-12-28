import { btn, commit, departmentName, el, meter, pips, races, readyFor, usd } from './teamKit';
import { BUILDING_NAME, buildingLevel, buildingsOf, departmentOf, peopleIn } from './FactoryView';
import { headOf, peopleInCharge } from './HeadCard';
import { fact, oneIn } from './TeamUpgrades';
import type { FactoryVoices } from '../audio/heads';
import type { Career } from '../career/Career';
import {
  AMBITION, DEPARTMENT_EFFECT, MAX_FACILITY_LEVEL, MAX_STAFF, MIN_STAFF, PIT_CREW_STEP_S, PIT_CREW_STEP_USD, STAFF_WAGE_USD,
  facilityFactor, facilityUpgradeCostUsd, facilityUpkeepUsd, facilityWorkRounds, factoryAnnualCostUsd, qcFailureChance, staffFactor,
  type DepartmentId,
} from '../career/MyTeam';
import { FIRST_STAFF, TEST_HOUSE_CATCHES, testFactor } from '../career/DevTree';
import { UPGRADE_LIMIT, performanceOf } from '../career/World';
import type { BuildingId } from '../render/factory/Buildings';

/** Beside the picture of the factory: every building, or the one that was pressed. */
export function paintFactory(
  host: HTMLElement, career: Career, voices: FactoryVoices, chosen: BuildingId | null, choose: (id: BuildingId | null) => void, onChange: () => void,
): void {
  if (!career.myTeam) return;
  if (!chosen) { everything(host, career, choose); return; }
  const back = btn(host, 'All buildings', 'tm-back', () => choose(null));
  back.setAttribute('aria-label', 'Back to all buildings');
  const dept = departmentOf(chosen);
  if (dept) department(host, career, voices, chosen, dept, onChange);
  else if (chosen === 'crew') crew(host, career, onChange);
  else mainBuilding(host, career, voices);
}

function head(host: HTMLElement, career: Career, id: BuildingId, what: string): HTMLElement {
  const c = el('section', 'tm-card', host), top = el('div', 'tm-card-head', c), level = buildingLevel(career, id);
  el('h2', 'tm-pane-title', top, BUILDING_NAME[id]);
  el('div', 'tm-card-note', top, level < 1 ? 'Not built yet' : 'Level ' + level + ' of ' + MAX_FACILITY_LEVEL);
  pips(c, level, MAX_FACILITY_LEVEL).classList.add('big');
  el('p', 'tm-text', c, what);
  return c;
}

function everything(host: HTMLElement, career: Career, choose: (id: BuildingId) => void): void {
  const t = career.myTeam!, year = factoryAnnualCostUsd(t.departments), c = el('section', 'tm-card', host);
  el('h2', 'tm-pane-title', c, 'Your factory');
  el('p', 'tm-text', c, peopleIn(career) + ' people work here. It costs ' + usd(year.staffUsd + year.facilityUsd) + ' a year. Choose a building to make it better.');
  for (const id of buildingsOf(career)) {
    const work = t.works?.find((w) => w.department === id), row = btn(c, '', 'tm-job', () => choose(id));
    const words = el('span', 'tm-job-words', row), level = buildingLevel(career, id);
    el('span', 'tm-job-name', words, BUILDING_NAME[id]);
    el('span', 'tm-job-dept', words, work ? (level < 1 ? 'Being built, ' : 'Being made larger, ') + races(work.roundsLeft) + ' to go' : level < 1 ? 'Not built yet' : 'Level ' + level + ' of ' + MAX_FACILITY_LEVEL);
    pips(row, level, MAX_FACILITY_LEVEL);
  }
}

function mainBuilding(host: HTMLElement, career: Career, voices: FactoryVoices): void {
  const c = head(host, career, 'hq', 'Offices, the workshop where the car is put together, and the front door. It grows by itself when the other buildings do.');
  const year = factoryAnnualCostUsd(career.myTeam!.departments), facts = el('div', 'tm-facts', c);
  fact(facts, 'People', String(peopleIn(career)));
  fact(facts, 'Wages', usd(year.staffUsd) + ' a year');
  fact(facts, 'Running the buildings', usd(year.facilityUsd) + ' a year');
  const people = el('section', 'tm-card', host);
  el('h3', 'tm-card-title', people, 'The people in charge');
  peopleInCharge(people, career, voices);
}

function department(host: HTMLElement, career: Career, voices: FactoryVoices, id: BuildingId, d: DepartmentId, onChange: () => void): void {
  const t = career.myTeam!, dept = t.departments[d], work = t.works?.find((w) => w.department === d);
  const c = head(host, career, id, DEPARTMENT_EFFECT[d]);
  headOf(c, career, voices, d);
  const said = el('div', 'tm-said', c);
  said.setAttribute('role', 'status');
  const say = (text: string): void => { said.textContent = text; };

  if (work) {
    const box = el('div', 'tm-line', c), ready = readyFor(career, work.roundsLeft);
    el('b', '', box, 'The builders are in');
    pips(box, work.total - work.roundsLeft, work.total);
    el('div', 'tm-line-note', box, 'Level ' + (dept.level + 1) + ' opens ' + (ready === 'next season' ? 'before next season' : 'before ' + ready) + ', in ' + races(work.roundsLeft) + '.' + (dept.level < 1 ? '' : ' Everybody works in the old part until then.'));
  } else if (dept.level < 1) {
    const cost = facilityUpgradeCostUsd(0), facts = el('div', 'tm-facts', c);
    el('b', 'tm-next-level', facts, 'A test house gives you');
    fact(facts, 'A new kind of upgrade', 'Fewer breakdowns');
    fact(facts, 'New parts that fail', Math.round(TEST_HOUSE_CATCHES * 100) + '% fewer, everywhere');
    fact(facts, 'Building it takes', races(facilityWorkRounds(0)));
    fact(facts, FIRST_STAFF + ' people and the building', usd(FIRST_STAFF * STAFF_WAGE_USD + facilityUpkeepUsd(1)) + ' a year');
    const go = btn(c, 'Build it for ' + usd(cost), 'btn primary', () => void commit((o) => career.upgradeFacility(d, o), onChange, say), 'Build a test house for ' + usd(cost));
    go.disabled = !career.canCommit(cost, { underCap: true }).ok;
    if (go.disabled) el('div', 'tm-warn', c, 'You have ' + usd(t.cashUsd) + '. This costs more.');
  } else if (dept.level < MAX_FACILITY_LEVEL) {
    const cost = facilityUpgradeCostUsd(dept.level), more = facilityFactor(dept.level + 1) / facilityFactor(dept.level) - 1;
    const facts = el('div', 'tm-facts', c), risk = (level: number): string => oneIn(qcFailureChance(AMBITION.development, { ...dept, level }, career.rules, testFactor(d === 'durability' ? level : t.departments.durability.level)));
    el('b', 'tm-next-level', facts, 'Level ' + (dept.level + 1) + ' gives you');
    fact(facts, 'Every upgrade', Math.round(more * 100) + '% bigger');
    fact(facts, 'A new part could fail', risk(dept.level + 1) + ', now ' + risk(dept.level));
    if (d === 'durability') fact(facts, 'Parts from the others', Math.round(TEST_HOUSE_CATCHES * 100) + '% fewer fail');
    fact(facts, 'Building it takes', races(facilityWorkRounds(dept.level)));
    fact(facts, 'More to run', usd(facilityUpkeepUsd(1)) + ' a year');
    const go = btn(c, 'Build it for ' + usd(cost), 'btn primary', () => void commit((o) => career.upgradeFacility(d, o), onChange, say),
      'Build level ' + (dept.level + 1) + ' of the ' + BUILDING_NAME[id].toLowerCase() + ' for ' + usd(cost));
    const can = career.canCommit(cost, { underCap: true });
    go.disabled = !can.ok;
    if (!can.ok) el('div', 'tm-warn', c, 'You have ' + usd(t.cashUsd) + '. This costs more.');
  } else el('p', 'tm-text', c, 'There is no better one anywhere.');
  if (dept.level < 1) return;

  const people = el('section', 'tm-card', host), top = el('div', 'tm-card-head', people);
  el('h3', 'tm-card-title', top, departmentName(d) + ' department');
  el('div', 'tm-card-note', top, dept.staff + ' people');
  const extra = staffFactor(dept.staff + 10) / staffFactor(dept.staff) - 1;
  el('div', 'tm-line-note', people, 'Ten more make every upgrade ' + Math.max(1, Math.round(extra * 100)) + '% bigger, for ' + usd(10 * STAFF_WAGE_USD) + ' a year.');
  const step = el('div', 'tm-step', people);
  btn(step, 'Let 10 go', 'btn ghost', () => void commit((o) => career.changeStaff(d, -10, o), onChange, say)).disabled = dept.staff <= MIN_STAFF;
  btn(step, 'Hire 10', 'btn', () => void commit((o) => career.changeStaff(d, 10, o), onChange, say)).disabled = dept.staff >= MAX_STAFF;

  const mood = dept.morale, m = el('div', 'tm-line', people), line = el('div', 'tm-line-top', m);
  el('span', '', line, 'Mood');
  el('b', '', line, mood >= 70 ? 'Happy' : mood >= 45 ? 'Fine' : mood >= 25 ? 'Low' : 'Miserable');
  meter(m, mood / 100, mood >= 45 ? 'good' : mood >= 25 ? 'warn' : 'bad');
  const off = Math.round((0.25 - 0.50 * mood / 100) * 100);
  el('div', 'tm-line-note', m, off === 0 ? 'They work at the normal price.'
    : off < 0 ? 'They work for ' + -off + '% less than the normal price.' : 'They cost ' + off + '% more than the normal price. Visit the factory between races to lift it.');
}

function crew(host: HTMLElement, career: Career, onChange: () => void): void {
  const team = career.myTeamRecord();
  if (!team) return;
  const trained = team.upgrades?.pitCrew ?? 0, done = trained >= UPGRADE_LIMIT.pitCrew - 1e-9;
  const c = head(host, career, 'crew', 'Where the pit crew practises, and where the race lorries are loaded. More training, more bays.');
  const said = el('div', 'tm-said', c), facts = el('div', 'tm-facts', c);
  fact(facts, 'A normal stop', performanceOf(team).pitCrewTimeS.toFixed(2) + ' s');
  meter(c, trained / UPGRADE_LIMIT.pitCrew);
  if (done) { el('p', 'tm-text', c, 'This crew is as quick as a crew gets.'); return; }
  fact(facts, 'A week of training', PIT_CREW_STEP_S.toFixed(2) + ' s off every stop');
  const go = btn(c, 'Train for ' + usd(PIT_CREW_STEP_USD), 'btn primary', () => void commit((o) => career.investInPitCrew(o), onChange, (text) => { said.textContent = text; }));
  go.disabled = !career.canCommit(PIT_CREW_STEP_USD, { underCap: true }).ok;
}
