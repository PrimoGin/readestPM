import { fetch as tauriFetch } from '@tauri-apps/plugin-http';
import { type as osType } from '@tauri-apps/plugin-os';
import { FileSyncError } from '@/services/sync/file/provider';
import {
  createGoogleDriveAuth,
  resolveGoogleAccountLabel,
} from '@/services/sync/providers/gdrive/googleDriveAuth';
import {
  buildGoogleOAuthConfig,
  GOOGLE_TOKEN_ENDPOINT,
} from '@/services/sync/providers/gdrive/googleOAuthConfig';
import { createKeychainTokenPersistence } from '@/services/sync/providers/oauth/keychainTokenStore';
import { runIosOAuth } from '@/services/sync/providers/oauth/oauthIos';
import type { PersistedOAuth } from '@/services/sync/providers/oauth/persistedOAuth';
import {
  exchangeCode,
  type FetchFn,
  TokenEndpointError,
  type TokenSet,
} from '@/services/sync/providers/oauth/tokenEndpoint';
import { tauriDownload, tauriUpload } from '@/utils/transfer';
import { DRIVE_SCOPES, forgetSignIn, PASTE_REDIRECT } from './driveSignIn';
import { GOOGLE_CLIENT_ID, GOOGLE_PASTE_CLIENT_ID, GOOGLE_PASTE_SECRET } from './googleClient';
import {
  codeOf,
  isBookName,
  isShelfFolder,
  MAX_DEPTH,
  MAX_FOLDERS,
  NOTES_FOLDER,
  nameOf,
  type OnShare,
  type Place,
  partOf,
  rangeOf,
  STORE_FOLDER,
  StoreError,
  type StoreFile,
  transferError,
} from './place';

// The store in Google Drive. The app may write only files it made; reading is
// wider, so books the reader puts into the folder themselves show too.

const TOKEN_KEY = 'pm_book_store_drive';
const FILES = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const FOLDER = 'application/vnd.google-apps.folder';
const FIELDS = 'id,name,mimeType,size,modifiedTime,isAppAuthorized';
// Waits before asking again when Google says "too many at once".
const RETRY_AFTER_MS = [800, 2500];

const nativeFetch = tauriFetch as unknown as FetchFn;

interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  isAppAuthorized?: boolean;
}

const persistence = async () => {
  const kept = await createKeychainTokenPersistence(TOKEN_KEY, 'Google Drive');
  if (!kept) throw new StoreError('other', 'No safe place for the Google sign-in on this phone');
  return kept;
};

const ANSWER_MS = 30_000;
const inTime = <T>(work: Promise<T>, what: string): Promise<T> => {
  let timer: ReturnType<typeof setTimeout>;
  return Promise.race([
    work,
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new StoreError('offline', `${what}: no answer`)), ANSWER_MS);
    }),
  ]).finally(() => clearTimeout(timer));
};

const signInFetch: FetchFn = (url, init) => inTime(nativeFetch(url, init), 'Google sign-in');

// Keeps the sign-in; returns the account's address.
const keepSignIn = async (tokens: TokenSet): Promise<string> => {
  await inTime((await persistence()).save(tokens), 'Keeping the sign-in');
  return (await resolveGoogleAccountLabel(tokens.accessToken, signInFetch).catch(() => null)) ?? '';
};

/**
 * iPhone: Google's own sign-in page over the app, then the account's address.
 */
export const connectDrive = async (): Promise<string> => {
  await persistence();
  const config = buildGoogleOAuthConfig(GOOGLE_CLIENT_ID, DRIVE_SCOPES.join(' '));
  return keepSignIn(await runIosOAuth(config, signInFetch));
};

