import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppService } from '@/types/system';
import type { Book, BookConfig } from '@/types/book';

// readestPM: the reader's own book store. A NAS (WebDAV) and Google Drive are
// played here in memory; two phones send to them and read from them.

const world = vi.hoisted(() => ({
  // The NAS: path to text, folders to null.
  nas: new Map<string, string | null>(),
  // Addresses that answer.
  up: new Set<string>(['http://home', 'http://away']),
  canMove: true,
  breakUpload: false,
  clock: 0,
  stamps: new Map<string, number>(),
  // Files on the phone.
  phone: new Map<string, string>(),
  calls: [] as string[],
  // Told of each request as it comes in.
  onCall: null as ((call: string) => void) | null,
  safe: new Map<string, string>(),
}));

const PASSWORD = 'mật khẩu';
const basic = () => {
  const bytes = new TextEncoder().encode(`son:${PASSWORD}`);
  return `Basic ${btoa(String.fromCharCode(...bytes))}`;
};
const put = (path: string, text: string) => {
  world.nas.set(path, text);
  world.stamps.set(path, ++world.clock);
};
const parentOf = (path: string) => path.slice(0, path.lastIndexOf('/')) || '/';

const nasFetch = async (url: string, init: RequestInit = {}): Promise<Response> => {
  const { origin, pathname } = new URL(url);
  const path = decodeURIComponent(pathname).replace(/(.)\/$/, '$1');
  const method = init.method ?? 'GET';
  world.calls.push(`${method} ${origin}${path}`);
  world.onCall?.(`${method} ${path}`);
  if (!world.up.has(origin)) throw new Error('no route to host');
  const headers = new Headers(init.headers);
  if (headers.get('authorization') !== basic()) return new Response('', { status: 401 });
  const there = path === '/' || world.nas.has(path);
  const folder = path === '/' || world.nas.get(path) === null;
  switch (method) {
    case 'PROPFIND': {
      if (!there) return new Response('', { status: 404 });
      const children =
        headers.get('depth') === '1' && folder
          ? [...world.nas.keys()].filter((other) => parentOf(other) === path && other !== path)
          : [];
      const row = (item: string) => {
        const text = world.nas.get(item);
        const kind = item === '/' || text === null ? '<D:collection/>' : '';
        return `<D:response><D:href>${encodeURI(item)}</D:href><D:propstat><D:prop>
          <D:resourcetype>${kind}</D:resourcetype>
          <D:getcontentlength>${new TextEncoder().encode(text ?? '').length}</D:getcontentlength>
          <D:getlastmodified>${world.stamps.get(item) ?? 0}</D:getlastmodified>
          </D:prop></D:propstat></D:response>`;
      };
      return new Response(
        `<D:multistatus>${[path, ...children].map(row).join('')}</D:multistatus>`,
        {
          status: 207,
        },
      );
    }
    case 'GET':
      return there ? new Response(world.nas.get(path)) : new Response('', { status: 404 });
    case 'MKCOL':
      if (there) return new Response('', { status: 405 });
      world.nas.set(path, null);
      return new Response('', { status: 201 });
    case 'PUT':
      if (parentOf(path) !== '/' && !world.nas.has(parentOf(path)))
        return new Response('', { status: 409 });
      put(path, String(init.body));
      return new Response('', { status: 201 });
    case 'MOVE': {
      if (!world.canMove) return new Response('', { status: 501 });
      const to = decodeURIComponent(new URL(headers.get('destination')!).pathname);
      put(to, world.nas.get(path)!);
      world.nas.delete(path);
      return new Response(null, { status: 201 });
    }
    case 'DELETE':
      world.nas.delete(path);
      return new Response(null, { status: 204 });
    default:
      return new Response('', { status: 405 });
  }
};

