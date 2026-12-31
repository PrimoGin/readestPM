import { configChanged, mergeBookConfig } from '@/services/sync/file/merge';
import { ttsSessionManager } from '@/services/tts/TTSSessionManager';
import { useBookDataStore } from '@/store/bookDataStore';
import { useLibraryStore } from '@/store/libraryStore';
import { useReaderStore } from '@/store/readerStore';
import { useSettingsStore } from '@/store/settingsStore';
import type { Book, BookConfig } from '@/types/book';
import type { AppService } from '@/types/system';
import { EXTS } from '@/libs/document';
import type { EnvConfigType } from '@/services/environment';
import { makeSafeFilename } from '@/utils/misc';
import { moveBookVoice } from '../bookVoices';
import { placeOf } from './accounts';
import {
  buildNote,
  noteName,
  type NoteSummary,
  parseNote,
  type StoreNote,
  summaryOf,
} from './note';
import {
  nameOf,
  type Place,
  type PlaceId,
  pathKey,
  StoreError,
  type StoreFile,
  stemOf,
} from './place';
import { connectedPlaces, keptOutKey, placesWith, useBookStore } from './storeState';

// Books up to the store and down from it, and the place in each book carried
// from phone to phone.

export interface StoreEnv {
  appService: AppService;
  envConfig: EnvConfigType;
}

const READ_AT_ONCE = 5;
const PENDING_KEY = 'pmBookStorePending';
const DEVICE_KEY = 'pmBookStoreDevice';

const inPool = async <T>(items: T[], work: (item: T) => Promise<void>) => {
  const queue = [...items];
  await Promise.all(
    Array.from({ length: Math.min(READ_AT_ONCE, queue.length) }, async () => {
      for (let item = queue.shift(); item !== undefined; item = queue.shift()) await work(item);
    }),
  );
};

export const thisDevice = (appService: AppService): { id: string; name: string } => {
  let id = '';
  try {
    id = localStorage.getItem(DEVICE_KEY) ?? '';
    if (!id) localStorage.setItem(DEVICE_KEY, (id = crypto.randomUUID()));
  } catch {
    id ||= 'phone';
  }
  return { id, name: appService.isIOSApp ? 'iPhone' : 'Android' };
};

// Books whose place could not be sent yet, for want of a connection.
const pending = (): string[] => {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(PENDING_KEY) ?? '[]');
    return Array.isArray(kept) ? kept.filter((hash) => typeof hash === 'string') : [];
  } catch {
    return [];
  }
};
const setPending = (hash: string, on: boolean) => {
  const others = pending().filter((other) => other !== hash);
  try {
    localStorage.setItem(PENDING_KEY, JSON.stringify(on ? [...others, hash] : others));
  } catch {
    // Sent the next time the book is closed.
  }
};

const bookOf = (hash: string): Book | undefined =>
  useLibraryStore.getState().library.find((book) => book.hash === hash && !book.deletedAt);

// Open in the reader, or being read aloud with the reader closed.
const inUse = (hash: string) =>
  Object.keys(useReaderStore.getState().viewStates).some((key) => key.startsWith(`${hash}-`)) ||
  !!ttsSessionManager.getSessionByHash(hash);

/** Puts a note's place, bookmarks and highlights into the book on this phone. */
const applyNote = async ({ appService, envConfig }: StoreEnv, note: StoreNote) => {
  const book = bookOf(note.hash);
  if (!book) return;
  const { settings } = useSettingsStore.getState();
  const config = await appService.loadBookConfig(book, settings);
  const { config: merged } = mergeBookConfig(config, note.book);
  if (!configChanged(config, merged)) return;
  await appService.saveBookConfig(book, merged, settings);
  useBookDataStore.getState().clearBookData(book.hash);
  const latest = bookOf(note.hash);
  if (!latest) return;
  await useLibraryStore.getState().updateBook(envConfig, {
    ...latest,
    progress: merged.progress ?? latest.progress,
    updatedAt: Math.max(latest.updatedAt, merged.updatedAt || 0),
  });
};

const keepOut = (id: PlaceId, notes: NoteSummary[]) => {
  const { choices, change } = useBookStore.getState();
  const keptOut = new Set([...choices.keptOut, ...notes.map((note) => keptOutKey(id, note))]);
  if (keptOut.size > choices.keptOut.length) change({ keptOut: [...keptOut] });
};

