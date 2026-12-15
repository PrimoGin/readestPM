import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const native = vi.hoisted(() => ({
  status: { supported: true, installed: false, installing: false, bytes: 0, totalBytes: 251e6 },
  install: vi.fn(),
  cancel: vi.fn(),
  remove: vi.fn(),
  measure: vi.fn(),
}));
vi.mock('@/services/tts/vieneu', () => ({
  VIENEU_TTS_ENGINE: 'vieneu-tts',
  VIENEU_INSTALL_CANCELLED: 'cancelled',
  getVieneuStatus: async () => ({ ...native.status }),
  installVieneu: native.install,
  cancelVieneuInstall: native.cancel,
  removeVieneu: native.remove,
  measureVieneu: native.measure,
}));
vi.mock('@/context/EnvContext', () => ({ useEnv: () => ({ appService: null }) }));
vi.mock('@/hooks/useScreenWakeLock', () => ({ useScreenWakeLock: vi.fn() }));
vi.mock('@/hooks/useTranslation', () => ({
  useTranslation:
    () =>
    (key: string, options: Record<string, unknown> = {}) =>
      key.replace(/\{\{(\w+)\}\}/g, (_, name) => String(options[name])),
}));

import OfflineVoices from '@/components/tts/OfflineVoices';
import { useVieneuStore } from '@/store/vieneuStore';

const open = async () => {
  render(<OfflineVoices />);
  await act(async () => {});
};

describe('OfflineVoices', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    native.status = { ...native.status, supported: true, installed: false, bytes: 0 };
    useVieneuStore.setState({ status: null, error: null });
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  test('downloads, can be paused, then shows the voices', async () => {
    let finish = () => {};
    native.install.mockImplementation((onBytes: (bytes: number) => void) => {
      onBytes(100e6);
      return new Promise<void>((resolve) => {
        finish = resolve;
      });
    });
    await open();
    fireEvent.click(screen.getByLabelText('Download the voices, 251 MB'));
    expect(screen.getByText('39%')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Stop the download, 39% done'));
    expect(native.cancel).toHaveBeenCalledTimes(1);
    native.status = { ...native.status, installed: true, bytes: 251e6 };
    await act(async () => finish());
    // The button shows its check first.
    expect(screen.queryByText('Speed on This Phone')).toBeNull();
    await act(async () => vi.advanceTimersByTime(2500));
    expect(screen.getByText('Speed on This Phone')).toBeTruthy();
  });

  test('says why a download stopped and offers to go on', async () => {
    native.status.bytes = 51e6;
    native.install.mockRejectedValueOnce('no network');
    await open();
    expect(screen.getByText('200 MB')).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByText('Continue')));
    expect(screen.getByText('The download stopped: no network')).toBeTruthy();
  });

  test('measures the phone and judges the result', async () => {
    native.status = { ...native.status, installed: true, bytes: 251e6 };
    native.measure.mockImplementation(async (_: string, onResult: (r: object) => void) => {
      onResult({ threads: 2, speed: 2.04 });
      onResult({ threads: 4, speed: 3.36 });
      onResult({ threads: 6, speed: 2.5 });
    });
    await open();
    await act(async () => fireEvent.click(screen.getByLabelText('Start Speed Test')));
    expect(screen.getAllByText('3.4×')).toHaveLength(2);
    expect(screen.getByText(/^Fast enough/)).toBeTruthy();
  });

  test('an unsupported phone is told so', async () => {
    native.status.supported = false;
    await open();
    expect(screen.getByText('This phone cannot run the offline voices.')).toBeTruthy();
  });
});
