import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const allowBackgroundWork = vi.fn(async () => ({ allowed: false }));
const backgroundWorkAllowed = vi.fn(async () => ({ allowed: false }));
vi.mock('@/utils/bridge', () => ({
  allowBackgroundWork: () => allowBackgroundWork(),
  backgroundWorkAllowed: () => backgroundWorkAllowed(),
}));
vi.mock('@/services/environment', () => ({ isTauriAppPlatform: () => true }));
vi.mock('@/utils/misc', () => ({ getOSPlatform: () => 'android' }));

const { askWhileReadingOnce, useBackgroundAllowed } = await import('@/pm/runInBackground');

describe('running in the background', () => {
  beforeEach(() => {
    localStorage.clear();
    allowBackgroundWork.mockClear();
    backgroundWorkAllowed.mockReset();
  });

  test('the Settings row shows what the phone says, without asking', async () => {
    backgroundWorkAllowed.mockResolvedValue({ allowed: true });
    const { result } = renderHook(() => useBackgroundAllowed());
    await waitFor(() => expect(result.current.allowed).toBe(true));
    expect(allowBackgroundWork).not.toHaveBeenCalled();
  });

  test('tapping the row asks, and the answer shows once back in the app', async () => {
    backgroundWorkAllowed.mockResolvedValue({ allowed: false });
    const { result } = renderHook(() => useBackgroundAllowed());
    await waitFor(() => expect(result.current.allowed).toBe(false));
    await act(() => result.current.ask());
    expect(allowBackgroundWork).toHaveBeenCalledTimes(1);
    backgroundWorkAllowed.mockResolvedValue({ allowed: true });
    await act(async () => {
      window.dispatchEvent(new Event('focus'));
    });
    await waitFor(() => expect(result.current.allowed).toBe(true));
  });

  test('reading aloud asks the first time only', async () => {
    backgroundWorkAllowed.mockResolvedValue({ allowed: false });
    await askWhileReadingOnce();
    await askWhileReadingOnce();
    expect(allowBackgroundWork).toHaveBeenCalledTimes(1);
  });

  test('reading aloud does not ask when already allowed', async () => {
    backgroundWorkAllowed.mockResolvedValue({ allowed: true });
    await askWhileReadingOnce();
    expect(allowBackgroundWork).not.toHaveBeenCalled();
  });
});
