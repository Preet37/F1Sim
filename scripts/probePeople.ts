import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { FACES, fullName, isWoman, journalistsFor, MEN, personFor, principalFor, principalNameOf, WOMEN, type PersonRole } from '../src/ui/people/Cast';
import { pattern, portraitFile } from '../src/ui/people/Portrait';
import { HELMET_FAMILY_IDS } from '../src/career/Identity';
import { DRIVER_PAGES, DRIVER_STORIES, TEAM_STORIES } from '../src/data/gridStories';
import { DRIVERS, TEAMS } from '../src/data/teams';
import { F1_2026 } from '../src/data/roster/f1-2026';
import { F2_2026, F3_2026 } from '../src/data/roster/junior';

/**
 * The people, asserted.
 *
 *   "why does it seem like the same person as the team principal for all the
 *    teams? that doesn't make sense."
 *
 * Every team in every championship has a principal, with a name of their own
 * and a face nobody else in that championship has. Every face that can be asked
 * for is a picture that exists. And nobody whose name is real is ever given a
 * face: drivers are shown in their helmets.
 *
 *   npm run probe:people
 */

const SRC = join(process.cwd(), 'src');
const PICTURES = join(process.cwd(), 'public', 'assets', 'people');

let failures = 0;
let checks = 0;

function ok(condition: boolean, what: string, detail = ''): void {
  checks += 1;
  if (condition) return;
  failures += 1;
  console.error('  FAIL  ' + what + (detail ? '  —  ' + detail : ''));
}

function section(title: string): void {
  console.log('\n' + title);
  console.log('-'.repeat(title.length));
}

