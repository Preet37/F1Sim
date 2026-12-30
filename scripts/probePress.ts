import { Career } from '../src/career/Career';
import { engineOffers } from '../src/career/MyTeam';
import { pressQuestions, pressWaits } from '../src/career/PressRoom';
import { readFileSync } from 'node:fs';
import { answerPress } from '../src/audio/career';
import { railIn } from '../src/audio/rail';
import { atTheRail } from '../src/career/AtTheRail';
import { thursdayQuestions } from '../src/career/MediaDay';
import type { Tone } from '../src/career/PressRoom';
import { pressScene } from '../src/story/pressScene';
import type { RoundResult } from '../src/career/Season';

/**
 * THE PRESS ROOM'S CONSEQUENCES ARE REAL — and would fail if they went back
 * to being display-only.
 *
 * The scene showed "Fan rating -4" on an answer card, the player weighed it,
 * chose it, and for as long as the room existed the number went NOWHERE:
 * `PressAnswer.effects` was authored and displayed and read by nothing
 * (PROJECT.md §7, the publicist layer). A stated consequence that does not
 * happen teaches the player the screen lies, which is worse than showing no
 * consequence at all.
 *
 * `Career.applyPressEffects` is the wiring. This probe asserts, for both
 * career shapes, that every label the presser actually authors lands on the
 * field the card names:
 *
 *   - driver career: fan rating, pressure, reputation move and CLAMP;
 *     department morale lands on the narrative mirror.
 *   - My Team career: department morale lands on the DEPARTMENT — the
 *     authoritative copy the cost and QC formulas read — and the mirror
 *     follows, because a press effect that wrote only the mirror would be
 *     the exact bug the preparation slots shipped.
 *   - unknown labels are ignored: content typos cost a line of dialogue,
 *     not a career.
 */

