// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import ImportNovelDialog from '@/app/library/components/ImportNovelDialog';
import { useNovelDownloads } from '@/services/novel/novelDownloads';
import type { NovelToc } from '@/services/novel/chapterList';
import type { NovelBook, NovelChapter, NovelDownloadOptions } from '@/services/novel/novelImport';
import type { Book } from '@/types/book';

vi.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => (key: string, options?: Record<string, string | number>) => {
    if (!options) return key;
    return key.replace(/{{(\w+)}}/g, (_match, name) => String(options[name] ?? ''));
  },
}));

vi.mock('@/components/Dialog', () => ({
  __esModule: true,
  default: ({
    isOpen,
    title,
    children,
  }: {
    isOpen: boolean;
    title?: string;
    children: React.ReactNode;
  }) =>
    isOpen ? (
      <div role='dialog' aria-label={title}>
        {children}
      </div>
    ) : null,
}));

const openWebBrowserMock = vi.fn();
vi.mock('@/services/webBrowser/webBrowser', () => ({
  openWebBrowser: (...args: unknown[]) => openWebBrowserMock(...args),
}));
vi.mock('@/services/webBrowser/webBrowserOptions', () => ({
  getWebBrowserOptions: () => ({ labels: {} }),
}));
const fetchNovelTocMock = vi.fn();
const downloadChaptersMock = vi.fn();
const buildNovelMock = vi.fn();
vi.mock('@/services/novel/novelImport', () => ({
  fetchNovelToc: (...args: unknown[]) => fetchNovelTocMock(...args),
  downloadChapters: (...args: unknown[]) => downloadChaptersMock(...args),
  buildNovel: (...args: unknown[]) => buildNovelMock(...args),
  fetchNovelCover: async () => null,
  NovelStoppedError: class extends Error {},
  isNovelImportCancelled: (err: unknown) =>
    err instanceof DOMException && err.name === 'AbortError',
}));
const readNovelRecordMock = vi.fn();
const extendNovelMock = vi.fn();
vi.mock('@/services/novel/novelUpdate', async (original) => ({
  findNews: (await original<typeof import('@/services/novel/novelUpdate')>()).findNews,
  readNovelRecord: (...args: unknown[]) => readNovelRecordMock(...args),
  extendNovel: (...args: unknown[]) => extendNovelMock(...args),
}));

const toc: NovelToc = {
  title: 'My Novel',
  author: 'Author X',
  coverUrl: null,
  weak: { title: false, author: false },
  chapters: Array.from({ length: 6 }, (_, i) => ({
    title: `Chapter ${i + 1}`,
    url: `https://n.example.org/c/${i + 1}`,
  })),
};

const book: NovelBook = {
  file: new File(['x'], 'My Novel.epub', { type: 'application/epub+zip' }),
  title: 'My Novel',
  author: 'Author X',
  chapterCount: 6,
  failures: 0,
};

const chapterOf = (link: { title: string; url: string }): NovelChapter => ({
  ...link,
  html: `<h1>${link.title}</h1><p>Text of ${link.title}</p>`,
  images: [],
});

const setup = () => {
  const onClose = vi.fn();
  const onImport = vi.fn(async () => {});
  const utils = render(<ImportNovelDialog isOpen onClose={onClose} onImport={onImport} />);
  return { ...utils, onClose, onImport };
};

const goToPreview = async () => {
  fireEvent.change(screen.getByPlaceholderText('https://example.com/novel'), {
    target: { value: 'https://n.example.org/toc' },
  });
  fireEvent.click(screen.getByText('Fetch Chapters'));
  await screen.findByText('My Novel');
};

beforeEach(() => {
  fetchNovelTocMock.mockResolvedValue(toc);
  downloadChaptersMock.mockImplementation(async (links: NovelToc['chapters']) =>
    links.map(chapterOf),
  );
  buildNovelMock.mockResolvedValue(book);
});