vi.mock('@tauri-apps/plugin-http', () => ({
  fetch: (url: string, init?: RequestInit) => nasFetch(url, init),
}));
vi.mock('@tauri-apps/plugin-os', () => ({ type: () => 'android' }));
vi.mock('@/services/environment', async (original) => ({
  ...(await original<object>()),
  isTauriAppPlatform: () => true,
}));
vi.mock('@/utils/bridge', async (original) => ({
  ...(await original<object>()),
  setSecureItem: async ({ key, value }: { key: string; value: string }) => {
    world.safe.set(key, value);
    return { success: true };
  },
  getSecureItem: async ({ key }: { key: string }) => ({ value: world.safe.get(key) }),
  clearSecureItem: async ({ key }: { key: string }) => {
    world.safe.delete(key);
    return { success: true };
  },
}));
vi.mock('@/utils/transfer', async (original) => ({
  ...(await original<object>()),
  tauriUpload: async (
    url: string,
    path: string,
    method: string,
    onProgress?: (p: object) => void,
    headers?: unknown,
  ) => {
    onProgress?.({ progress: 1, total: 2 });
    if (world.breakUpload) {
      await nasFetch(url, { method, body: 'half', headers: headers as HeadersInit });
      throw 'error sending request';
    }
    const answer = await nasFetch(url, {
      method,
      body: world.phone.get(path),
      headers: headers as HeadersInit,
    });
    if (!answer.ok) throw `request failed with status code ${answer.status}: `;
    return '';
  },
  tauriDownload: async (
    url: string,
    path: string,
    _onProgress: unknown,
    headers: Record<string, string>,
  ) => {
    const answer = await nasFetch(url, { headers });
    if (!answer.ok) throw `request failed with status code ${answer.status}: `;
    world.phone.set(path, await answer.text());
    return {};
  },
}));
vi.mock('@/services/tts/TTSSessionManager', () => ({
  ttsSessionManager: { getSessionByHash: () => null },
}));

import { useLibraryStore } from '@/store/libraryStore';
import { forgetPlace, saveNas } from '@/pm/bookStore/accounts';
import { cleanAddress, NasPlace, tryNas } from '@/pm/bookStore/nas';
import { parseNote } from '@/pm/bookStore/note';
import { StoreError } from '@/pm/bookStore/place';
import { useBookStore } from '@/pm/bookStore/storeState';
import {
  autoSendable,
  downloadBook,
  loadStore,
  matchFiles,
  newerPlace,
  pushPosition,
  refreshNotes,
  removeFromStore,
  sendBook,
  syncPositions,
  type StoreEnv,
} from '@/pm/bookStore/sync';

const ACCOUNT = {
  home: 'http://home',
  away: 'http://away',
  username: 'son',
  password: PASSWORD,
  folder: '/readestPM',
};

const bookLike = (hash: string, title: string, more: Partial<Book> = {}): Book =>
  ({
    hash,
    metaHash: `meta-${title}`,
    title,
    author: 'Nam Cao',
    format: 'EPUB',
    createdAt: 1,
    updatedAt: 1,
    downloadedAt: 1,
    ...more,
  }) as Book;

// One phone: its books, where they were left, and the store it is told of.
class Phone {
  library: Book[] = [];
  configs = new Map<string, BookConfig>();
  kept: Record<string, string> = {};
  env: StoreEnv;
  constructor(readonly isIOSApp: boolean) {
    const appService = {
      isIOSApp,
      isAndroidApp: !isIOSApp,
      resolveNativeBookFilePath: async (book: Book) =>
        world.phone.has(`/books/${book.hash}.epub`) ? `/books/${book.hash}.epub` : null,
      loadBookContent: async (book: Book) => ({
        book,
        file: new File([world.phone.get(`/books/${book.hash}.epub`)!], 'x'),
      }),
      loadBookConfig: async (book: Book) => this.configs.get(book.hash) ?? { updatedAt: 0 },
      saveBookConfig: async (book: Book, config: BookConfig) => {
        this.configs.set(book.hash, config);
      },
      saveLibraryBooks: async () => {},
      createDir: async () => {},
      deleteDir: async () => {},
      resolveFilePath: async (path: string) => `/cache/${path}`,
      openFile: async (path: string) => new File([world.phone.get(`/cache/${path}`)!], 'x'),
      // The hash is the text: the same file is the same book.
      importBook: async (path: string, books: Book[]) => {
        const text = world.phone.get(path)!;
        const [hash, title] = text.split('|');
        const same = books.find((book) => book.hash === hash);
        if (same) return same;
        const book = bookLike(hash!, title!);
        world.phone.set(`/books/${hash}.epub`, text);
        books.unshift(book);
        return book;
      },
    } as unknown as AppService;
    this.env = {
      appService,
      envConfig: { getAppService: async () => appService } as unknown as StoreEnv['envConfig'],
    };
  }
  hold() {
    // What another phone keeps for itself.
    const keys = ['pmBookStoreIndex', 'pmBookStorePending', 'pmBookStoreDevice'];
    localStorage.clear();
    for (const key of keys) if (this.kept[key]) localStorage.setItem(key, this.kept[key]);
    useBookStore.setState({
      index: JSON.parse(this.kept['pmBookStoreIndex'] ?? '{"nas":{},"drive":{}}'),
      jobs: {},
    });
    useLibraryStore.getState().setLibrary(this.library);
    useLibraryStore.setState({ libraryLoaded: true });
  }
  putDown() {
    this.library = useLibraryStore.getState().library;
    this.kept = { ...localStorage } as Record<string, string>;
  }
  async use<T>(work: (env: StoreEnv) => Promise<T>): Promise<T> {
    this.hold();
    try {
      return await work(this.env);
    } finally {
      this.putDown();
    }
  }
  own(hash: string, title: string, config: Partial<BookConfig> = {}): Book {
    const book = bookLike(hash, title);
    this.library.unshift(book);
    this.configs.set(hash, { updatedAt: 0, ...config } as BookConfig);
    world.phone.set(`/books/${hash}.epub`, `${hash}|${title}`);
    return book;
  }
}

