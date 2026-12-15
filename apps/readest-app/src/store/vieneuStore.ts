import { create } from 'zustand';
import {
  cancelVieneuInstall,
  getVieneuStatus,
  installVieneu,
  removeVieneu,
  VIENEU_INSTALL_CANCELLED,
  type VieneuStatus,
} from '@/services/tts/vieneu';

interface VieneuState {
  // Null until asked for.
  status: VieneuStatus | null;
  // Why the last download stopped, when it was not the reader's doing.
  error: string | null;

  refresh(): Promise<void>;
  // Goes on from where an earlier download stopped. The download outlives the
  // screen that started it.
  install(): Promise<void>;
  cancelInstall(): void;
  remove(): Promise<void>;
}

export const useVieneuStore = create<VieneuState>((set, get) => {
  const patch = (changes: Partial<VieneuStatus>) => {
    const { status } = get();
    if (status) set({ status: { ...status, ...changes } });
  };
  return {
    status: null,
    error: null,

    refresh: async () => set({ status: await getVieneuStatus() }),

    install: async () => {
      if (get().status?.installing) return;
      patch({ installing: true });
      set({ error: null });
      try {
        await installVieneu((bytes) => patch({ bytes }));
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (message !== VIENEU_INSTALL_CANCELLED) set({ error: message });
      }
      await get().refresh();
    },

    cancelInstall: () => void cancelVieneuInstall(),

    remove: async () => {
      await removeVieneu();
      await get().refresh();
    },
  };
});
