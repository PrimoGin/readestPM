import { beforeEach, describe, expect, it, vi } from 'vitest';

const invoke = vi.hoisted(() => vi.fn());
vi.mock('@tauri-apps/api/core', () => ({ invoke }));

import {
  downloadChapters,
  type NovelChapter,
  NovelStoppedError,
} from '@/services/novel/novelImport';

const SITE = 'https://truyen.example.vn/tien-nghich';
const links = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    title: `Chương ${i + 1}`,
    url: `${SITE}/chuong-${i + 1}/`,
  }));

const chapterPage = (n: number) => `<html><body><div id="content">
  Chương ${n}<br>
  ${Array.from({ length: 12 }, (_, i) => `Câu thứ ${i} của chương ${n}, đủ dài để được coi là nội dung của truyện.`).join('<br>')}
  </div></body></html>`;

const page = (url: string, status = 200) => ({
  url,
  status,
  contentType: 'text/html; charset=utf-8',
  body: btoa(
    String.fromCharCode(
      ...new TextEncoder().encode(chapterPage(Number(url.match(/chuong-(\d+)/)![1]))),
    ),
  ),
});

const status = (state: string) => ({ state, done: 0, failed: 0, waiting: false, slowed: false });

const BACKGROUND = {
  id: 'tien-nghich',
  title: 'Tiên Nghịch',
  labels: { pause: 'Tạm dừng', waiting: 'Chờ mạng', finished: 'Xong', stopped: 'Dừng' },
};

/** The app hands the pages over out of order, then says how the run ended. */
const phone = (
  deliveries: { url: string; page: ReturnType<typeof page> | null }[],
  end: string,
) => {
  const queue = [...deliveries];
  invoke.mockImplementation(async (command: string, args: Record<string, unknown>) => {
    if (command === 'novel_fetch_take') {
      const delivery = queue.shift() ?? null;
      return { delivery, status: status(delivery ? 'running' : end) };
    }
    return args && null;
  });
};

beforeEach(() => {
  invoke.mockReset();
  localStorage.clear();
});

describe('downloads with the screen off', () => {
  it('turns pages into chapters in the order of the book, whatever order they come in', async () => {
    const all = links(4);
    phone(
      [
        { url: all[2]!.url, page: page(all[2]!.url) },
        { url: all[0]!.url, page: page(all[0]!.url) },
        { url: all[3]!.url, page: null },
        { url: all[1]!.url, page: page(all[1]!.url) },
      ],
      'finished',
    );
    const kept: NovelChapter[] = [];
    const chapters = await downloadChapters(all, {
      background: BACKGROUND,
      renderPage: vi.fn(),
      keeper: { load: async () => new Map(), keep: async (c) => void kept.push(c) },
    });
    expect(chapters.map(({ html }) => !!html)).toEqual([true, true, true, false]);
    expect(chapters[3]!.failure).toBe('unreachable');
    expect(chapters[0]!.html).toContain('Câu thứ 3 của chương 1');
    expect(kept).toHaveLength(3);
    const start = invoke.mock.calls.find(([command]) => command === 'novel_fetch_start')!;
    expect(start[1].request).toMatchObject({ id: 'tien-nghich', had: 0, total: 4 });
    expect(start[1].request.urls).toHaveLength(4);
    expect(invoke.mock.calls.some(([command]) => command === 'novel_fetch_clear')).toBe(true);
  });

  it('asks only for what is not here yet', async () => {
    const all = links(3);
    phone([{ url: all[2]!.url, page: page(all[2]!.url) }], 'finished');
    const here = new Map([
      [all[0]!.url, { ...all[0]!, html: '<p>một</p>', images: [] }],
      [all[1]!.url, { ...all[1]!, html: '<p>hai</p>', images: [] }],
    ]);
    const progress: number[] = [];
    await downloadChapters(all, {
      background: BACKGROUND,
      renderPage: vi.fn(),
      keeper: { load: async () => here, keep: async () => {} },
      onProgress: (done) => progress.push(done),
    });
    const start = invoke.mock.calls.find(([command]) => command === 'novel_fetch_start')!;
    expect(start[1].request.urls).toEqual([all[2]!.url]);
    expect(start[1].request.had).toBe(2);
    expect(progress).toEqual([2, 3]);
  });

  it('stops when the site turns everything down, and pauses with the notification', async () => {
    phone([], 'refused');
    await expect(
      downloadChapters(links(2), { background: BACKGROUND, renderPage: vi.fn() }),
    ).rejects.toBeInstanceOf(NovelStoppedError);
    phone([], 'paused');
    await expect(
      downloadChapters(links(2), { background: BACKGROUND, renderPage: vi.fn() }),
    ).rejects.toMatchObject({ name: 'AbortError' });
  });
});