/** Android: with the code from the address the reader pasted. */
export const connectDriveWithCode = async (code: string, verifier: string): Promise<string> => {
  await persistence();
  const tokens = await exchangeCode(
    {
      code,
      verifier,
      clientId: GOOGLE_PASTE_CLIENT_ID,
      clientSecret: GOOGLE_PASTE_SECRET,
      redirectUri: PASTE_REDIRECT,
      tokenEndpoint: GOOGLE_TOKEN_ENDPOINT,
    },
    signInFetch,
  );
  const account = await keepSignIn(tokens);
  forgetSignIn();
  return account;
};

// Google wants the desktop client's secret when a sign-in is renewed too.
export const withSecret =
  (fetchFn: FetchFn, secret: string): FetchFn =>
  (url, init) =>
    url === GOOGLE_TOKEN_ENDPOINT
      ? fetchFn(url, { ...init, body: `${init.body}&client_secret=${encodeURIComponent(secret)}` })
      : fetchFn(url, init);

export const disconnectDrive = async () => {
  await (await persistence()).clear();
};

// Google lets the app change only the files it made.
const notOurs = (error: unknown) =>
  error instanceof StoreError && error.code === 'refused'
    ? new StoreError('notOurs', error.message)
    : error;

const quoted = (text: string) => text.replace(/\\/g, '\\\\').replace(/'/g, "\\'");

export class DrivePlace implements Place {
  private auth: PersistedOAuth | null = null;
  // Every folder of the store's name; the first is the app's own.
  private roots: Promise<string[]> | null = null;
  private notesFolder: Promise<string> | null = null;
  private readonly noteIds = new Map<string, string>();

  constructor(
    private readonly fetchFn: FetchFn = nativeFetch,
    private readonly tokenOf?: () => Promise<string>,
  ) {}

  private async token(): Promise<string> {
    if (this.tokenOf) return this.tokenOf();
    const pasted = osType() === 'android';
    this.auth ??= createGoogleDriveAuth({
      clientId: pasted ? GOOGLE_PASTE_CLIENT_ID : GOOGLE_CLIENT_ID,
      fetchFn: pasted ? withSecret(this.fetchFn, GOOGLE_PASTE_SECRET) : this.fetchFn,
      persistence: await persistence(),
    });
    try {
      return await this.auth.getAccessToken();
    } catch (error) {
      if (error instanceof StoreError) throw error;
      const refused =
        (error instanceof FileSyncError && error.code === 'AUTH_FAILED') ||
        (error instanceof TokenEndpointError && error.status < 500);
      throw new StoreError(refused ? 'auth' : 'offline', String(error));
    }
  }

  private async call(url: string, init: RequestInit = {}): Promise<Response> {
    for (let turn = 0; ; turn++) {
      const token = await this.token();
      let response: Response;
      try {
        response = await this.fetchFn(url, {
          ...init,
          headers: { ...(init.headers as object), Authorization: `Bearer ${token}` },
        });
      } catch (error) {
        throw new StoreError('offline', String(error));
      }
      if (response.ok) return response;
      const body = await response.text().catch(() => '');
      const busy =
        response.status === 429 || response.status >= 500 || /rateLimitExceeded/i.test(body);
      if (busy && turn < RETRY_AFTER_MS.length) {
        await new Promise((resolve) => setTimeout(resolve, RETRY_AFTER_MS[turn]));
        continue;
      }
      throw new StoreError(codeOf(response.status), `Google Drive ${response.status}: ${body}`);
    }
  }

  private async search(query: string): Promise<DriveFile[]> {
    const found: DriveFile[] = [];
    let page = '';
    do {
      const params = new URLSearchParams({
        q: `${query} and trashed = false`,
        fields: `nextPageToken,files(${FIELDS})`,
        pageSize: '1000',
        orderBy: 'createdTime',
      });
      if (page) params.set('pageToken', page);
      const answer = (await (await this.call(`${FILES}?${params}`)).json()) as {
        files?: DriveFile[];
        nextPageToken?: string;
      };
      found.push(...(answer.files ?? []));
      page = answer.nextPageToken ?? '';
    } while (page);
    return found;
  }

  private async makeFolder(name: string, parent?: string): Promise<string> {
    const response = await this.call(`${FILES}?fields=id`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, mimeType: FOLDER, ...(parent && { parents: [parent] }) }),
    });
    return ((await response.json()) as { id: string }).id;
  }

  private folders(): Promise<string[]> {
    this.roots ??= (async () => {
      const found = await this.search(
        `name = '${quoted(STORE_FOLDER)}' and mimeType = '${FOLDER}' and 'me' in owners`,
      );
      const own = found.find(({ isAppAuthorized }) => isAppAuthorized);
      const first = own?.id ?? (await this.makeFolder(STORE_FOLDER));
      return [first, ...found.map(({ id }) => id).filter((id) => id !== first)];
    })().catch((error) => {
      this.roots = null;
      throw error;
    });
    return this.roots;
  }

  private notesIn(): Promise<string> {
    this.notesFolder ??= (async () => {
      const [own] = await this.folders();
      const [there] = await this.search(
        `name = '${NOTES_FOLDER}' and mimeType = '${FOLDER}' and '${own}' in parents`,
      );
      return there?.id ?? (await this.makeFolder(NOTES_FOLDER, own));
    })().catch((error) => {
      this.notesFolder = null;
      throw error;
    });
    return this.notesFolder;
  }

  // A folder thrown away in Drive meanwhile is looked for, or made, again.
  private async anew<T>(work: () => Promise<T>): Promise<T> {
    const known = !!this.roots;
    try {
      return await work();
    } catch (error) {
      if (!known || !(error instanceof StoreError) || error.code !== 'missing') throw error;
      this.roots = null;
      this.notesFolder = null;
      this.noteIds.clear();
      return work();
    }
  }

  private toFile = (file: DriveFile, path: string): StoreFile => ({
    id: file.id,
    path,
    size: file.size === undefined ? undefined : Number(file.size),
    stamp: `${file.modifiedTime ?? ''}|${file.size ?? ''}`,
  });

  async books(): Promise<StoreFile[]> {
    // Asked for afresh, so a folder the reader has just made shows.
    this.roots = null;
    const found: StoreFile[] = [];
    let folders = (await this.folders()).map((id) => ({ id, path: '' }));
    let seen = 0;
    for (let depth = 0; depth <= MAX_DEPTH && folders.length; depth++) {
      const next: typeof folders = [];
      for (const folder of folders) {
        if (++seen > MAX_FOLDERS) break;
        for (const file of await this.search(`'${folder.id}' in parents`)) {
          const path = `${folder.path}${file.name}`;
          if (file.mimeType === FOLDER) {
            if (isShelfFolder(file.name)) next.push({ id: file.id, path: `${path}/` });
          } else if (isBookName(file.name)) {
            found.push(this.toFile(file, path));
          }
        }
      }
      folders = next;
    }
    return found;
  }

  notes(): Promise<StoreFile[]> {
    return this.anew(async () => {
      const files = await this.search(`'${await this.notesIn()}' in parents`);
      // Two phones may have made the same note at once: the later one counts.
      const latest = new Map<string, DriveFile>();
      for (const file of files) {
        const other = latest.get(file.name);
        if (!other || (file.modifiedTime ?? '') > (other.modifiedTime ?? '')) {
          latest.set(file.name, file);
        }
      }
      this.noteIds.clear();
      for (const { name, id } of latest.values()) this.noteIds.set(name, id);
      return [...latest.values()]
        .filter(({ name }) => name.endsWith('.json'))
        .map((file) => this.toFile(file, `${NOTES_FOLDER}/${file.name}`));
    });
  }

  async read(file: StoreFile): Promise<string | null> {
    try {
      return await (await this.call(`${FILES}/${file.id}?alt=media`)).text();
    } catch (error) {
      if (error instanceof StoreError && error.code === 'missing') return null;
      throw error;
    }
  }

  private async noteId(name: string): Promise<string | null> {
    if (!this.noteIds.has(name)) await this.notes();
    return this.noteIds.get(name) ?? null;
  }

  async readNote(name: string): Promise<string | null> {
    const id = await this.noteId(name);
    return id ? this.read({ id, path: name, stamp: '' }) : null;
  }

  async writeNote(name: string, text: string): Promise<void> {
    const headers = { 'Content-Type': 'application/json; charset=utf-8' };
    const id = await this.noteId(name);
    if (id) {
      try {
        await this.call(`${UPLOAD}/${id}?uploadType=media&fields=id`, {
          method: 'PATCH',
          headers,
          body: text,
        });
        return;
      } catch (error) {
        if (!(error instanceof StoreError) || error.code !== 'missing') throw error;
        this.noteIds.delete(name);
      }
    }
    await this.anew(async () => {
      const boundary = `readestpm-${crypto.randomUUID()}`;
      const metadata = JSON.stringify({ name, parents: [await this.notesIn()] });
      const part = (body: string) =>
        `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${body}\r\n`;
      const response = await this.call(`${UPLOAD}?uploadType=multipart&fields=id`, {
        method: 'POST',
        headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
        body: `${part(metadata)}${part(text)}--${boundary}--`,
      });
      this.noteIds.set(name, ((await response.json()) as { id: string }).id);
    });
  }

  private async session(url: string, method: 'POST' | 'PATCH', metadata: object): Promise<string> {
    const response = await this.call(url, {
      method,
      headers: {
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': 'application/octet-stream',
      },
      body: JSON.stringify(metadata),
    });
    const address = response.headers.get('location');
    if (!address) throw new StoreError('other', 'Google Drive gave no upload address');
    return address;
  }

  private newSession(name: string) {
    return this.anew(async () =>
      this.session(`${UPLOAD}?uploadType=resumable&fields=id`, 'POST', {
        name,
        parents: [(await this.folders())[0]],
      }),
    );
  }

  async upload(
    localPath: string,
    path: string,
    replaced: StoreFile | null,
    onShare?: OnShare,
  ): Promise<string> {
    let address: string;
    let lies = nameOf(path);
    if (replaced) {
      try {
        address = await this.session(
          `${UPLOAD}/${replaced.id}?uploadType=resumable&fields=id`,
          'PATCH',
          {},
        );
        lies = replaced.path;
      } catch (error) {
        if (!(error instanceof StoreError) || error.code !== 'missing') throw notOurs(error);
        address = await this.newSession(lies);
      }
    } else {
      address = await this.newSession(lies);
    }
    try {
      await tauriUpload(
        address,
        localPath,
        'PUT',
        ({ progress, total }) => total > 0 && onShare?.(progress / total),
        { 'Content-Type': 'application/octet-stream' } as unknown as Map<string, string>,
      );
    } catch (error) {
      throw transferError(error);
    }
    return lies;
  }

  async readPart(file: StoreFile, start: number, end: number): Promise<Uint8Array> {
    const url = `${FILES}/${file.id}?alt=media`;
    return inTime(
      this.call(url, { headers: rangeOf(start, end) }).then((answer) => partOf(answer, start, end)),
      'Part of a file',
    );
  }

  async download(file: StoreFile, localPath: string, onShare?: OnShare): Promise<void> {
    try {
      await tauriDownload(
        `${FILES}/${file.id}?alt=media`,
        localPath,
        ({ progress, total }) => {
          const whole = total || file.size || 0;
          if (whole > 0) onShare?.(Math.min(1, progress / whole));
        },
        { Authorization: `Bearer ${await this.token()}` },
        undefined,
        true,
      );
    } catch (error) {
      throw transferError(error);
    }
  }

  // Into Drive's own bin, where it can be taken back for 30 days.
  async remove(file: StoreFile): Promise<void> {
    await this.call(`${FILES}/${file.id}?fields=id`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trashed: true }),
    }).catch((error) => {
      throw notOurs(error);
    });
  }
}
