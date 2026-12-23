import { beforeEach, describe, expect, it, vi } from 'vitest';

// readestPM: archive.org audiobooks added before covers came from the
// uploader's own picture get that picture once, after the bookshelf loads.
const h = vi.hoisted(() => ({
  library: [] as Array<Record<string, unknown>>,
  saved: 0,
  applied: [] as string[],
  metadata: new Map<string, unknown>(),
  fetched: [] as string[],
}));

vi.mock('@/services/environment', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/environment')>()),
  isTauriAppPlatform: () => true,
}));
vi.mock('@tauri-apps/plugin-http', () => ({
  fetch: async (url: string) => {
    h.fetched.push(url);
    const id = decodeURIComponent(url.replace(/^.*\/metadata\//, ''));
    const json = h.metadata.get(id);
    if (json === undefined) return { ok: false, status: 503, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => json };
  },
}));
vi.mock('@/pm/archiveCover', () => ({
  isWaveformPicture: async (blob: Blob, maxSide: number) =>
    maxSide === 200 && (await blob.text()) === 'wave',
}));
vi.mock('@/services/opds/cover', () => ({
  applyOPDSCover: async ({
    book,
    coverUrl,
  }: {
    book: Record<string, unknown>;
    coverUrl: string;
  }) => {
    h.applied.push(coverUrl);
    book['coverHash'] = `hash-of-${coverUrl}`;
    book['coverImageUrl'] = `asset://${coverUrl}`;
    return true;
  },
}));
vi.mock('@/store/libraryStore', () => ({
  useLibraryStore: {
    getState: () => ({
      library: h.library,
      setLibrary: (next: unknown[]) => {
        h.library = next as typeof h.library;
      },
    }),
  },
}));

const { makeOpdsAudioFilePath } = await import('@/services/opds/audiobook');
const { dropWaveformCovers, refreshArchiveCovers, markArchiveCoverDone } = await import(
  '@/pm/archiveCoverRefresh'
);

const archiveBook = (hash: string, id: string) => ({
  hash,
  format: 'OPDSAUDIO',
  title: id,
  coverHash: 'old',
  coverImageUrl: 'asset://old',
  updatedAt: 1,
  filePath: makeOpdsAudioFilePath({
    catalogId: 'archive.org',
    title: id,
    author: '',
    tracks: [{ href: `https://archive.org/download/${id}/01.mp3`, mimeType: 'audio/mpeg' }],
  }),
});

const metadata = (picture: boolean) => ({
  metadata: { title: 'T' },
  files: [
    { name: '01.mp3', source: 'original', length: '60' },
    ...(picture ? [{ name: 'cover.jpg', source: 'original', size: '300000' }] : []),
  ],
});

const covers = new Map<string, string>();
const read = vi.fn(async (path: string) => new TextEncoder().encode(covers.get(path)).buffer);
const appService = {
  saveLibraryBooks: async () => {
    h.saved++;
  },
  exists: async (path: string) => covers.has(path),
  readFile: read,
  updateCoverImage: async (book: { hash: string }, url: string) => {
    if (url === '_blank') covers.delete(`${book.hash}/cover.png`);
  },
} as never;

beforeEach(() => {
  localStorage.clear();
  h.library = [];
  h.saved = 0;
  h.applied = [];
  h.metadata = new Map();
  h.fetched = [];
  covers.clear();
  read.mockClear();
});

describe("archive.org's sound-wave drawing saved as a cover", () => {
  it('is taken off, once, and other covers stay', async () => {
    h.library = [
      archiveBook('b1', 'kieu'),
      archiveBook('b2', 'lao-hac'),
      { hash: 'epub', format: 'EPUB', title: 'x', coverHash: 'old' },
    ];
    covers.set('b1/cover.png', 'wave');
    covers.set('b2/cover.png', 'picture');
    covers.set('epub/cover.png', 'wave');

    expect(await dropWaveformCovers(appService)).toBe(1);
    expect(h.library[0]).toMatchObject({ coverHash: null, coverImageUrl: null, updatedAt: 1 });
    expect(h.library[1]).toMatchObject({ coverHash: 'old' });
    expect(h.library[2]).toMatchObject({ coverHash: 'old' });
    expect([...covers.keys()]).toEqual(['b2/cover.png', 'epub/cover.png']);
    expect(h.saved).toBe(1);

    expect(await dropWaveformCovers(appService)).toBe(0);
    expect(read).toHaveBeenCalledTimes(2);
  });
});

describe('sharper covers for archive.org books added earlier', () => {
  it("gives an older book its uploader's picture, once", async () => {
    h.library = [archiveBook('b1', 'kieu'), { hash: 'epub', format: 'EPUB', title: 'x' }];
    h.metadata.set('kieu', metadata(true));

    expect(await refreshArchiveCovers(appService)).toBe(1);
    expect(h.applied).toEqual(['https://archive.org/download/kieu/cover.jpg']);
    expect(h.library[0]).toMatchObject({
      coverHash: 'hash-of-https://archive.org/download/kieu/cover.jpg',
      updatedAt: 1,
    });
    expect(h.saved).toBe(1);

    expect(await refreshArchiveCovers(appService)).toBe(0);
    expect(h.fetched).toHaveLength(1);
  });

  it('leaves a book whose item has no picture of its own, and does not ask again', async () => {
    h.library = [archiveBook('b1', 'lao-hac')];
    h.metadata.set('lao-hac', metadata(false));

    expect(await refreshArchiveCovers(appService)).toBe(0);
    expect(h.library[0]).toMatchObject({ coverHash: 'old' });
    await refreshArchiveCovers(appService);
    expect(h.fetched).toHaveLength(1);
  });

  it('tries again at the next start when archive.org could not be reached', async () => {
    h.library = [archiveBook('b1', 'kieu')];

    expect(await refreshArchiveCovers(appService)).toBe(0);
    h.metadata.set('kieu', metadata(true));
    expect(await refreshArchiveCovers(appService)).toBe(1);
  });

  it('skips a book added with its best cover already', async () => {
    h.library = [archiveBook('b1', 'kieu')];
    h.metadata.set('kieu', metadata(true));
    markArchiveCoverDone('kieu');

    expect(await refreshArchiveCovers(appService)).toBe(0);
    expect(h.fetched).toHaveLength(0);
  });
});
