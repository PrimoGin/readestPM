import { fetch } from '@tauri-apps/plugin-http';
import { create } from 'zustand';
import { installPackage } from '@/utils/bridge';
import { tauriDownload } from '@/utils/transfer';

// Finds, downloads and installs newer builds of readestPM from this
// repository's public releases. Android asks before it installs, and refuses a
// file that is not signed with this app's key.

const RELEASES = 'https://api.github.com/repos/PrimoGin/readestPM/releases?per_page=30';
const TAG = /^readestpm-v([\d.]+)-(\d+)$/;
const CHECK_INTERVAL_MS = 12 * 60 * 60 * 1000;
const LAST_CHECK_KEY = 'pmLastUpdateCheck';
const AUTO_KEY = 'pmAutoUpdateCheck';

// The build's number and name, from the workflow; 0 for a build made by hand.
export const CURRENT_BUILD = Number(process.env['NEXT_PUBLIC_PM_BUILD']) || 0;
export const CURRENT_VERSION = process.env['NEXT_PUBLIC_PM_VERSION'] || '0';

// Updates are downloaded into the cache as readestPM-<build>.apk. Once that
// build (or a newer one) is running, the file has done its job. Builds are
// numbered from 1, so the names to look for are known; this avoids walking
// the whole cache, which holds the spoken audio too.
export const updateFileName = (build: number) => `readestPM-${build}.apk`;

interface CacheFiles {
  exists(path: string, base: 'Cache'): Promise<boolean>;
  deleteFile(path: string, base: 'Cache'): Promise<void>;
}

// Removes the update files of builds already installed; returns how many went.
export const removeInstalledUpdates = async (
  files: CacheFiles,
  current = CURRENT_BUILD,
): Promise<number> => {
  let removed = 0;
  for (let build = current; build > 0; build--) {
    const name = updateFileName(build);
    try {
      if (!(await files.exists(name, 'Cache'))) continue;
      await files.deleteFile(name, 'Cache');
      removed += 1;
    } catch (error) {
      console.warn('Old update not removed', name, error);
    }
  }
  return removed;
};

export interface AppRelease {
  version: string;
  build: number;
  // One change per line.
  notes: string[];
  url: string;
  bytes: number;
}

interface GitHubRelease {
  tag_name: string;
  draft: boolean;
  prerelease: boolean;
  body: string | null;
  assets: { name: string; browser_download_url: string; size: number }[];
}

export const newestRelease = (releases: GitHubRelease[], current: number): AppRelease | null => {
  let newest: AppRelease | null = null;
  for (const release of releases) {
    const [, version, number] = TAG.exec(release.tag_name) ?? [];
    const build = Number(number);
    const apk = release.assets.find(({ name }) => name.endsWith('.apk'));
    if (!version || !apk || release.draft || release.prerelease) continue;
    if (build <= (newest?.build ?? current)) continue;
    const notes = (release.body ?? '')
      .split('\n')
      .filter((line) => /^\s*[-*] /.test(line))
      .map((line) => line.replace(/^\s*[-*] /, '').trim());
    newest = { version, build, notes, url: apk.browser_download_url, bytes: apk.size };
  }
  return newest;
};

interface AppUpdateState {
  release: AppRelease | null;
  checking: boolean;
  checked: boolean;
  // 0..1 while downloading, else null.
  progress: number | null;
  // The downloaded file, ready to install.
  file: string | null;
  error: string | null;
  auto: boolean;
  setAuto(auto: boolean): void;
  // `quiet`: at most every few hours, and silent when it fails.
  check(quiet?: boolean): Promise<void>;
  download(folder: string): Promise<void>;
  install(): Promise<void>;
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

export const useAppUpdate = create<AppUpdateState>((set, get) => ({
  release: null,
  checking: false,
  checked: false,
  progress: null,
  file: null,
  error: null,
  auto: typeof localStorage === 'undefined' || localStorage.getItem(AUTO_KEY) !== '0',

  setAuto: (auto) => {
    localStorage.setItem(AUTO_KEY, auto ? '1' : '0');
    set({ auto });
  },

  check: async (quiet = false) => {
    if (get().checking || get().progress !== null) return;
    const last = Number(localStorage.getItem(LAST_CHECK_KEY)) || 0;
    if (quiet && (!get().auto || Date.now() - last < CHECK_INTERVAL_MS)) return;
    set({ checking: true, error: null });
    try {
      const response = await fetch(RELEASES, {
        connectTimeout: 10_000,
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (!response.ok) throw new Error(`GitHub ${response.status}`);
      const release = newestRelease((await response.json()) as GitHubRelease[], CURRENT_BUILD);
      localStorage.setItem(LAST_CHECK_KEY, String(Date.now()));
      if (release?.build !== get().release?.build) set({ file: null });
      set({ release, checked: true });
    } catch (error) {
      console.warn('Update check failed', error);
      if (!quiet) set({ error: messageOf(error) });
    } finally {
      set({ checking: false });
    }
  },

  download: async (folder) => {
    const { release, progress } = get();
    if (!release || progress !== null) return;
    set({ progress: 0, error: null });
    try {
      const file = `${folder}/${updateFileName(release.build)}`;
      await tauriDownload(release.url, file, ({ progress: bytes, total }) =>
        set({ progress: Math.min(1, bytes / (total || release.bytes)) }),
      );
      set({ file });
      await get().install();
    } catch (error) {
      set({ error: messageOf(error) });
    } finally {
      set({ progress: null });
    }
  },

  install: async () => {
    const { file } = get();
    if (!file) return;
    const { success, error } = await installPackage({ path: file });
    if (!success) set({ error: error ?? 'The installer did not open' });
  },
}));
