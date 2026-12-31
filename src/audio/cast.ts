import type { Mood } from '../story/types';

/**
 * Who has a voice, and how each of them can say a thing.
 *
 * Every voice is invented: a weighted mix of the reference voices that come with the
 * speech model, so nobody in the game sounds like a voice anybody else is using. Only
 * `tools/voice` reads the numbers; the game plays what was recorded.
 *
 * A STYLE IS A DELIVERY, not a volume. `pitch` lifts the whole voice, `range` makes its
 * melody swing further, `speed` is how fast the words come. A raised voice needs all
 * three: turned up on its own, any one of them sounds like a tape at the wrong speed.
 */
export interface Style {
  speed: number;
  pitch: number;
  range: number;
  /** Louder or softer than the voice's normal level, dB. */
  gain: number;
}

export interface VoiceSpec {
  /** Reference voice name to weight. The weights add up to one. */
  mix: Readonly<Record<string, number>>;
  accent: 'en-gb' | 'en-us';
  /** The size of the throat. Under 1 is a bigger person: every resonance is lower. */
  throat?: number;
  /** 0 to 1. The voice wavers and some air gets past it. */
  age?: number;
  /** Brighter or darker above 2 kHz, dB. */
  tilt?: number;
  /** An accent, as sounds said in place of others. Patterns, in IPA. */
  sounds?: readonly (readonly [string, string])[];
  styles: Readonly<Record<string, Style>>;
  /**
   * For a voice that is acted: which clip of this person, in which mood, each style is played after.
   * The clips are in `tools/voice/refs/`, all of the same invented person. See `tools/voice/act/`.
   */
  acted?: Readonly<Record<string, string>>;
  /** Kilobits a second, on average. */
  kbps: number;
  /** How much of the voice goes into the file at a time, thousandths of a second. Longer is smaller. */
  frame: 20 | 40 | 60;
  /** Kept larger than others in a career: a hoarse voice squeezed as small as the rest is mud. */
  career?: Readonly<Pick<VoiceSpec, 'kbps' | 'frame'>>;
}

const st = (speed: number, pitch: number, range: number, gain = 0): Style => ({ speed, pitch, range, gain });

/** What a feeling does to a voice: times its speed, its pitch and its melody, and dB. */
const MOODS: Readonly<Record<Mood, Style>> = {
  plain: st(1, 1, 1),
  dry: st(0.97, 0.98, 0.85),
  warm: st(0.96, 1.02, 1.12, -0.5),
  amused: st(1.02, 1.05, 1.25),
  laugh: st(1.05, 1.1, 1.45, 0.5),
  proud: st(0.96, 1.04, 1.25, 0.5),
  worried: st(1.06, 1.06, 1.1),
  sad: st(0.88, 0.95, 0.8, -1.5),
  tired: st(0.9, 0.95, 0.8, -1),
  hard: st(1, 0.98, 1.05, 1),
  quiet: st(0.92, 0.97, 0.88, -2.5),
  urgent: st(1.16, 1.1, 1.2, 1.5),
  shout: st(1.14, 1.24, 1.45, 3),
};

/** Every mood, for somebody whose ordinary way of talking is this. */
function moods(speed: number, pitch: number, range: number): Record<Mood, Style> {
  return Object.fromEntries(Object.entries(MOODS).map(([k, m]) => [k,
    st(speed * m.speed, pitch * m.pitch, range * m.range, m.gain)])) as Record<Mood, Style>;
}

/** What each mood of the story is played after. A person has a clip for every name on the right that they use. */
const PLAYED: Readonly<Record<Mood, string>> = {
  plain: 'talk', dry: 'wry', amused: 'wry', laugh: 'joy', warm: 'warm', proud: 'warm', worried: 'worried',
  sad: 'low', tired: 'low', quiet: 'low', hard: 'hard', urgent: 'hot', shout: 'joy',
};
/** What a mood is played after for this person, with what is different about them. */
const acts = (who: string, other: Partial<Record<Mood, string>> = {}): Record<string, string> =>
  Object.fromEntries(Object.entries({ ...PLAYED, ...other }).map(([mood, clip]) => [mood, who + '-' + clip]));

