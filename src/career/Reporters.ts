/**
 * The three who are always at the rail.
 *
 * Made up, all of them, and so are their papers. Hanne waits. Gordon Pike has
 * already written the headline and needs a sentence to put under it. Tomasz
 * Wren is on a first trip and has not been told what nobody asks.
 */
export const REPORTERS = {
  hanne: { name: 'Hanne Lund', first: 'Hanne', outlet: 'The Long Run', portrait: 'journalist' },
  pike: { name: 'Gordon Pike', first: 'Gordon', outlet: 'Full Course', portrait: 'tabloid' },
  wren: { name: 'Tomasz Wren', first: 'Tomasz', outlet: 'Sector Three', portrait: 'cub' },
} as const;

export type ReporterId = keyof typeof REPORTERS;

/** Who plays them in a scene. */
export const ON_STAGE: Record<ReporterId, string> = { hanne: 'hanne', pike: 'tabloid', wren: 'cub' };

/** Whose piece it is. A loud line is Gordon's, a pointed one is Hanne's, and the kind and the quiet ones are left for Tomasz. */
export const writtenBy = (tone: string): ReporterId => (tone === 'hot' ? 'pike' : tone === 'sharp' ? 'hanne' : 'wren');
