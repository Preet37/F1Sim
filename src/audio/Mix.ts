/**
 * How loud each part of the sound is, chosen by the player and kept on this
 * device: a phone speaker and a pair of headphones want different answers.
 */
export interface MixLevels {
  engine: number;
  rivals: number;
  /** Tyres, wind, rain and everything the car runs over. */
  track: number;
  crowd: number;
  radio: number;
  commentary: number;
  /** Buttons and the menus. */
  menu: number;
}

export type MixChannel = keyof MixLevels;

export const DEFAULT_MIX: Readonly<MixLevels> = { engine: 1, rivals: 1, track: 1, crowd: 1, radio: 1, commentary: 1, menu: 1 };

/** In the order the settings screen shows them. */
export const MIX_ROWS: readonly { id: MixChannel; name: string; note: string }[] = [
  { id: 'engine', name: 'Your engine', note: 'The car you are following.' },
  { id: 'rivals', name: 'Other cars', note: 'Everyone near enough to hear.' },
  { id: 'track', name: 'Tyres, wind and rain', note: 'Also kerbs, gravel, contact and the pit stop.' },
  { id: 'crowd', name: 'Crowd', note: 'Loudest beside the grandstands.' },
  { id: 'radio', name: 'Team radio', note: 'The voices, and the crackle around them.' },
  { id: 'commentary', name: 'Commentary', note: 'The two people talking about the race.' },
  { id: 'menu', name: 'Menus', note: 'Clicks and button sounds.' },
];

const KEY = 'f1sim.mix';

export function loadMix(): MixLevels {
  const mix = { ...DEFAULT_MIX };
  try {
    const saved = JSON.parse(window.localStorage.getItem(KEY) ?? '{}') as Partial<Record<MixChannel, unknown>>;
    for (const k of Object.keys(mix) as MixChannel[]) {
      const v = saved[k];
      if (typeof v === 'number' && Number.isFinite(v)) mix[k] = Math.min(1, Math.max(0, v));
    }
  } catch { /* private browsing, or nothing saved */ }
  return mix;
}

export function saveMix(mix: MixLevels): void {
  try { window.localStorage.setItem(KEY, JSON.stringify(mix)); } catch { /* it lasts for this visit */ }
}

/** The ear hears level in ratios, so half way along a slider is a quarter of the gain. */
export function gainOf(level: number): number {
  return level * level;
}