const items = async (env: StoreEnv) => {
  const files = await loadStore(env, 'nas');
  return matchFiles(
    files,
    Object.values(useBookStore.getState().index.nas),
    useLibraryStore.getState().library,
  );
};
const onNas = () => [...world.nas].filter(([, text]) => text !== null).map(([path]) => path);

beforeEach(async () => {
  localStorage.clear();
  world.nas.clear();
  world.phone.clear();
  world.stamps.clear();
  world.calls.length = 0;
  world.up = new Set(['http://home', 'http://away']);
  world.canMove = true;
  world.breakUpload = false;
  world.onCall = null;
  useBookStore.setState({
    index: { nas: {}, drive: {} },
    jobs: {},
  });
  useBookStore
    .getState()
    .change({ rememberPlace: true, auto: false, wifiOnly: false, keptOut: [] });
  await saveNas(ACCOUNT);
});

describe('a file in the store that the app may not change', () => {
  it('stays, and the new one goes beside it under its own name', async () => {
    const phone = new Phone(false);
    const old = phone.own('h1', 'Kiều');
    await phone.use((env) => sendBook(env, old, ['nas']));
    phone.library = [];
    const longer = phone.own('h2', 'Kiều');
    const refuse = vi
      .spyOn(NasPlace.prototype, 'upload')
      .mockRejectedValueOnce(new StoreError('notOurs', '403'));
    expect(await phone.use((env) => sendBook(env, longer, ['nas']))).toBe('Kiều.epub');
    const books = () => onNas().filter((path) => path.endsWith('.epub'));
    expect(books()).toEqual(['/readestPM/Kiều.epub', '/readestPM/Kiều (2).epub']);
    // Sent again it is known as the one with the new name.
    refuse.mockClear();
    expect(await phone.use((env) => sendBook(env, longer, ['nas']))).toBeNull();
    expect(refuse).not.toHaveBeenCalled();
    refuse.mockRestore();
  });
});

describe('connecting a NAS', () => {
  it('says what each address answers and makes the folder', async () => {
    world.up.delete('http://home');
    expect(await tryNas(ACCOUNT)).toEqual({ home: 'offline', away: 'folder', writes: true });
    expect([...world.nas.keys()]).toEqual(['/readestPM', '/readestPM/_readestPM']);
    expect(await tryNas({ ...ACCOUNT, password: 'x' })).toEqual({
      home: 'offline',
      away: 'auth',
      writes: false,
    });
  });
  it('takes an address without http', () => {
    expect(cleanAddress(' 192.168.1.5:5005/ ')).toBe('http://192.168.1.5:5005');
    expect(cleanAddress('https://nas.vn/dav')).toBe('https://nas.vn/dav');
  });
  it('keeps the password out of the settings', () => {
    expect(JSON.stringify({ ...localStorage })).not.toContain(PASSWORD);
    expect([...world.safe.values()]).toEqual([PASSWORD]);
  });
});