const refreshing: Partial<Record<PlaceId, Promise<void>>> = {};

/** Reads the notes that changed since the last time, and takes them over. */
export const refreshNotes = (env: StoreEnv, id: PlaceId): Promise<void> => {
  refreshing[id] ??= (async () => {
    const place = await placeOf(id);
    const { index, choices } = useBookStore.getState();
    const known = index[id];
    const next: Record<string, NoteSummary> = {};
    const files = await place.notes();
    await inPool(files, async (file) => {
      const hash = stemOf(file.path);
      const before = known[hash];
      if (before?.stamp === file.stamp) {
        next[hash] = before;
        return;
      }
      const note = parseNote(await place.read(file));
      if (!note || note.hash !== hash) return;
      // A book being read is asked about by the reader (useStorePosition) and
      // looked at again here once it is closed.
      let later = choices.rememberPlace && inUse(hash);
      if (choices.rememberPlace && !later) {
        await applyNote(env, note).catch((error) => {
          console.warn('Note not taken over', error);
          later = true;
        });
      }
      next[hash] = summaryOf(note, later ? '' : file.stamp);
    });
    // What was written or taken out here meanwhile is newer than what was read.
    const { index: latest, setIndex } = useBookStore.getState();
    for (const hash of new Set([...Object.keys(known), ...Object.keys(latest[id])])) {
      const now = latest[id][hash];
      if (now === known[hash]) continue;
      if (now) next[hash] = now;
      else delete next[hash];
    }
    // Taken out by another phone, not replaced by a longer file of the novel. A
    // note without a stamp was just written and may not be listed yet.
    const listed = new Set(files.map(({ path }) => stemOf(path)));
    const there = new Set(Object.values(next).map((note) => keptOutKey(id, note)));
    keepOut(
      id,
      Object.values(latest[id]).filter(
        (note) => note.stamp && !listed.has(note.hash) && !there.has(keptOutKey(id, note)),
      ),
    );
    setIndex(id, next);
  })().finally(() => {
    delete refreshing[id];
  });
  return refreshing[id]!;
};

export interface StoreItem {
  file: StoreFile;
  note: NoteSummary | null;
  // The copy on this phone.
  book: Book | null;
  // Another file of the same book on this phone, such as a web novel with
  // fewer or more chapters. Downloading replaces it.
  other: Book | null;
}

const isHere = (book: Book) => !!(book.downloadedAt || book.filePath);

export const matchFiles = (
  files: StoreFile[],
  notes: NoteSummary[],
  books: Book[],
): StoreItem[] => {
  const byFile = new Map(notes.map((note) => [pathKey(note.file), note]));
  const here = books.filter((book) => !book.deletedAt && isHere(book));
  const byHash = new Map(here.map((book) => [book.hash, book]));
  const byMeta = new Map(here.map((book) => [book.metaHash, book]));
  return files
    .map((file) => {
      const note = byFile.get(pathKey(file.path)) ?? null;
      // Written over by hand since the note was made: another book now.
      const same = !!note && (!note.size || !file.size || note.size === file.size);
      const book = (same && byHash.get(note.hash)) || null;
      return {
        file,
        note: same ? note : null,
        book,
        other: (!book && note?.metaHash && byMeta.get(note.metaHash)) || null,
      };
    })
    .sort(
      (a, b) =>
        (b.note?.updatedAt ?? 0) - (a.note?.updatedAt ?? 0) ||
        nameOf(a.file.path).localeCompare(nameOf(b.file.path), 'vi', { numeric: true }),
    );
};

export const loadStore = async (env: StoreEnv, id: PlaceId): Promise<StoreFile[]> => {
  const place = await placeOf(id);
  const [files] = await Promise.all([place.books(), refreshNotes(env, id)]);
  return files;
};

export const freeName = (title: string, ext: string, taken: ReadonlySet<string>): string => {
  const base = makeSafeFilename(title).replace(/^[.\s]+/, '') || 'Sách';
  for (let i = 1; ; i++) {
    const name = `${base}${i > 1 ? ` (${i})` : ''}.${ext}`;
    if (!taken.has(pathKey(name))) return name;
  }
};

