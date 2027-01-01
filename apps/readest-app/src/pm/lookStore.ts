import { create } from 'zustand';
import type { Bird, Ground } from './birds';
import type { Paper } from './paper';

// How the reader wants readestPM to look outside the reading screen.

export type ShelfLook = 'bird' | 'grid' | 'wood' | 'covers' | 'list';
export type VoicesLook = 'rows' | 'grid' | 'card';
export type ExportLook = 'list' | 'ring';
export type Night = 'off' | 'on' | 'system' | 'hours';
export type TextSize = 'small' | 'medium' | 'large';
// Played while MP3 files are exported, so the phone does not freeze the app
// with the screen off.
export type ExportSound = 'rain' | 'waves' | 'off';
// `reading` is the font books are read in; `other` is the one in `fontName`.
export type InterfaceFont = 'reading' | 'inter' | 'system' | 'other';

export interface Look {
  bird: Bird;
  ground: Ground;
  night: Night;
  // "HH:MM", for `night: 'hours'`.
  nightFrom: string;
  nightTo: string;
  // Which of the set's four accents.
  accent: number;
  shelf: ShelfLook;
  voices: VoicesLook;
  export: ExportLook;
  textSize: TextSize;
  font: InterfaceFont;
  fontName: string;
  // Readest's sign-in and cloud transfers are in the library's menu.
  account: boolean;
  // The launcher icon shows the set's bird.
  iconFollows: boolean;
  // The first-run screen was seen.
  welcomed: boolean;
  // The screen stays on while MP3 files are exported.
  exportScreenOn: boolean;
  exportSound: ExportSound;
  // The e-ink paper in place of the bird's colors, see paperLook.ts.
  eink: boolean;
  paper: Paper;
  grain: boolean;
  // The reading screen wears it too.
  paperReading: boolean;
  pageFlash: boolean;
  // The reading screen's own theme, kept while it wears the paper.
  readerBefore: { color: string; mode: string } | null;
}

export const DEFAULT_LOOK: Look = {
  bird: 'bunting',
  ground: 'color',
  night: 'system',
  nightFrom: '21:00',
  nightTo: '06:00',
  accent: 0,
  shelf: 'grid',
  voices: 'rows',
  export: 'list',
  textSize: 'medium',
  font: 'reading',
  fontName: 'Bitter',
  account: false,
  iconFollows: true,
  welcomed: false,
  exportScreenOn: false,
  exportSound: 'rain',
  eink: false,
  paper: 'gray',
  grain: true,
  paperReading: true,
  pageFlash: false,
  readerBefore: null,
};

const KEY = 'pmLook';

const load = (): Look => {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Look>;
    return { ...DEFAULT_LOOK, ...stored };
  } catch {
    return DEFAULT_LOOK;
  }
};

interface LookState {
  look: Look;
  change(changes: Partial<Look>): void;
}

export const useLookStore = create<LookState>((set, get) => ({
  look: typeof localStorage === 'undefined' ? DEFAULT_LOOK : load(),
  change: (changes) => {
    const look = { ...get().look, ...changes };
    set({ look });
    try {
      localStorage.setItem(KEY, JSON.stringify(look));
    } catch {
      // Kept until the app closes.
    }
  },
}));

const minutesOf = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number);
  return (hours || 0) * 60 + (minutes || 0);
};

// Whether `now` lies in the night hours, which usually cross midnight.
export const isNight = (from: string, to: string, now: Date): boolean => {
  const at = now.getHours() * 60 + now.getMinutes();
  const start = minutesOf(from);
  const end = minutesOf(to);
  return start <= end ? at >= start && at < end : at >= start || at < end;
};
