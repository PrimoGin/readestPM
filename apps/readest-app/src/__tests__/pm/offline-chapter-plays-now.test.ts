// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

// readestPM: a chapter downloaded while an audiobook plays is taken from the
// phone when the player reaches it, without reopening the book. On Android the
// book always plays through the native player, which can read the file, and
// asks for each chapter's address only when it loads that chapter.
const h = vi.hoisted(() => ({
  saved: new Map<number, string>(),
  loaded: [] as string[],
  clock: null as unknown,
  source: null as { resolveUrl: (path: string) => string } | null,
  android: true,
}));

vi.mock('@/services/environment', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/environment')>()),
  isTauriAppPlatform: () => h.android,
}));
vi.mock('@/utils/misc', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/misc')>()),
  getOSPlatform: () => (h.android ? 'android' : 'linux'),
}));
vi.mock('@/pm/audioOffline', () => ({
  loadOffline: async (hash: string) => {
    h.loaded.push(hash);
    return new Set(h.saved.keys());
  },
  offlinePath: (_hash: string, index: number) => h.saved.get(index) ?? null,
}));
vi.mock('@/services/tts/TTSSessionManager', () => ({
  ttsSessionManager: { getSessionByHash: () => null, claim: () => {} },
}));
vi.mock('@/services/opds/audioStream', () => ({
  resolveOpdsAudioAuth: async () => ({
    authHeader: null,
    customHeaders: {},
    hasCredentials: false,
    allowSelfSignedCert: false,
  }),
  canStreamOpdsAudio: () => true,
  buildOpdsAudioUrl: (href: string) => href,
  fetchOpdsAudioBlob: async () => new Blob(),
  opdsAudioBlocker: () => null,
  probeAudioDurations: async (urls: string[]) => urls.map(() => 20),
}));
vi.mock('@/services/audiobook/AudiobookClock', () => ({
  HtmlAudioClock: class HtmlAudioClock {},
  BlobAudioClock: class BlobAudioClock {},
}));
vi.mock('@/services/audiobook/NativeAudiobookClock', () => ({
  NativeAudiobookClock: class NativeAudiobookClock {},
}));
vi.mock('@/services/audiobook/AudiobookController', () => ({
  AudiobookController: class {
    kind = 'audiobook';
    terminated = false;
    constructor(source: { resolveUrl: (path: string) => string }, clock: unknown) {
      h.source = source;
      h.clock = clock;
    }
    getCurrentChapter() {
      return null;
    }
  },
}));
vi.mock('@/store/libraryStore', () => ({
  useLibraryStore: { getState: () => ({ library: [], setLibrary: () => {} }) },
}));

const { openOpdsAudiobookSession } = await import('@/services/opds/openOpdsAudiobook');
const { makeOpdsAudioFilePath } = await import('@/services/opds/audiobook');
const { NativeAudiobookClock } = await import('@/services/audiobook/NativeAudiobookClock');
const { HtmlAudioClock } = await import('@/services/audiobook/AudiobookClock');

const book = {
  hash: 'h1',
  format: 'OPDSAUDIO' as const,
  title: 'T',
  author: 'A',
  filePath: makeOpdsAudioFilePath({
    catalogId: 'archive.org',
    title: 'T',
    author: 'A',
    tracks: [
      { href: 'https://x/1.mp3', mimeType: 'audio/mpeg' },
      { href: 'https://x/2.mp3', mimeType: 'audio/mpeg' },
    ],
  }),
} as never;

const appService = { saveLibraryBooks: vi.fn() } as never;

beforeEach(() => {
  h.saved = new Map();
  h.loaded = [];
  h.clock = null;
  h.source = null;
  h.android = true;
});

describe('a chapter downloaded while the book plays', () => {
  it('plays through the native player on Android even with nothing downloaded', async () => {
    await openOpdsAudiobookSession({ appService, book });

    expect(h.clock).toBeInstanceOf(NativeAudiobookClock);
    expect(h.loaded).toEqual(['h1']);
  });

  it('is played from the phone once it lands, without reopening the book', async () => {
    await openOpdsAudiobookSession({ appService, book });
    expect(h.source!.resolveUrl('https://x/2.mp3')).toBe('https://x/2.mp3');

    h.saved.set(1, '/storage/emulated/0/Music/readestPM/Sách nói/T/002.mp3');

    expect(h.source!.resolveUrl('https://x/2.mp3')).toBe(
      '/storage/emulated/0/Music/readestPM/Sách nói/T/002.mp3',
    );
    expect(h.source!.resolveUrl('https://x/1.mp3')).toBe('https://x/1.mp3');
  });

  it('keeps the page player off Android', async () => {
    h.android = false;

    await openOpdsAudiobookSession({ appService, book });

    expect(h.clock).toBeInstanceOf(HtmlAudioClock);
    expect(h.loaded).toEqual([]);
    expect(h.source!.resolveUrl('https://x/1.mp3')).toBe('https://x/1.mp3');
  });
});