/** Width and height out of a WebP header, whichever of the three kinds it is. */
function sizeOf(file: string): [number, number] {
  const b = readFileSync(file);
  if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WEBP') return [0, 0];
  const kind = b.toString('ascii', 12, 16);
  if (kind === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  const n = b.readUInt32LE(21);
  return [1 + (n & 0x3fff), 1 + ((n >> 14) & 0x3fff)];
}

// ===========================================================================

section('Every team has a principal, and they are all different people');

const LEGACY = ['apex', 'scuderia-rosso', 'meridian', 'albion', 'aurora', 'vantage', 'northstar', 'lumen', 'kestrel', 'brava'];
const GRIDS: [string, string[]][] = [
  ['Formula 1', F1_2026.teams.map((t) => t.id)],
  ['Formula 2', F2_2026.teams.map((t) => t.id)],
  ['Formula 3', F3_2026.teams.map((t) => t.id)],
  // The ten the game shipped with, still raced in Quick Race.
  ['Quick Race', LEGACY],
];

const named = new Map<string, string>();
for (const [grid, teams] of GRIDS) {
  const worn = new Map<string, string>();
  for (const id of teams) {
    const p = principalFor(id);
    const n = fullName(p);
    ok(n.trim().length > 3 && !/undefined/.test(n), `${id} has a principal with a name`, n);
    // The old bug by name: every team on the real grid got this string.
    ok(n !== 'Pit wall', `${id}'s principal is a person, not "Pit wall"`);
    ok(p.role.length > 0, `${id}'s principal has a role`);
    ok(principalNameOf(id) === n, `both ways of asking for ${id}'s principal agree`);
    // One person may run a Formula 2 and a Formula 3 team of the same name.
    const clash = named.get(n);
    ok(clash === undefined || clash === id, `${id}'s principal has a name of their own`, `also ${clash}`);
    named.set(n, id);
    const face = portraitFile('principal:' + id);
    ok(!worn.has(face), `${id}'s principal has a face nobody else in ${grid} has`, `${face}, also ${worn.get(face)}`);
    worn.set(face, id);
  }
  console.log(`  ${grid}: ${teams.length} teams, ${worn.size} faces`);
}

section('Every picture that can be asked for exists');

const files = new Set(readdirSync(PICTURES));
const wanted = new Set<string>([
  ...GRIDS.flatMap(([, teams]) => teams.map((t) => portraitFile('principal:' + t))),
  ...FACES, 'engineer', 'mentor', 'manager', 'journalist', 'producer', 'tabloid', 'chauffeur', 'clerk', 'nurse', 'simulator', 'sparring', 'cub', 'driver', 'driver-raised',
]);
const FULL = sizeOf(join(PICTURES, 'driver.webp'));
ok(FULL[0] > 500 && FULL[1] > 550, 'the pictures are big enough to fill a page', FULL.join('x'));
for (const id of wanted) {
  const f = join(PICTURES, id + '.webp');
  if (!files.has(id + '.webp')) { ok(false, `${id} has a picture`); continue; }
  ok(sizeOf(f).join() === FULL.join(), `${id} is drawn to the same size as everybody else`, sizeOf(f).join('x'));
  ok(statSync(f).size > 5000, `${id} is a picture of something`, statSync(f).size + ' bytes');
  // The parts that take a team's colours: one strip each, side by side.
  const tint = join(PICTURES, id + '-team.webp');
  if (existsSync(tint)) {
    const [w, h] = sizeOf(tint);
    ok(h === FULL[1] && w % FULL[0] === 0 && w >= FULL[0], `${id}'s team colours line up with the picture`, `${w}x${h}`);
  }
}
for (const id of F1_2026.teams.map((t) => t.id).concat('engineer')) {
  ok(files.has(portraitFile(id === 'engineer' ? id : 'principal:' + id) + '-team.webp'), `${id} wears the team's colours`);
}
for (const id of ['driver', 'driver-raised']) {
  ok(files.has(id + '-team.webp') && files.has(id + '-shell.webp'), `${id} can be painted`);
  const [w, h] = sizeOf(join(PICTURES, id + '-shell.webp'));
  ok(w === FULL[0] && h === FULL[1], `${id}'s helmet lines up with the picture`, `${w}x${h}`);
}
for (const f of files) {
  const id = f.replace(/(-team|-shell)?\.webp$/, '');
  ok(wanted.has(id), `${f} is used by somebody`);
}
const weight = [...files].reduce((n, f) => n + statSync(join(PICTURES, f)).size, 0);
ok(weight < 1.6e6, 'the whole cast is a small download', (weight / 1e6).toFixed(2) + ' MB');
console.log(`  ${wanted.size} people in ${files.size} files, ${(weight / 1e6).toFixed(2)} MB`);

section('Strangers');

const N = 1000;
const seen = new Map<string, number>();
const names = new Set<string>();
for (let i = 0; i < N; i++) {
  const p = personFor('stranger-' + i, 'guest');
  seen.set(p.portrait, (seen.get(p.portrait) ?? 0) + 1);
  names.add(fullName(p));
  const first = p.firstName;
  const right = isWoman(p.portrait) ? WOMEN : MEN;
  if (!right.includes(first)) ok(false, `the name goes with the face for ${p.id}`, `${first} on ${p.portrait}`);
}
ok(seen.size === FACES.length, 'every face is somebody', `${seen.size}/${FACES.length}`);
const most = Math.max(...seen.values());
ok(most / N < 2.6 / FACES.length, 'no face turns up far more than the rest', `${((most / N) * 100).toFixed(1)}%`);
ok(names.size > 700, 'strangers mostly have names of their own', `${names.size} of ${N}`);
ok(!WOMEN.some((n) => MEN.includes(n)), 'no first name is in both lists');
ok(FACES.filter(isWoman).length >= 8 && FACES.filter((f) => !isWoman(f)).length >= 8, 'there are plenty of women and men to cast');

const ROLES: PersonRole[] = ['principal', 'journalist', 'crew', 'official', 'guest'];
for (const r of ROLES) {
  const p = personFor('probe-' + r, r);
  ok(fullName(p).trim().length > 3, `role ${r} produces a named person`, fullName(p));
  ok(p.role.length > 0, `role ${r} produces a title`);
  ok(files.has(p.portrait + '.webp'), `role ${r} produces a face`, p.portrait);
}
for (const odd of ['', ' ', '💥', 'a'.repeat(5000), '__proto__', 'constructor', '../../etc']) {
  const p = principalFor(odd);
  ok(files.has(p.portrait + '.webp') && fullName(p).trim().length > 3, `a team called ${JSON.stringify(odd.slice(0, 12))} still has somebody running it`);
  ok(files.has(portraitFile('principal:' + odd) + '.webp'), `and a picture of them`);
}

section('The same people every time');

for (const id of ['prema-f3', 'nobody-in-particular']) {
  ok(JSON.stringify(personFor(id, 'crew')) === JSON.stringify(personFor(id, 'crew')), `${id} is the same person twice running`);
}
const room = journalistsFor('monza:8', 5);
const room2 = journalistsFor('monza:8', 5);
ok(room.length === 5, 'a press room has the requested number of journalists');
ok(room.every((r, i) => r.id === room2[i].id && r.portrait === room2[i].portrait), 'the same round produces the same room');
ok(new Set(room.map((r) => r.id)).size === 5, 'no journalist appears twice in one room');
ok(new Set(room.map((r) => r.portrait)).size === 5, 'no two people in one room have the same face');
ok(room.every((r) => r.outlet.length > 0), 'every journalist has an outlet');

section('Eight helmets that look like eight helmets');

/** Every point of the shell a picture can show: this far round either side, rim to crown. */
const grid: [number, number][] = [];
for (let t = -0.6; t <= 0.6; t += 0.02) for (let e = 0.02; e < 1; e += 0.02) grid.push([t, e]);
const painted = new Map(HELMET_FAMILY_IDS.map((f) => [f, grid.map(([t, e]) => pattern(f, t, e))]));
for (const [f, p] of painted) {
  const share = p.reduce((n, [k]) => n + k, 0) / p.length;
  ok(p.every(([k, l]) => k >= 0 && k <= 1 && l >= 0 && l <= 1), `${f} never paints more than all of the paint`);
  if (f === 'plain') ok(share === 0, 'a plain helmet is plain');
  else ok(share > 0.06 && share < 0.75, `${f} shows both of its colours`, (share * 100).toFixed(0) + '%');
}
for (const [a, pa] of painted) {
  for (const [b, pb] of painted) {
    if (a >= b) continue;
    const apart = pa.reduce((n, [k], i) => n + Math.abs(k - pb[i][0]), 0) / pa.length;
    ok(apart > 0.06, `${a} and ${b} can be told apart`, (apart * 100).toFixed(0) + '% differs');
  }
}

section('The screens use them, and no driver is given a face');

function sourcesUnder(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) sourcesUnder(p, out);
    else if (e.name.endsWith('.ts')) out.push(p);
  }
  return out;
}
const read = (f: string): string => readFileSync(join(SRC, 'ui', f), 'utf8');
// Where the player meets people. A cast nothing draws is a cast nobody sees.
for (const [file, call, what] of [
  ['CareerStory.ts', /personPicture\(/, 'the person talking to you'],
  ['CareerStory.ts', /driverPicture\(/, 'your rival'],
  ['PressConference.ts', /driverPicture\(/, 'the drivers behind the desk'],
  ['PressConference.ts', /personPicture\(/, 'whoever is asking'],
  ['Podium.ts', /driverPicture\([\s\S]{0,160}pose: 'raised'/, 'three drivers lifting the trophy'],
  ['StrategyScreen.ts', /personPicture\('principal:'/, 'the principal who explains the plan'],
  ['StrategyScreen.ts', /principalNameOf\(/, "the principal's name"],
  ['GarageScene.ts', /personPicture\(/, 'the principal in the garage'],
  ['PeopleScreen.ts', /personPicture\(/, 'everybody you know'],
] as [string, RegExp, string][]) {
  ok(call.test(read(file)), `${file} shows ${what}`);
}

// The ten invented teams and their twenty invented drivers all have a page.
const real = new Set([F1_2026, F2_2026, F3_2026].flatMap((t) => t.drivers.map((d) => d.lastName)));
for (const t of TEAMS) ok(!!TEAM_STORIES[t.id]?.about && !!TEAM_STORIES[t.id]?.quote, `${t.name} says who it is`);
for (const d of DRIVERS) {
  const words = DRIVER_PAGES[d.id];
  ok(!!DRIVER_STORIES[d.id] && !!words && words.about.length === 2 && !!words.quote && !!words.mate && !!words.beat, `${d.lastName} has a page`);
  if (!words) continue;
  const said = [DRIVER_STORIES[d.id], ...words.about, words.quote, words.mate, words.beat].join(' ');
  ok(!/[—{}]|undefined| {2}/.test(said), `${d.lastName}'s page reads cleanly`);
  // Nothing here may be about somebody who exists.
  for (const name of real) {
    if (DRIVERS.some((x) => x.lastName === name)) continue;
    ok(!new RegExp('\\b' + name + '\\b').test(said), `${d.lastName}'s page leaves ${name} out of it`);
  }
}
for (const f of sourcesUnder(SRC)) {
  const s = readFileSync(f, 'utf8');
  const at = f.slice(SRC.length + 1);
  // Real people drive here. They are never given a face, or a made-up name.
  ok(!/personFor\([^)]*'driver'/.test(s) && !/personPicture\([^)]*(driver\.id|d\.id|driverId)/.test(s), `${at} does not make up a face for a driver`);
  ok(!/\?\?\s*['"]Pit wall['"]/.test(s), `${at} has no "Pit wall" fallback`);
  ok(!/people\/(Face|Figure|Body|Look|PrincipalCard)'/.test(s), `${at} does not draw the old cartoon people`);
}

// ===========================================================================

console.log('\n' + '='.repeat(56));
if (failures) {
  console.error(`${failures} of ${checks} checks failed`);
  process.exit(1);
}
console.log(`all ${checks} checks passed`);
