import { describe, expect, it } from 'vitest';
import { archiveIdOf, savedArchiveIds } from '@/pm/archive';
import { makeOpdsAudioFilePath } from '@/services/opds/audiobook';

const book = (catalogId: string, href: string, deletedAt: number | null = null) => ({
  filePath: makeOpdsAudioFilePath({
    catalogId,
    title: 't',
    author: 'a',
    tracks: [{ href, mimeType: 'audio/mpeg' }],
  }),
  deletedAt,
});

describe('saved archive.org audiobooks', () => {
  it('reads the item a book streams from', () => {
    expect(
      archiveIdOf(book('archive.org', 'https://archive.org/download/tien%20nghich/001.mp3')),
    ).toBe('tien nghich');
  });

  it('ignores other catalogs, other books and removed books', () => {
    expect(archiveIdOf(book('other', 'https://archive.org/download/x/1.mp3'))).toBeNull();
    expect(archiveIdOf({ filePath: 'Books/a.epub', deletedAt: null })).toBeNull();
    expect(archiveIdOf(book('archive.org', 'https://archive.org/download/x/1.mp3', 5))).toBeNull();
  });

  it('collects the saved items', () => {
    const ids = savedArchiveIds([
      book('archive.org', 'https://archive.org/download/a/1.mp3'),
      book('archive.org', 'https://archive.org/download/b/1.mp3', 9),
    ]);
    expect([...ids]).toEqual(['a']);
  });
});
