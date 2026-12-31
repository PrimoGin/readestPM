import { describe, expect, test, vi } from 'vitest';
import { formatBytes, scanStorage, StorageRemoveError, type StorageSources } from '@/pm/storage';
import type { Book } from '@/types/book';
import type { AppService, BaseDir, FileItem } from '@/types/system';
import type { ExportEntry } from '@/pm/exportQueue';

const files: Record<string, FileItem[]> = {
  Cache: [
    { path: 'tts-cache/aaa/cache.db', size: 3_000_000 },
    { path: 'tts-cache/aaa/packs/1.pack', size: 2_000_000 },
    { path: 'tts-cache/bbb/cache.db', size: 1_000_000 },
    { path: 'readestPM-8.apk', size: 99_000_000 },
    { path: 'WebView/Default/HTTP Cache/x', size: 40_000_000 },
    { path: 'cover-thumbnails/v1/aaa.jpg', size: 50_000 },
    { path: 'img_abc', size: 10_000 },
  ],
  Temp: [{ path: 'shared/book.epub', size: 5_000_000 }],
  Books: [
    { path: 'aaa/Tien Nghich.epub', size: 7_000_000 },
    { path: 'aaa/cover.png', size: 100_000 },
    { path: 'ccc/Gone.epub', size: 1_000 },
  ],
};

const walked: [string, BaseDir][] = [];

const book = (hash: string, title: string, deletedAt: number | null = null) =>
  ({ hash, title, deletedAt }) as Book;

const sources = (): StorageSources => ({
  appService: {
    // Each base folder is walked by its full path, in one native call.
    resolveFilePath: async (path: string, base: BaseDir) => `/abs/${base}/${path}`,
    readDirectory: async (path: string, base: BaseDir) => {
      walked.push([path, base]);
      return base === 'None' ? (files[path.split('/')[2]!] ?? []) : [];
    },
  } as unknown as AppService,
  books: [book('aaa', 'Tiên Nghịch'), book('ccc', 'Gone', 1)],
  openHashes: new Set(['bbb']),
  isBusy: () => false,
  voices: [{ model: 'zero', bytes: 120_000_000 }],
  exports: [
    { id: 'e1', title: 'Tiên Nghịch', chapters: 10, done: true } as ExportEntry,
    { id: 'e2', title: 'Running', chapters: 5, done: false } as ExportEntry,
  ],
  listMusic: async () => [
    { id: 1, name: 'a.mp3', book: 'Tiên Nghịch', size: 4_000_000 },
    { id: 2, name: 'b.mp3', book: 'Tiên Nghịch', size: 4_000_000 },
    { id: 3, name: '001 - Tập 1.mp3', book: 'Sách nói/Tiên Nghịch', size: 60_000_000 },
    { id: 4, name: '002 - Tập 2.mp3', book: 'Sách nói/Tiên Nghịch', size: 50_000_000 },
  ],
  actions: {
    removeTTS: vi.fn(async () => {}),
    removeEntry: vi.fn(async () => {}),
    clearWebCache: vi.fn(async () => {}),
    removeExport: vi.fn(async () => {}),
    removeVoice: vi.fn(async () => {}),
    removeBook: vi.fn(async () => {}),
    removeMusic: vi.fn(async (ids: number[]) => ({ deleted: ids.length - 1, failed: 1 })),
  },
});