/** Who is acted, and in which files. Anybody who is not here is read by the older model. */
export const ACTED: Readonly<Record<string, RegExp>> = {
  colour: /./,
  'driver-f': /./,
  engineer: /./,
  lead: /./,
  'driver-m': /./,
  'you-m': /^story-/,
  ruth: /^story-/,
  walt: /./,
  rory: /^story-/,
  owen: /^story-/,
  dominic: /^story-/,
  'you-f': /^story-/,
  hanne: /^story-/,
  ivan: /^story-/,
  neil: /./,
  carol: /./,
  jet: /./,
  nell: /./,
  mara: /./,
};

/** Owen Calder. One man everywhere: low, calm, a little dry. */
const OWEN = { bm_lewis: 0.6, bm_george: 0.4 };
/** The two drivers the player can be. */
const MAN = { am_puck: 0.55, am_liam: 0.45 };
const WOMAN = { af_heart: 0.7, af_bella: 0.3 };

/** Everything through a headset is recorded small, and clean: the game adds the radio. */
export const HEADSET = { kbps: 13, frame: 60 } as const;
const RADIO = { accent: 'en-gb', ...HEADSET } as const;
const BOOTH = { kbps: 18, frame: 40 } as const;
/** A career has hours of talk in it, so each hour is kept smaller, whoever is talking. */
export const CAREER = { kbps: 14, frame: 60 } as const;
const TALK = { accent: 'en-gb', ...CAREER } as const;
const SCENE = { accent: 'en-gb', kbps: 20, frame: 40 } as const;

/** The player, in the helmet, is the same person as in the story: `you-m` or `you-f`. */
const helmeted = (who: string): Record<string, string> => ({ calm: who + '-helmet', sharp: who + '-sharp', flat: who + '-flat', dry: who + '-wry', happy: who + '-joy' });
const helmet = (up: number) => ({
  flat: st(1.08, 0.97, 0.85),
  dry: st(1.12, 0.98, 0.9),
  calm: st(1.14, 1.02, 1),
  sharp: st(1.24, up, 1.25, 1),
  happy: st(1.18, up + 0.05, 1.4, 1),
});

