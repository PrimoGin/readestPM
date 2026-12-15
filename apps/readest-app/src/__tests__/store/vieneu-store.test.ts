import { beforeEach, describe, expect, test, vi } from 'vitest';

const native = vi.hoisted(() => ({
  status: {
    supported: true,
    installed: false,
    installing: false,
    bytes: 0,
    totalBytes: 100,
  },
  install: vi.fn(),
}));
vi.mock('@/services/tts/vieneu', () => ({
  VIENEU_INSTALL_CANCELLED: 'cancelled',
  getVieneuStatus: async () => ({ ...native.status }),
  installVieneu: native.install,
  cancelVieneuInstall: async () => {},
  removeVieneu: async () => {
    native.status = { ...native.status, installed: false, bytes: 0 };
  },
}));

import { useVieneuStore } from '@/store/vieneuStore';

const store = () => useVieneuStore.getState();

describe('vieneuStore', () => {
  beforeEach(async () => {
    native.status = { ...native.status, installed: false, bytes: 0 };
    native.install.mockReset();
    await store().refresh();
  });

  test('follows a download to the installed model and back', async () => {
    native.install.mockImplementation(async (onBytes: (bytes: number) => void) => {
      onBytes(40);
      expect(store().status).toMatchObject({ installing: true, bytes: 40 });
      // A second tap does not start a second download.
      await store().install();
      native.status = { ...native.status, installed: true, bytes: 100 };
    });
    await store().install();
    expect(native.install).toHaveBeenCalledTimes(1);
    expect(store().status).toMatchObject({ installed: true, installing: false, bytes: 100 });
    await store().remove();
    expect(store().status).toMatchObject({ installed: false, bytes: 0 });
  });

  test('tells a failure from a cancelled download', async () => {
    native.status.bytes = 30;
    native.install.mockRejectedValueOnce('no network');
    await store().install();
    expect(store().error).toBe('no network');
    expect(store().status).toMatchObject({ installing: false, bytes: 30 });
    native.install.mockRejectedValueOnce('cancelled');
    await store().install();
    expect(store().error).toBeNull();
  });
});
