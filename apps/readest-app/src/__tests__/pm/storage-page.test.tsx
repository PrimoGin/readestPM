import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const h = vi.hoisted(() => ({
  cache: [] as { path: string; size: number }[],
  deleted: [] as string[],
  asked: [] as string[],
  bridge: [] as string[],
}));

vi.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => (text: string, vars?: Record<string, unknown>) =>
    text.replace(/\{\{(\w+)\}\}/g, (_m, name: string) => String(vars?.[name] ?? '')),
}));
vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn(async (command: string) => {
    h.bridge.push(command);
    if (command === 'plugin:native-bridge|list_music_files') return { files: [] };
    if (command === 'export_list') return { running: false, entries: [] };
    return {};
  }),
}));
vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn(async () => () => {}) }));
vi.mock('@/pm/askInApp', () => ({
  askInApp: (question: string) => {
    h.asked.push(question);
    return Promise.resolve(true);
  },
}));
vi.mock('@/services/tts/TTSSessionManager', () => ({
  ttsSessionManager: { stopBook: vi.fn(async () => {}) },
}));
vi.mock('@/services/tts/ttsDownloadManager', () => ({
  ttsDownloadManager: { removeBook: vi.fn(async () => {}) },
}));
vi.mock('@/context/EnvContext', () => ({
  useEnv: () => ({
    envConfig: {},
    appService: {
      readDirectory: async (_path: string, base: string) => (base === 'Cache' ? h.cache : []),
      deleteDir: async (path: string) => {
        h.deleted.push(path);
        h.cache = h.cache.filter((file) => !file.path.startsWith(`${path}/`));
      },
      deleteFile: async (path: string) => {
        h.deleted.push(path);
        h.cache = h.cache.filter((file) => file.path !== path);
      },
    },
  }),
}));

import StoragePage from '@/pm/StoragePage';

beforeEach(() => {
  h.cache = [
    { path: 'tts-cache/aaa/cache.db', size: 3_000_000 },
    { path: 'readestPM-8.apk', size: 99_000_000 },
  ];
  h.deleted = [];
  h.asked = [];
  h.bridge = [];
});
afterEach(cleanup);

test('ticked leftovers are deleted after the question, and the page measures again', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  render(<StoragePage />);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(400);
  });
  vi.useRealTimers();
  await waitFor(() => expect(screen.getByText('Downloaded app updates')).toBeTruthy());
  expect(screen.getByText('102.0 MB')).toBeTruthy();

  fireEvent.click(screen.getByText('Delete 3 items'));
  await waitFor(() => expect(screen.getByText(/^Freed/)).toBeTruthy());

  expect(h.asked[0]).toContain('Delete these to free');
  expect(h.asked[0]).not.toContain('cannot be brought back');
  expect(h.deleted).toEqual(expect.arrayContaining(['tts-cache/aaa', 'readestPM-8.apk']));
  expect(h.bridge).toContain('plugin:native-bridge|clear_web_cache');
  await waitFor(() => expect(screen.queryByText('Downloaded app updates')).toBeNull());
});
