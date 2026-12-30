import { fillIn, hash, type Fills, type Said } from './phrases';
import type { Book } from './script/build';

/**
 * Which way of saying a thing comes next.
 *
 * THE ONE USED LONGEST AGO, never a random one. Random says the same thing twice running
 * one time in three, and a player who hears that decides there is only one line. The order
 * is kept between races, so a new race does not open with the words the last one did.
 *
 * A line is only offered when every piece of it was recorded: a driver whose name nobody
 * recorded gets the version without a name in it (`key~`).
 */
export interface Chosen {
  /** `key#n`. */
  id: string;
  key: string;
  turns: Said[];
}

const everything = (): boolean => true;
/** How many lines are remembered from one visit to the next. A few races' worth. */
const REMEMBER = 500;

export class Picker {
  /** When each line was last used, counted in lines. */
  private used = new Map<string, number>();
  private readonly race = new Set<string>();
  private count = 0;

  /** Whether a clip was recorded and is here. Set once the files are. */
  has: ((clip: string) => boolean) | null = null;

  constructor(private readonly books: readonly Book[], private seed: number, private readonly store = '') {
    try {
      const kept = store ? JSON.parse(globalThis.localStorage?.getItem(store) ?? '[]') as unknown : [];
      if (Array.isArray(kept)) for (const id of kept) if (typeof id === 'string') this.used.set(id, ++this.count);
    } catch { /* nothing kept, or nowhere to keep it */ }
  }

  /** The same choices again, for a check. */
  reseed(seed: number): void {
    this.seed = seed;
    this.used.clear();
    this.race.clear();
    this.count = 0;
  }

  /** A new race: everything may be said again, the last race's lines last of all. */
  newRace(): void {
    this.race.clear();
    if (!this.store) return;
    const ids = [...this.used].sort((a, b) => a[1] - b[1]).slice(-REMEMBER).map(([id]) => id);
    try { globalThis.localStorage?.setItem(this.store, JSON.stringify(ids)); } catch { /* it lasts for this visit */ }
  }

  /** Whether this line has been used since the race began. */
  said(id: string): boolean { return this.race.has(id); }

  /** How many ways there are of saying it. */
  ways(key: string): number { return this.books.reduce((n, b) => n + (b.get(key)?.length ?? 0), 0); }

  /**
   * The next way to say `key`, filled in, or null when there is not one. `fresh` wants one
   * that has not been used in this race. `silent` takes words with no recording behind them.
   */
  pick(
    key: string, fills: Fills, opts: { fresh?: boolean; silent?: boolean; ok?: (c: Chosen) => boolean } = {},
  ): Chosen | null {
    const tests = this.has ? [this.has, ...(opts.silent ? [everything] : [])] : [everything];
    for (const has of tests) {
      for (const k of [key, key + '~']) {
        const best = this.options(k, fills, has)
          .filter((c) => (!opts.fresh || !this.race.has(c.id)) && (!opts.ok || opts.ok(c)))
          .sort((a, b) => this.rank(a.id) - this.rank(b.id))[0];
        if (best) { this.use(best.id); return best; }
      }
    }
    return null;
  }

  /** Whether `pick` would find something that was recorded. Uses nothing up. */
  can(key: string, fills: Fills): boolean {
    return [key, key + '~'].some((k) => this.options(k, fills, this.has ?? everything).length > 0);
  }

  /** Marks a line as used. */
  use(id: string): void {
    this.used.set(id, ++this.count);
    this.race.add(id);
  }

  private options(key: string, fills: Fills, has: (clip: string) => boolean): Chosen[] {
    const out: Chosen[] = [];
    for (const book of this.books) {
      for (const way of book.get(key) ?? []) {
        const turns = way.turns.map((t) => fillIn(t, fills, has));
        if (turns.every((t): t is Said => t !== null)) out.push({ id: way.id, key: way.key, turns });
      }
    }
    return out;
  }

  /** Unused ones come first, in an order of their own for each seed. */
  private rank(id: string): number {
    return this.used.get(id) ?? parseInt(hash(id + this.seed).slice(-6), 36) / 2 ** 32 - 1;
  }
}
