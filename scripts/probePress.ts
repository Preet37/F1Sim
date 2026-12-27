import { Career } from '../src/career/Career';
import { engineOffers } from '../src/career/MyTeam';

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

if (failures) {
  console.error(`\nFAILED — ${failures} assertion(s)`);
  process.exitCode = 1;
} else {
  console.log('\nPASS — every label the presser authors lands where the card says');
}