const sizeOf = async (appService: AppService, book: Book): Promise<number> => {
  const { file } = await appService.loadBookContent(book);
  const { size } = file;
  await (file as File & { close?: () => Promise<void> }).close?.();
  return size;
};

// Returns the older file of the book that had to stay beside the new one.
const sendTo = async (env: StoreEnv, book: Book, id: PlaceId): Promise<string | null> => {
  let left: string | null = null;
  const { appService } = env;
  const { setJob, setIndex } = useBookStore.getState();
  setJob(book.hash, { place: id, kind: 'up', share: 0 });
  try {
    const localPath = await appService.resolveNativeBookFilePath(book);
    if (!localPath) throw new StoreError('missing', 'The book is not on this phone');
    const size = await sizeOf(appService, book);
    const place = await placeOf(id);
    const files = await loadStore(env, id);
    const notes = Object.values(useBookStore.getState().index[id]);
    // The same book, or an earlier file of it: a web novel with new chapters.
    const before =
      notes.find(({ hash }) => hash === book.hash) ??
      notes.find(({ metaHash }) => !!metaHash && metaHash === book.metaHash);
    const ext = localPath.slice(localPath.lastIndexOf('.') + 1).toLowerCase() || EXTS[book.format];
    const title = book.title || book.sourceTitle || book.hash;
    let there = before
      ? files.find(({ path }) => pathKey(path) === pathKey(before.file))
      : undefined;
    let whole = !!there && before?.hash === book.hash && there.size === size;
    if (!there) {
      // Put there by hand under the same name: it need not go up again.
      const plain = freeName(title, ext, new Set());
      const same = files.find(
        (file) => pathKey(file.path) === pathKey(plain) && file.size === size,
      );
      if (same && !notes.some((note) => pathKey(note.file) === pathKey(same.path))) {
        there = same;
        whole = true;
      }
    }
    let lies = there?.path ?? '';
    if (!whole) {
      const free = freeName(title, ext, new Set(files.map(({ path }) => pathKey(path))));
      const onShare = (share: number) => setJob(book.hash, { place: id, kind: 'up', share });
      try {
        lies = await place.upload(localPath, lies || free, there ?? null, onShare);
      } catch (error) {
        if (!there || !(error instanceof StoreError) || error.code !== 'notOurs') throw error;
        // Beside it under a name of its own, so the two are not mixed up.
        lies = await place.upload(localPath, free, null, onShare);
        left = there.path;
      }
    }
    const config = await appService.loadBookConfig(book, useSettingsStore.getState().settings);
    const note = await writeMerged(env, place, book, config, { path: lies, size }, before?.hash);
    if (before && before.hash !== book.hash) await removeNote(place, before.hash);
    const { [before?.hash ?? '']: _old, ...others } = useBookStore.getState().index[id];
    setIndex(id, { ...others, [book.hash]: summaryOf(note, '') });
    const { choices, change } = useBookStore.getState();
    const key = keptOutKey(id, book);
    if (choices.keptOut.includes(key)) {
      change({ keptOut: choices.keptOut.filter((other) => other !== key) });
    }
  } finally {
    setJob(book.hash, null);
  }
  return left;
};

const removeNote = async (place: Place, hash: string) => {
  const file = (await place.notes()).find(({ path }) => nameOf(path) === noteName(hash));
  if (file) await place.remove(file);
};

// Joined with what another phone wrote meanwhile: the later place wins, and
// bookmarks and highlights of both stay. `earlier` is the file of the same book
// that this one replaces: what was written about it goes over.
const writeMerged = async (
  { appService }: StoreEnv,
  place: Place,
  book: Book,
  config: BookConfig,
  file: Pick<StoreFile, 'path' | 'size'>,
  earlier = book.hash,
): Promise<StoreNote> => {
  const remote = parseNote(await place.readNote(noteName(earlier)));
  if (remote) {
    const { config: merged } = mergeBookConfig(config, remote.book);
    const theirs = { ...config, ...remote.book.config, booknotes: remote.book.booknotes };
    const moved = configChanged(theirs as BookConfig, merged);
    if (!moved && remote.file === file.path && remote.hash === book.hash) return remote;
    const note = buildNote(book, merged, file, thisDevice(appService));
    if ((remote.book.config.updatedAt ?? 0) > (config.updatedAt ?? 0)) {
      note.device = remote.device;
      note.deviceId = remote.deviceId;
    }
    await place.writeNote(noteName(book.hash), JSON.stringify(note));
    return note;
  }
  const note = buildNote(book, config, file, thisDevice(appService));
  await place.writeNote(noteName(book.hash), JSON.stringify(note));
  return note;
};

