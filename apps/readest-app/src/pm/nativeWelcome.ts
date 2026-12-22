// readestPM: the welcome screen drawn by Android (NativeWelcome.kt), which is
// on screen from the app's first frame while this page loads behind it.
// The page tells it what to look like for the next start, and when the books
// part is ready.

interface PmWelcome {
  state(): string;
  ready(): void;
  save(json: string): boolean;
  takeRequest(): string;
}

declare global {
  interface Window {
    pmWelcome?: PmWelcome;
  }
}

export type NativeWelcomeState = 'none' | 'showing' | 'settled' | 'closed';

const STATES: NativeWelcomeState[] = ['none', 'showing', 'settled', 'closed'];

export const nativeWelcomeState = (): NativeWelcomeState => {
  try {
    const state = window.pmWelcome?.state();
    return STATES.find((known) => known === state) ?? 'none';
  } catch {
    return 'none';
  }
};

/** Android drew the welcome screen this start: the page does not draw its own. */
export const nativeWelcomeShown = () => nativeWelcomeState() !== 'none';

/** The books part is drawn: "Read books" goes straight there. */
export const nativeWelcomeReady = () => {
  try {
    window.pmWelcome?.ready();
  } catch {
    // Nothing waits on it then but the screen's own time limit.
  }
};

/**
 * What readestPMG asked readestPM to do when it closed, once: 'update' opens
 * Settings and looks for a new version (its update card, ReadestMore.kt).
 */
export const takeNativeRequest = (): string => {
  try {
    return window.pmWelcome?.takeRequest() ?? '';
  } catch {
    return '';
  }
};

/** Any CSS colour as a signed 32-bit ARGB number, as Android keeps colours. */
export const toArgb = (color: string): number | null => {
  const rgb = color.match(
    /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?/,
  );
  let parts: number[] | null = null;
  if (rgb) {
    const alpha = rgb[4] ?? '1';
    const a = alpha.endsWith('%') ? parseFloat(alpha) / 100 : parseFloat(alpha);
    parts = [a * 255, Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  } else {
    // oklch(), color-mix() and the rest: let the browser paint one pixel.
    const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    if (!context) return null;
    context.canvas.width = context.canvas.height = 1;
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = color;
    context.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
    parts = [a ?? 0, r ?? 0, g ?? 0, b ?? 0];
  }
  const [a, r, g, b] = parts.map((n) => Math.max(0, Math.min(255, Math.round(n))));
  return (a! << 24) | (r! << 16) | (g! << 8) | b! | 0;
};

export interface WelcomeText {
  label: string;
  welcome: string;
  corner: string;
  question: string;
  booksSub: string;
  booksGo: string;
  mangaSub: string;
  mangaGo: string;
  note: string;
  mangaFailed: string;
}

const COLORS = {
  page: '--page',
  surface: '--surface',
  line: '--line',
  ink: '--ink',
  soft: '--soft',
  faint: '--faint',
  accent: '--accent',
} as const;

/** The first family of the interface font, e.g. "Bitter" or "system-ui". */
export const firstFamily = (fontFamily: string) =>
  (fontFamily.split(',')[0] ?? '').trim().replace(/^['"]|['"]$/g, '');

/**
 * Keeps how the welcome screen looks now, for Android to draw at the next
 * start, and for readestPMG to match (ReadestLook.kt): readestPM's colours as
 * they are under `.pm`, dark or light, the interface font, the bird and the
 * words in the app's language.
 */
export const saveNativeWelcome = (
  bird: string,
  dark: boolean,
  text: WelcomeText,
  app: { version: string; build: number },
): boolean => {
  if (!window.pmWelcome) return false;
  const scope = document.createElement('div');
  scope.className = 'pm';
  scope.style.cssText = 'position:fixed;width:0;height:0;overflow:hidden;visibility:hidden';
  const probe = document.createElement('span');
  scope.appendChild(probe);
  document.body.appendChild(scope);
  try {
    const colors: Record<string, number> = {};
    for (const [key, name] of Object.entries(COLORS)) {
      probe.style.color = `var(${name})`;
      const argb = toArgb(getComputedStyle(probe).color);
      if (argb === null) return false;
      colors[key] = argb;
    }
    const font = firstFamily(
      getComputedStyle(document.documentElement).getPropertyValue('--font-sans'),
    );
    return window.pmWelcome.save(JSON.stringify({ ...colors, dark, font, bird, text, ...app }));
  } catch {
    return false;
  } finally {
    scope.remove();
  }
};
