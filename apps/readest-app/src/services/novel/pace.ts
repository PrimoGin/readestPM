// How fast a novel site is asked for pages. Each request waits its turn; a
// site that turns requests down, or takes long, is asked less often until it
// answers well again.

import { setBackgroundPace } from './backgroundPages';

export type NovelSpeed = 'gentle' | 'fast' | 'fastest';
export const NOVEL_SPEEDS: NovelSpeed[] = ['gentle', 'fast', 'fastest'];

const GAP_MS: Record<NovelSpeed, number> = { gentle: 800, fast: 250, fastest: 0 };
const KEY = 'pmNovelSpeed';
const MAX_EXTRA_MS = 8_000;
const SLOW_ANSWER_MS = 5_000;

let nextTurnAt = 0;
let extra = 0;

export const loadNovelSpeed = (): NovelSpeed => {
  try {
    const stored = localStorage.getItem(KEY) as NovelSpeed | null;
    return stored && stored in GAP_MS ? stored : 'fast';
  } catch {
    return 'fast';
  }
};

/** Also changes a download that is running. */
export const saveNovelSpeed = (speed: NovelSpeed) => {
  try {
    localStorage.setItem(KEY, speed);
  } catch {
    // Kept as it was.
  }
  nextTurnAt = 0;
  setBackgroundPace(GAP_MS[speed] + extra);
};

/** The time between two requests now. */
export const currentGap = () => GAP_MS[loadNovelSpeed()] + extra;

export const siteRefused = () => {
  extra = Math.min(MAX_EXTRA_MS, Math.max(500, extra * 2));
};

export const siteAnswered = (tookMs: number) => {
  if (tookMs > SLOW_ANSWER_MS) extra = Math.min(MAX_EXTRA_MS, extra + 300);
  else extra = extra < 50 ? 0 : extra * 0.9;
};

/** For a new download, which may be from another site. */
export const resetPace = () => {
  nextTurnAt = 0;
  extra = 0;
};

/** Resolves when it is this request's turn. */
export const takeTurn = async (signal?: AbortSignal): Promise<void> => {
  signal?.throwIfAborted();
  const now = Date.now();
  const at = Math.max(now, nextTurnAt);
  nextTurnAt = at + currentGap();
  if (at === now) return;
  await new Promise<void>((resolve, reject) => {
    const stop = () => {
      clearTimeout(timer);
      reject(new DOMException('novel import cancelled', 'AbortError'));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', stop);
      resolve();
    }, at - now);
    signal?.addEventListener('abort', stop, { once: true });
  });
};
