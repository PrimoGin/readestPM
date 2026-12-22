import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { Book } from '@/types/book';
import type { ABSChapter } from '@/types/audiobookshelf';
import type { AudiobookController } from '@/services/audiobook/AudiobookController';

vi.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => (key: string) => key,
}));

vi.mock('@/hooks/useResponsiveSize', () => ({
  useResponsiveSize: (size: number) => size,
}));

const envConfig = { getAppService: vi.fn() };
const env = { appService: null as { hasWindowBar?: boolean } | null };
vi.mock('@/context/EnvContext', () => ({
  useEnv: () => ({ envConfig, appService: env.appService }),
}));

vi.mock('@/store/settingsStore', () => ({
  useSettingsStore: () => ({ settings: { globalViewSettings: { isEink: false } } }),
}));

vi.mock('@/app/reader/components/tts/TTSScrubber', () => ({
  default: () => <div data-testid='scrubber' />,
}));

const mocks = vi.hoisted(() => ({
  getSessionByHash: vi.fn(() => null as { bookKey: string; controller: unknown } | null),
  sessionListeners: new Set<() => void>(),
  loadAbsEpisodes: vi.fn(),
}));

vi.mock('@/services/tts/TTSSessionManager', () => ({
  TTS_STOP_AT_CHAPTER_END: -1,
  ttsSessionManager: {
    getSessionByHash: mocks.getSessionByHash,
    getStopAtChapterEnd: () => false,
    getSleepTimer: () => null,
    setStopAtChapterEnd: vi.fn(),
    setSleepTimer: vi.fn(),
    addEventListener: (_type: string, fn: () => void) => {
      mocks.sessionListeners.add(fn);
    },
    removeEventListener: (_type: string, fn: () => void) => {
      mocks.sessionListeners.delete(fn);
    },
  },
}));

vi.mock('@/services/audiobook/openAudiobook', () => ({
  loadAbsEpisodes: mocks.loadAbsEpisodes,
}));

import PlayerView from '@/app/player/components/PlayerView';

const book: Book = {
  hash: 'h1',
  format: 'ABS',
  filePath: 'abs://srv1/show1',
  title: 'The Daily Show',
  author: 'A Network',
  absMediaType: 'podcast',
  createdAt: 0,
  updatedAt: 0,
};

// Minimal fake satisfying only the surface PlayerView actually touches. Cast
// to AudiobookController at the call site - the real class's private fields
// make it impossible to satisfy structurally, same as the plain-object
// controller mocks already used in page.test.tsx.
class FakeController extends EventTarget {
  readonly kind = 'audiobook' as const;
  state = 'playing';
  rate = 1;
  #episodeId?: string;
  constructor(episodeId?: string) {
    super();
    this.#episodeId = episodeId;
  }
  getCurrentChapter(): ABSChapter | null {
    return null;
  }
  getChapters(): ABSChapter[] {
    return [];
  }
  getEpisodeId(): string | undefined {
    return this.#episodeId;
  }
  getTitle(): string {
    return 'Episode Title';
  }
  getPlaybackInfo() {
    return null;
  }
  async start() {}
  async pause() {}
  async backward() {}
  async forward() {}
  async setRate() {}
  async seekToTime() {}
  async seekToChapter() {}
}

const asController = (c: FakeController) => c as unknown as AudiobookController;

// readestPM: chapters downloaded to listen offline (src/pm/audioOffline.ts).
const offline = vi.hoisted(() => ({ done: new Set<number>([1]) }));
vi.mock('@/pm/OfflineChapters', () => ({
  useCanDownload: () => true,
  DownloadNextButton: () => <button type='button'>download next</button>,
  OfflineChapterButton: ({ index }: { index: number }) => <span data-testid={`offline-${index}`} />,
}));
vi.mock('@/pm/audioOffline', () => ({
  useOffline: () => ({ done: offline.done, active: null, queued: [] }),
}));

const chapters: ABSChapter[] = [
  { id: 1, title: 'Chapter One', start: 0, end: 120 },
  { id: 2, title: 'Chapter Two', start: 120, end: 240 },
  { id: 3, title: 'Chapter Three', start: 240, end: 360 },
];

const playing = (index: number) => {
  const controller = new FakeController();
  controller.getChapters = () => chapters;
  controller.getCurrentChapter = () => chapters[index]!;
  render(
    <PlayerView
      book={book}
      bookKey='h1'
      controller={asController(controller)}
      onGoBack={vi.fn()}
      onSelectEpisode={vi.fn()}
      pendingEpisodeId={null}
    />,
  );
  return controller;
};

describe('the player’s downloaded chapters', () => {
  beforeEach(() => {
    mocks.getSessionByHash.mockReturnValue(null);
    offline.done = new Set([1]);
  });
  afterEach(() => cleanup());

  it('says under the title whether the chapter plays from the phone, and how many do', () => {
    playing(1);
    expect(screen.getByText(/Downloaded on this phone/)).toBeTruthy();
    cleanup();
    playing(0);
    expect(screen.getByText(/Playing online/)).toBeTruthy();
    expect(screen.getByText(/chapters downloaded/)).toBeTruthy();
  });

  it('has a Downloaded button that lists only the downloaded chapters, to play', () => {
    const controller = playing(0);
    const seek = vi.spyOn(controller, 'seekToChapter');
    fireEvent.click(screen.getByLabelText('Downloaded'));
    const sheet = screen.getByRole('dialog');
    expect(sheet.textContent).toContain('Chapter Two');
    expect(sheet.textContent).not.toContain('Chapter Three');
    fireEvent.click(screen.getAllByText('Chapter Two').at(-1)!);
    expect(seek).toHaveBeenCalledWith(1);
  });

  it('filters the Chapters list to the downloaded ones', () => {
    playing(0);
    fireEvent.click(screen.getByLabelText('Chapters'));
    const sheet = screen.getByRole('dialog');
    expect(sheet.textContent).toContain('Chapter Three');
    fireEvent.click(screen.getByRole('tab', { name: /Downloaded/ }));
    expect(sheet.textContent).toContain('Chapter Two');
    expect(sheet.textContent).not.toContain('Chapter Three');
  });

  it('says so when nothing is downloaded yet', () => {
    offline.done = new Set();
    playing(0);
    fireEvent.click(screen.getByLabelText('Downloaded'));
    expect(screen.getByText(/No chapters downloaded yet/)).toBeTruthy();
  });
});
