import { fetch as tauriFetch } from '@tauri-apps/plugin-http';
import {
  buildBasicAuthHeader,
  buildRequestUrl,
  checkConnection,
  deleteFile,
  ensureDirectory,
  getFile,
  listDirectory,
  normalizeRootPath,
  putFile,
  type WebDAVConfig,
  type WebDAVEntry,
  WebDAVRequestError,
} from '@/services/sync/providers/webdav/client';
import { tauriDownload, tauriUpload } from '@/utils/transfer';
import {
  codeOf,
  isBookName,
  isShelfFolder,
  MAX_DEPTH,
  MAX_FOLDERS,
  NOTES_FOLDER,
  type OnShare,
  type Place,
  partOf,
  rangeOf,
  StoreError,
  type StoreFile,
  transferError,
} from './place';

// The store on a NAS, over WebDAV. It has an address at home and one for
// outside (Tailscale); whichever answers is used.

export interface NasAccount {
  home: string;
  away: string;
  username: string;
  password: string;
  // The store's folder, "/readestPM".
  folder: string;
}

export type NasAnswer = 'ok' | 'auth' | 'folder' | 'offline' | 'other';

// The home address is used when it answers this quickly.
const HOME_HEAD_START = 1500;
const CHOICE_KEPT_MS = 60_000;
// For a part of a file.
const PART_MS = 30_000;

export const cleanAddress = (text: string): string => {
  const address = text.trim().replace(/\/+$/, '');
  if (!address) return '';
  return /^https?:\/\//i.test(address) ? address : `http://${address}`;
};

const configOf = (account: NasAccount, serverUrl: string): WebDAVConfig => ({
  serverUrl,
  username: account.username,
  password: account.password,
});

const ask = async (account: NasAccount, address: string): Promise<NasAnswer> => {
  const { success, code } = await checkConnection(configOf(account, address), account.folder);
  if (success) return 'ok';
  if (code === 'AUTH_FAILED') return 'auth';
  if (code === 'ROOT_NOT_FOUND') return 'folder';
  return code === 'NETWORK' ? 'offline' : 'other';
};

const isThere = (answer: NasAnswer) => answer === 'ok' || answer === 'folder';

/** The address to use now, or a StoreError when none lets the reader in. */
export const chooseAddress = async (account: NasAccount): Promise<string> => {
  const addresses = [account.home, account.away].filter(Boolean);
  const answers = addresses.map((address) => ask(account, address));
  if (addresses.length > 1) {
    const early = await Promise.race([
      answers[0]!,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), HOME_HEAD_START)),
    ]);
    if (early && isThere(early)) return addresses[0]!;
    if (isThere(await answers[1]!)) return addresses[1]!;
  }
  const given = await Promise.all(answers);
  const index = given.findIndex(isThere);
  if (index >= 0) return addresses[index]!;
  if (given.includes('auth')) throw new StoreError('auth', 'NAS: name or password not accepted');
  throw new StoreError(given.includes('other') ? 'other' : 'offline', 'NAS: no answer');
};

const nasError = (error: unknown): StoreError => {
  if (error instanceof StoreError) return error;
  if (error instanceof WebDAVRequestError) {
    if (error.code === 'NETWORK') return new StoreError('offline', error.message);
    // Signed in, but not allowed to write there.
    return new StoreError(error.status ? codeOf(error.status) : 'offline', error.message);
  }
  return transferError(error);
};

const foldersAbove = (path: string): string[] => {
  const parts = path.split('/').filter(Boolean);
  return parts.map((_, i) => `/${parts.slice(0, i + 1).join('/')}`);
};

export class NasPlace implements Place {
  private chosen: { address: string; at: number } | null = null;
  private choosing: Promise<string> | null = null;
  private made = false;
  private readonly root: string;

  constructor(private readonly account: NasAccount) {
    this.root = normalizeRootPath(account.folder);
  }

  private async address(): Promise<string> {
    if (this.chosen && Date.now() - this.chosen.at < CHOICE_KEPT_MS) return this.chosen.address;
    this.choosing ??= chooseAddress(this.account).finally(() => {
      this.choosing = null;
    });
    const address = await this.choosing;
    this.chosen = { address, at: Date.now() };
    return address;
  }

  // Tried once more over the other address when the phone left home meanwhile.
  private async run<T>(work: (config: WebDAVConfig) => Promise<T>): Promise<T> {
    const address = await this.address();
    try {
      return await work(configOf(this.account, address));
    } catch (error) {
      const failure = nasError(error);
      if (failure.code !== 'offline') throw failure;
      this.chosen = null;
      const other = await this.address();
      if (other === address) throw failure;
      try {
        return await work(configOf(this.account, other));
      } catch (again) {
        throw nasError(again);
      }
    }
  }

  private at(path: string) {
    return `${this.root === '/' ? '' : this.root}/${path}`;
  }

  private toFile = ({ path, size, lastModified }: WebDAVEntry): StoreFile => ({
    id: path,
    path: path.slice(this.root === '/' ? 1 : this.root.length + 1),
    size,
    stamp: `${lastModified ?? ''}|${size ?? ''}`,
  });

  private async listOrNone(config: WebDAVConfig, path: string): Promise<WebDAVEntry[]> {
    try {
      return await listDirectory(config, path);
    } catch (error) {
      if (error instanceof WebDAVRequestError && error.code === 'NOT_FOUND') return [];
      throw error;
    }
  }