let sendingNow: Promise<unknown> = Promise.resolve();

/**
 * One book after another. Rejects with the first place that failed. Tells of
 * an older file of the book that the app may not replace, see `sendTo`.
 */
export const sendBook = (env: StoreEnv, book: Book, ids: PlaceId[]): Promise<string | null> => {
  const { jobs, setJob } = useBookStore.getState();
  if (jobs[book.hash] || !ids.length) return Promise.resolve(null);
  setJob(book.hash, { place: ids[0]!, kind: 'up', share: 0 });
  const work = async () => {
    let failure: unknown = null;
    let left: string | null = null;
    for (const id of ids) {
      try {
        left = await sendTo(env, bookOf(book.hash) ?? book, id);
      } catch (error) {
        console.warn('Book not sent', id, error);
        failure ??= error;
      }
    }
    setJob(book.hash, null);
    if (failure) throw failure;
    return left;
  };
  const run = sendingNow.then(work, work);
  sendingNow = run.catch(() => {});
  return run;
};

// Saves the library with the book just brought in, as the catalog downloads
// do: a file with the same metadata takes the place of the older one.
const shelve = async (appService: AppService, path: string): Promise<Book> => {
  const snapshot = [...useLibraryStore.getState().library];
  const before = new Map(snapshot.map((book) => [book.hash, book]));
  const count = snapshot.length;
  const book = await appService.importBook(path, snapshot);
  if (!book) throw new StoreError('other', 'The file could not be read as a book');
  const { library, setLibrary } = useLibraryStore.getState();
  const known = new Set(library.map(({ hash }) => hash));
  const retired = new Map(
    snapshot
      .slice(count)
      .filter(({ deletedAt }) => deletedAt)
      .map((old) => [old.hash, old]),
  );
  const merged = [
    ...(known.has(book.hash) ? [] : [book]),
    ...library.map((old) => (!old.deletedAt && retired.get(old.hash)) || old),
    ...[...retired.values()].filter(({ hash }) => !known.has(hash)),
  ];
  setLibrary(merged);
  await appService.saveLibraryBooks(merged);
  for (const hash of retired.keys()) if (!before.has(book.hash)) moveBookVoice(hash, book.hash);
  return book;
};

const DOWNLOAD_DIR = 'pm-store-';

/** Whether this entry of the cache holds a book that is coming down. */
export const isStoreBusy = (name: string) =>
  name.startsWith(DOWNLOAD_DIR) &&
  Object.values(useBookStore.getState().jobs).some(({ kind }) => kind === 'down');

export const downloadBook = async (env: StoreEnv, id: PlaceId, item: StoreItem): Promise<Book> => {
  const { appService } = env;
  const { file } = item;
  const { setJob, setIndex, jobs } = useBookStore.getState();
  if (jobs[file.id]) throw new StoreError('other', 'Already coming down');
  setJob(file.id, { place: id, kind: 'down', share: 0 });
  const folder = `${DOWNLOAD_DIR}${Date.now()}`;
  try {
    const place = await placeOf(id);
    await appService.createDir(folder, 'Cache', true);
    const kept = `${folder}/${makeSafeFilename(nameOf(file.path))}`;
    const localPath = await appService.resolveFilePath(kept, 'Cache');
    await place.download(file, localPath, (share) =>
      setJob(file.id, { place: id, kind: 'down', share }),
    );
    if (file.size) {
      const got = await appService.openFile(kept, 'Cache');
      const { size } = got;
      await (got as File & { close?: () => Promise<void> }).close?.();
      if (size !== file.size) throw new StoreError('offline', `Got ${size} of ${file.size} bytes`);
    }
    const book = await shelve(appService, localPath);

    // The place it was read to, and a note for a book put there by hand. A
    // failure here leaves the book on the shelf all the same.
    try {
      const stored = item.note && parseNote(await place.readNote(noteName(item.note.hash)));
      if (stored && stored.hash === book.hash) await applyNote(env, stored);
      else if (!item.note) {
        const config = await appService.loadBookConfig(book, useSettingsStore.getState().settings);
        const note = await writeMerged(env, place, book, config, file);
        setIndex(id, { ...useBookStore.getState().index[id], [book.hash]: summaryOf(note, '') });
      }
    } catch (error) {
      console.warn('Note of the downloaded book not handled', error);
    }
    return bookOf(book.hash) ?? book;
  } finally {
    setJob(file.id, null);
    await appService.deleteDir(folder, 'Cache', true).catch(() => {});
  }
};

