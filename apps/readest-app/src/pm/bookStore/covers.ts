import type { AppService } from '@/types/system';
import { md5 } from 'js-md5';
import { placeOf } from './accounts';
import { findCover } from './epubCover';
import { type PlaceId, StoreError, type StoreFile } from './place';

// Small covers of the books in the store, kept in the phone's cache once
// fetched. An empty file there means that the book has none.

export const STORE_COVERS_DIR = 'store-covers';
const AT_ONCE = 3;
// How long a place that does not answer is left alone.
const REST_MS = 30_000;
// Three dots for each of the row's 52 by 74.
const WIDTH = 156;
const HEIGHT = 222;

type Shrink = (cover: Blob) => Promise<ArrayBuffer>;

/** Cut to the row's shape, as a JPEG of some ten kilobytes. */
const shrinkCover: Shrink = async (cover) => {
  const url = URL.createObjectURL(cover);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const wide = image.naturalWidth || WIDTH;
    const high = image.naturalHeight || HEIGHT;
    const scale = Math.max(WIDTH / wide, HEIGHT / high);
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#fff';
    context.fillRect(0, 0, WIDTH, HEIGHT);
    context.imageSmoothingQuality = 'high';
    context.drawImage(
      image,
      (WIDTH - wide * scale) / 2,
      (HEIGHT - high * scale) / 2,
      wide * scale,
      high * scale,
    );
    const small = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.82),
    );
    if (!small) throw new Error('No picture came out');
    return await small.arrayBuffer();
  } finally {
    URL.revokeObjectURL(url);
  }
};

// Settled since the app opened; null for a book without one.
const seen = new Map<string, string | null>();
const restUntil: Partial<Record<PlaceId, number>> = {};

interface Task {
  key: string;
  run(): Promise<string | null>;
  onDone(url: string | null): void;
}
const waiting: Task[] = [];
let running = 0;

const fetchCover = async (
  place: PlaceId,
  file: StoreFile,
  shrink: Shrink,
): Promise<ArrayBuffer> => {
  const from = await placeOf(place);
  let failure: StoreError | null = null;
  try {
    const cover = await findCover(file.size!, async (start, end) => {
      try {
        return await from.readPart(file, start, end);
      } catch (error) {
        failure = error instanceof StoreError ? error : new StoreError('offline', String(error));
        throw failure;
      }
    });
    if (cover) return await shrink(cover);
  } catch (error) {
    if (failure) throw failure;
    console.info('No cover in', file.path, error);
  }
  return new ArrayBuffer(0);
};

const coverOf = async (
  appService: AppService,
  place: PlaceId,
  file: StoreFile,
  key: string,
  shrink: Shrink,
): Promise<string | null> => {
  const path = `${STORE_COVERS_DIR}/${key}.jpg`;
  let data = (await appService
    .readFile(path, 'Cache', 'binary')
    .catch(() => null)) as ArrayBuffer | null;
  if (!data) {
    if ((restUntil[place] ?? 0) > Date.now()) return null;
    try {
      data = await fetchCover(place, file, shrink);
    } catch (error) {
      console.warn('Cover not fetched', file.path, error);
      const code = error instanceof StoreError ? error.code : 'other';
      if (code === 'offline' || code === 'auth') restUntil[place] = Date.now() + REST_MS;
      // Nothing to gain from this file until the app opens again.
      else seen.set(key, null);
      return null;
    }
    try {
      await appService.createDir(STORE_COVERS_DIR, 'Cache', true);
      await appService.writeFile(path, 'Cache', data);
    } catch (error) {
      console.warn('Cover not kept', error);
    }
  }
  const url = data.byteLength
    ? URL.createObjectURL(new Blob([data], { type: 'image/jpeg' }))
    : null;
  seen.set(key, url);
  return url;
};

const next = () => {
  while (running < AT_ONCE && waiting.length) {
    // The row that came into view last is the one looked at.
    const task = waiting.pop()!;
    running++;
    void (async () => {
      const url = seen.has(task.key)
        ? seen.get(task.key)!
        : await task.run().catch((error) => {
            console.warn('Cover not shown', error);
            return null;
          });
      running--;
      task.onDone(url);
      next();
    })();
  }
};

const keyOf = (place: PlaceId, file: StoreFile) => md5(`${place}|${file.id}|${file.stamp}`);

/** A cover already settled, `undefined` when it was not asked for yet. */
export const coverSeen = (place: PlaceId, file: StoreFile) => seen.get(keyOf(place, file));

/** Asks for the cover of a book in the store; the returned function takes it back. */
export const askCover = (
  appService: AppService,
  place: PlaceId,
  file: StoreFile,
  onDone: (url: string | null) => void,
  shrink: Shrink = shrinkCover,
): (() => void) => {
  if (!file.size || !/\.epub$/i.test(file.path)) {
    onDone(null);
    return () => {};
  }
  let wanted = true;
  const key = keyOf(place, file);
  const task: Task = {
    key,
    run: () => coverOf(appService, place, file, key, shrink),
    onDone: (url) => wanted && onDone(url),
  };
  waiting.push(task);
  // After the other rows of this moment have asked or gone by.
  queueMicrotask(next);
  return () => {
    wanted = false;
    const at = waiting.indexOf(task);
    if (at >= 0) waiting.splice(at, 1);
  };
};

/** For tests: as if the app had just opened. */
export const forgetCoversSeen = () => {
  seen.clear();
  for (const place of Object.keys(restUntil) as PlaceId[]) delete restUntil[place];
};
