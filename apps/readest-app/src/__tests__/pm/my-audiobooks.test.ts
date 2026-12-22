import { beforeEach, describe, expect, it } from 'vitest';
import { makeOpdsAudioFilePath } from '@/services/opds/audiobook';
import type { Book } from '@/types/book';
import { chapterAt, downloadedRows, listeningNow, megabytes } from '@/pm/myAudiobookRows';
import { isFavorite, resetFavoritesCache, toggleFavorite, useFavorites } from '@/pm/audioFavorites';

// readestPM: the "Mine" tab of the online audiobooks dialog.

const tracks = [
  { href: 'https://archive.org/download/so-do/01.mp3', mimeType: 'audio/mpeg', duration: 600 },
  { href: 'https://archive.org/download/so-do/02.mp3', mimeType: 'audio/mpeg', duration: 600 },
  { href: 'https://archive.org/download/so-do/03.mp3', mimeType: 'audio/mpeg', duration: 600 },
];

const archiveBook = (hash: string, title: string, progress?: [number, number], updatedAt = 1) =>
  ({
    hash,
    format: 'OPDSAUDIO',
    title,
    author: 'Vũ Trọng Phụng',
    updatedAt,
    ...(progress ? { progress } : {}),
    filePath: makeOpdsAudioFilePath({
      catalogId: 'archive.org',
      title,
      author: 'Vũ Trọng Phụng',
      tracks: tracks.map((t) => ({ ...t, href: t.href.replace('so-do', hash) })),
    }),
  }) as unknown as Book;

describe('the Mine tab', () => {
  it('finds the chapter a place falls in', () => {
    expect(chapterAt(tracks, 0)).toBe(0);
    expect(chapterAt(tracks, 650)).toBe(1);
    expect(chapterAt(tracks, 5000)).toBe(2);
    expect(chapterAt([{ duration: 10 }, {}], 50)).toBeNull();
  });

  it('lists books started and not finished, the latest first', () => {
    const library = [
      archiveBook('a', 'Số đỏ', [650, 1800], 5),
      archiveBook('b', 'Tắt đèn', [100, 1800], 9),
      archiveBook('c', 'Lão Hạc', [1800, 1800], 10),
      archiveBook('d', 'Vợ nhặt'),
      { ...archiveBook('e', 'Chí Phèo', [100, 1800]), deletedAt: 3 } as Book,
      { hash: 'epub', format: 'EPUB', title: 'x', progress: [5, 10], updatedAt: 20 } as never,
    ];
    const now = listeningNow(library);
    expect(now.map((n) => n.book.hash)).toEqual(['b', 'a']);
    expect(now[1]).toMatchObject({ chapter: 1, chapters: 3, position: 650, duration: 1800 });
  });

  it('matches downloads to books by the folder the player saves them in', () => {
    const library = [archiveBook('a', 'Số đỏ'), archiveBook('b', 'Tắt đèn')];
    const names = ['001.mp3', '002.mp3'];
    const rows = downloadedRows(
      library,
      new Map([['Số đỏ', { count: 2, size: 40_000_000, names }]]),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: 'a', count: 2, chapters: 3, size: 40_000_000 });
    expect(megabytes(40_000_000)).toBe('40 MB');
    expect(megabytes(1_500_000_000)).toBe('1.5 GB');
  });
});

describe('favourites', () => {
  beforeEach(() => {
    localStorage.clear();
    resetFavoritesCache();
  });

  it('adds a book, newest first, and takes it off again', () => {
    toggleFavorite({ id: 'chi-pheo', title: 'Chí Phèo', creator: 'Nam Cao' });
    toggleFavorite({ id: 'vo-nhat', title: 'Vợ nhặt', creator: 'Kim Lân' });
    expect(isFavorite('chi-pheo')).toBe(true);
    resetFavoritesCache();
    expect(
      JSON.parse(localStorage.getItem('pmAudioFavorites')!).map((f: { id: string }) => f.id),
    ).toEqual(['vo-nhat', 'chi-pheo']);
    toggleFavorite({ id: 'chi-pheo', title: 'Chí Phèo', creator: 'Nam Cao' });
    expect(isFavorite('chi-pheo')).toBe(false);
    expect(typeof useFavorites).toBe('function');
  });

  it('survives a broken saved list', () => {
    localStorage.setItem('pmAudioFavorites', '{oops');
    expect(isFavorite('x')).toBe(false);
  });
});
