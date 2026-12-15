// VieNeu-TTS v3 Turbo as a SpeechProvider: Vietnamese, on the phone, offline.

import { stubTranslation as _ } from '@/utils/misc';
import type { TTSVoice } from '../types';
import { getVieneuStatus, synthesizeVieneu, unloadVieneu, VIENEU_TTS_ENGINE } from '../vieneu';
import {
  type SpeechProvider,
  SpeechSynthesisPermanentError,
  type SpeechSynthesisRequest,
  type SpeechSynthesisResult,
} from './types';

const NORTH = _('Northern');
const CENTRAL = _('Central');
const SOUTH = _('Southern');
const NATURAL = _('Natural');
const STORY = _('Storytelling');
const NEWS = _('News');

const voice = (
  id: string,
  name: string,
  gender: 'female' | 'male',
  region: string,
  style: string,
): TTSVoice => ({
  id,
  name,
  lang: 'vi-VN',
  gender,
  literalName: true,
  traits: [region, style],
});

// The model authors' order, from gguf/voices/manifest.json.
export const VIENEU_VOICES: TTSVoice[] = [
  voice('adam_bua', 'Adam bựa', 'male', NORTH, NATURAL),
  voice('truc_ly', 'Trúc Ly', 'female', NORTH, NATURAL),
  voice('anh_khoi', 'Anh Khôi', 'male', NORTH, STORY),
  voice('mai_anh', 'Mai Anh', 'female', NORTH, NEWS),
  voice('minh_quan_pro', 'Minh Quân Pro', 'male', NORTH, NATURAL),
  voice('thuy_dung', 'Thùy Dung', 'female', SOUTH, NEWS),
  voice('thien_tam_duc', 'Thiền Tâm Đức', 'male', NORTH, STORY),
  voice('ngoc_huyen', 'Ngọc Huyền', 'female', NORTH, NATURAL),
  voice('quang_son', 'Quang Sơn', 'male', CENTRAL, NATURAL),
  voice('ngoc_tran', 'Ngọc Trân', 'female', CENTRAL, NATURAL),
  voice('minh_duc', 'Minh Đức', 'male', NORTH, NEWS),
  voice('pham_tuyen', 'Phạm Tuyên', 'male', NORTH, NATURAL),
  voice('thai_son', 'Thái Sơn', 'male', SOUTH, STORY),
  voice('xuan_vinh', 'Xuân Vĩnh', 'male', NORTH, NATURAL),
  voice('thanh_binh', 'Thanh Bình', 'male', NORTH, STORY),
  voice('ngoc_linh', 'Ngọc Linh', 'female', NORTH, STORY),
  voice('doan_trang', 'Đoan Trang', 'female', NORTH, NATURAL),
  voice('thuc_doan', 'Thục Đoan', 'female', SOUTH, STORY),
  voice('minh_triet', 'Minh Triết', 'male', SOUTH, NEWS),
  voice('my_duyen', 'Mỹ Duyên', 'female', SOUTH, STORY),
  voice('quynh_anh', 'Quỳnh Anh', 'female', NORTH, STORY),
  voice('duc_tri', 'Đức Trí', 'male', SOUTH, STORY),
  voice('kim_thanh', 'Kim Thanh', 'female', SOUTH, STORY),
  voice('adam', 'Adam', 'male', SOUTH, NATURAL),
  voice('manh_dung', 'Mạnh Dũng', 'male', NORTH, NATURAL),
];

export const DEFAULT_VIENEU_VOICE = 'minh_quan_pro';

// Sentences kept for replay and for the preload that runs ahead of playback.
const KEPT_SENTENCES = 40;

interface Job {
  // Everyone waiting for the sentence; nobody left means it is not worth making.
  signals: AbortSignal[];
  audio: Promise<Uint8Array<ArrayBuffer>>;
}

const aborted = () => new DOMException('Aborted', 'AbortError');

export class VieneuSpeechProvider implements SpeechProvider {
  readonly id = VIENEU_TTS_ENGINE;
  readonly label = 'VieNeu Turbo';
  readonly fallbackVoiceId = DEFAULT_VIENEU_VOICE;
  // Uncompressed, and as quick to make again as to write through the bridge.
  readonly cacheable = false;

  #jobs = new Map<string, Job>();
  // The model speaks one sentence at a time.
  #queue: Promise<unknown> = Promise.resolve();

  async init(): Promise<boolean> {
    const { supported, installed } = await getVieneuStatus();
    return supported && installed;
  }

  async getAllVoices(): Promise<TTSVoice[]> {
    return (await this.init()) ? VIENEU_VOICES : [];
  }

  // The manifest's order keeps the recommended voices on top.
  compareVoices(a: TTSVoice, b: TTSVoice): number {
    return VIENEU_VOICES.indexOf(a) - VIENEU_VOICES.indexOf(b);
  }

  pickDefaultVoice(voices: TTSVoice[]): string | undefined {
    return voices.find((v) => v.id === DEFAULT_VIENEU_VOICE)?.id;
  }

  async synthesize(
    { text, voice }: SpeechSynthesisRequest,
    signal: AbortSignal,
  ): Promise<SpeechSynthesisResult> {
    if (signal.aborted) throw aborted();
    const audio = await this.#audioOf(text, voice || DEFAULT_VIENEU_VOICE, signal);
    if (!audio.length) throw new SpeechSynthesisPermanentError('Nothing to say');
    return { audio: audio.slice().buffer, boundaries: [] };
  }

  #audioOf(text: string, voice: string, signal: AbortSignal) {
    const key = `${voice}\n${text}`;
    const known = this.#jobs.get(key);
    if (known) {
      known.signals.push(signal);
      // Most recently used last.
      this.#jobs.delete(key);
      this.#jobs.set(key, known);
      return known.audio;
    }
    const job: Job = {
      signals: [signal],
      audio: this.#queue.then(() => {
        if (job.signals.every((s) => s.aborted)) throw aborted();
        return synthesizeVieneu(text, voice, 'wav');
      }),
    };
    this.#queue = job.audio.catch(() => {
      if (this.#jobs.get(key) === job) this.#jobs.delete(key);
    });
    this.#jobs.set(key, job);
    if (this.#jobs.size > KEPT_SENTENCES) {
      this.#jobs.delete(this.#jobs.keys().next().value!);
    }
    return job.audio;
  }

  async shutdown(): Promise<void> {
    this.#jobs.clear();
    // Not awaited: it waits for the sentence being made.
    unloadVieneu().catch(() => {});
  }
}