export const CAST = {
  // --- In a race
  engineer: {
    mix: OWEN, ...RADIO,
    acted: { calm: 'owen-calm', dry: 'owen-wry', warm: 'owen-warm', firm: 'owen-firm', urgent: 'owen-hot', happy: 'owen-joy' },
    styles: {
      calm: st(1.1, 1, 1),
      dry: st(1.07, 0.97, 0.85),
      warm: st(1.06, 1.02, 1.2),
      firm: st(1.15, 1.04, 1.1, 0.5),
      urgent: st(1.22, 1.12, 1.25, 1.5),
      happy: st(1.14, 1.14, 1.4, 1),
    },
  },
  'driver-m': { mix: MAN, ...RADIO, acted: helmeted('you-m'), styles: helmet(1.14) },
  'driver-f': { mix: WOMAN, ...RADIO, throat: 1.02, acted: helmeted('you-f'), styles: helmet(1.11) },
  /** Miles Renshaw, who calls the race. */
  lead: {
    mix: { bm_fable: 0.65, bm_daniel: 0.35 }, accent: 'en-gb', ...BOOTH,
    acted: { talk: 'lead-talk', lively: 'lead-lively', excited: 'lead-excited', roar: 'lead-roar' },
    styles: {
      talk: st(1.12, 1.02, 1.1),
      lively: st(1.18, 1.1, 1.2, 0.5),
      excited: st(1.24, 1.22, 1.3, 1),
      roar: st(1.27, 1.34, 1.45, 1.5),
    },
  },
  /** Dex Calloway, who used to drive and explains why. */
  colour: {
    mix: { am_michael: 0.55, am_onyx: 0.45 }, accent: 'en-us', ...BOOTH,
    acted: { talk: 'colour-talk', lively: 'colour-lively' },
    styles: { talk: st(1.14, 1.02, 1.15), lively: st(1.18, 1.1, 1.3, 0.5) },
  },

  // --- In the story
  owen: { mix: OWEN, ...SCENE, acted: acts('owen'), styles: moods(1.04, 1, 1.05) },
  'you-m': { mix: MAN, ...SCENE, acted: acts('you-m'), styles: moods(1.12, 1.03, 1.1) },
  'you-f': { mix: WOMAN, ...SCENE, throat: 1.02, acted: acts('you-f'), styles: moods(1.1, 1.03, 1.1) },
  /** Sixty-one, exact, never in a hurry. */
  ruth: { mix: { bf_isabella: 0.6, bf_alice: 0.4 }, ...SCENE, throat: 0.95, age: 0.25, acted: acts('ruth', { worried: 'talk' }), styles: moods(0.98, 0.88, 0.95) },
  /** A big slow man from Sofia. */
  ivan: {
    mix: { am_onyx: 0.5, im_nicola: 0.5 }, ...SCENE, throat: 0.92, acted: acts('ivan'), styles: moods(0.94, 0.85, 0.85),
    sounds: [['ɹ', 'ɾ'], ['ð', 'd'], ['ɪŋ', 'iŋk'], ['ɜː', 'ɛɾ']],
  },
  /** Twenty-four, and never had to ask twice. */
  rory: { mix: { am_eric: 0.6, am_fenrir: 0.4 }, ...SCENE, throat: 1.04, acted: acts('rory', { worried: 'low' }), styles: moods(1.1, 1.05, 1.15) },
  /** Seventy-three. Warm, hoarse, takes his time. */
  walt: { mix: { am_santa: 0.6, bm_george: 0.4 }, ...SCENE, throat: 0.98, age: 0.3, tilt: 4, career: { kbps: 20, frame: 60 }, acted: acts('walt', { worried: 'low', urgent: 'joy', hard: 'talk' }), styles: moods(0.93, 1, 1.05) },
  /** Level. She is writing it down already. */
  hanne: { mix: { ff_siwis: 0.65, af_kore: 0.35 }, ...SCENE, acted: acts('hanne', { warm: 'talk', proud: 'talk', laugh: 'wry' }), styles: moods(1.04, 0.96, 0.8) },
  /** Every sentence is good news. */
  dominic: { mix: { hm_psi: 0.35, am_adam: 0.25, zm_yunyang: 0.4 }, ...SCENE, acted: acts('dominic', { warm: 'talk', laugh: 'wry', worried: 'low', proud: 'talk' }), styles: moods(1.02, 1, 1.15) },

  // --- In a career. Owen, Walt, Dominic and Hanne are the same people there.
  /** Joss Pell, twenty-four, from Leeds. Says sorry before he says anything else. */
  joss: { mix: { am_echo: 0.5, bm_daniel: 0.5 }, ...TALK, acted: acts('joss', { laugh: 'wry', warm: 'wry', proud: 'wry', worried: 'talk', sad: 'talk', tired: 'talk', quiet: 'talk', hard: 'talk', urgent: 'talk', shout: 'wry' }), throat: 1.05, styles: moods(1.13, 1.08, 1.15) },
  /** Nuno Sá, fifty-two, from Porto. Quiet, and up at five. */
  nuno: {
    mix: { pm_alex: 0.6, em_alex: 0.4 }, ...TALK, acted: acts('nuno', { dry: 'talk', amused: 'talk', laugh: 'talk', worried: 'talk', sad: 'warm', tired: 'warm', quiet: 'warm', hard: 'talk', urgent: 'talk', shout: 'talk' }), throat: 0.94, age: 0.15, styles: moods(0.92, 0.93, 0.95),
    sounds: [['ɹ', 'ɾ'], ['θ', 't']],
  },
  /** Teo Lindqvist, thirty-four, from Gothenburg. Her sentences are ahead of her. */
  teo: { mix: { af_nova: 0.5, bf_lily: 0.5 }, ...TALK, acted: acts('teo', { laugh: 'wry', warm: 'wry', proud: 'wry', worried: 'talk', sad: 'talk', tired: 'talk', quiet: 'talk', hard: 'talk', urgent: 'talk', shout: 'wry' }), throat: 1.03, styles: moods(1.15, 1.04, 1.2) },
  /** Marguerite Osei, sixty-eight, from Kumasi. Direct, and never late. */
  marguerite: { mix: { af_sarah: 0.45, af_alloy: 0.55 }, ...TALK, acted: acts('marguerite', { dry: 'talk', amused: 'talk', laugh: 'talk', worried: 'talk', sad: 'warm', tired: 'warm', quiet: 'warm', hard: 'talk', urgent: 'talk', shout: 'talk' }), throat: 0.92, age: 0.35, styles: moods(0.96, 0.9, 1.05) },
  // The four who come by with a story of their own, and the nurse in Neil's.
  /** Neil Purdy, who answers your post. Careful, polite, and sorry already. */
  neil: { mix: { bm_daniel: 0.6, am_echo: 0.4 }, ...TALK, acted: acts('neil', { laugh: 'wry', worried: 'talk', hard: 'talk', urgent: 'talk', shout: 'talk' }), throat: 1.04, styles: moods(1.02, 1.04, 1.05) },
  /** Carol Denny, from the Borders. Thirty-one years a nurse. */
  carol: { mix: { bf_emma: 0.5, af_sarah: 0.5 }, ...TALK, acted: acts('carol', { dry: 'talk', amused: 'talk', laugh: 'warm', worried: 'talk', sad: 'warm', tired: 'warm', quiet: 'warm', hard: 'talk', urgent: 'talk', shout: 'warm' }), throat: 0.96, age: 0.2, styles: moods(0.98, 0.97, 1) },
  /** Jet Kuiper, from Holland. Drove an ambulance, and talks as if it still had to be there. */
  jet: { mix: { af_kore: 0.5, bf_isabella: 0.5 }, ...TALK, acted: acts('jet', { laugh: 'wry', worried: 'low', hard: 'talk', shout: 'hot' }), throat: 0.93, age: 0.2, styles: moods(1.05, 0.92, 0.95) },
  /** Nell Duffy, thirty-one, from Cork. Works nights, and is wide awake. */
  nell: { mix: { af_heart: 0.4, bf_lily: 0.6 }, ...TALK, acted: acts('nell', { laugh: 'wry', worried: 'talk', hard: 'talk', shout: 'hot' }), throat: 1.02, styles: moods(1.08, 1.04, 1.15) },
  /** Mara Venn, twenty-nine, from Birmingham. She has known you for years, she just never said. */
  mara: { mix: { af_nicole: 0.4, bf_emma: 0.6 }, ...TALK, acted: acts('mara', { laugh: 'wry', worried: 'talk', hard: 'talk', shout: 'hot' }), throat: 0.97, styles: moods(1.07, 0.98, 1.05) },
  /** Whoever runs a press conference, over the loudspeakers of the room. */
  host: { mix: { bf_alice: 0.45, af_sky: 0.55 }, ...TALK, styles: moods(1.06, 1, 1) },
  /** Priya Raman, thirty-six, from Leicester. Makes films, and has a day to make this one in. */
  priya: { mix: { hf_beta: 0.45, bf_emma: 0.55 }, ...TALK, acted: acts('priya', { laugh: 'wry', warm: 'wry', proud: 'wry', worried: 'talk', sad: 'talk', tired: 'talk', quiet: 'talk', hard: 'talk', urgent: 'talk', shout: 'wry' }), throat: 1.01, styles: moods(1.12, 1, 1.25) },
  /** Gordon Pike, fifty-five. Writes for the paper that people read on the train. */
  gordon: { mix: { am_adam: 0.5, hm_omega: 0.5 }, ...TALK, acted: acts('gordon', { laugh: 'wry', warm: 'wry', proud: 'wry', worried: 'talk', sad: 'talk', tired: 'talk', quiet: 'talk', hard: 'talk', urgent: 'talk', shout: 'wry' }), throat: 0.91, age: 0.3, styles: moods(1.06, 0.97, 1.2) },
  /** Tomasz Wren, twenty-one. It is his first season, and he has written his questions down. */
  tomasz: { mix: { am_liam: 0.35, bm_lewis: 0.25, jm_kumo: 0.4 }, ...TALK, acted: acts('tomasz', { dry: 'talk', amused: 'talk', laugh: 'talk', warm: 'talk', proud: 'talk', sad: 'talk', tired: 'talk', quiet: 'talk', hard: 'talk', urgent: 'talk', shout: 'talk' }), throat: 1.07, styles: moods(1.09, 1.12, 1.1) },
  // The four who run the departments of your own team, in `src/career/Heads.ts`.
  /** Sumi Hartog, thirty-eight, from Eindhoven. Quick and exact. She does not guess, and she does not like to wait. */
  sumi: { mix: { jf_alpha: 0.35, bf_emma: 0.4, af_river: 0.25 }, ...TALK, acted: acts('sumi', { laugh: 'wry', worried: 'talk', sad: 'warm', tired: 'warm', quiet: 'warm', urgent: 'hard', shout: 'wry' }), throat: 1.03, styles: moods(1.1, 1.03, 1.05) },
  /** Dele Morgan, forty-five, from Cardiff. Big and cheerful, and never far from a laugh. He used to build rally cars. */
  dele: { mix: { bm_fable: 0.3, am_fenrir: 0.4, bm_george: 0.3 }, ...TALK, acted: acts('dele', { warm: 'wry', proud: 'wry', worried: 'low', hard: 'talk', urgent: 'joy' }), throat: 0.94, styles: moods(1.08, 1, 1.25) },
  /** Anselm Kreutz, fifty-nine, from Graz. Slow, dry and proud. An engine is the only part of a car that he can see. */
  anselm: {
    mix: { bm_daniel: 0.35, im_nicola: 0.4, em_santa: 0.25 }, ...TALK, acted: acts('anselm', { laugh: 'wry', worried: 'talk', sad: 'warm', tired: 'warm', quiet: 'warm', urgent: 'hard', shout: 'wry' }), throat: 0.9, age: 0.3, styles: moods(0.94, 0.88, 0.85),
    sounds: [['ð', 'd']],
  },
  /** Morag Tennant, sixty-two, from Aberdeen. She tested oil rigs for thirty years. Gloomy, and enjoying it. */
  morag: {
    mix: { bf_lily: 0.45, if_sara: 0.3, bf_isabella: 0.25 }, ...TALK, acted: acts('morag', { laugh: 'wry', warm: 'wry', proud: 'wry', worried: 'talk', sad: 'talk', tired: 'talk', quiet: 'talk', urgent: 'hard', shout: 'wry' }), throat: 0.95, age: 0.4, styles: moods(0.99, 0.9, 1),
    sounds: [['ɹ', 'ɾ']],
  },
  /** Whoever runs a team: the men, and the women. */
  'boss-m': { mix: { bm_daniel: 0.45, am_michael: 0.55 }, ...TALK, acted: acts('boss-m', { laugh: 'wry', warm: 'wry', proud: 'wry', worried: 'talk', sad: 'talk', tired: 'talk', quiet: 'talk', hard: 'talk', urgent: 'talk', shout: 'wry' }), throat: 0.96, styles: moods(1.02, 0.95, 0.95) },
  'boss-f': { mix: { af_aoede: 0.5, bf_alice: 0.5 }, ...TALK, acted: acts('boss-f', { laugh: 'wry', warm: 'wry', proud: 'wry', worried: 'talk', sad: 'talk', tired: 'talk', quiet: 'talk', hard: 'talk', urgent: 'talk', shout: 'wry' }), styles: moods(1.02, 0.98, 1) },
} as const satisfies Record<string, VoiceSpec>;

export type VoiceId = keyof typeof CAST;
