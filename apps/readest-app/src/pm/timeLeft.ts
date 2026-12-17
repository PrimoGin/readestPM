import type { VieneuModel } from '@/services/tts/vieneu';
import { countWords } from './chapterStats';

// How long the offline voices take to read words into MP3 files.

type Translate = (key: string, options?: Record<string, string | number>) => string;

// Words a second, before this phone has read long enough to tell: half of
// what a 4-core computer did, as a phone is slower. Turbo was not measured.
export const GUESSED_SPEEDS: Record<VieneuModel, number | null> = {
  nano: 19,
  zero: 4,
  turbo: null,
};

export interface Pace {
  wordsPerSecond: number;
  // Not yet measured on this phone.
  guessed: boolean;
}

export const paceOf = (
  model: VieneuModel,
  measured: Partial<Record<VieneuModel, number>>,
): Pace | null => {
  const speed = measured[model];
  if (speed && speed > 0) return { wordsPerSecond: speed, guessed: false };
  const guess = GUESSED_SPEEDS[model];
  return guess ? { wordsPerSecond: guess, guessed: true } : null;
};

export const wordsOf = (texts: string[]) => texts.reduce((sum, t) => sum + countWords(t), 0);

// Rounded as the notification does (src-tauri/src/export_queue.rs).
export const roundedMinutes = (seconds: number) => {
  const minutes = Math.ceil(seconds / 60);
  return minutes >= 120 ? Math.ceil(minutes / 10) * 10 : minutes;
};

// `{h}` and `{m}` are filled in by the notification.
export const timeLabels = (_: Translate) => {
  const left = (time: string) => _('{{time}} left', { time });
  return {
    underMinute: left(_('under a minute')),
    minutes: left(_('about {{minutes}} min', { minutes: '{m}' })),
    hours: left(_('about {{hours}} h {{minutes}} min', { hours: '{h}', minutes: '{m}' })),
  };
};

export const sayDuration = (_: Translate, seconds: number) => {
  const minutes = roundedMinutes(seconds);
  if (minutes < 1) return _('under a minute');
  if (minutes < 60) return _('about {{minutes}} min', { minutes });
  return _('about {{hours}} h {{minutes}} min', {
    hours: Math.floor(minutes / 60),
    minutes: minutes % 60,
  });
};

// A time already spent, so not "about".
export const sayTimeSpent = (_: Translate, seconds: number) => {
  const minutes = Math.round(seconds / 60);
  if (minutes < 1) return _('under a minute');
  if (minutes < 60) return _('{{minutes}} min', { minutes });
  return _('{{hours}} h {{minutes}} min', {
    hours: Math.floor(minutes / 60),
    minutes: minutes % 60,
  });
};

// What a finished export says, with how long it took next to what the export
// screen expected. Jobs from before 1.4.8 kept no time.
export const doneText = (
  _: Translate,
  { secondsSpent, expectedSeconds }: { secondsSpent: number; expectedSeconds: number | null },
  folder: string,
) => {
  if (!(secondsSpent > 0)) return _('Done, saved in {{folder}}', { folder });
  const time = sayTimeSpent(_, secondsSpent);
  if (expectedSeconds === null || !(expectedSeconds > 0)) {
    return _('Done in {{time}}, saved in {{folder}}', { time, folder });
  }
  return _('Done in {{time}} (expected {{expected}}), saved in {{folder}}', {
    time,
    expected: sayTimeSpent(_, expectedSeconds),
    folder,
  });
};
