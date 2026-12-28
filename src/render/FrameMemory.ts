import { QUALITY_TIERS, type QualityTier } from './QualityTiers';

/**
 * What this machine settled on last time, so that a race starts there.
 *
 * Everything about speed is learned by watching frames go by late. Forgetting it
 * at every page load made every visit begin with the same half minute of
 * stutter while the picture was cut down to size all over again.
 */
const KEY = 'f1sim.frame';

export interface FrameMemory {
  tier: QualityTier;
  /** Pixels a frame, or null when every pixel asked for was affordable. */
  pixels: number | null;
}

export function recallFrame(): FrameMemory | null {
  try {
    const m = JSON.parse(window.localStorage.getItem(KEY) ?? 'null') as Partial<FrameMemory> | null;
    if (!m || !QUALITY_TIERS.includes(m.tier as QualityTier)) return null;
    const pixels = typeof m.pixels === 'number' && m.pixels > 1e5 ? m.pixels : null;
    return { tier: m.tier as QualityTier, pixels };
  } catch { return null; }
}

export function rememberFrame(m: FrameMemory): void {
  try { window.localStorage.setItem(KEY, JSON.stringify(m)); } catch { /* it is learned again next time */ }
}