describe('a book up and down', () => {
  it('lies under its own title and comes to the other phone where it was left', async () => {
    const iphone = new Phone(true);
    const huawei = new Phone(false);
    const book = iphone.own('h1', 'Chí Phèo', {
      location: 'cfi-62',
      progress: [62, 100],
      updatedAt: 50,
    });
    await iphone.use((env) => sendBook(env, book, ['nas']));
    expect(onNas().sort()).toEqual(['/readestPM/Chí Phèo.epub', '/readestPM/_readestPM/h1.json']);

    await huawei.use(async (env) => {
      const [item] = await items(env);
      expect(item).toMatchObject({ note: { title: 'Chí Phèo', device: 'iPhone' }, book: null });
      const got = await downloadBook(env, 'nas', item!);
      expect(got).toMatchObject({ hash: 'h1', progress: [62, 100] });
      expect((await items(env))[0]!.book?.hash).toBe('h1');
    });
    expect(huawei.configs.get('h1')).toMatchObject({ location: 'cfi-62' });
  });

  it('is not sent twice, and leaves another book of the same name alone', async () => {
    const phone = new Phone(true);
    const book = phone.own('h1', 'Lão Hạc');
    const other = phone.own('h2', 'Lão Hạc');
    other.metaHash = 'another';
    world.phone.set('/books/h2.epub', 'h2|Lão Hạc, bản dài hơn');
    await phone.use(async (env) => {
      await sendBook(env, book, ['nas']);
      const count = world.calls.filter((call) => call.startsWith('MOVE')).length;
      await sendBook(env, book, ['nas']);
      expect(world.calls.filter((call) => call.startsWith('MOVE')).length).toBe(count);
      await sendBook(env, other, ['nas']);
    });
    expect(onNas()).toContain('/readestPM/Lão Hạc.epub');
    expect(onNas()).toContain('/readestPM/Lão Hạc (2).epub');
    expect(world.nas.get('/readestPM/Lão Hạc.epub')).toBe('h1|Lão Hạc');
  });

  it('replaces the older file of a novel that has new chapters', async () => {
    const phone = new Phone(true);
    const old = phone.own('n1', 'Tiên Nghịch');
    await phone.use((env) => sendBook(env, old, ['nas']));
    phone.library = [];
    const longer = phone.own('n2', 'Tiên Nghịch');
    world.phone.set('/books/n2.epub', 'n2|Tiên Nghịch|thêm chương');
    await phone.use((env) => sendBook(env, longer, ['nas']));
    expect(onNas().sort()).toEqual([
      '/readestPM/Tiên Nghịch.epub',
      '/readestPM/_readestPM/n2.json',
    ]);
    expect(world.nas.get('/readestPM/Tiên Nghịch.epub')).toBe('n2|Tiên Nghịch|thêm chương');
  });

  it('shows files put there by hand, in folders too, and gives them a note', async () => {
    const phone = new Phone(false);
    world.nas.set('/readestPM', null);
    world.nas.set('/readestPM/Kim Dung', null);
    world.nas.set('/readestPM/@eaDir', null);
    put('/readestPM/Kim Dung/Tiếu ngạo.epub', 'k1|Tiếu ngạo');
    put('/readestPM/@eaDir/x.epub', 'no');
    put('/readestPM/ảnh.jpg', 'no');
    await phone.use(async (env) => {
      const found = await items(env);
      expect(found.map(({ file }) => file.path)).toEqual(['Kim Dung/Tiếu ngạo.epub']);
      await downloadBook(env, 'nas', found[0]!);
      expect((await items(env))[0]).toMatchObject({ note: { hash: 'k1' }, book: { hash: 'k1' } });
    });
  });

  it('leaves no half book on the shelf when the connection is cut', async () => {
    const phone = new Phone(true);
    const book = phone.own('h1', 'Tắt đèn');
    world.breakUpload = true;
    await phone.use(async (env) => {
      await expect(sendBook(env, book, ['nas'])).rejects.toMatchObject({ code: 'offline' });
      expect(useBookStore.getState().jobs).toEqual({});
    });
    expect(onNas()).toEqual([]);
  });

  it('works on a NAS that cannot move files', async () => {
    world.canMove = false;
    const phone = new Phone(true);
    const book = phone.own('h1', 'Bỉ vỏ');
    await phone.use((env) => sendBook(env, book, ['nas']));
    expect(onNas().sort()).toEqual(['/readestPM/Bỉ vỏ.epub', '/readestPM/_readestPM/h1.json']);
  });

  it('is taken out of the store and stays on the phone', async () => {
    const phone = new Phone(true);
    const book = phone.own('h1', 'Bỉ vỏ');
    await phone.use(async (env) => {
      await sendBook(env, book, ['nas']);
      await removeFromStore('nas', (await items(env))[0]!);
      expect(useBookStore.getState().index.nas).toEqual({});
    });
    expect(onNas()).toEqual([]);
    expect(phone.library).toHaveLength(1);
  });
});

