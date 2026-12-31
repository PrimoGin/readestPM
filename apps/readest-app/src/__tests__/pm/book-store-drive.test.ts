import { beforeEach, describe, expect, it, vi } from 'vitest';

// readestPM: the store in Google Drive, with Drive played in memory.

interface Item {
  id: string;
  name: string;
  mimeType: string;
  parents: string[];
  body: string;
  own: boolean;
  trashed: boolean;
  time: number;
}
const drive = vi.hoisted(() => ({
  items: new Map<string, unknown>(),
  sessions: new Map<string, { id?: string; name?: string; parents?: string[] }>(),
  count: 0,
  busy: 0,
}));
const items = drive.items as Map<string, Item>;
const FOLDER = 'application/vnd.google-apps.folder';

const add = (item: Partial<Item>): Item => {
  const id = `id${++drive.count}`;
  const made = {
    id,
    name: '',
    mimeType: 'application/octet-stream',
    parents: ['root'],
    body: '',
    own: true,
    trashed: false,
    time: drive.count,
    ...item,
  };
  items.set(id, made);
  return made;
};
const json = (value: unknown, init?: ResponseInit) => new Response(JSON.stringify(value), init);

// What drive.file and drive.readonly allow: read all, write one's own.
const google = async (url: string, init: RequestInit = {}): Promise<Response> => {
  const { pathname, searchParams } = new URL(url);
  const method = init.method ?? 'GET';
  if (new Headers(init.headers).get('authorization') !== 'Bearer token')
    return json({}, { status: 401 });
  if (drive.busy > 0) {
    drive.busy--;
    return json({ error: { errors: [{ reason: 'userRateLimitExceeded' }] } }, { status: 403 });
  }
  const id = /files\/([^/?]+)/.exec(pathname)?.[1];
  const item = id ? items.get(id) : undefined;
  if (id && (!item || (item.trashed && method !== 'GET'))) return json({}, { status: 404 });
  if (item && method === 'PATCH' && !item.own) return json({}, { status: 403 });

  if (pathname.startsWith('/upload')) {
    const kind = searchParams.get('uploadType');
    if (kind === 'resumable') {
      const address = `https://up/${++drive.count}`;
      drive.sessions.set(address, { id, ...JSON.parse(String(init.body)) });
      return json({}, { headers: { location: address } });
    }
    if (kind === 'media') {
      item!.body = String(init.body);
      item!.time = ++drive.count;
      return json({ id });
    }
    const parts = String(init.body).split(/--readestpm-[\w-]+(?:--)?/);
    const read = (part: string) => part.slice(part.indexOf('\r\n\r\n') + 4, -2);
    const { name, parents } = JSON.parse(read(parts[1]!));
    if (parents.some((parent: string) => !items.get(parent)?.own || items.get(parent)?.trashed)) {
      return json({}, { status: 404 });
    }
    return json({ id: add({ name, parents, body: read(parts[2]!) }).id });
  }
  if (id && method === 'PATCH') {
    Object.assign(item!, JSON.parse(String(init.body)));
    return json({ id });
  }
  if (id) return new Response(item!.body);
  if (method === 'POST') {
    const { name, mimeType, parents } = JSON.parse(String(init.body));
    return json({ id: add({ name, mimeType, parents: parents ?? ['root'] }).id });
  }
  const q = searchParams.get('q')!;
  const name = /name = '((?:[^'\\]|\\.)*)'/.exec(q)?.[1];
  const parent = /'([^']+)' in parents/.exec(q)?.[1];
  const files = [...items.values()]
    .filter((file) => !file.trashed)
    .filter((file) => !name || file.name === name)
    .filter((file) => !parent || file.parents.includes(parent))
    .filter((file) => !q.includes(`mimeType = '${FOLDER}'`) || file.mimeType === FOLDER)
    .map((file) => ({
      id: file.id,
      name: file.name,
      mimeType: file.mimeType,
      size: file.mimeType === FOLDER ? undefined : String(file.body.length),
      modifiedTime: String(file.time).padStart(8, '0'),
      isAppAuthorized: file.own,
    }));
  return json({ files });
};

vi.mock('@/utils/transfer', async (original) => ({
  ...(await original<object>()),
  tauriUpload: async (address: string, path: string) => {
    const { id, name, parents } = drive.sessions.get(address)!;
    if (id) (items.get(id) as Item).body = path;
    else add({ name, parents, body: path });
    return '';
  },
}));

import { DrivePlace, withSecret } from '@/pm/bookStore/drive';

