import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppService } from '@/types/system';
import type { Book } from '@/types/book';

// readestPM: the covers of the books in the store.

const world = vi.hoisted(() => ({
  parts: [] as [number, number][],
  file: new Uint8Array(),
  fail: null as unknown,
  // Every cover is in the cache already.
  env: {
    appService: { readFile: async () => new ArrayBuffer(4) },
    envConfig: {},
  },
}));
vi.mock('@/hooks/useTranslation', () => ({ useTranslation: () => (key: string) => key }));
vi.mock('@/context/EnvContext', () => ({ useEnv: () => world.env }));
vi.mock('@/pm/bookStore/accounts', () => ({
  placeOf: async () => ({
    readPart: async (_file: unknown, start: number, end: number) => {
      world.parts.push([start, end]);
      if (world.fail) throw world.fail;
      return world.file.slice(start, end);
    },
  }),
}));

import { findCover } from '@/pm/bookStore/epubCover';
import { askCover, forgetCoversSeen } from '@/pm/bookStore/covers';
import { DrivePlace } from '@/pm/bookStore/drive';
import { type PlaceId, partOf, StoreError, type StoreFile } from '@/pm/bookStore/place';
import StoreCover from '@/pm/bookStore/StoreCover';

const PNG = new Uint8Array([137, 80, 78, 71, 1, 2, 3, 4]);
const container = (path: string) =>
  `<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="${path}"/></rootfiles></container>`;
const opf = (meta: string, items: string) =>
  `<package xmlns="http://www.idpf.org/2007/opf"><metadata>${meta}</metadata><manifest>${items}</manifest></package>`;
const item = (id: string, href: string, more = '', type = 'image/png') =>
  `<item id="${id}" href="${href}" media-type="${type}" ${more}/>`;

const zip = async (files: Record<string, string | Uint8Array>) => {
  const { ZipWriter, Uint8ArrayWriter, Uint8ArrayReader, TextReader, configure } = await import(
    '@zip.js/zip.js'
  );
  configure({ useWebWorkers: false, useCompressionStream: false });
  const writer = new ZipWriter(new Uint8ArrayWriter());
  for (const [name, data] of Object.entries(files)) {
    await writer.add(
      name,
      typeof data === 'string' ? new TextReader(data) : new Uint8ArrayReader(data),
    );
  }
  return writer.close();
};
const noise = (size: number) => Uint8Array.from({ length: size }, () => Math.random() * 256);
const coverIn = async (files: Record<string, string | Uint8Array>) => {
  world.file = await zip(files);
  const blob = await findCover(world.file.length, async (start, end) => {
    world.parts.push([start, end]);
    return world.file.slice(start, end);
  });
  return blob && new Uint8Array(await blob.arrayBuffer());
};

beforeEach(() => {
  world.parts = [];
  world.fail = null;
  forgetCoversSeen();
});
afterEach(cleanup);

describe('the cover inside an EPUB', () => {
  it('is found without reading the book', async () => {
    const found = await coverIn({
      'META-INF/container.xml': container('OEBPS/content.opf'),
      'OEBPS/content.opf': opf('', item('c', 'H%C3%ACnh/b%C3%ACa.png', 'properties="cover-image"')),
      'OEBPS/text.html': noise(900_000),
      'OEBPS/Hình/bìa.png': PNG,
      'OEBPS/more.html': noise(900_000),
    });
    expect(found).toEqual(PNG);
    const read = world.parts.reduce((sum, [start, end]) => sum + end - start, 0);
    expect(read).toBeLessThan(150_000);
    expect(world.parts.length).toBeLessThanOrEqual(5);
  });

  it('is found as older books name it, and when nothing names it', async () => {
    const book = (manifest: string) => ({
      'META-INF/container.xml': container('content.opf'),
      'content.opf': manifest,
      'a.png': PNG,
      'images/Cover.PNG': PNG.slice(0, 5),
    });
    expect(
      await coverIn(book(opf('<meta name="cover" content="x"/>', item('x', 'a.png')))),
    ).toEqual(PNG);
    expect(await coverIn(book(opf('', item('y', 'a.png'))))).toEqual(PNG.slice(0, 5));
    expect(await coverIn(book('<package><broken'))).toEqual(PNG.slice(0, 5));
  });

  it('may be missing', async () => {
    expect(
      await coverIn({
        'META-INF/container.xml': container('content.opf'),
        'content.opf': opf('', item('t', 'cover.xhtml', '', 'application/xhtml+xml')),
        'cover.xhtml': '<html/>',
      }),
    ).toBeNull();
  });
});

describe('a part of a file', () => {
  const answer = (status: number, size: number) => new Response(new Uint8Array(size), { status });

  it('is taken only when the place sent just that', async () => {
    expect(await partOf(answer(206, 10), 5, 15)).toHaveLength(10);
    // The whole of a small file is cut; that of a large one is not waited for.
    expect(await partOf(answer(200, 100), 5, 15)).toHaveLength(10);
    const whole = new Response(new Uint8Array(10), {
      status: 200,
      headers: { 'content-length': '25000000' },
    });
    await expect(partOf(whole, 5, 15)).rejects.toMatchObject({ code: 'other' });
    await expect(partOf(answer(206, 3), 5, 15)).rejects.toMatchObject({ code: 'offline' });
  });

  it('is asked of Google Drive by its bytes', async () => {
    const asked = vi.fn(async (_url: string, _init?: RequestInit) => answer(206, 10));
    const place = new DrivePlace(asked as never, async () => 'token');
    expect(await place.readPart({ id: 'f', path: 'a.epub', stamp: '' }, 5, 15)).toHaveLength(10);
    const [url, init] = asked.mock.calls[0]!;
    expect(url).toContain('/files/f?alt=media');
    expect(new Headers(init!.headers).get('range')).toBe('bytes=5-14');
  });
});