describe('the place in a book', () => {
  const both = async () => {
    const iphone = new Phone(true);
    const huawei = new Phone(false);
    const book = iphone.own('h1', 'Số đỏ', { location: 'a', progress: [10, 100], updatedAt: 10 });
    huawei.own('h1', 'Số đỏ', { location: 'a', progress: [10, 100], updatedAt: 10 });
    await iphone.use((env) => sendBook(env, book, ['nas']));
    await huawei.use((env) => syncPositions(env));
    return { iphone, huawei };
  };

  it('follows the reader to the other phone, with the highlights of both', async () => {
    const { iphone, huawei } = await both();
    const noteOf = (id: string) => ({ id, cfi: id, type: 'annotation', updatedAt: 20 }) as never;
    huawei.configs.set('h1', {
      location: 'a',
      progress: [10, 100],
      updatedAt: 10,
      booknotes: [noteOf('huawei')],
    } as BookConfig);
    await iphone.use((env) =>
      pushPosition(env, 'h1', {
        location: 'b',
        progress: [45, 100],
        updatedAt: 30,
        booknotes: [noteOf('iphone')],
      } as BookConfig),
    );
    await huawei.use((env) => syncPositions(env));
    const config = huawei.configs.get('h1')!;
    expect(config).toMatchObject({ location: 'b', progress: [45, 100] });
    expect(config.booknotes!.map(({ id }) => id).sort()).toEqual(['huawei', 'iphone']);
    expect(huawei.library[0]!.progress).toEqual([45, 100]);
  });

  it('is not turned back by a phone that read less long ago', async () => {
    const { iphone, huawei } = await both();
    await iphone.use((env) =>
      pushPosition(env, 'h1', { location: 'b', progress: [45, 100], updatedAt: 30 } as BookConfig),
    );
    await huawei.use((env) =>
      pushPosition(env, 'h1', { location: 'a', progress: [10, 100], updatedAt: 12 } as BookConfig),
    );
    const note = parseNote(world.nas.get('/readestPM/_readestPM/h1.json')!);
    expect(note).toMatchObject({ device: 'iPhone', progress: [45, 100] });
  });

  it('waits for a connection and goes up then', async () => {
    const { iphone } = await both();
    world.up.clear();
    const config = { location: 'c', progress: [80, 100], updatedAt: 90 } as BookConfig;
    iphone.configs.set('h1', config);
    await iphone.use((env) => pushPosition(env, 'h1', config));
    world.up.add('http://away');
    await iphone.use((env) => syncPositions(env));
    const note = parseNote(world.nas.get('/readestPM/_readestPM/h1.json')!);
    expect(note!.progress).toEqual([80, 100]);
    expect(iphone.kept['pmBookStorePending']).toBe('[]');
  });

  it('is offered to a book that is open on the other phone', async () => {
    const { iphone, huawei } = await both();
    await iphone.use((env) =>
      pushPosition(env, 'h1', { location: 'b', progress: [45, 100], updatedAt: 30 } as BookConfig),
    );
    await huawei.use(async (env) => {
      expect(await newerPlace(env, 'h1', 10)).toMatchObject({ device: 'iPhone' });
      expect(await newerPlace(env, 'h1', 40)).toBeNull();
    });
    // Its own place is no news.
    await iphone.use(async (env) => expect(await newerPlace(env, 'h1', 10)).toBeNull());
  });

  it('stays on the phone when the reader turned that off', async () => {
    const { iphone, huawei } = await both();
    useBookStore.getState().change({ rememberPlace: false });
    await iphone.use((env) =>
      pushPosition(env, 'h1', { location: 'b', progress: [45, 100], updatedAt: 30 } as BookConfig),
    );
    await huawei.use((env) => syncPositions(env));
    expect(huawei.configs.get('h1')).toMatchObject({ location: 'a' });
  });
});

