import { beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('@tauri-apps/plugin-http', () => ({ fetch: vi.fn() }));

import { newestRelease } from '@/pm/appUpdate';
import { BIRD_SETS, BIRDS, shadesOf, themeNameOf } from '@/pm/birds';
import { pickSample } from '@/pm/bookText';
import {
  applyBookVoice,
  playableVoice,
  rememberBookVoice,
  useBookVoices,
  voiceForBook,
} from '@/pm/bookVoices';
import { chapterFileName, safeName } from '@/pm/ExportPanel';
import { isNight } from '@/pm/lookStore';
import { TTSUtils } from '@/services/tts/TTSUtils';
import type { TTSController } from '@/services/tts/TTSController';
import type { VieneuStatus } from '@/services/tts/vieneu';
import { themes } from '@/styles/themes';
import tinycolor from 'tinycolor2';

const status = (installed: boolean): VieneuStatus => ({
  supported: true,
  installed,
  installing: false,
  started: false,
  bytes: 0,
  totalBytes: 1,
});

describe('colors', () => {
  test('every set is a hidden theme, light and dark', () => {
    for (const bird of BIRDS) {
      for (const ground of ['color', 'white'] as const) {
        const theme = themes.find(({ name }) => name === themeNameOf(bird, ground));
        expect(theme?.hidden).toBe(true);
        expect(theme?.colors.dark['base-100']).toBe(BIRD_SETS[bird].dark.page);
      }
    }
  });

  test('text stays readable on every ground', () => {
    for (const bird of BIRDS) {
      const { panel, onPanel } = BIRD_SETS[bird];
      expect(tinycolor.readability(panel, onPanel)).toBeGreaterThan(7);
      for (const ground of ['color', 'white'] as const) {
        for (const dark of [false, true]) {
          const s = shadesOf(bird, ground, dark);
          for (const under of [s.page, s.surface, s.control]) {
            expect(tinycolor.readability(s.ink, under)).toBeGreaterThan(7);
            expect(tinycolor.readability(s.softInk, under)).toBeGreaterThan(4.5);
          }
          for (const accent of s.accents) {
            expect(tinycolor.readability(accent, s.onAccent)).toBeGreaterThan(4.5);
          }
        }
      }
    }
  });
});

test('night hours may cross midnight', () => {
  const at = (hours: number, minutes = 0) => new Date(2026, 0, 1, hours, minutes);
  expect(isNight('21:00', '06:00', at(23))).toBe(true);
  expect(isNight('21:00', '06:00', at(5, 59))).toBe(true);
  expect(isNight('21:00', '06:00', at(6))).toBe(false);
  expect(isNight('13:00', '14:30', at(14))).toBe(true);
  expect(isNight('13:00', '14:30', at(21))).toBe(false);
});

describe('voices of books', () => {
  beforeEach(() => {
    localStorage.clear();
    useBookVoices.getState().reload();
  });

  test('a book follows the common voice until it has its own', () => {
    const { setVoice, clearVoice } = useBookVoices.getState();
    const of = (hash: string | null) => voiceForBook(useBookVoices.getState(), hash);
    expect(of('a')).toBe('minh_quan_pro');
    setVoice(null, 'nano:ai_han');
    setVoice('a', 'xuan_vinh');
    expect([of('a'), of('b'), of(null)]).toEqual(['xuan_vinh', 'nano:ai_han', 'nano:ai_han']);
    // What the reader's own voice settings see.
    expect(TTSUtils.getDefaultVoice('vi')).toEqual({
      engine: 'vieneu-nano-tts',
      voiceId: 'nano:ai_han',
    });
    useBookVoices.getState().reload();
    expect(of('a')).toBe('xuan_vinh');
    clearVoice('a');
    expect(of('a')).toBe('nano:ai_han');
  });

  test('the same person reads in the model that is on the phone', () => {
    const models = { nano: status(true), turbo: status(false), zero: status(false) };
    expect(playableVoice('xuan_vinh', models)).toBe('nano:xuan_vinh');
    expect(
      playableVoice('nano:ai_han', {
        nano: status(false),
        turbo: status(true),
        zero: status(false),
      }),
    ).toBe('minh_quan_pro');
    expect(
      playableVoice('xuan_vinh', {
        nano: status(false),
        turbo: status(false),
        zero: status(false),
      }),
    ).toBeNull();
    // ZeroTTS has its own people; another model starts with its own default.
    expect(
      playableVoice('zero:hamy', { nano: status(false), turbo: status(true), zero: status(false) }),
    ).toBe('minh_quan_pro');
    expect(
      playableVoice('xuan_vinh', { nano: status(false), turbo: status(false), zero: status(true) }),
    ).toBe('zero:maichi');
  });

  test('a voice picked while reading stays with that book', () => {
    // The first one is for all books.
    expect(rememberBookVoice('a', 'xuan_vinh')).toBe(true);
    expect(rememberBookVoice('b', 'nano:truc_ly')).toBe(false);
    const { own, common } = useBookVoices.getState();
    expect(own).toEqual({ a: 'xuan_vinh', b: 'nano:truc_ly' });
    expect(common).toBe('xuan_vinh');
    // Another engine's voice takes the book's own away.
    expect(rememberBookVoice('b', 'en-US-Aria')).toBe(true);
    expect(useBookVoices.getState().own).toEqual({ a: 'xuan_vinh' });
  });

  test('reading starts with the book’s voice, in Vietnamese only', () => {
    useBookVoices.getState().setVoice('a', 'xuan_vinh');
    const controller = {
      ttsVieneuVoices: [{ id: 'nano:xuan_vinh' }],
      readWithVoice: vi.fn(),
    } as unknown as TTSController;
    applyBookVoice(controller, 'a', 'en');
    applyBookVoice(controller, 'b', 'vi');
    expect(controller.readWithVoice).not.toHaveBeenCalled();
    applyBookVoice(controller, 'a', 'vi-VN');
    expect(controller.readWithVoice).toHaveBeenCalledWith('nano:xuan_vinh');
  });
});

test('file names sort in reading order and fit the phone', () => {
  expect(chapterFileName(7, 40, 'Chương 7: Rời bến')).toBe('007 Chương 7 - Rời bến.mp3');
  expect(chapterFileName(7, 2000, 'A/B?')).toMatch(/^0007 A.B.*\.mp3$/);
  expect(safeName('  ... ')).toBe('_');
  expect(safeName('x'.repeat(200))).toHaveLength(80);
});

test('a sample is a whole sentence near the place read last', () => {
  const sentences = [
    'Ngắn.',
    'Một câu đủ dài để nghe thử giọng đọc này.',
    'Hết.',
    'Câu cuối cùng cũng đủ dài để đem ra nghe thử.',
  ];
  expect(pickSample(sentences, 0)).toBe(sentences[1]);
  expect(pickSample(sentences, 0.6)).toBe(sentences[3]);
  expect(pickSample(sentences, 1)).toBe(sentences[3]);
  expect(pickSample([], 0)).toBeNull();
  expect(pickSample(['a'.repeat(400)], 0)).toHaveLength(160);
});

test('updates come from this app’s own releases only', () => {
  const release = (tag_name: string, more = {}) => ({
    tag_name,
    draft: false,
    prerelease: false,
    body: 'Mới:\n- Một\n* Hai\n',
    assets: [{ name: 'readestPM-arm64.apk', browser_download_url: `u/${tag_name}`, size: 9 }],
    ...more,
  });
  const all = [
    release('nano-v1'),
    release('mp3-v0.12.26-99'),
    release('readestpm-v1.0-7'),
    release('readestpm-v1.1-9', { assets: [] }),
    release('readestpm-v1.1-8'),
    release('readestpm-v1.2-10', { draft: true }),
  ];
  expect(newestRelease(all, 6)).toEqual({
    version: '1.1',
    build: 8,
    notes: ['Một', 'Hai'],
    url: 'u/readestpm-v1.1-8',
    bytes: 9,
  });
  expect(newestRelease(all, 8)).toBeNull();
});
