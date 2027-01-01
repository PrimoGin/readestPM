import { useEffect } from 'react';
import { useThemeStore } from '@/store/themeStore';
import type { ThemeMode } from '@/styles/themes';
import { getOSPlatform } from '@/utils/misc';
import { useLookStore } from './lookStore';
import { isPaperTheme, type Paper, PAPER_TONES, paperOf, paperTheme } from './paper';

// Puts the e-ink paper on and takes it off. The library wears it through
// useLook; the reading screen has a theme of its own, which is kept aside
// meanwhile. A color picked while reading wins: it is then left alone.

const dressReader = () => {
  const { look, change } = useLookStore.getState();
  const store = useThemeStore.getState();
  if (!isPaperTheme(store.readerThemeColor)) {
    change({ readerBefore: { color: store.readerThemeColor, mode: store.readerThemeMode } });
  }
  const { color, mode } = paperTheme(look.paper);
  store.setScopedThemeColor('reader', color);
  store.setScopedThemeMode('reader', mode);
};

const undressReader = () => {
  const store = useThemeStore.getState();
  if (!isPaperTheme(store.readerThemeColor)) return;
  const before = useLookStore.getState().look.readerBefore;
  store.setScopedThemeColor('reader', before?.color ?? 'default');
  store.setScopedThemeMode('reader', (before?.mode as ThemeMode) ?? 'auto');
};

export const wearPaper = () => {
  useLookStore.getState().change({ eink: true });
  if (useLookStore.getState().look.paperReading) dressReader();
};

export const leavePaper = () => {
  useLookStore.getState().change({ eink: false });
  undressReader();
};

export const setPaper = (paper: Paper) => {
  useLookStore.getState().change({ paper });
  if (isPaperTheme(useThemeStore.getState().readerThemeColor)) dressReader();
};

export const setPaperReading = (paperReading: boolean) => {
  useLookStore.getState().change({ paperReading });
  if (paperReading) dressReader();
  else undressReader();
};

const LEVELS = 16;
const FILTER_ID = 'pm-eink-filter';
// The order in which the 64 dots of an 8 by 8 tile darken.
const BAYER = Array.from({ length: 64 }, (_, i) => {
  let order = 0;
  for (let bit = 0; bit < 3; bit++) {
    const x = (i >> bit) & 1;
    const y = (i >> (bit + 3)) & 1;
    order = (order << 2) | ((x ^ y) << 1) | y;
  }
  return order;
});

const drawTile = (size: number, pixel: (i: number) => [number, number]) => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) return null;
  const image = context.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const [gray, alpha] = pixel(i);
    image.data.set([gray, gray, gray, alpha], i * 4);
  }
  context.putImageData(image, 0, 0);
  return canvas.toDataURL();
};

// Pictures in 16 grays with dots between them, as an e-ink panel shows them.
const mountFilter = (paper: Paper) => {
  const dots = drawTile(8, (i) => [BAYER[i]! * 4, 255]);
  if (!dots) return false;
  const [black, white] = PAPER_TONES[paper];
  const table = Array.from({ length: LEVELS }, (_, i) =>
    (black + ((white - black) * i) / (LEVELS - 1)).toFixed(3),
  ).join(' ');
  const step = 1 / (LEVELS - 1);
  const gray = '.213 .715 .072 0 0 ';
  const holder = document.createElement('div');
  holder.id = FILTER_ID;
  holder.setAttribute('aria-hidden', 'true');
  holder.innerHTML =
    `<svg width="0" height="0" style="position:absolute"><filter id="pm-eink" ` +
    `color-interpolation-filters="sRGB" x="0" y="0" width="100%" height="100%">` +
    `<feColorMatrix type="matrix" values="${gray.repeat(3)}0 0 0 1 0" result="g"/>` +
    `<feImage href="${dots}" x="0" y="0" width="8" height="8" preserveAspectRatio="none" ` +
    `style="image-rendering:pixelated"/><feTile result="dots"/>` +
    `<feComposite in="g" in2="dots" operator="arithmetic" k1="0" k2="1" k3="${step}" k4="${-step / 2}"/>` +
    `<feComponentTransfer>` +
    ['R', 'G', 'B'].map((c) => `<feFunc${c} type="discrete" tableValues="${table}"/>`).join('') +
    `</feComponentTransfer><feComposite in2="g" operator="in"/></filter></svg>`;
  document.body.append(holder);
  return true;
};

// A faint speckle, the same one each time.
const grainTile = () => {
  let seed = 7;
  return drawTile(160, () => {
    seed = (seed * 16807) % 2147483647;
    return [(seed & 1) * 255, (seed >> 8) % 7];
  });
};

// What the paper needs beyond its colors, on whichever screen wears it.
export const useEinkPaper = () => {
  const paper = useThemeStore((state) => paperOf(state.themeColor, state.isDarkMode));
  const grain = useLookStore((state) => state.look.grain);

  useEffect(() => {
    // Safari's engine draws such a filter less surely: plain gray there.
    if (!paper || getOSPlatform() === 'ios' || !mountFilter(paper)) return;
    const root = document.documentElement;
    root.dataset['pmDots'] = '';
    return () => {
      delete root.dataset['pmDots'];
      document.getElementById(FILTER_ID)?.remove();
    };
  }, [paper]);

  const speckled = !!paper && grain;
  useEffect(() => {
    if (!speckled) return;
    const root = document.documentElement;
    const tile = grainTile();
    if (tile) root.style.setProperty('--pm-grain', `url(${tile})`);
    root.dataset['pmGrain'] = '';
    return () => {
      delete root.dataset['pmGrain'];
      root.style.removeProperty('--pm-grain');
    };
  }, [speckled]);
};

// At most two a second, however fast the pages go: quicker flashing can set
// off a seizure.
const FLASH_GAP_MS = 500;
const FLASH_MS = 90;
let lastFlash = 0;

// The black blink of an e-ink page turn. `reason` is foliate's for a move.
export const flashPage = (reason: unknown) => {
  if (reason !== 'page' && reason !== 'snap') return;
  if (!useLookStore.getState().look.pageFlash) return;
  const { themeColor } = useThemeStore.getState();
  if (!isPaperTheme(themeColor) || document.visibilityState === 'hidden') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const now = Date.now();
  if (now - lastFlash < FLASH_GAP_MS) return;
  lastFlash = now;
  const flash = document.createElement('div');
  flash.className = 'pm-flash';
  flash.setAttribute('aria-hidden', 'true');
  // Left out of the page pictures a curl or slide is drawn from.
  flash.setAttribute('data-capture-invalidating-overlay', 'true');
  document.body.append(flash);
  setTimeout(() => flash.remove(), FLASH_MS);
};
