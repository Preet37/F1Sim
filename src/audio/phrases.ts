
/**
 * Lines with holes in them, and how a hole is filled with somebody's name.
 *
 * Everything said in a race is one of these. A line with no holes was recorded whole. A
 * line with a hole, `Gap to {who}, {gap}.`, was recorded whole as well, with a stand-in
 * name, and then cut at the hole; the name was recorded inside a sentence of its own and
 * cut out of that. So both sides of every join were spoken by somebody in the middle of
 * saying something, which is most of why it does not sound like a railway station.
 *
 * WHAT IS SHOWN IS WHAT IS SAID. The text on the radio card is put together from the
 * same pieces as the sound, with `1.4` drawn where "one point four" is spoken, and each
 * piece knows where its words start. The card can therefore type itself in time with a
 * voice, and nobody can change the words on one side only.
 *
 * A RECORDING IS NAMED AFTER ITS WORDS: the voice, the delivery and the sentence, hashed.
 * Two situations that use the same sentence share one recording, and a sentence that is
 * changed and not recorded again has no recording, rather than the wrong one.
 *
 * There is nothing from a browser in this file. The recording tool, the game and the
 * headless checks all read it.
 */

/** Who can be speaking in a race. `driver` is recorded twice; Settings says which one plays. */
export type Speaker = 'engineer' | 'driver' | 'lead' | 'colour';

