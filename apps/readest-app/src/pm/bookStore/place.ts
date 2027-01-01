import { SUPPORTED_BOOK_EXTS } from '@/services/constants';

// readestPM's own book store: a "readestPM" folder on the reader's NAS or in
// their Google Drive. Books lie in it under their own titles, so files put
// there by hand work the same. `_readestPM` inside holds a small note for each
// book: where it was read to, and its bookmarks and highlights.

export type PlaceId = 'nas' | 'drive';
export const PLACE_IDS: PlaceId[] = ['nas', 'drive'];

export const STORE_FOLDER = 'readestPM';
export const NOTES_FOLDER = '_readestPM';

export interface StoreFile {
  // The path on a NAS, the file's id in Google Drive.
  id: string;
  // Below the store's folder, "Nam Cao/Chí Phèo.epub".
  path: string;
  size?: number;
  // Another value means the file was written again.
  stamp: string;
}

// 0..1
export type OnShare = (share: number) => void;

export interface Place {
  books(): Promise<StoreFile[]>;
  notes(): Promise<StoreFile[]>;
  read(file: StoreFile): Promise<string | null>;
  readNote(name: string): Promise<string | null>;
  writeNote(name: string, text: string): Promise<void>;
  // Over `replaced`, or as a new file at `path`. Returns where it lies. Fails
  // with `notOurs` when `replaced` cannot be written.
  upload(
    localPath: string,
    path: string,
    replaced: StoreFile | null,
    onShare?: OnShare,
  ): Promise<string>;
  // Its bytes from `start` up to, not with, `end`.
  readPart(file: StoreFile, start: number, end: number): Promise<Uint8Array>;
  download(file: StoreFile, localPath: string, onShare?: OnShare): Promise<void>;
  remove(file: StoreFile): Promise<void>;
}

export type StoreErrorCode =
  // The NAS or Google did not answer.
  | 'offline'
  // The name, the password or Google's permission is not accepted.
  | 'auth'
  // The file is no longer there.
  | 'missing'
  // The place answered, but does not allow this.
  | 'refused'
  // The reader put the file there; the app may only read it.
  | 'notOurs'
  | 'other';

export class StoreError extends Error {
  constructor(
    readonly code: StoreErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'StoreError';
  }
}

// The native up- and downloads fail with plain strings.
export const transferError = (error: unknown): StoreError => {
  if (error instanceof StoreError) return error;
  const message = error instanceof Error ? error.message : String(error);
  const status = Number(/status code (\d{3})/.exec(message)?.[1]);
  if (!status) return new StoreError('offline', message);
  return new StoreError(codeOf(status), message);
};

export const codeOf = (status: number): StoreErrorCode =>
  status === 401
    ? 'auth'
    : status === 404
      ? 'missing'
      : status === 403 || status === 405 || status === 507
        ? 'refused'
        : 'other';

export const rangeOf = (start: number, end: number) => ({ Range: `bytes=${start}-${end - 1}` });

// A place that cannot send parts sends the whole file instead: fine for a
// small one, never waited for otherwise.
const MAX_WHOLE = 1024 * 1024;

export const partOf = async (
  response: Response,
  start: number,
  end: number,
): Promise<Uint8Array> => {
  const whole = response.status !== 206;
  if (whole && Number(response.headers.get('content-length') ?? 0) > MAX_WHOLE) {
    await response.body?.cancel().catch(() => {});
    throw new StoreError('other', 'The place sends whole files only');
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  const part = whole ? bytes.slice(start, end) : bytes;
  if (part.length !== end - start) throw new StoreError('offline', 'Part of a file was cut off');
  return part;
};

const EXTS = new Set(SUPPORTED_BOOK_EXTS);

export const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1);
export const stemOf = (path: string) => nameOf(path).replace(/\.[^.]+$/, '');

// The same name typed on a Mac and on a phone differs in how its accents are
// written.
export const pathKey = (path: string) => path.normalize('NFC').toLowerCase();

export const isBookName = (name: string) =>
  !name.startsWith('.') && EXTS.has(name.slice(name.lastIndexOf('.') + 1).toLowerCase());

// A book folder inside the store's folder; not the notes, nor what a NAS keeps
// for itself (@eaDir, #recycle, lost+found).
export const isShelfFolder = (name: string) =>
  name !== NOTES_FOLDER && !/^[.@#$]/.test(name) && name !== 'lost+found';

// How far below the store's folder books are looked for.
export const MAX_DEPTH = 3;
export const MAX_FOLDERS = 80;
