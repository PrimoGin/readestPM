import { create } from 'zustand';
import {
  cancelVieneuInstall,
  getVieneuStatus,
  installVieneu,
  removeVieneu,
  VIENEU_INSTALL_CANCELLED,
  VIENEU_MODELS,
  type VieneuModel,
  type VieneuStatus,
} from '@/services/tts/vieneu';

type PerModel<T> = Record<VieneuModel, T>;

interface VieneuState {
  // Null until asked for.
  models: PerModel<VieneuStatus> | null;
  // Why the last download stopped, when it was not the reader's doing.
  errors: PerModel<string | null>;

  refresh(): Promise<void>;
  // Goes on from where an earlier download stopped. The download outlives the
  // screen that started it.
  install(model: VieneuModel): Promise<void>;
  cancelInstall(model: VieneuModel): void;
  remove(model: VieneuModel): Promise<void>;
}

export const useVieneuStore = create<VieneuState>((set, get) => {
  const patch = (model: VieneuModel, changes: Partial<VieneuStatus>) => {
    const { models } = get();
    if (models) set({ models: { ...models, [model]: { ...models[model], ...changes } } });
  };
  const setError = (model: VieneuModel, error: string | null) =>
    set({ errors: { ...get().errors, [model]: error } });
  return {
    models: null,
    errors: { turbo: null, nano: null, zero: null },

    refresh: async () => {
      const found = await Promise.all(VIENEU_MODELS.map(getVieneuStatus));
      set({
        models: Object.fromEntries(
          VIENEU_MODELS.map((model, i) => [model, found[i]!]),
        ) as PerModel<VieneuStatus>,
      });
    },

    install: async (model) => {
      if (get().models?.[model].installing) return;
      patch(model, { installing: true });
      setError(model, null);
      try {
        await installVieneu(model, (bytes) => patch(model, { bytes }));
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (message !== VIENEU_INSTALL_CANCELLED) setError(model, message);
      }
      await get().refresh();
    },

    cancelInstall: (model) => void cancelVieneuInstall(model),

    remove: async (model) => {
      await removeVieneu(model);
      await get().refresh();
    },
  };
});

export const hasVieneuVoices = ({ models }: Pick<VieneuState, 'models'>) =>
  !!models && VIENEU_MODELS.some((model) => models[model].installed);
