import { describe, expect, it } from 'vitest';
import {
  doneText,
  paceOf,
  roundedMinutes,
  sayDuration,
  sayTimeSpent,
  timeLabels,
  wordsOf,
} from '@/pm/timeLeft';

// Fills placeholders the way i18next does, in English.
const _ = (key: string, options: Record<string, string | number> = {}) =>
  key.replace(/\{\{(\w+)\}\}/g, (_match, name: string) => String(options[name]));

describe('time left', () => {
  it('rounds like the notification', () => {
    expect(roundedMinutes(20)).toBe(1);
    expect(roundedMinutes(59 * 60)).toBe(59);
    expect(roundedMinutes(131 * 60)).toBe(140);
  });

  it('says a duration', () => {
    expect(sayDuration(_, 0)).toBe('under a minute');
    expect(sayDuration(_, 25 * 60)).toBe('about 25 min');
    expect(sayDuration(_, 61 * 60)).toBe('about 1 h 1 min');
  });

  it('leaves the numbers to the notification', () => {
    expect(timeLabels(_)).toEqual({
      underMinute: 'under a minute left',
      minutes: 'about {m} min left',
      hours: 'about {h} h {m} min left',
    });
  });

  it('prefers what the phone measured, then a guess', () => {
    expect(paceOf('nano', { nano: 30 })).toEqual({ wordsPerSecond: 30, guessed: false });
    expect(paceOf('zero', {})).toEqual({ wordsPerSecond: 4, guessed: true });
    expect(paceOf('turbo', {})).toBeNull();
  });

  it('counts words like the chapter list', () => {
    expect(wordsOf(['Trời đã sáng,', 'anh ấy… đi!'])).toBe(6);
  });
  it('says how long a finished export took', () => {
    expect(sayTimeSpent(_, 20)).toBe('under a minute');
    expect(sayTimeSpent(_, 12 * 60 + 20)).toBe('12 min');
    expect(sayTimeSpent(_, 75 * 60)).toBe('1 h 15 min');
  });

  it('tells the time taken against what was expected', () => {
    const folder = 'Music/Sach';
    expect(doneText(_, { secondsSpent: 0, expectedSeconds: null }, folder)).toBe(
      'Done, saved in Music/Sach',
    );
    expect(doneText(_, { secondsSpent: 600, expectedSeconds: null }, folder)).toBe(
      'Done in 10 min, saved in Music/Sach',
    );
    expect(doneText(_, { secondsSpent: 600, expectedSeconds: 720 }, folder)).toBe(
      'Done in 10 min (expected 12 min), saved in Music/Sach',
    );
  });
});