afterEach(async () => {
  cleanup();
  const { downloads, remove } = useNovelDownloads.getState();
  for (const { job } of downloads) await remove(job.id);
  fetchNovelTocMock.mockReset();
  downloadChaptersMock.mockReset();
  buildNovelMock.mockReset();
});

describe('ImportNovelDialog', () => {
  it('rejects a non-http URL without fetching', () => {
    setup();
    fireEvent.change(screen.getByPlaceholderText('https://example.com/novel'), {
      target: { value: 'not-a-url' },
    });
    fireEvent.click(screen.getByText('Fetch Chapters'));
    expect(screen.getByText('Enter a URL starting with http:// or https://')).toBeTruthy();
    expect(fetchNovelTocMock).not.toHaveBeenCalled();
  });

  it('shows the detected novel in the preview phase', async () => {
    setup();
    await goToPreview();
    expect(fetchNovelTocMock).toHaveBeenCalledWith(
      'https://n.example.org/toc',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(screen.getByText('Author X')).toBeTruthy();
    expect(screen.getByText('6 chapters')).toBeTruthy();
    expect(screen.getByText('Chapter 1')).toBeTruthy();
    expect(screen.getByText('Chapter 6')).toBeTruthy();
  });

  it('selects every discovered chapter by default and toggles the whole list', async () => {
    setup();
    await goToPreview();

    const chapterCheckboxes = screen.getAllByRole('checkbox');
    expect(chapterCheckboxes).toHaveLength(6);
    expect(chapterCheckboxes.every((checkbox) => (checkbox as HTMLInputElement).checked)).toBe(
      true,
    );
    expect(screen.getByText('6 selected')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Deselect all' }));
    expect(chapterCheckboxes.every((checkbox) => !(checkbox as HTMLInputElement).checked)).toBe(
      true,
    );
    expect(screen.getByText('0 selected')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Download' }) as HTMLButtonElement).disabled).toBe(
      true,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Select all' }));
    expect(chapterCheckboxes.every((checkbox) => (checkbox as HTMLInputElement).checked)).toBe(
      true,
    );

    fireEvent.change(screen.getByRole('textbox', { name: 'Book title' }), {
      target: { value: '   ' },
    });
    expect((screen.getByRole('button', { name: 'Download' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  it('downloads only selected chapters under the chosen book title', async () => {
    setup();
    await goToPreview();

    const titleInput = screen.getByRole('textbox', { name: 'Book title' }) as HTMLInputElement;
    expect(titleInput.value).toBe('My Novel');

    fireEvent.click(screen.getByRole('checkbox', { name: 'Chapter 1' }));
    expect(titleInput.value).toBe('My Novel Chapters 2 - 6');
    fireEvent.change(titleInput, { target: { value: 'My Novel Volume 2' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Chapter 2' }));
    expect(titleInput.value).toBe('My Novel Volume 2');
    fireEvent.click(screen.getByRole('button', { name: 'Download' }));

    await waitFor(() => expect(buildNovelMock).toHaveBeenCalled());
    expect(downloadChaptersMock).toHaveBeenCalledWith(
      toc.chapters.slice(2),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(buildNovelMock).toHaveBeenCalledWith(
      {
        ...toc,
        title: 'My Novel Volume 2',
        chapters: toc.chapters.slice(2),
      },
      toc.chapters.slice(2).map(chapterOf),
      'https://n.example.org/toc',
      expect.objectContaining({
        identityKey: [
          'https://n.example.org/toc',
          ...toc.chapters.slice(2).map((chapter) => chapter.url),
        ].join('\n'),
      }),
    );
  });

  it('suggests titles for single and non-contiguous chapter selections', async () => {
    setup();
    await goToPreview();

    const titleInput = screen.getByRole('textbox', { name: 'Book title' }) as HTMLInputElement;
    fireEvent.click(screen.getByRole('button', { name: 'Deselect all' }));
    expect(titleInput.value).toBe('My Novel');

    fireEvent.click(screen.getByRole('checkbox', { name: 'Chapter 2' }));
    expect(titleInput.value).toBe('My Novel Chapter 2');

    fireEvent.click(screen.getByRole('checkbox', { name: 'Chapter 4' }));
    expect(titleInput.value).toBe('My Novel (2 chapters)');
  });

  it('keeps one progress indicator as the selected chapters complete', async () => {
    let report!: NonNullable<NovelDownloadOptions['onProgress']>;
    downloadChaptersMock.mockImplementation(
      (_links: NovelToc['chapters'], options: NovelDownloadOptions) => {
        report = options.onProgress!;
        return new Promise(() => {});
      },
    );
    setup();
    await goToPreview();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Chapter 1' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Chapter 2' }));
    fireEvent.click(screen.getByRole('button', { name: 'Download' }));

    await screen.findByText('Downloading chapters…');
    expect(screen.getByText('0 / 4')).toBeTruthy();
    const progress = screen.getByRole('progressbar', { name: 'Downloading chapters…' });
    act(() => report(1, 4));
    expect(screen.getByRole('progressbar')).toBe(progress);
    expect(screen.getByText('1 / 4')).toBeTruthy();
    expect(screen.getByText('25%')).toBeTruthy();
    act(() => report(4, 4));
    expect(screen.getByText('Preparing your book…')).toBeTruthy();
  });

  it('resets selection and title suggestions when reopened', async () => {
    const { onClose, onImport, rerender } = setup();
    await goToPreview();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Chapter 1' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Book title' }), {
      target: { value: 'Custom Volume' },
    });

    rerender(<ImportNovelDialog isOpen={false} onClose={onClose} onImport={onImport} />);
    rerender(<ImportNovelDialog isOpen onClose={onClose} onImport={onImport} />);
    await goToPreview();

    const checkboxes = screen.getAllByRole('checkbox') as HTMLInputElement[];
    expect(checkboxes.every((checkbox) => checkbox.checked)).toBe(true);
    const titleInput = screen.getByRole('textbox', { name: 'Book title' }) as HTMLInputElement;
    expect(titleInput.value).toBe('My Novel');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Chapter 1' }));
    expect(titleInput.value).toBe('My Novel Chapters 2 - 6');
  });

  it('downloads on Import and hands the file to onImport', async () => {
    const { onClose, onImport } = setup();
    await goToPreview();
    fireEvent.click(screen.getByText('Download'));
    await waitFor(() => expect(onImport).toHaveBeenCalledWith(book.file, undefined));
    expect(buildNovelMock).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'My Novel' }),
      expect.anything(),
      'https://n.example.org/toc',
      expect.objectContaining({ identityKey: 'https://n.example.org/toc' }),
    );
    expect(onClose).toHaveBeenCalled();
  });

  it('pauses, and goes on with the same chapters', async () => {
    downloadChaptersMock.mockImplementationOnce(
      (_links: NovelToc['chapters'], opts: NovelDownloadOptions) =>
        new Promise((_resolve, reject) => {
          opts.signal?.addEventListener('abort', () =>
            reject(new DOMException('cancelled', 'AbortError')),
          );
        }),
    );
    const { onClose, onImport } = setup();
    await goToPreview();
    fireEvent.click(screen.getByText('Download'));
    await screen.findByText('Downloading chapters…');
    fireEvent.click(screen.getByText('Pause'));
    await screen.findByText('Paused');
    expect(onImport).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Resume'));
    await waitFor(() => expect(onImport).toHaveBeenCalled());
    expect(downloadChaptersMock.mock.calls[1]![0]).toEqual(toc.chapters);
  });

  it('stays open with an error when every chapter fails', async () => {
    downloadChaptersMock.mockResolvedValue(
      toc.chapters.map((link) => ({ ...link, html: null, images: [], failure: 'unreachable' })),
    );
    const { onImport } = setup();
    await goToPreview();
    fireEvent.click(screen.getByText('Download'));
    await screen.findByText('No chapters could be downloaded.');
    expect(onImport).not.toHaveBeenCalled();
  });
});

it('uses the signed-in chapter list and its navigated URL', async () => {
  setup();
  const page = { url: 'https://n.example.org/private/toc', html: '<main>Private chapters</main>' };
  openWebBrowserMock.mockResolvedValue({ page });
  fireEvent.change(screen.getByPlaceholderText('https://example.com/novel'), {
    target: { value: 'https://n.example.org/login' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in with Browser' }));
  await screen.findByText('My Novel');
  expect(openWebBrowserMock).toHaveBeenCalledWith(
    'https://n.example.org/login',
    expect.objectContaining({ labels: expect.objectContaining({ clipPage: 'Use Chapter List' }) }),
  );
  expect(fetchNovelTocMock).toHaveBeenCalledWith(
    page.url,
    expect.objectContaining({ page: { html: page.html, finalUrl: page.url } }),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Download' }));
  await waitFor(() =>
    expect(buildNovelMock).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      page.url,
      expect.objectContaining({ renderChapters: true }),
    ),
  );
});

it('closing the sign-in browser without capturing does not fetch chapters', async () => {
  setup();
  openWebBrowserMock.mockResolvedValue({});
  fireEvent.change(screen.getByPlaceholderText('https://example.com/novel'), {
    target: { value: 'https://n.example.org/login' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in with Browser' }));
  await waitFor(() =>
    expect(
      (screen.getByRole('button', { name: 'Fetch Chapters' }) as HTMLButtonElement).disabled,
    ).toBe(false),
  );
  expect(fetchNovelTocMock).not.toHaveBeenCalled();
});

it('picks a range of chapters by number', async () => {
  setup();
  await goToPreview();
  fireEvent.change(screen.getByRole('spinbutton', { name: 'To chapter' }), {
    target: { value: '4' },
  });
  expect(screen.getByText('4 selected')).toBeTruthy();
  // From the beginning it is still the novel, and can grow.
  expect((screen.getByRole('textbox', { name: 'Book title' }) as HTMLInputElement).value).toBe(
    'My Novel',
  );
  fireEvent.change(screen.getByRole('spinbutton', { name: 'From chapter' }), {
    target: { value: '3' },
  });
  expect(screen.getByText('2 selected')).toBeTruthy();
});

it('shows missing chapters and ad lines before importing', async () => {
  const ad = '<p>Read more at example.org</p>';
  downloadChaptersMock.mockImplementation(async (links: NovelToc['chapters']) =>
    links.map((link, i) =>
      i === 2
        ? { ...link, html: null, images: [], failure: 'empty' }
        : { ...chapterOf(link), html: `${chapterOf(link).html}${ad}` },
    ),
  );
  const { onImport } = setup();
  await goToPreview();
  fireEvent.click(screen.getByRole('button', { name: 'Download' }));
  await screen.findByText('1 chapters are missing');
  expect(screen.getByText('Locked or empty')).toBeTruthy();
  expect(onImport).not.toHaveBeenCalled();
  expect(screen.getByText('Read more at example.org')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Import' }));
  await waitFor(() => expect(onImport).toHaveBeenCalled());
  expect(buildNovelMock.mock.calls[0]![3]).toMatchObject({
    removedLines: ['read more at example.org'],
  });
});

it('adds new chapters to the book on the shelf', async () => {
  const shelved = {
    hash: 'h1',
    metaHash: 'm1',
    title: 'Mine',
    metadata: { source: 'urn:readestpm:novel:https://n.example.org/toc' },
  } as unknown as Book;
  readNovelRecordMock.mockResolvedValue({
    version: 1,
    sourceUrl: 'https://n.example.org/toc',
    renderChapters: false,
    removedLines: [],
    drawnCover: false,
    chapters: toc.chapters.slice(0, 4),
  });
  extendNovelMock.mockResolvedValue(book);
  const start = { update: shelved };
  const onImport = vi.fn(async () => {});
  render(
    <ImportNovelDialog
      isOpen
      onClose={vi.fn()}
      onImport={onImport}
      novels={[shelved]}
      openBook={async () => book.file}
      start={start}
    />,
  );
  await screen.findByText('2 new chapters');
  fireEvent.click(screen.getByRole('button', { name: 'Add to Book' }));
  await waitFor(() => expect(onImport).toHaveBeenCalledWith(book.file, shelved));
  expect(downloadChaptersMock.mock.calls[0]![0]).toEqual(toc.chapters.slice(4));
  expect(buildNovelMock).not.toHaveBeenCalled();
});

it('goes on downloading when it is closed, and opens the result', async () => {
  let finish!: () => void;
  downloadChaptersMock.mockImplementationOnce(
    (links: NovelToc['chapters']) =>
      new Promise((resolve) => {
        finish = () => resolve(links.map(chapterOf));
      }),
  );
  const { rerender, onClose, onImport } = setup();
  await goToPreview();
  fireEvent.click(screen.getByRole('button', { name: 'Download' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Go On in the Background' }));
  expect(onClose).toHaveBeenCalled();
  rerender(<ImportNovelDialog isOpen={false} onClose={onClose} onImport={onImport} />);
  act(() => finish());
  await waitFor(() => expect(useNovelDownloads.getState().downloads[0]!.state).toBe('ready'));
  expect(onImport).not.toHaveBeenCalled();
  const start = { download: useNovelDownloads.getState().downloads[0]!.job.id };
  rerender(<ImportNovelDialog isOpen onClose={onClose} onImport={onImport} start={start} />);
  await waitFor(() => expect(onImport).toHaveBeenCalled());
  expect(useNovelDownloads.getState().downloads).toHaveLength(0);
});

it('can try again when the book could not be made of the downloaded chapters', async () => {
  const start = { download: 'a' };
  const chapters = toc.chapters.map(chapterOf);
  const real = useNovelDownloads.getState().chaptersOf;
  const chaptersOf = vi
    .fn()
    .mockRejectedValueOnce(new Error('The file could not be read'))
    .mockResolvedValue(chapters);
  useNovelDownloads.setState({
    chaptersOf,
    downloads: [
      {
        job: {
          id: 'a',
          toc,
          sourceUrl: 'https://n.example.org/toc',
          renderChapters: false,
          links: toc.chapters,
          savedAt: 1,
          cover: null,
        },
        state: 'ready',
        done: 6,
        minutesLeft: null,
        error: null,
      },
    ],
  });
  const onImport = vi.fn(async () => {});
  render(<ImportNovelDialog isOpen onClose={vi.fn()} onImport={onImport} start={start} />);
  await screen.findByText('The file could not be read');
  expect(screen.queryByText('Pause')).toBeNull();
  expect(screen.queryByText('Preparing your book…')).toBeNull();
  expect(screen.getByRole('button', { name: 'Discard' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Try Again' }));
  await waitFor(() => expect(onImport).toHaveBeenCalledWith(book.file, undefined));
  useNovelDownloads.setState({ chaptersOf: real });
});

it('reads the list of a novel picked on its site, with the browser only if it must', async () => {
  const page = { url: 'https://n.example.org/toc', html: '<main>list</main>' };
  const start = { url: page.url, page };
  fetchNovelTocMock.mockRejectedValueOnce(new Error('HTTP 403'));
  render(<ImportNovelDialog isOpen onClose={vi.fn()} onImport={vi.fn()} start={start} />);
  await screen.findByText('My Novel');
  expect(fetchNovelTocMock.mock.calls[0]![1]).not.toHaveProperty('page');
  expect(fetchNovelTocMock.mock.calls[1]![1]).toMatchObject({
    page: { html: page.html, finalUrl: page.url },
  });
});
