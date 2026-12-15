// The three color sets of readestPM, one per bird. Each becomes a library
// theme (src/styles/themes.ts); the reading screen keeps its own.

export type Bird = 'bunting' | 'kingfisher' | 'swallow';

// The shades a set paints the library with, light or dark.
export interface Shades {
  page: string;
  // Cards, then controls on them, then their tracks.
  surface: string;
  control: string;
  track: string;
  ink: string;
  softInk: string;
  faintInk: string;
  line: string;
  // One is the main color; the others can be picked instead.
  accents: [string, string, string, string];
  onAccent: string;
}

export interface BirdSet {
  light: Shades;
  dark: Shades;
  // The large panels with the bird on them.
  panel: string;
  onPanel: string;
  warm: string;
  // Behind the play buttons of male and female voices.
  male: string;
  female: string;
}

export const BIRDS: Bird[] = ['bunting', 'kingfisher', 'swallow'];

export const BIRD_SETS: Record<Bird, BirdSet> = {
  bunting: {
    light: {
      page: '#FBF3E2',
      surface: '#FFFDF7',
      control: '#F3E7CE',
      track: '#E6D6B6',
      ink: '#2B2420',
      softInk: '#665A50',
      faintInk: '#8F8275',
      line: 'rgba(70, 45, 10, 0.12)',
      accents: ['#0B6E99', '#2F7A45', '#A94F00', '#4A4152'],
      onAccent: '#FFFFFF',
    },
    dark: {
      page: '#12161D',
      surface: '#1C222C',
      control: '#29313D',
      track: '#394353',
      ink: '#F5EFE3',
      softInk: '#B9B4AA',
      faintInk: '#8A8B90',
      line: 'rgba(255, 255, 255, 0.1)',
      accents: ['#5CC3EC', '#9ADB7C', '#FFB066', '#F5EFE3'],
      onAccent: '#14181F',
    },
    panel: '#CBE6B4',
    onPanel: '#1E2B17',
    warm: '#E98B3E',
    male: '#BFE3F2',
    female: '#FFD9B0',
  },
  kingfisher: {
    light: {
      page: '#D3F1FA',
      surface: '#FAFEFF',
      control: '#B5E4F2',
      track: '#94D3E7',
      ink: '#1C2B38',
      softInk: '#3F5868',
      faintInk: '#6F8B9A',
      line: 'rgba(0, 80, 120, 0.14)',
      accents: ['#006BB0', '#A64B00', '#C02F52', '#51445A'],
      onAccent: '#FFFFFF',
    },
    dark: {
      page: '#072330',
      surface: '#0E3343',
      control: '#17465A',
      track: '#255C72',
      ink: '#EAF8FD',
      softInk: '#A9CCD9',
      faintInk: '#7FA6B5',
      line: 'rgba(160, 225, 250, 0.14)',
      accents: ['#4AC3F0', '#FFA858', '#FF8DA0', '#EAF8FD'],
      onAccent: '#14181F',
    },
    panel: '#FFC48D',
    onPanel: '#3A2436',
    warm: '#FF9A3D',
    male: '#7CD8EF',
    female: '#FFC48D',
  },
  swallow: {
    light: {
      page: '#FFF3A8',
      surface: '#FFFEF4',
      control: '#F5E384',
      track: '#E4CF66',
      ink: '#33252A',
      softInk: '#665055',
      faintInk: '#8E7A70',
      line: 'rgba(90, 50, 30, 0.16)',
      accents: ['#B8243B', '#2F5F6C', '#7D4746', '#8A5200'],
      onAccent: '#FFFFFF',
    },
    dark: {
      page: '#22333B',
      surface: '#2D424C',
      control: '#3B545F',
      track: '#4D6976',
      ink: '#FFF9E0',
      softInk: '#C3D1D4',
      faintInk: '#93A8AE',
      line: 'rgba(255, 245, 200, 0.13)',
      accents: ['#FF8590', '#9CC7D3', '#FFF08A', '#FFB94A'],
      onAccent: '#14181F',
    },
    panel: '#F3B9B4',
    onPanel: '#4A1D26',
    warm: '#FF6170',
    male: '#9DBDC6',
    female: '#FFB3B5',
  },
};

// The same accents on a plain ground.
const WHITE: Omit<Shades, 'accents' | 'onAccent'> = {
  page: '#F6F7F9',
  surface: '#FFFFFF',
  control: '#EBEEF2',
  track: '#DADFE6',
  ink: '#1B2026',
  softInk: '#56606C',
  faintInk: '#7C8793',
  line: 'rgba(20, 30, 40, 0.1)',
};

export type Ground = 'color' | 'white';

export const shadesOf = (bird: Bird, ground: Ground, dark: boolean): Shades => {
  const set = BIRD_SETS[bird];
  if (dark) return set.dark;
  return ground === 'white' ? { ...set.light, ...WHITE } : set.light;
};

// The name of the library theme, without its -light or -dark.
export const themeNameOf = (bird: Bird, ground: Ground) =>
  ground === 'white' ? `${bird}-white` : bird;