describe('a store that was changed by hand', () => {
  it('does not take a new file under an old name for the old book', async () => {
    const phone = new Phone(true);
    const book = phone.own('h1', 'Kiều');
    await phone.use(async (env) => {
      await sendBook(env, book, ['nas']);
      put('/readestPM/Kiều.epub', 'zz|một bản khác hẳn, dài hơn');
      expect((await items(env))[0]).toMatchObject({ note: null, book: null });
    });
  });
  it('passes over notes that are not notes', () => {
    expect(parseNote('{')).toBeNull();
    expect(
      parseNote('{"v":1,"hash":"../x","file":"a","title":"b","book":{"config":{}}}'),
    ).toBeNull();
    const kept = parseNote(
      '{"v":1,"hash":"x","file":"a","title":"b","book":{"config":{"location":"l","viewSettings":{"x":1}}}}',
    );
    expect(kept!.book.config).not.toHaveProperty('viewSettings');
  });
  it('is forgotten with its password', async () => {
    await forgetPlace('nas');
    expect(world.safe.size).toBe(0);
    expect(useBookStore.getState().choices.nas).toBeNull();
  });
});

describe('books that go up by themselves', () => {
  const NOVEL = 'Tiên Nghịch';
  const auto = () => useBookStore.getState().change({ auto: true, autoSince: 0 });
  const waiting = () =>
    autoSendable(useLibraryStore.getState().library).map(({ book }) => book.hash);

  it('stay out once taken out, until sent by hand', async () => {
    const phone = new Phone(true);
    const book = phone.own('h1', 'Bỉ vỏ');
    auto();
    await phone.use(async (env) => {
      expect(waiting()).toEqual(['h1']);
      await sendBook(env, book, ['nas']);
      await removeFromStore('nas', (await items(env))[0]!);
      expect(waiting()).toEqual([]);
      await sendBook(env, book, ['nas']);
      expect(onNas()).toContain('/readestPM/Bỉ vỏ.epub');
      expect(useBookStore.getState().choices.keptOut).toEqual([]);
    });
  });

  it('may go to another store', async () => {
    useBookStore.getState().change({ keptOut: ['nas:meta-Bỉ vỏ', 'drive:x'] });
    await saveNas({ ...ACCOUNT, folder: '/khác' });
    expect(useBookStore.getState().choices.keptOut).toEqual(['drive:x']);
  });

  it('stay out on the other phone too', async () => {
    const iphone = new Phone(true);
    const huawei = new Phone(false);
    const book = iphone.own('h1', 'Bỉ vỏ');
    huawei.own('h1', 'Bỉ vỏ');
    await iphone.use((env) => sendBook(env, book, ['nas']));
    await huawei.use((env) => refreshNotes(env, 'nas'));
    await iphone.use(async (env) => removeFromStore('nas', (await items(env))[0]!));
    useBookStore.getState().change({ keptOut: [] });
    auto();
    await huawei.use(async (env) => {
      await refreshNotes(env, 'nas');
      expect(waiting()).toEqual([]);
    });
  });

  it('go up with new chapters when another phone sent the longer file', async () => {
    const iphone = new Phone(true);
    const huawei = new Phone(false);
    const old = iphone.own('n1', NOVEL);
    huawei.own('n1', NOVEL);
    await iphone.use((env) => sendBook(env, old, ['nas']));
    await huawei.use((env) => refreshNotes(env, 'nas'));
    iphone.library = [];
    const longer = iphone.own('n2', NOVEL);
    await iphone.use((env) => sendBook(env, longer, ['nas']));
    huawei.library = [];
    huawei.own('n3', NOVEL);
    auto();
    await huawei.use(async (env) => {
      await refreshNotes(env, 'nas');
      expect(waiting()).toEqual(['n3']);
    });
  });
});

