import type { Flag, Only } from './types';

/** Whether a line, an answer or a page is for somebody with these flags. */
export const allowed = (only: Only | undefined, flags: ReadonlySet<Flag>): boolean => {
  const list = (f: Flag | Flag[] | undefined): Flag[] => (f === undefined ? [] : Array.isArray(f) ? f : [f]);
  return list(only?.has).every((f) => flags.has(f)) && !list(only?.not).some((f) => flags.has(f));
};
