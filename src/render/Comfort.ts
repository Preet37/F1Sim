/**
 * What the picture is allowed to do to the person watching it. Kept on this
 * device, like the sound levels: it belongs to a pair of eyes, not to a career.
 */
export interface ComfortLevels {
  /** Camera shake over kerbs and lock-ups, 0 to 1. */
  shake: number;
  /** Motion blur, 0 to 1. */
  blur: number;
  /** Degrees added to every following and onboard lens. */
  fov: number;
  /** Full-screen flashes held down to a glow. */
  softFlashes: boolean;
  /** Blue for go and orange for stop, where green and red look the same. */
  safeColours: boolean;
}

/** The same answer for the things drawn on the road, 0 or 1. One object, shared by every shader that asks. */
export const SAFE_COLOURS = { value: 0 };

export function applySafeColours(on: boolean): void {
  SAFE_COLOURS.value = on ? 1 : 0;
  document.documentElement.classList.toggle('safe-colours', on);
}

/** The widest and narrowest the lens may be pushed; past this the car leaves its own shot. */
export const FOV_RANGE = { min: -8, max: 16 } as const;

/** How much of a full-screen flash is left when they are held down. */
const SOFT_FLASH = 0.2;
/** And the most light such a flash may add, however hard the hit was. */
const SOFT_FLASH_MAX = 0.06;

const KEY = 'f1sim.comfort';

/** Somebody who has told their device to keep still has already answered. */
export function defaultComfort(): ComfortLevels {
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  return calm ? { shake: 0.2, blur: 0, fov: 0, softFlashes: true, safeColours: false }
    : { shake: 1, blur: 1, fov: 0, softFlashes: false, safeColours: false };
}

export function loadComfort(): ComfortLevels {
  const c = defaultComfort();
  try {
    const saved = JSON.parse(window.localStorage.getItem(KEY) ?? '{}') as Partial<Record<keyof ComfortLevels, unknown>>;
    const read = (k: 'shake' | 'blur' | 'fov', lo: number, hi: number): void => {
      const v = saved[k];
      if (typeof v === 'number' && Number.isFinite(v)) c[k] = Math.min(hi, Math.max(lo, v));
    };
    read('shake', 0, 1);
    read('blur', 0, 1);
    read('fov', FOV_RANGE.min, FOV_RANGE.max);
    if (typeof saved.softFlashes === 'boolean') c.softFlashes = saved.softFlashes;
    if (typeof saved.safeColours === 'boolean') c.safeColours = saved.safeColours;
  } catch { /* private browsing, or nothing saved */ }
  return c;
}

export function saveComfort(c: ComfortLevels): void {
  try { window.localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* it lasts for this visit */ }
}

export function flashStrength(strength: number, c: ComfortLevels): number {
  return c.softFlashes ? Math.min(SOFT_FLASH_MAX, strength * SOFT_FLASH) : strength;
}