/** A short name for some words. Long enough that a few thousand of them never meet. */
export function hash(s: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/** The recording of a sentence said by somebody in a certain way. */
export const clipOf = (voice: string, style: string, text: string): string => hash(`${voice}|${style}|${text}`);

/** What can go in a hole, and which holes take it. */
export type SlotKind =
  | 'who' | 'me' | 'pos' | 'place' | 'n' | 'dec' | 'tyre' | 'corner' | 'team' | 'circuit' | 'why' | 'part'
  /** A word that only ever stands next to another hole. */
  | 'x';

const KIND_OF: Readonly<Record<string, SlotKind>> = {
  who: 'who', whom: 'who', third: 'who', me: 'me',
  pos: 'pos', net: 'pos', place: 'place', n: 'n', laps: 'n', lap: 'n', to: 'n', of: 'n', stops: 'n',
  gap: 'dec', rate: 'dec', drop: 'dec', was: 'place',
  tyre: 'tyre', tyres: 'tyre', others: 'tyre', corner: 'corner', team: 'team', circuit: 'circuit',
  why: 'why', cause: 'why', part: 'part', axle: 'part',
};

export interface Phrase {
  /** `key.n`: the situation, and which way of putting it. */
  readonly id: string;
  readonly key: string;
  readonly voice: Speaker;
  readonly style: string;
  readonly text: string;
  readonly pieces: readonly Piece[];
}

export type Piece =
  | { kind: 'fixed'; text: string; clip: string }
  /** Spaces and stops between two holes. Shown, and heard as a pause. */
  | { kind: 'gap'; text: string }
  | { kind: 'slot'; name: string; slot: SlotKind };

/** A recorded piece of a line. */
export interface Part {
  clip: string;
  /** Exactly what the card shows for it. All the parts together are the whole line. */
  text: string;
  /** Silence before it, seconds. */
  pause: number;
}

export interface Said {
  id: string;
  key: string;
  voice: Speaker;
  style: string;
  text: string;
  parts: Part[];
}

/** What goes in a hole: which recording, and how it is written. */
export interface Fill {
  key: string;
  show: string;
  /** With no recording of the whole thing: the pieces it can be put together from. */
  chain?: readonly { slot: SlotKind; key: string; show: string }[];
}

export type Fills = Readonly<Record<string, Fill>>;

/** `{Tyre}` is `{tyre}` at the start of a sentence. */
function filling(fills: Fills, name: string): Fill | undefined {
  const f = fills[name] ?? fills[name.toLowerCase()];
  return f && name !== name.toLowerCase() ? { ...f, show: capital(f.show) } : f;
}

const SPOKEN = /[\p{L}\p{N}]/u;

function pieces(id: string, clip: string, text: string): Piece[] {
  const out: Piece[] = [];
  const cut = text.split(/(\{\w+\})/).filter((s) => s !== '');
  const whole = cut.length === 1;
  let n = 0;
  for (const bit of cut) {
    const hole = /^\{(\w+)\}$/.exec(bit);
    if (hole) {
      const slot = KIND_OF[hole[1].toLowerCase()];
      if (!slot) throw new Error(`${id}: nothing is called {${hole[1]}}`);
      out.push({ kind: 'slot', name: hole[1], slot });
    } else if (SPOKEN.test(bit)) {
      out.push({ kind: 'fixed', text: bit, clip: whole ? clip : `${clip}/${n++}` });
    } else out.push({ kind: 'gap', text: bit });
  }
  return out;
}

export function phrase(id: string, key: string, voice: Speaker, style: string, text: string): Phrase {
  return { id, key, voice, style, text, pieces: pieces(id, clipOf(voice, style, text), text) };
}

/** How a piece leads into whatever is after it. */
export type Reading = 'on' | 'end' | 'ON' | 'END';

const RAISED = new Set(['excited', 'roar', 'urgent', 'happy', 'sharp']);

/** In the middle of a sentence or closing it, spoken or called out. */
function readingAt(p: Phrase, at: number): Reading {
  const next = p.pieces[at + 1];
  const closes = !next || (next.kind !== 'slot' && /^\s*[.!?]/.test(next.text));
  const loud = RAISED.has(p.style);
  return closes ? (loud ? 'END' : 'end') : loud ? 'ON' : 'on';
}

/** Where a filled hole's recording is kept. */
export function slotClip(voice: Speaker, slot: SlotKind, key: string, r: Reading): string {
  return `${voice}:${slot}/${key}@${r}`;
}

/** What to play when that exact reading was never recorded, best first. */
const STAND_IN: Readonly<Record<Reading, readonly Reading[]>> = {
  on: ['on', 'end', 'ON', 'END'], end: ['end', 'on', 'END', 'ON'],
  ON: ['ON', 'on', 'END', 'end'], END: ['END', 'ON', 'end', 'on'],
};

/** Breath between two pieces, from the mark between them. */
function pauseFor(mark: string): number {
  if (/[!?]\s*$/.test(mark)) return 0.24;
  if (/\.\s*$/.test(mark)) return 0.27;
  if (/[,:;]\s*$/.test(mark)) return 0.085;
  return 0;
}

/**
 * Fills a line in. `has` says whether a recording exists; with one missing there is no
 * sound for the line, and the answer is null, so the caller can pick another way to say it.
 */
export function fillIn(p: Phrase, fills: Fills, has: (clip: string) => boolean): Said | null {
  const parts: Part[] = [];
  let text = '';
  let lead = '';
  let last = '';
  const put = (clip: string, words: string): void => {
    // A name at the start of a second sentence, `Down the inside! The number 47 car`.
    const show = /[.!?]\s*$/.test(last + lead) ? capital(words) : words;
    // The mark can be on either side of the join: `{who}, box` or `Box, {who}`.
    const front = /^[\s.,!?:;]*/.exec(show)?.[0] ?? '';
    parts.push({ clip, text: lead + show, pause: parts.length ? pauseFor(last + lead + front) : 0 });
    last = /[.,!?:;\s]*$/.exec(show)?.[0] ?? '';
    text += lead + show;
    lead = '';
  };
  for (const [i, piece] of p.pieces.entries()) {
    if (piece.kind === 'gap') { lead += piece.text; continue; }
    if (piece.kind === 'fixed') {
      if (!has(piece.clip)) return null;
      put(piece.clip, piece.text);
      continue;
    }
    const f = filling(fills, piece.name);
    // Nobody says "one laps". There is always another way to put it.
    if (!f || f.key === '1' && MANY.test(p.pieces[i + 1]?.kind === 'fixed' ? (p.pieces[i + 1] as { text: string }).text : '')) return null;
    const find = (slot: SlotKind, key: string, want: Reading): string | undefined =>
      STAND_IN[want].map((x) => slotClip(p.voice, slot, key, x)).find(has);
    const whole = find(piece.slot, f.key, readingAt(p, i));
    if (whole) { put(whole, f.show); continue; }
    const links = f.chain?.map((c, j, all) => ({
      clip: find(c.slot, c.key, j === all.length - 1 ? readingAt(p, i) : 'on'), show: c.show,
    }));
    if (!links || links.some((c) => !c.clip)) return null;
    for (const c of links) put(c.clip!, c.show);
  }
  if (lead && parts.length) { parts[parts.length - 1].text += lead; text += lead; }
  return { id: p.id, key: p.key, voice: p.voice, style: p.style, text: capital(text), parts };
}

const MANY = /^ (good )?(laps|minutes|seconds|places|points|cars|stops|tenths|hundredths|drivers)/;

/** The words alone, for a card with no sound behind it. */
export function wordsOf(p: Phrase, fills: Fills): string | null {
  let out = '';
  for (const piece of p.pieces) {
    if (piece.kind !== 'slot') { out += piece.text; continue; }
    const f = filling(fills, piece.name);
    if (!f) return null;
    out += f.show;
  }
  return capital(out);
}

const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

// --- Filling holes ----------------------------------------------------------

/** A recording's name for a word: no accents, no case, no spaces. */
export function slug(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '').replace(/ø/gi, 'o').replace(/ł/gi, 'l').replace(/ß/g, 'ss')
    .replace(/æ/gi, 'ae').replace(/œ/gi, 'oe').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '');
}

