import { beforeEach, describe, expect, test, vi } from 'vitest';

const native = vi.hoisted(() => ({
  status: {
    supported: true,
    installed: false,
    installing: false,
    started: false,
    bytes: 0,
    totalBytes: 100,
  },
  install: vi.fn(),
}));
vi.mock('@/services/tts/vieneu', () => ({
  VIENEU_INSTALL_CANCELLED: 'cancelled',
  VIENEU_MODELS: ['nano', 'turbo'],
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
    native.install.mockImplementation(async (_model: string, onBytes: (bytes: number) => void) => {
      onBytes(40);
      expect(store().models?.turbo).toMatchObject({ installing: false, bytes: 0 });
      expect(store().models?.nano).toMatchObject({ installing: true, bytes: 40 });
      // A second tap does not start a second download.
      await store().install('nano');
      native.status = { ...native.status, installed: true, bytes: 100 };
    });
    await store().install('nano');
    expect(native.install).toHaveBeenCalledTimes(1);
    expect(store().models?.nano).toMatchObject({ installed: true, installing: false, bytes: 100 });
    await store().remove('nano');
    expect(store().models?.nano).toMatchObject({ installed: false, bytes: 0 });
  });

  test('tells a failure from a cancelled download', async () => {
    native.status.bytes = 30;
    native.install.mockRejectedValueOnce('no network');
    await store().install('nano');
    expect(store().errors.nano).toBe('no network');
    expect(store().models?.nano).toMatchObject({ installing: false, bytes: 30 });
    native.install.mockRejectedValueOnce('cancelled');
    await store().install('nano');
    expect(store().errors.nano).toBeNull();
  });
});
