import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const invoke = vi.fn();
vi.mock('@tauri-apps/api/core', () => ({ invoke: (...args: unknown[]) => invoke(...args) }));
vi.mock('@tauri-apps/api/event', () => ({ listen: async () => () => {} }));
const askForBackground = vi.fn(async () => {});
vi.mock('@/services/novel/backgroundPages', () => ({
  askForBackgroundOnce: () => askForBackground(),
}));
const setScreenWakeLock = vi.fn(async (_on: boolean) => {});
vi.mock('@/utils/bridge', () => ({ setScreenWakeLock: (on: boolean) => setScreenWakeLock(on) }));

const { useExportQueue } = await import('@/pm/exportQueue');
const { useKeepScreenOn } = await import('@/pm/keepScreenOn');

const labels = { underMinute: '<1', minutes: '{m}m', hours: '{h}h{m}' };

describe('an export the phone cut off', () => {
  beforeEach(() => {
    invoke.mockReset();
    askForBackground.mockClear();
  });

  test('goes on and shows the queue running', async () => {
    invoke.mockResolvedValue({ running: true, entries: [] });
    expect(await useExportQueue.getState().resume(labels)).toBe(true);
    expect(invoke).toHaveBeenCalledWith('export_resume', { labels });
    expect(useExportQueue.getState().running).toBe(true);
    expect(askForBackground).toHaveBeenCalled();
  });

  test('is not there when the reader paused it', async () => {
    useExportQueue.setState({ running: false });
    invoke.mockResolvedValue(null);
    expect(await useExportQueue.getState().resume(labels)).toBe(false);
    expect(useExportQueue.getState().running).toBe(false);
    expect(askForBackground).not.toHaveBeenCalled();
  });
});

describe('keeping the screen on', () => {
  test('holds while on and lets go after', () => {
    setScreenWakeLock.mockClear();
    const { rerender, unmount } = renderHook(({ on }) => useKeepScreenOn(on), {
      initialProps: { on: false },
    });
    expect(setScreenWakeLock).not.toHaveBeenCalled();
    rerender({ on: true });
    expect(setScreenWakeLock).toHaveBeenLastCalledWith(true);
    rerender({ on: false });
    expect(setScreenWakeLock).toHaveBeenLastCalledWith(false);
    unmount();
    expect(setScreenWakeLock).toHaveBeenCalledTimes(2);
  });
});
