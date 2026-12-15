// The offline Vietnamese voices: VieNeu-TTS v3 Turbo, downloaded to the phone
// once and run there by src-tauri/src/vieneu.rs. Android only.

import { Channel, invoke } from '@tauri-apps/api/core';
import { isTauriAppPlatform } from '@/services/environment';
import { getOSPlatform } from '@/utils/misc';

export const VIENEU_TTS_ENGINE = 'vieneu-tts';

export interface VieneuStatus {
  // The phone can run the model.
  supported: boolean;
  installed: boolean;
  installing: boolean;
  // Downloaded so far, also of an unfinished download.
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
  bytes: 0,
  totalBytes: 0,
};

// What installVieneu rejects with after cancelVieneuInstall.
export const VIENEU_INSTALL_CANCELLED = 'cancelled';

export const getVieneuStatus = async (): Promise<VieneuStatus> => {
  if (!isTauriAppPlatform() || getOSPlatform() !== 'android') return UNSUPPORTED;
  try {
    return await invoke<VieneuStatus>('vieneu_status');
  } catch (error) {
    console.warn('No VieNeu voices in this build', error);
    return UNSUPPORTED;
  }
};

export const installVieneu = (onBytes: (bytes: number) => void): Promise<void> =>
  invoke('vieneu_install', { onBytes: new Channel<number>(onBytes) });

export const cancelVieneuInstall = (): Promise<void> => invoke('vieneu_cancel_install');

export const removeVieneu = (): Promise<void> => invoke('vieneu_remove');

// Frees the model's memory until the next sentence.
export const unloadVieneu = (): Promise<void> => invoke('vieneu_unload');

// Also remembers the fastest setting on the phone.
export const measureVieneu = (
  voice: string,
  onResult: (result: VieneuMeasurement) => void,
): Promise<void> =>
  invoke('vieneu_measure', { voice, onResult: new Channel<VieneuMeasurement>(onResult) });

// Empty when the text holds nothing to say.
export const synthesizeVieneu = async (
  text: string,
  voice: string,
  format: 'wav' | 'mp3',
): Promise<Uint8Array<ArrayBuffer>> => {
  const data = await invoke<ArrayBuffer | number[]>('vieneu_synthesize', { text, voice, format });
  return new Uint8Array(data);
};