const phone = () => {
  const kept = new Map<string, ArrayBuffer>();
  const appService = {
    createDir: async () => {},
    readFile: async (path: string) => {
      if (!kept.has(path)) throw new Error('not there');
      return kept.get(path)!;
    },
    writeFile: async (path: string, _base: string, data: ArrayBuffer) => void kept.set(path, data),
  } as unknown as AppService;
  return { kept, appService };
};
const shrink = async (blob: Blob) => blob.arrayBuffer();
const FILE: StoreFile = { id: 'f1', path: 'Chí Phèo.epub', size: 0, stamp: '1' };
const ask = (appService: AppService, file: StoreFile, place: PlaceId = 'drive') =>
  new Promise<string | null>((resolve) => askCover(appService, place, file, resolve, shrink));
const withCover = () =>
  zip({
    'META-INF/container.xml': container('content.opf'),
    'content.opf': opf('', item('c', 'a.png', 'properties="cover-image"')),
    'a.png': PNG,
  });

describe('covers of the store on the phone', () => {
  beforeEach(() => {
    let count = 0;
    URL.createObjectURL = vi.fn(() => `blob:${++count}`);
  });

  it('are fetched once, and again only when the file changes', async () => {
    world.file = await withCover();
    const { appService } = phone();
    const file = { ...FILE, size: world.file.length };
    expect(await ask(appService, file)).toMatch(/^blob:/);
    world.parts = [];
    expect(await ask(appService, file)).toMatch(/^blob:/);
    // The app was closed meanwhile.
    forgetCoversSeen();
    expect(await ask(appService, file)).toMatch(/^blob:/);
    expect(world.parts).toHaveLength(0);
    await ask(appService, { ...file, stamp: '2' });
    expect(world.parts.length).toBeGreaterThan(0);
  });

  it('are not asked for again when the book has none, but are after a cut connection', async () => {
    world.file = await zip({ 'a.txt': 'x' });
    const { appService, kept } = phone();
    const file = { ...FILE, size: world.file.length };
    world.fail = new StoreError('offline', 'cut');
    expect(await ask(appService, file)).toBeNull();
    expect(kept.size).toBe(0);
    world.fail = null;
    forgetCoversSeen();
    expect(await ask(appService, file)).toBeNull();
    expect(kept.size).toBe(1);
    world.parts = [];
    forgetCoversSeen();
    expect(await ask(appService, file)).toBeNull();
    expect(world.parts).toHaveLength(0);
  });

  it('rest for a while when the place does not answer', async () => {
    const { appService } = phone();
    world.fail = new StoreError('offline', 'cut');
    await ask(appService, { ...FILE, size: 500 });
    const asked = world.parts.length;
    await ask(appService, { ...FILE, id: 'f2', size: 500 });
    expect(world.parts.length).toBe(asked);
  });

  it('are left out for other kinds of files and rows that went by', async () => {
    const { appService } = phone();
    expect(await ask(appService, { ...FILE, path: 'a.mobi', size: 500 })).toBeNull();
    const done = vi.fn();
    askCover(appService, 'drive', { ...FILE, size: 500 }, done, shrink)();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(world.parts).toHaveLength(0);
    expect(done).not.toHaveBeenCalled();
  });
});

describe('a cover in the list', () => {
  const book = { hash: 'h', title: 'Kiếm Lai', coverImageUrl: '/c.png' } as Book;
  const shown = (more: Partial<React.ComponentProps<typeof StoreCover>> = {}) =>
    render(<StoreCover title='Kiếm Lai' place='drive' file={FILE} book={null} {...more} />);

  it('is the shelf’s own for a book on the phone', async () => {
    shown({ book });
    expect(screen.getByAltText('Kiếm Lai')).toBeTruthy();
    expect(screen.queryByText('Kiếm Lai', { selector: '.pm-plain-cover *' })).toBeNull();
    // Its picture is gone: the name stands in.
    await act(async () => void fireEvent.error(screen.getByAltText('Kiếm Lai')));
    expect(screen.getByText('Kiếm Lai', { selector: '.pm-plain-cover *' })).toBeTruthy();
  });

  it('is fetched on screen, and again when the file was replaced', async () => {
    const looks = new Set<() => void>();
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(private readonly tell: (entries: object[]) => void) {}
        observe() {
          looks.add(() => this.tell([{ isIntersecting: true }]));
        }
        disconnect() {}
      },
    );
    let count = 0;
    URL.createObjectURL = vi.fn(() => `blob:${++count}`);
    const look = async () => {
      await act(async () => {
        for (const go of looks) go();
        looks.clear();
        await new Promise((resolve) => setTimeout(resolve, 30));
      });
    };
    const row = (stamp: string) => (
      <StoreCover title='Kiếm Lai' place='drive' file={{ ...FILE, size: 9, stamp }} book={null} />
    );
    const { container, rerender } = render(row('1'));
    await look();
    expect(container.querySelector('img')?.getAttribute('src')).toBe('blob:1');
    rerender(row('2'));
    await look();
    expect(container.querySelector('img')?.getAttribute('src')).toBe('blob:2');
    vi.unstubAllGlobals();
  });

  it('is the name on a color until there is one', () => {
    shown({ title: '_Salem_slot' });
    expect(screen.getByText('Salem slot', { selector: '.pm-plain-cover *' })).toBeTruthy();
  });
});
