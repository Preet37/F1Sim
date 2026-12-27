/** The screen as a thing in the player's hands: filling it, and keeping it lit. */

interface Lock { release(): Promise<void>; addEventListener(type: 'release', on: () => void): void }
type LockingNavigator = Navigator & { wakeLock?: { request(type: 'screen'): Promise<Lock> } };

/** An iPhone gives a page no full screen; from its home screen it has one already. */
export function canFillScreen(): boolean {
  return typeof document.documentElement.requestFullscreen === 'function' && document.fullscreenEnabled !== false;
}

export function fillsScreen(): boolean {
  return document.fullscreenElement !== null && document.fullscreenElement !== undefined;
}

/** Has to be called from a press. */
export async function toggleFullScreen(): Promise<boolean> {
  try {
    if (fillsScreen()) {
      await document.exitFullscreen();
    } else {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      // A phone held upright turns, where it will let us ask.
      const turn = screen.orientation as unknown as { lock?: (to: string) => Promise<void> } | undefined;
      await turn?.lock?.('landscape').catch(() => undefined);
    }
  } catch { /* refused, and the game plays the same in a window */ }
  return fillsScreen();
}

/**
 * Keeps the screen on while somebody is driving.
 *
 * Tilting a phone or holding a pad is not touching the screen, so the phone
 * dims half way round the second lap. The lock is lost whenever the page is
 * hidden, so it is asked for again when the page comes back.
 */
export class StayAwake {
  private wanted = false;
  private lock: Lock | null = null;
  private asking = false;

  constructor() {
    document.addEventListener('visibilitychange', () => void this.apply());
  }

  set(on: boolean): void {
    if (this.wanted === on) return;
    this.wanted = on;
    void this.apply();
  }

  private async apply(): Promise<void> {
    if (!this.wanted) {
      const held = this.lock;
      this.lock = null;
      await held?.release().catch(() => undefined);
      return;
    }
    if (this.lock || this.asking || document.hidden) return;
    this.asking = true;
    try {
      const got = await (navigator as LockingNavigator).wakeLock?.request('screen');
      if (got) {
        this.lock = got;
        got.addEventListener('release', () => { if (this.lock === got) this.lock = null; });
      }
    } catch { /* a flat battery is a reason to refuse */ }
    this.asking = false;
    if (!this.wanted) void this.apply();
  }
}

/** Keeps a copy of the game for when there is no connection. Built game only. */
export function keepOffline(): void {
  if (!('serviceWorker' in navigator)) return;
  if (!(import.meta as unknown as { env?: { PROD?: boolean } }).env?.PROD) return;
  const start = async (): Promise<void> => {
    try {
      await navigator.serviceWorker.register('./sw.js', { scope: './' });
      const { active } = await navigator.serviceWorker.ready;
      // What this visit fetched before anybody was keeping copies, and once more
      // for whatever was on its way at the time.
      const send = (): void => active?.postMessage(performance.getEntriesByType('resource').map((r) => r.name));
      send();
      window.setTimeout(send, 15_000);
    } catch { /* the game is only playable online, as it was */ }
  };
  if (document.readyState === 'complete') void start();
  else window.addEventListener('load', () => void start());
}
