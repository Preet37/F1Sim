import { ACTED, CAREER, CAST, HEADSET, type VoiceSpec } from '../../src/audio/cast';
import { FIRST_NAMES, SURNAMES } from '../../src/audio/names';
import { PLACES, clipOf, slotClip, slug, type Phrase, type Reading, type SlotKind, type Speaker } from '../../src/audio/phrases';
import { CIRCUIT_NAMES, TEAM_NAMES, CORNERS, PARTS, WHYS } from '../../src/audio/said';
import { LIVE_RADIO } from '../../src/audio/script/live';
import { RADIO } from '../../src/audio/script/radio';
import type { Book } from '../../src/audio/script/build';
import { LAP, STORIES } from '../../src/commentary/script/live';
import { CIRCUIT_TALK, RACE } from '../../src/commentary/script/race';
import { SHOW, showPack } from '../../src/commentary/script/show';
import { TOLD } from '../../src/commentary/script/told';
import { storyLines } from '../../src/audio/story';
import { answerLines, headLines, talkLines } from '../../src/audio/career';
import { railLines } from '../../src/audio/rail';

/**
 * Every recording the game needs, read from the game's own data and printed as JSON for
 * `record.py`. Nothing is written down twice: a line lives where it is said.
 *
 *   npx tsx tools/voice/lines.ts > lines.json
 *
 * One job is one thing said aloud from start to finish, in parts. A part with a clip name
 * is kept; a part without one was only there so that the others are in the middle of a
 * sentence. See README.md for how to add a source or a voice.
 */
export interface Job {
  pack: string;
  voice: string;
  style: string;
  parts: { text: string; clip?: string }[];
  /** Keep the mouth shapes as well, for a face. */
  mouth?: true;
  /** Heard through a headset, so it can be kept as small as the radio lines are. */
  headset?: true;
  /** Said in a career, where there is a great deal of it. */
  career?: true;
  /** Played after a clip of the same person in the same mood, by `act/`, and not read. */
  acted?: true;
}

const jobs: Job[] = [];
const seen = new Set<string>();

function add(j: Job): void {
  const kept = j.parts.filter((p) => p.clip);
  const id = j.pack + '|' + kept.map((p) => p.clip).join('|');
  if (kept.length === 0 || seen.has(id)) return;
  seen.add(id);
  jobs.push(j);
}

/** Said in place of a name or a number while the rest of a line is recorded. Stops at both ends. */
const STAND_IN: Readonly<Record<SlotKind, string>> = {
  who: 'Bennett', me: 'Pete', pos: 'P eight', place: 'twenty-first', n: 'twenty-eight', dec: 'two point eight', tyre: 'boots',
  corner: 'Turn Eight', team: 'Talbot', circuit: 'Budapest', why: 'track limits', part: 'tail light',
  x: 'the',
};
const SINGLE_TYRE = 'boot';

function lines(book: Book, packOf: (p: Phrase) => string, voices: (p: Phrase) => string[]): void {
  for (const ways of book.values()) {
    for (const way of ways) {
      for (const p of way.turns) {
        for (const voice of voices(p)) {
          add({
            pack: packOf(p) + (voice === p.voice ? '' : voice.slice(p.voice.length)),
            voice, style: p.style,
            parts: p.pieces.map((x) => (x.kind === 'fixed' ? { text: x.text, clip: x.clip }
              : x.kind === 'gap' ? { text: x.text }
                : { text: /^tyre$/i.test(x.name) ? SINGLE_TYRE : STAND_IN[x.slot] })),
          });
        }
      }
    }
  }
}

for (const b of [RADIO, LIVE_RADIO]) lines(b, (p) => (p.voice === 'driver' ? 'driver' : 'radio'),
  (p) => (p.voice === 'driver' ? ['driver-m', 'driver-f'] : [p.voice]));
for (const b of [RACE, LAP, STORIES]) lines(b, () => 'booth', (p) => [p.voice]);
lines(CIRCUIT_TALK, (p) => p.key.replace('at.', 'at-'), (p) => [p.voice]);
lines(TOLD, () => 'told', (p) => [p.voice]);
lines(SHOW, (p) => showPack(p.key), (p) => [p.voice]);

// --- What goes in the holes --------------------------------------------------

type Carrier = readonly [style: string, before: string, after: string];

/** The sentence a name or a number is cut out of, for each way of saying it. */
function slot(
  pack: string, voice: Speaker, kind: SlotKind, key: string, text: string,
  carriers: Partial<Record<Reading, Carrier>>,
): void {
  for (const [r, [style, before, after]] of Object.entries(carriers)) {
    add({
      pack, voice, style,
      parts: [...(before ? [{ text: before }] : []), { text, clip: slotClip(voice, kind, key, r as Reading) },
        ...(after ? [{ text: after }] : [])],
    });
  }
}

/**
 * The words in front of a name that is cut out: a stop before a vowel, a vowel before
 * anything else, because those are the places where two words can be told apart.
 */
const go = (text: string): string => (/^[aeio]/i.test(text) || /^one\b/.test(text) ? 'We got ' : 'So now ');

const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const ONES = ('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen '
  + 'seventeen eighteen nineteen').split(' ');
const number = (n: number): string => (n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : ''));

