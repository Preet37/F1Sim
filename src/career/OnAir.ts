import type { Told, ToldKind } from '../commentary/Told';
import type { CareerState } from './CareerState';
import { expectedFinish } from './Goals';
import { airedThisSeason, loudest, saidLast } from './Said';

const LOUD_KINDS: readonly string[] = ['promise', 'boast', 'mock', 'blame'] satisfies ToldKind[];

/** What the commentators have read in the paper before this race: a promise, a boast or a row, or nothing. */
export function toldBefore(state: CareerState): Told | null {
  const said = loudest(saidLast(state).filter((q) => LOUD_KINDS.includes(q.kind)));
  if (!said) return null;
  return { id: said.id, kind: said.kind as ToldKind, ...(said.about ? { about: said.about } : {}), expected: expectedFinish(state), used: airedThisSeason(state) };
}
