// VieNeu-TTS v3 as a SpeechProvider: Vietnamese, on the phone, offline.

import { stubTranslation as _ } from '@/utils/misc';
import type { TTSVoice } from '../types';
import {
  getVieneuStatus,
  synthesizeVieneu,
  unloadVieneu,
  vieneuEngineId,
  type VieneuModel,
} from '../vieneu';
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

// A person who reads in one or both models.
export interface VieneuReader {
  id: string;
  name: string;
  gender: 'female' | 'male';
  region: string;
  style: string;
  models: VieneuModel[];
}

const reader = (
  id: string,
  name: string,
  gender: 'female' | 'male',
  region: string,
  style: string,
  models: VieneuModel[] = ['nano', 'turbo'],
): VieneuReader => ({ id, name, gender, region, style, models });

// The model authors' order; the last four only exist for Nano.
export const VIENEU_READERS: VieneuReader[] = [
  reader('adam_bua', 'Adam bựa', 'male', NORTH, NATURAL),
  reader('truc_ly', 'Trúc Ly', 'female', NORTH, NATURAL),
  reader('anh_khoi', 'Anh Khôi', 'male', NORTH, STORY),
  reader('mai_anh', 'Mai Anh', 'female', NORTH, NEWS),
  reader('minh_quan_pro', 'Minh Quân Pro', 'male', NORTH, NATURAL),
  reader('thuy_dung', 'Thùy Dung', 'female', SOUTH, NEWS),
  reader('thien_tam_duc', 'Thiền Tâm Đức', 'male', NORTH, STORY),
  reader('ngoc_huyen', 'Ngọc Huyền', 'female', NORTH, NATURAL),
  reader('quang_son', 'Quang Sơn', 'male', CENTRAL, NATURAL),
  reader('ngoc_tran', 'Ngọc Trân', 'female', CENTRAL, NATURAL),
  reader('minh_duc', 'Minh Đức', 'male', NORTH, NEWS),
  reader('pham_tuyen', 'Phạm Tuyên', 'male', NORTH, NATURAL),
  reader('thai_son', 'Thái Sơn', 'male', SOUTH, STORY),
  reader('xuan_vinh', 'Xuân Vĩnh', 'male', NORTH, NATURAL),
  reader('thanh_binh', 'Thanh Bình', 'male', NORTH, STORY),
  reader('ngoc_linh', 'Ngọc Linh', 'female', NORTH, STORY),
  reader('doan_trang', 'Đoan Trang', 'female', NORTH, NATURAL),
  reader('thuc_doan', 'Thục Đoan', 'female', SOUTH, STORY),
  reader('minh_triet', 'Minh Triết', 'male', SOUTH, NEWS),
  reader('my_duyen', 'Mỹ Duyên', 'female', SOUTH, STORY),
  reader('quynh_anh', 'Quỳnh Anh', 'female', NORTH, STORY),
  reader('duc_tri', 'Đức Trí', 'male', SOUTH, STORY),
  reader('kim_thanh', 'Kim Thanh', 'female', SOUTH, STORY),
  reader('adam', 'Adam', 'male', SOUTH, NATURAL),
  reader('manh_dung', 'Mạnh Dũng', 'male', NORTH, NATURAL),
  reader('ai_han', 'Ái Hân', 'female', SOUTH, NATURAL, ['nano']),
  reader('huu_quan', 'Hữu Quân', 'male', NORTH, NATURAL, ['nano']),
  reader('minh_quan', 'Minh Quân', 'male', NORTH, NATURAL, ['nano']),
  reader('xuan_tien', 'Xuân Tiên', 'female', NORTH, NATURAL, ['nano']),
];

// Both models name their voices alike, so Nano's ids carry a prefix.
const NANO_PREFIX = 'nano:';

export const vieneuVoiceId = (model: VieneuModel, readerId: string) =>
  model === 'nano' ? NANO_PREFIX + readerId : readerId;

export const parseVieneuVoiceId = (voiceId: string): { model: VieneuModel; readerId: string } =>
  voiceId.startsWith(NANO_PREFIX)
    ? { model: 'nano', readerId: voiceId.slice(NANO_PREFIX.length) }
    : { model: 'turbo', readerId: voiceId };

const voicesOf = (model: VieneuModel): TTSVoice[] =>
  VIENEU_READERS.filter((r) => r.models.includes(model)).map((r) => ({
    id: vieneuVoiceId(model, r.id),
    name: r.name,
    lang: 'vi-VN',
    gender: r.gender,
    literalName: true,
    traits: [r.region, r.style],
  }));

export const VIENEU_VOICES: Record<VieneuModel, TTSVoice[]> = {
  turbo: voicesOf('turbo'),
  nano: voicesOf('nano'),
};

export const VIENEU_MODEL_NAMES: Record<VieneuModel, string> = {
  turbo: 'VieNeu Turbo',
  nano: 'VieNeu Nano',
};

export const DEFAULT_VIENEU_READER = 'minh_quan_pro';

// Sentences kept for replay and for the preload that runs ahead of playback.
const KEPT_SENTENCES = 40;

interface Job {
  // Everyone waiting for the sentence; nobody left means it is not worth making.
  signals: AbortSignal[];
  audio: Promise<Uint8Array<ArrayBuffer>>;
}

const aborted = () => new DOMException('Aborted', 'AbortError');

export class VieneuSpeechProvider implements SpeechProvider {
  readonly id: string;
  readonly label: string;
  readonly fallbackVoiceId: string;
  // Uncompressed, and as quick to make again as to write through the bridge.
  readonly cacheable = false;

  #jobs = new Map<string, Job>();
  // The model speaks one sentence at a time.
  #queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly model: VieneuModel) {
    this.id = vieneuEngineId(model);
    this.label = VIENEU_MODEL_NAMES[model];
    this.fallbackVoiceId = vieneuVoiceId(model, DEFAULT_VIENEU_READER);
  }

  async init(): Promise<boolean> {
    const { supported, installed } = await getVieneuStatus(this.model);
    return supported && installed;
  }

  async getAllVoices(): Promise<TTSVoice[]> {
    return (await this.init()) ? VIENEU_VOICES[this.model] : [];
  }

  // The manifest's order keeps the recommended voices on top.
  compareVoices(a: TTSVoice, b: TTSVoice): number {
    const voices = VIENEU_VOICES[this.model];
    return voices.indexOf(a) - voices.indexOf(b);
  }

  pickDefaultVoice(voices: TTSVoice[]): string | undefined {
    return voices.find((v) => v.id === this.fallbackVoiceId)?.id;
  }

  async synthesize(
    { text, voice }: SpeechSynthesisRequest,
    signal: AbortSignal,
  ): Promise<SpeechSynthesisResult> {
    if (signal.aborted) throw aborted();
    const audio = await this.#audioOf(text, voice || this.fallbackVoiceId, signal);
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
        return synthesizeVieneu(this.model, text, parseVieneuVoiceId(voice).readerId, 'wav');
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
    unloadVieneu(this.model).catch(() => {});
  }
}