let failures = 0;
const check = (what: string, got: number, want: number): void => {
  const ok = Math.abs(got - want) < 1e-9;
  if (!ok) failures++;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}: ${got}${ok ? '' : ` (wanted ${want})`}`);
};

// --- Driver career ---------------------------------------------------------
{
  const career = Career.create({ firstName: 'Probe', lastName: 'Driver', nationality: 'GBR', seed: 7 });
  const n = career.state.narrative;
  const fan0 = n.fanRating;
  const rep0 = n.reputation;
  const pre0 = n.pressure;

  career.applyPressEffects([
    { label: 'Fan rating', value: -4 },
    { label: 'Pressure', value: 5 },
    { label: 'Team trust', value: 6 },
    { label: 'Chassis morale', value: 9 },
    { label: 'No Such Label', value: 50 },
  ]);

  console.log('driver career:');
  check('fan rating moved', n.fanRating, Math.max(0, Math.min(100, fan0 - 4)));
  check('pressure moved', n.pressure, Math.max(0, Math.min(100, pre0 + 5)));
  check('reputation moved (Team trust)', n.reputation, Math.max(0, Math.min(100, rep0 + 6)));
  check('chassis morale mirrored', n.departmentMorale['chassis'] ?? -1, Math.min(100, 50 + 9));

  // The clamp: a career cannot be pressured past 100 however hot the room.
  career.applyPressEffects([{ label: 'Pressure', value: 500 }]);
  check('pressure clamps at 100', n.pressure, 100);
}

// --- My Team career --------------------------------------------------------
{
  // Built the way the create screen builds one: a teammate from the free
  // agents and a power unit from the offers, because `createMyTeam` requires
  // real records rather than names.
  const teammate = Career.freeAgentsFor(7)[0];
  const career = Career.createMyTeam({
    firstName: 'Probe', lastName: 'Owner', nationality: 'GBR', seed: 7,
    team: {
      name: 'Probe Racing', shortName: 'Probe', code: 'PRB', baseCountry: 'GBR',
      colour: 0x123456, accent: 0x654321, trim: 0xffffff,
      liveryFamily: 'stripe', liveryFinish: 'gloss', liveryMark: 0,
    },
    teammate,
    // A new constructor's reputation is low; the cheapest unit on the list is
    // the one such a team can actually have.
    powerUnitId: engineOffers('probe', 2026, 10).find((o) => o.available)?.unit.id
      ?? engineOffers('probe', 2026, 10)[0].unit.id,
  });
  const t = career.state.team!;
  const before = t.departments.chassis.morale;

  career.applyPressEffects([{ label: 'Chassis morale', value: 9 }]);

  console.log('my team career:');
  check('department morale (authoritative) moved',
    t.departments.chassis.morale, Math.min(100, before + 9));
  check('narrative mirror follows',
    career.state.narrative.departmentMorale['chassis'] ?? -1, t.departments.chassis.morale);

  const aeroBefore = t.departments.aero.morale;
  career.applyPressEffects([{ label: 'Team morale', value: -7 }]);
  check('Team morale reaches every department',
    t.departments.aero.morale, Math.max(0, aeroBefore - 7));
}

// --- When they come to you ---------------------------------------------------
{
  const career = Career.create({ firstName: 'Probe', lastName: 'Driver', nationality: 'GBR', seed: 11 });
  const me = career.state.playerDriverId;
  /** A real round, with the player put where the question needs them. 0 is a retirement. */
  const race = (pos: number, talk: boolean): boolean => {
    const real = career.simulatePlayerRound();
    const others = real.order.filter((id) => id !== me);
    const order = pos > 0 ? [...others.slice(0, pos - 1), me, ...others.slice(pos - 1)] : [...others, me];
    const result: RoundResult = { ...real, order, retired: pos > 0 ? real.retired.filter((id) => id !== me) : [...real.retired, me], disqualified: [] };
    career.recordPlayerRound(result);
    const waits = pressWaits(career, result);
    if (talk) { const q = pressQuestions(career, result)[0]; career.answerPress(result, q, q.answers[0]); }
    career.leaveCircuit();
    return waits;
  };
  console.log('when the press comes to you:');
  check('after the first race', +race(9, true), 1);
  check('not after an ordinary one', +race(9, false), 0);
  check('nor after the next', +race(9, false), 0);
  check('but after two without a word', +race(9, true), 1);
  check('after a podium', +race(3, false), 1);
  check('after a retirement', +race(0, false), 1);
}

// --- Everybody at the rail is heard: the whole question, and every answer to it. ---
{
  const index = JSON.parse(readFileSync('tools/voice/recorded.json', 'utf8')) as Record<string, Record<string, string>>;
  const kept = new Set(Object.values(index).flatMap((p) => Object.keys(p)));
  let questions = 0, silent = 0, mute = 0;
  const heard = (talk: Parameters<typeof pressScene>[0]): void => {
    for (const b of pressScene(talk).beats) {
      if ('ask' in b) { for (const a of b.ask) for (const you of ['m', 'f'] as const) if (!kept.has(answerPress(you, a.aloud!.tone as Tone, a.aloud!.written).clip)) { mute++; console.log('       not recorded: ' + a.say); } }
      else if ('text' in b && !b.off) { questions++; const found = railIn(b); if (found.length !== (b.lead ? 2 : 1) || !found.every((l) => kept.has(l.clip))) { silent++; console.log('       not heard: ' + b.who + ': ' + (b.lead ?? '') + ' | ' + b.text); } }
    }
  };
  for (const seed of [3, 8, 21, 34, 55]) {
    const career = Career.create({ firstName: 'Probe', lastName: 'Driver', nationality: 'GBR', seed }), me = career.state.playerDriverId;
    for (const pos of [1, 0, 6, 14, 2, 3, 18, 1]) {
      heard({ questions: thursdayQuestions(career), room: true, light: 'day', where: '', askedByWren: 3, answer: () => ({ notes: [], last: null }) });
      const real = career.simulatePlayerRound(), others = real.order.filter((id) => id !== me);
      const result: RoundResult = { ...real, order: pos > 0 ? [...others.slice(0, pos - 1), me, ...others.slice(pos - 1)] : [...others, me], retired: pos > 0 ? real.retired.filter((id) => id !== me) : [...real.retired, me], disqualified: [] };
      career.recordPlayerRound(result);
      const asked = pressQuestions(career, result);
      heard({ questions: atTheRail(career, asked), light: 'day', where: '', askedByWren: 3, answer: () => ({ notes: [], last: null }) });
      for (const q of asked) career.answerPress(result, q, q.answers[pos % q.answers.length]);
      career.leaveCircuit();
    }
  }
  console.log(`everybody is heard, in ${questions} questions:`);
  check('questions without a voice', silent, 0);
  check('answers without a voice', mute, 0);
}

if (failures) {
  console.error(`\nFAILED — ${failures} assertion(s)`);
  process.exitCode = 1;
} else {
  console.log('\nPASS — every label the presser authors lands where the card says, and they come when they have a reason');
}