  private async makeFolders(config: WebDAVConfig) {
    if (this.made) return;
    const notes = this.at(NOTES_FOLDER);
    try {
      await listDirectory(config, notes);
    } catch (error) {
      if (!(error instanceof WebDAVRequestError) || error.code !== 'NOT_FOUND') throw error;
      // Only what is missing: some servers refuse to make a folder that a
      // reader without rights above it can see.
      const missing: string[] = [];
      for (const folder of foldersAbove(notes).reverse()) {
        const { success } = await checkConnection(config, folder);
        if (success) break;
        missing.unshift(folder);
      }
      await ensureDirectory(config, missing);
    }
    this.made = true;
  }

  books(): Promise<StoreFile[]> {
    return this.run(async (config) => {
      const found: StoreFile[] = [];
      let folders = [this.root];
      let seen = 0;
      for (let depth = 0; depth <= MAX_DEPTH && folders.length; depth++) {
        const next: string[] = [];
        for (const folder of folders) {
          if (++seen > MAX_FOLDERS) break;
          for (const entry of await this.listOrNone(config, folder)) {
            if (entry.isDirectory) {
              if (isShelfFolder(entry.name)) next.push(entry.path);
            } else if (isBookName(entry.name)) {
              found.push(this.toFile(entry));
            }
          }
        }
        folders = next;
      }
      return found;
    });
  }

  notes(): Promise<StoreFile[]> {
    return this.run(async (config) =>
      (await this.listOrNone(config, this.at(NOTES_FOLDER)))
        .filter(({ isDirectory, name }) => !isDirectory && name.endsWith('.json'))
        .map(this.toFile),
    );
  }

  read(file: StoreFile) {
    return this.run((config) => getFile(config, file.id));
  }

  readNote(name: string) {
    return this.run((config) => getFile(config, this.at(`${NOTES_FOLDER}/${name}`)));
  }

  writeNote(name: string, text: string) {
    return this.run(async (config) => {
      await this.makeFolders(config);
      await putFile(config, this.at(`${NOTES_FOLDER}/${name}`), text);
    });
  }

  private headers(): Record<string, string> {
    return { Authorization: buildBasicAuthHeader(this.account.username, this.account.password) };
  }

  upload(localPath: string, path: string, _replaced: StoreFile | null, onShare?: OnShare) {
    return this.run(async (config) => {
      await this.makeFolders(config);
      const send = (to: string) =>
        tauriUpload(
          buildRequestUrl(config.serverUrl, to),
          localPath,
          'PUT',
          ({ progress, total }) => total > 0 && onShare?.(progress / total),
          this.headers() as unknown as Map<string, string>,
        );
      // Sent beside the notes first, so a cut connection leaves no half book
      // on the shelf.
      const part = this.at(`${NOTES_FOLDER}/${Date.now()}.part`);
      const target = this.at(path);
      try {
        await send(part);
        const moved = await tauriFetch(buildRequestUrl(config.serverUrl, part), {
          method: 'MOVE',
          headers: {
            ...this.headers(),
            Destination: buildRequestUrl(config.serverUrl, target),
            Overwrite: 'T',
          },
        });
        if (moved.ok) return path;
      } catch (error) {
        await deleteFile(config, part).catch(() => {});
        throw error;
      }
      // A NAS that cannot move files gets the book in place.
      await deleteFile(config, part).catch(() => {});
      await send(target);
      return path;
    });
  }

  readPart(file: StoreFile, start: number, end: number) {
    return this.run(async (config) => {
      const response = await tauriFetch(buildRequestUrl(config.serverUrl, file.id), {
        headers: { ...this.headers(), ...rangeOf(start, end) },
        signal: AbortSignal.timeout(PART_MS),
      });
      if (!response.ok) {
        throw new StoreError(codeOf(response.status), `NAS ${response.status}`);
      }
      return partOf(response, start, end);
    });
  }

  download(file: StoreFile, localPath: string, onShare?: OnShare) {
    return this.run(async (config) => {
      await tauriDownload(
        buildRequestUrl(config.serverUrl, file.id),
        localPath,
        ({ progress, total }) => {
          const whole = total || file.size || 0;
          if (whole > 0) onShare?.(Math.min(1, progress / whole));
        },
        this.headers(),
        undefined,
        true,
      );
    });
  }

  remove(file: StoreFile) {
    return this.run((config) => deleteFile(config, file.id));
  }
}

/** What each address says; the folder is made and written to where one is ok. */
export const tryNas = async (
  account: NasAccount,
): Promise<{ home: NasAnswer | null; away: NasAnswer | null; writes: boolean }> => {
  const [home, away] = await Promise.all(
    [account.home, account.away].map((address) => (address ? ask(account, address) : null)),
  );
  let writes = false;
  if ((home && isThere(home)) || (away && isThere(away))) {
    const place = new NasPlace(account);
    const name = `thu-${Date.now()}.txt`;
    try {
      await place.writeNote(name, 'readestPM');
      writes = (await place.readNote(name)) === 'readestPM';
      await place.remove({
        id: `${normalizeRootPath(account.folder).replace(/^\/$/, '')}/${NOTES_FOLDER}/${name}`,
        path: name,
        stamp: '',
      });
    } catch (error) {
      console.warn('NAS not written to', error);
    }
  }
  return { home: home ?? null, away: away ?? null, writes };
};
