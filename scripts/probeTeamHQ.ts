import { Career } from '../src/career/Career';
import { HEADS, HEAD_IDS, LOW_MOOD, NEWS_KEPT, SAYS, TEO_SAYS, headToday, lineOf, type Topic } from '../src/career/Heads';
import { DEPARTMENT_IDS } from '../src/career/MyTeam';
import { decode, encode } from '../src/career/SaveCodec';
import { seasonComplete } from '../src/career/Season';

/**
 * Running the team from Team HQ: the people in charge, and what the owner decides.
 *
 *   HEADS   each has something to say in every situation, in words that can be recorded, and
 *           says the thing that is true today.
 *
 *   npm run probe:team
 */
let bad = 0;
const check = (ok: boolean, what: string, how = ''): void => {
  if (!ok) bad++;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${what}${how ? ' — ' + how : ''}`);
};

export function found(seed: number): Career {
  return Career.createMyTeam({
    firstName: 'Probe', lastName: 'Owner', nationality: 'United Kingdom', raceNumber: 47, seed,
    team: {
      name: 'Probe Racing', shortName: 'Probe', code: 'PRB', baseCountry: 'United Kingdom', colour: 0x0f4d35, accent: 0xe0a72c,
      trim: 0xe8e0d0, liveryFamily: 'halo', liveryFinish: 'satin', liveryMark: 3,
    },
    teammate: Career.freeAgentsFor(seed)[2], powerUnitId: 'redbull-ford',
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

console.log(bad ? `\n${bad} FAILED` : '\nprobe:team OK');
process.exit(bad ? 1 : 0);