describe('what another phone wrote', () => {
  const both = async () => {
    const iphone = new Phone(true);
    const huawei = new Phone(false);
    const book = iphone.own('h1', 'Số đỏ', { location: 'a', progress: [10, 100], updatedAt: 10 });
    huawei.own('h1', 'Số đỏ', { location: 'a', progress: [10, 100], updatedAt: 10 });
    await iphone.use((env) => sendBook(env, book, ['nas']));
    await huawei.use((env) => syncPositions(env));
    return { iphone, huawei };
  };
  const further = { location: 'b', progress: [45, 100], updatedAt: 30 } as BookConfig;

  it('is taken over the next time when the phone could not keep it', async () => {
    const { iphone, huawei } = await both();
    await iphone.use((env) => pushPosition(env, 'h1', further));
    const { appService } = huawei.env;
    const save = appService.saveBookConfig;
    appService.saveBookConfig = async () => {
      throw new Error('disk full');
    };
    await huawei.use((env) => syncPositions(env));
    appService.saveBookConfig = save;
    expect(huawei.configs.get('h1')).toMatchObject({ location: 'a' });
    await huawei.use((env) => syncPositions(env));
    expect(huawei.configs.get('h1')).toMatchObject({ location: 'b' });
  });

  it('is taken over once the reader turns that on', async () => {
    const { iphone, huawei } = await both();
    await iphone.use((env) => pushPosition(env, 'h1', further));
    await huawei.use(async (env) => {
      useBookStore.getState().change({ rememberPlace: false });
      await refreshNotes(env, 'nas');
      expect(huawei.configs.get('h1')).toMatchObject({ location: 'a' });
      useBookStore.getState().change({ rememberPlace: true });
      await refreshNotes(env, 'nas');
    });
    expect(huawei.configs.get('h1')).toMatchObject({ location: 'b' });
  });

  it('does not push out what this phone wrote while it was read', async () => {
    const { iphone } = await both();
    await iphone.use(async (env) => {
      const { index } = useBookStore.getState();
      const summary = { ...index.nas['h1']!, hash: 'h9', file: 'Mới.epub', stamp: '' };
      world.onCall = (call) => {
        if (call === 'PROPFIND /readestPM/_readestPM') {
          useBookStore.getState().setIndex('nas', { h9: summary });
        }
      };
      await refreshNotes(env, 'nas');
      expect(Object.keys(useBookStore.getState().index.nas)).toEqual(['h9']);
    });
  });

  it('goes over to a longer file of the novel', async () => {
    const iphone = new Phone(true);
    const huawei = new Phone(false);
    const noteOf = (id: string) => ({ id, cfi: id, type: 'annotation', updatedAt: 20 }) as never;
    const old = iphone.own('n1', 'Tiên Nghịch', { location: 'a', updatedAt: 10 });
    huawei.own('n1', 'Tiên Nghịch', { location: 'a', updatedAt: 10 });
    await iphone.use((env) => sendBook(env, old, ['nas']));
    await huawei.use((env) => refreshNotes(env, 'nas'));
    await huawei.use((env) =>
      pushPosition(env, 'n1', { ...further, booknotes: [noteOf('huawei')] } as BookConfig),
    );
    iphone.library = [];
    const longer = iphone.own('n2', 'Tiên Nghịch', {
      location: 'a',
      progress: [10, 120],
      updatedAt: 10,
      booknotes: [noteOf('iphone')],
    });
    await iphone.use((env) => sendBook(env, longer, ['nas']));
    const note = parseNote(world.nas.get('/readestPM/_readestPM/n2.json')!)!;
    expect(note).toMatchObject({ hash: 'n2', device: 'Android', updatedAt: 30 });
    expect(note.book.config.location).toBe('b');
    expect(note.book.booknotes.map(({ id }) => id).sort()).toEqual(['huawei', 'iphone']);
    // And to this phone the next time it looks.
    await iphone.use((env) => syncPositions(env));
    expect(iphone.configs.get('n2')).toMatchObject({ location: 'b' });
  });
});