const place = () => new DrivePlace(google, async () => 'token');
const inFolder = (parent: string) =>
  [...items.values()].filter((item) => item.parents.includes(parent) && !item.trashed);

beforeEach(() => {
  items.clear();
  drive.sessions.clear();
  drive.count = 0;
  drive.busy = 0;
});

describe('the store in Google Drive', () => {
  it('makes its folder once and keeps a note in it', async () => {
    const phone = place();
    await phone.writeNote('h1.json', '{"a":"Chí Phèo"}');
    await phone.writeNote('h1.json', '{"a":2}');
    expect(await place().readNote('h1.json')).toBe('{"a":2}');
    expect(await place().readNote('h2.json')).toBeNull();
    expect([...items.values()].map(({ name }) => name)).toEqual([
      'readestPM',
      '_readestPM',
      'h1.json',
    ]);
  });

  it('shows what the reader put there, and also in a folder of theirs with that name', async () => {
    const theirs = add({ name: 'readestPM', mimeType: FOLDER, own: false });
    const phone = place();
    await phone.upload('/books/a.epub', 'Số đỏ.epub', null);
    const own = [...items.values()].find((item) => item.own && item.name === 'readestPM')!;
    add({ name: 'Kiều.epub', parents: [theirs.id], own: false, body: 'x' });
    const folder = add({ name: 'Nam Cao', mimeType: FOLDER, parents: [own.id], own: false });
    add({ name: 'Lão Hạc.pdf', parents: [folder.id], own: false });
    add({ name: 'ảnh.jpg', parents: [own.id], own: false });
    add({ name: 'Ngoài.epub' });
    expect((await phone.books()).map(({ path }) => path).sort()).toEqual([
      'Kiều.epub',
      'Nam Cao/Lão Hạc.pdf',
      'Số đỏ.epub',
    ]);
  });

  it('writes over its own file, and says when it may not change one', async () => {
    const phone = place();
    await phone.upload('/books/1.epub', 'Kiều.epub', null);
    const [mine] = await phone.books();
    expect(await phone.upload('/books/2.epub', 'Kiều.epub', mine!)).toBe('Kiều.epub');
    expect(await phone.books()).toHaveLength(1);
    expect(items.get(mine!.id)!.body).toBe('/books/2.epub');

    items.get(mine!.id)!.own = false;
    await expect(phone.upload('/books/3.epub', 'Kiều.epub', mine!)).rejects.toMatchObject({
      code: 'notOurs',
    });
    await expect(phone.remove(mine!)).rejects.toMatchObject({ code: 'notOurs' });
    expect(await phone.books()).toHaveLength(1);
  });

  it('makes the folder again when the reader threw it away', async () => {
    const phone = place();
    await phone.writeNote('h1.json', '1');
    for (const item of items.values()) item.trashed = true;
    await phone.writeNote('h1.json', '2');
    const live = [...items.values()].filter((item) => !item.trashed);
    expect(live.map(({ name }) => name)).toEqual(['readestPM', '_readestPM', 'h1.json']);
  });

  it('asks again when Google is busy, and puts removed files into the bin', async () => {
    vi.useFakeTimers();
    const phone = place();
    drive.busy = 2;
    const sent = phone.upload('/books/1.epub', 'Kiều.epub', null);
    await vi.runAllTimersAsync();
    await sent;
    vi.useRealTimers();
    const [file] = await phone.books();
    await phone.remove(file!);
    expect(items.get(file!.id)!.trashed).toBe(true);
    expect(await phone.books()).toEqual([]);
  });

  it('counts the later of two notes made at once', async () => {
    const phone = place();
    await phone.writeNote('h1.json', 'first');
    const notes = [...items.values()].find(({ name }) => name === '_readestPM')!;
    add({ name: 'h1.json', parents: [notes.id], body: 'second' });
    expect(inFolder(notes.id)).toHaveLength(2);
    expect(await place().readNote('h1.json')).toBe('second');
  });
});

describe('the sign-in on Android', () => {
  it('is renewed with the secret, which goes nowhere else', async () => {
    const sent: [string, unknown][] = [];
    const send = withSecret(async (url, init) => {
      sent.push([url, init.body]);
      return new Response('{}');
    }, 'a+b');
    await send('https://oauth2.googleapis.com/token', { body: 'grant_type=refresh_token' });
    await send('https://www.googleapis.com/drive/v3/files', { body: 'x' });
    expect(sent).toEqual([
      ['https://oauth2.googleapis.com/token', 'grant_type=refresh_token&client_secret=a%2Bb'],
      ['https://www.googleapis.com/drive/v3/files', 'x'],
    ]);
  });
});