/** Takes the book out of the store; the copy on the phone stays. */
export const removeFromStore = async (id: PlaceId, { file, note }: StoreItem) => {
  const place = await placeOf(id);
  await place.remove(file);
  if (!note) return;
  await removeNote(place, note.hash).catch((error) => console.warn('Note not removed', error));
  const { index, setIndex } = useBookStore.getState();
  const { [note.hash]: _gone, ...others } = index[id];
  setIndex(id, others);
  keepOut(id, [note]);
};

/** Sends the place in one book to every store that holds it. */
export const pushPosition = async (env: StoreEnv, hash: string, config?: BookConfig | null) => {
  const { choices, index } = useBookStore.getState();
  if (!choices.rememberPlace) return;
  const ids = placesWith(hash);
  const book = bookOf(hash);
  if (!ids.length || !book) {
    setPending(hash, false);
    return;
  }
  // Until it is there: the app may be closed at any moment.
  setPending(hash, true);
  const current =
    config ?? (await env.appService.loadBookConfig(book, useSettingsStore.getState().settings));
  let done = true;
  for (const id of ids) {
    try {
      const { file, size } = index[id][hash]!;
      const place = await placeOf(id);
      const note = await writeMerged(env, place, book, current, { path: file, size });
      const latest = useBookStore.getState();
      if (latest.index[id][hash]) {
        // Read once more next time: the stamp the store gave it is not known.
        latest.setIndex(id, { ...latest.index[id], [hash]: summaryOf(note, '') });
      }
    } catch (error) {
      console.warn('Place not sent', id, error);
      done = false;
    }
  }
  if (done) setPending(hash, false);
};

/** What another phone wrote about this book after `since`, or null. */
export const newerPlace = async (
  { appService }: StoreEnv,
  hash: string,
  since: number,
): Promise<StoreNote | null> => {
  if (!useBookStore.getState().choices.rememberPlace) return null;
  const me = thisDevice(appService).id;
  let newest: StoreNote | null = null;
  for (const id of placesWith(hash)) {
    try {
      const note = parseNote(await (await placeOf(id)).readNote(noteName(hash)));
      if (!note || note.deviceId === me || !note.book.config.location) continue;
      const at = note.book.config.updatedAt ?? 0;
      if (at > since && at > (newest?.book.config.updatedAt ?? 0)) newest = note;
    } catch (error) {
      console.warn('Place not read', id, error);
    }
  }
  return newest;
};

/** Both ways for every place: at the start, and when the app is shown again. */
export const syncPositions = async (env: StoreEnv) => {
  const { choices } = useBookStore.getState();
  const ids = connectedPlaces(choices);
  if (!ids.length || !choices.rememberPlace) return;
  for (const hash of pending()) if (!inUse(hash)) await pushPosition(env, hash);
  for (const id of ids) {
    await refreshNotes(env, id).catch((error) => console.warn('Store not read', id, error));
  }
};

/** Books that go up by themselves now, when the reader asked for that. */
export const autoSendable = (books: Book[]): { book: Book; ids: PlaceId[] }[] => {
  const { choices, index, jobs } = useBookStore.getState();
  if (!choices.auto) return [];
  const connected = connectedPlaces(choices);
  return books
    .filter((book) => book.createdAt >= choices.autoSince && !jobs[book.hash])
    .map((book) => ({
      book,
      ids: connected.filter(
        (id) => !index[id][book.hash] && !choices.keptOut.includes(keptOutKey(id, book)),
      ),
    }))
    .filter(({ ids }) => ids.length > 0);
};