export const PLACES = [
  'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh',
  'twelfth', 'thirteenth', 'fourteenth', 'fifteenth', 'sixteenth', 'seventeenth', 'eighteenth', 'nineteenth',
  'twentieth', 'twenty-first', 'twenty-second', 'twenty-third', 'twenty-fourth', 'twenty-fifth', 'twenty-sixth',
  'twenty-seventh', 'twenty-eighth', 'twenty-ninth', 'thirtieth',
] as const;

export const fill = {
  /** A driver, by surname. */
  who: (surname: string): Fill => ({ key: slug(surname), show: surname }),
  /** A driver nobody recorded the name of. */
  car: (n: number): Fill => ({
    key: 'car' + n, show: `the number ${n} car`,
    chain: [
      { slot: 'x', key: 'number', show: 'the number ' }, { slot: 'n', key: String(n), show: `${n} ` },
      { slot: 'x', key: 'car', show: 'car' },
    ],
  }),
  /** What the engineer calls the player. */
  me: (name: string): Fill => ({ key: slug(name), show: name }),
  pos: (p: number): Fill => ({ key: String(p), show: 'P' + p }),
  place: (p: number): Fill => ({ key: String(p), show: PLACES[p - 1] ?? String(p) }),
  n: (n: number): Fill => ({ key: String(Math.round(n)), show: String(Math.round(n)) }),
  /** Seconds, the way they are read off a screen: tenths while they matter, whole ones above. */
  dec: (s: number): Fill => {
    const t = Math.max(0.1, s);
    return t >= 4.95 ? { key: 'w' + Math.round(t), show: String(Math.round(t)) }
      : { key: t.toFixed(1), show: t.toFixed(1) };
  },
  tyre: (name: string, one = false): Fill => {
    if (/^slicks?$/i.test(name)) return one ? { key: 'slick', show: 'slick' } : { key: 'slicks', show: 'slicks' };
    const base = { soft: 'soft', medium: 'medium', hard: 'hard', intermediate: 'inter', inter: 'inter', inters: 'inter', wet: 'wet', 'full wet': 'wet', wets: 'wet' }[name.toLowerCase()] ?? name.toLowerCase();
    return one ? { key: base, show: base } : { key: base + 's', show: base + 's' };
  },
  corner: (name: string): Fill => ({ key: slug(name), show: name }),
  team: (name: string): Fill => ({ key: slug(name), show: name }),
  circuit: (id: string, name: string): Fill => ({ key: id, show: name }),
  why: (key: string, show: string): Fill => ({ key, show }),
  part: (name: string): Fill => ({ key: slug(name), show: name }),
};

/** The longest gap that has a recording of its own. */
export const LONGEST_GAP_S = 60;