describe('the Storage page’s list', () => {
  test('sorts what the app keeps into its groups, with sizes and what is ticked', async () => {
    const items = await scanStorage(sources());
    const at = (key: string) => items.find((item) => item.key === key)!;

    expect(at('tts:aaa')).toMatchObject({ name: 'Tiên Nghịch', bytes: 5_000_000, ticked: true });
    // The book open in the reader is left unticked.
    expect(at('tts:bbb')).toMatchObject({ name: '', ticked: false, inUse: true });
    expect(at('update:readestPM-8.apk')).toMatchObject({ bytes: 99_000_000, ticked: true });
    expect(at('temp:web')).toMatchObject({ bytes: 40_000_000, ticked: true });
    expect(at('temp:covers').bytes).toBe(50_000);
    expect(at('temp:other').bytes).toBe(5_010_000);
    expect(items.filter(({ group }) => group === 'exports').map(({ key }) => key)).toEqual([
      'exports:e1',
    ]);
    expect(at('voices:zero')).toMatchObject({ ticked: false });
    // A book already gone from the library is not offered.
    expect(items.filter(({ group }) => group === 'books').map(({ key }) => key)).toEqual([
      'books:aaa',
    ]);
    expect(at('books:aaa')).toMatchObject({ bytes: 7_100_000, ticked: false });
    expect(at('music:Tiên Nghịch')).toMatchObject({ count: 2, bytes: 8_000_000, ticked: false });
  });

  test('each item deletes what it stands for', async () => {
    const s = sources();
    const items = await scanStorage(s);
    const at = (key: string) => items.find((item) => item.key === key)!;

    await at('tts:aaa').remove();
    expect(s.actions.removeTTS).toHaveBeenCalledWith('aaa');
    await at('update:readestPM-8.apk').remove();
    expect(s.actions.removeEntry).toHaveBeenCalledWith('readestPM-8.apk', 'Cache', false);
    await at('temp:web').remove();
    expect(s.actions.clearWebCache).toHaveBeenCalledTimes(1);
    await at('temp:other').remove();
    expect(s.actions.removeEntry).toHaveBeenCalledWith('img_abc', 'Cache', false);
    expect(s.actions.removeEntry).toHaveBeenCalledWith('shared', 'Temp', true);
    await at('exports:e1').remove();
    expect(s.actions.removeExport).toHaveBeenCalledWith('e1');
    await at('voices:zero').remove();
    expect(s.actions.removeVoice).toHaveBeenCalledWith('zero');
    await at('books:aaa').remove();
    expect(s.actions.removeBook).toHaveBeenCalledWith(expect.objectContaining({ hash: 'aaa' }));
    // A file the phone kept back is reported.
    await expect(at('music:Tiên Nghịch').remove()).rejects.toBeInstanceOf(StorageRemoveError);
    expect(s.actions.removeMusic).toHaveBeenCalledWith([1, 2]);
  });

  test('the browser cache is offered even when its folder can’t be read', async () => {
    const s = sources();
    s.appService = { readDirectory: async () => [] } as unknown as AppService;
    s.listMusic = async () => {
      throw new Error('no Android');
    };
    const items = await scanStorage(s);
    expect(items.find(({ key }) => key === 'temp:web')).toMatchObject({ bytes: null });
    expect(items.some(({ group }) => group === 'music')).toBe(false);
  });

  test('sizes read in KB, MB and GB', () => {
    expect(formatBytes(null)).toBe('');
    expect(formatBytes(50_000)).toBe('50.0 KB');
    expect(formatBytes(5_000_000)).toBe('5.0 MB');
    expect(formatBytes(1_500_000_000)).toBe('1.50 GB');
  });
});

describe('files still coming down', () => {
  test('are not offered, nor deleted when they started after the look', async () => {
    const s = sources();
    let busy = 'img_abc';
    s.isBusy = (name) => name === busy;
    const items = await scanStorage(s);
    const other = items.find(({ key }) => key === 'temp:other')!;
    expect(other.bytes).toBe(5_000_000);
    busy = 'shared';
    await other.remove();
    expect(s.actions.removeEntry).not.toHaveBeenCalled();
    busy = 'readestPM-8.apk';
    expect((await scanStorage(s)).some(({ group }) => group === 'update')).toBe(false);
  });
});

describe('downloaded audiobook chapters on the Storage page', () => {
  test('are a group of their own, apart from the MP3 exports', async () => {
    const items = await scanStorage(sources());
    expect(items.find((item) => item.key === 'chapters:Sách nói/Tiên Nghịch')).toMatchObject({
      group: 'chapters',
      name: 'Tiên Nghịch',
      count: 2,
      bytes: 110_000_000,
      ticked: false,
    });
    expect(items.find((item) => item.key === 'music:Tiên Nghịch')).toMatchObject({ count: 2 });
  });

  test('every folder is walked by its full path, not from the app', async () => {
    walked.length = 0;
    await scanStorage(sources());
    expect(walked.every(([, base]) => base === 'None')).toBe(true);
    expect(walked.map(([path]) => path).sort()).toEqual([
      '/abs/Books/',
      '/abs/Cache/',
      '/abs/Temp/',
    ]);
  });
});
