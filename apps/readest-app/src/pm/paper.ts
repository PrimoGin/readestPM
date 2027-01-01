import type { Shades } from './birds';

// The look of an e-ink screen: gray paper, near-black ink, no color. Shown by
// three grounds; each is a library theme (src/styles/themes.ts) the reading
// screen can wear too. Kept free of app imports: the build reads it.

export type Paper = 'light' | 'gray' | 'dark';

export const PAPERS: Paper[] = ['light', 'gray', 'dark'];

const shades = (
  page: string,
  control: string,
  track: string,
  ink: string,
  softInk: string,
): Shades => ({
  page,
  surface: page,
  control,
  track,
  ink,
  softInk,
  faintInk: softInk,
  line: ink,
  accents: [ink, ink, ink, ink],
  onAccent: page,
});

export const PAPER_SHADES: Record<Paper, Shades> = {
  light: shades('#ECEBE6', '#DAD9D3', '#B8B7B1', '#1C1C1C', '#444442'),
  gray: shades('#DDDCD6', '#CBCAC4', '#ABAAA5', '#242424', '#484846'),
  dark: shades('#1E1E1D', '#30302E', '#4C4C49', '#D2D1CB', '#B2B1AB'),
};

// Of the covers and pictures: what black and white become.
export const PAPER_TONES: Record<Paper, [number, number]> = {
  light: [0.1, 0.93],
  gray: [0.13, 0.87],
  dark: [0.1, 0.8],
};

const PREFIX = 'paper-';

export const PAPER_THEMES = [`${PREFIX}light`, `${PREFIX}gray`] as const;

export const isPaperTheme = (color: string) => color.startsWith(PREFIX);

// The dark paper is the dark side of both themes.
export const paperTheme = (paper: Paper) =>
  paper === 'dark'
    ? { color: `${PREFIX}gray`, mode: 'dark' as const }
    : { color: `${PREFIX}${paper}`, mode: 'light' as const };

export const paperOf = (color: string, isDarkMode: boolean): Paper | null =>
  !isPaperTheme(color) ? null : isDarkMode ? 'dark' : color === 'paper-light' ? 'light' : 'gray';
