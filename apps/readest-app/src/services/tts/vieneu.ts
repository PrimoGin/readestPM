// The offline Vietnamese voices: VieNeu-TTS v3 and ZeroTTS, downloaded to the
// phone once and run there by src-tauri/src/vieneu.rs. Android and iOS. Turbo
// sounds best; Nano is smaller and quicker; ZeroTTS has eight voices of its own.

import { Channel, invoke } from '@tauri-apps/api/core';
import { isTauriAppPlatform } from '@/services/environment';
import { getOSPlatform } from '@/utils/misc';

export type VieneuModel = 'turbo' | 'nano' | 'zero';

export const VIENEU_MODELS: VieneuModel[] = ['nano', 'turbo', 'zero'];

// Engine ids. Turbo's has no suffix: saved choices carry it.
export const VIENEU_TTS_ENGINE = 'vieneu-tts';
export const VIENEU_NANO_TTS_ENGINE = 'vieneu-nano-tts';
export const VIENEU_ZERO_TTS_ENGINE = 'vieneu-zero-tts';

const ENGINES: Record<VieneuModel, string> = {
  turbo: VIENEU_TTS_ENGINE,
  nano: VIENEU_NANO_TTS_ENGINE,
  zero: VIENEU_ZERO_TTS_ENGINE,
};

export const vieneuEngineId = (model: VieneuModel) => ENGINES[model];

export const isVieneuEngine = (engine: string) => Object.values(ENGINES).includes(engine);

export interface VieneuStatus {
  // The phone can run the model.
  supported: boolean;
  installed: boolean;
  installing: boolean;
  // An earlier download of this model stopped halfway.
  started: boolean;
  // Downloaded so far, with what the models share.
  bytes: number;
  totalBytes: number;
}

export interface VieneuMeasurement {
  threads: number;
  // Seconds of speech made in one second.
  speed: number;
}

const UNSUPPORTED: VieneuStatus = {
  supported: false,
  installed: false,
  installing: false,
  started: false,
  bytes: 0,
  totalBytes: 0,
};

// What installVieneu rejects with after cancelVieneuInstall.
export const VIENEU_INSTALL_CANCELLED = 'cancelled';

export const getVieneuStatus = async (model: VieneuModel): Promise<VieneuStatus> => {
  const os = getOSPlatform();
  if (!isTauriAppPlatform() || (os !== 'android' && os !== 'ios')) return UNSUPPORTED;
  try {
    return await invoke<VieneuStatus>('vieneu_status', { model });
  } catch (error) {
    console.warn('No VieNeu voices in this build', error);
    return UNSUPPORTED;
  }
};

export const installVieneu = (
  model: VieneuModel,
  onBytes: (bytes: number) => void,
): Promise<void> => invoke('vieneu_install', { model, onBytes: new Channel<number>(onBytes) });

export const cancelVieneuInstall = (model: VieneuModel): Promise<void> =>
  invoke('vieneu_cancel_install', { model });

export const removeVieneu = (model: VieneuModel): Promise<void> =>
  invoke('vieneu_remove', { model });

// Writes one model's downloaded voices into a zip at dest (a path or content:// uri).
export const exportVieneu = (
  model: VieneuModel,
  dest: string,
  onFile: (done: number, total: number) => void = () => {},
): Promise<void> =>
  invoke('vieneu_export', {
    model,
    dest,
    onFile: new Channel<[number, number]>(([done, total]) => onFile(done, total)),
  });

// Puts the voices of a backup made by exportVieneu back; resolves to their model.
export const importVieneu = (
  src: string,
  onFile: (done: number, total: number) => void = () => {},
): Promise<VieneuModel> =>
  invoke<VieneuModel>('vieneu_import', {
    src,
    onFile: new Channel<[number, number]>(([done, total]) => onFile(done, total)),
  });

// Frees the model's memory until the next sentence.
export const unloadVieneu = (model: VieneuModel): Promise<void> =>
  invoke('vieneu_unload', { model });

// Also remembers the fastest setting on the phone.
export const measureVieneu = (
  model: VieneuModel,
  voice: string,
  onResult: (result: VieneuMeasurement) => void,
): Promise<void> =>
  invoke('vieneu_measure', { model, voice, onResult: new Channel<VieneuMeasurement>(onResult) });

// Empty when the text holds nothing to say.
export const synthesizeVieneu = async (
  model: VieneuModel,
  text: string,
  voice: string,
  format: 'wav' | 'mp3',
): Promise<Uint8Array<ArrayBuffer>> => {
  const data = await invoke<ArrayBuffer | number[]>('vieneu_synthesize', {
    model,
    text,
    voice,
    format,
  });
  return new Uint8Array(data);
};