for (const [key, { name, pack }] of SURNAMES) {
  const grid = pack.startsWith('names-');
  slot(pack, 'lead', 'who', key, name, {
    on: ['talk', '', ' begins to pass.'],
    ON: ['excited', '', ' begins to pass!'],
    // The two that close a sentence only for people who are on a grid every time.
    ...(grid ? { end: ['talk', go(name), '.'], END: ['excited', go(name), '!'] } : {}),
  });
  if (grid) {
    slot(pack, 'engineer', 'who', key, name, {
      on: ['calm', '', ' begins to pass.'], end: ['calm', go(name), '.'], ON: ['happy', '', ' begins to pass!'],
    });
  }
}
for (const [key, name] of FIRST_NAMES) slot('radio-you', 'engineer', 'me', key, name, {
  end: ['calm', 'Good work, ', '.'], END: ['happy', 'Good work, ', '!'],
});

for (let n = 1; n <= 99; n++) {
  slot('radio', 'engineer', 'n', String(n), number(n), n > 80 ? {} : {
    on: ['calm', '', ' boxes left.'], end: ['calm', go(number(n)), '.'],
  });
  slot('booth', 'lead', 'n', String(n), number(n), { on: ['talk', '', ' boxes left.'] });
}
for (let n = 1; n <= 30; n++) {
  slot('radio', 'engineer', 'pos', String(n), 'P ' + number(n), {
    on: ['calm', '', ' by now.'], end: ['calm', 'We go ', '.'], ON: ['happy', '', ' by now!'], END: ['happy', 'We go ', '!'],
  });
  slot('booth', 'lead', 'place', String(n), PLACES[n - 1], {
    on: ['talk', go(PLACES[n - 1]), ' by now.'], end: ['talk', go(PLACES[n - 1]), '.'], END: ['excited', go(PLACES[n - 1]), '!'],
  });
}
const gaps: [string, string][] = [];
for (let t = 1; t <= 49; t++) gaps.push([(t / 10).toFixed(1), number(Math.floor(t / 10)) + ' point ' + number(t % 10)]);
for (let s = 5; s <= 60; s++) gaps.push(['w' + s, number(s)]);
for (const [key, text] of gaps) {
  slot('radio', 'engineer', 'dec', key, text, {
    on: ['calm', '', ' behind them.'], end: ['calm', go(text), '.'], ON: ['happy', '', ' behind them!'],
  });
  slot('booth', 'lead', 'dec', key, text, { on: ['talk', '', ' behind them.'] });
}
for (const t of ['soft', 'medium', 'hard', 'inter', 'wet', 'slick']) {
  slot('radio', 'engineer', 'tyre', t, t, { on: ['firm', 'Those are ', ' tyres.'] });
  slot('radio', 'engineer', 'tyre', t + 's', t + 's', { on: ['calm', 'We put ', ' by now.'], end: ['calm', 'We put on ', '.'] });
  slot('booth', 'lead', 'tyre', t + 's', t + 's', { on: ['talk', 'We put ', ' by now.'] });
}
for (const [pack, voice, style] of [['radio', 'engineer', 'calm'], ['booth', 'lead', 'talk']] as const) {
  slot(pack, voice, 'x', 'number', 'the number', { on: [style, 'We got ', ' two car.'] });
  slot(pack, voice, 'x', 'car', 'car', { on: [style, 'It is the number two ', ' by now.'], end: [style, 'It is the number two ', '.'] });
}
for (const [key, text] of PARTS) slot('radio', 'engineer', 'part', key, text, { on: ['calm', 'Say ', ' by now.'], end: ['calm', 'Say ', '.'] });
for (const [key, text] of WHYS) {
  slot('radio', 'engineer', 'why', key, text, { end: ['calm', go(text), '.'] });
  slot('booth', 'lead', 'why', key, text, { end: ['talk', go(text), '.'] });
}
for (const [key, text] of TEAM_NAMES) slot('booth', 'lead', 'team', key, text, { on: ['talk', '', ' begin to pass.'], end: ['lively', go(text), '.'] });
for (const [id, name] of CIRCUIT_NAMES) {
  slot('at-' + id, 'lead', 'circuit', id, name, {
    on: ['lively', 'Welcome to ', ' by now.'], END: ['excited', 'Welcome to ', '!'],
  });
}
for (const { circuit, key, text } of CORNERS) {
  // Turns with a number are the same three words everywhere.
  const pack = /^turn\d+$/.test(key) ? '' : 'at-' + circuit;
  slot(pack || 'booth', 'lead', 'corner', key, text, { END: ['excited', go(text), '!'], end: ['lively', go(text), '.'] });
  slot(pack || 'radio', 'engineer', 'corner', key, text, { end: ['calm', go(text), '.'] });
}

// --- The story ----------------------------------------------------------------

for (const l of storyLines()) add({ pack: l.pack, voice: l.voice, style: l.style, parts: [{ text: l.text, clip: l.clip }], ...(l.headset ? { headset: true } : { mouth: true }) });

for (const l of [...talkLines(), ...railLines(), ...headLines(), ...answerLines()]) add({ pack: l.pack, voice: l.voice, style: l.style, parts: [{ text: l.text, clip: l.clip }], mouth: true, career: true });
const voices: Readonly<Record<string, VoiceSpec>> = CAST;
for (const j of jobs) for (const p of j.parts) if (typeof p.text !== 'string') throw new Error(j.pack + ': a part with no words');
for (const j of jobs) if (!voices[j.voice]?.styles[j.style]) throw new Error(`${j.voice} cannot speak "${j.style}": ${j.parts.map((p) => p.text).join('')}`);
for (const j of jobs) if (ACTED[j.voice]?.test(j.pack) && voices[j.voice].acted?.[j.style]) j.acted = true;
void clipOf; void slug;
process.stdout.write(JSON.stringify({ voices, headset: HEADSET, career: CAREER, jobs }));
