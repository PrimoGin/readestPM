import { describe, expect, it, vi } from 'vitest';

vi.mock('@tauri-apps/plugin-http', () => ({ fetch: vi.fn() }));
vi.mock('@/utils/bridge', () => ({ installPackage: vi.fn() }));
vi.mock('@/utils/transfer', () => ({ tauriDownload: vi.fn() }));

import { removeInstalledUpdates, updateFileName } from '@/pm/appUpdate';

const cacheWith = (names: string[]) => {
  const files = new Set(names);
  return {
    files,
    exists: vi.fn(async (path: string) => files.has(path)),
    deleteFile: vi.fn(async (path: string) => {
      files.delete(path);
    }),
  };
};

describe('removeInstalledUpdates', () => {
  it('removes the update files of the running build and older ones', async () => {
    const cache = cacheWith([
      'readestPM-11.apk',
      'readestPM-13.apk',
      'readestPM-14.apk',
      'other.apk',
    ]);
    expect(await removeInstalledUpdates(cache, 13)).toBe(2);
    expect([...cache.files].sort()).toEqual(['other.apk', 'readestPM-14.apk']);
  });

  it('leaves the cache alone in a build made by hand', async () => {
    const cache = cacheWith([updateFileName(3)]);
    expect(await removeInstalledUpdates(cache, 0)).toBe(0);
    expect(cache.exists).not.toHaveBeenCalled();
  });

  it('goes on when one file cannot be removed', async () => {
    const cache = cacheWith(['readestPM-2.apk', 'readestPM-1.apk']);
    cache.deleteFile.mockRejectedValueOnce(new Error('busy'));
    expect(await removeInstalledUpdates(cache, 2)).toBe(1);
  });
});
