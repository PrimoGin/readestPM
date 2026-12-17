// VieNeu-TTS v3 and ZeroTTS as SpeechProviders: Vietnamese, on the phone, offline.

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
  type PrefetchOptions,
  type SpeechProvider,
  SpeechSynthesisPermanentError,
  type SpeechSynthesisRequest,
  type SpeechSynthesisResult,
  type TTSLane,
} from './types';

const NORTH = _('Northern');
const CENTRAL = _('Central');
const SOUTH = _('Southern');
const NATURAL = _('Natural');
const STORY = _('Storytelling');
const NEWS = _('News');
const CARTOON = _('Cartoon');
const COMMENTARY = _('Commentary');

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
  // ZeroTTS's own eight, which say nothing of where they are from.
  reader('maichi', 'Mai Chi', 'female', '', STORY, ['zero']),
  reader('baotrang', 'Bảo Trang', 'female', '', NEWS, ['zero']),
  reader('kimoanh', 'Kim Oanh', 'female', '', STORY, ['zero']),
  reader('hamy', 'Hà My', 'female', '', CARTOON, ['zero']),
  reader('giahuy', 'Gia Huy', 'male', '', STORY, ['zero']),
  reader('huuduc', 'Hữu Đức', 'male', '', STORY, ['zero']),
  reader('quangminh', 'Quang Minh', 'male', '', NEWS, ['zero']),
  reader('tiendat', 'Tiến Đạt', 'male', '', COMMENTARY, ['zero']),
];

// Turbo's ids are bare, as saved choices carry them; the others' carry a prefix.
const PREFIXED: VieneuModel[] = ['nano', 'zero'];

export const vieneuVoiceId = (model: VieneuModel, readerId: string) =>
  model === 'turbo' ? readerId : `${model}:${readerId}`;

export const parseVieneuVoiceId = (voiceId: string): { model: VieneuModel; readerId: string } => {
  const model = PREFIXED.find((m) => voiceId.startsWith(`${m}:`));
  return model
    ? { model, readerId: voiceId.slice(model.length + 1) }
    : { model: 'turbo', readerId: voiceId };
};

const voicesOf = (model: VieneuModel): TTSVoice[] =>
  VIENEU_READERS.filter((r) => r.models.includes(model)).map((r) => ({
    id: vieneuVoiceId(model, r.id),
    name: r.name,
    lang: 'vi-VN',
    gender: r.gender,
    literalName: true,
    traits: [r.region, r.style].filter(Boolean),
  }));

export const VIENEU_VOICES: Record<VieneuModel, TTSVoice[]> = {
  turbo: voicesOf('turbo'),
  nano: voicesOf('nano'),
  zero: voicesOf('zero'),
};

export const VIENEU_MODEL_NAMES: Record<VieneuModel, string> = {
  turbo: 'VieNeu Turbo',
  nano: 'VieNeu Nano',
  zero: 'ZeroTTS',
};

export const DEFAULT_VIENEU_READER = 'minh_quan_pro';
export const DEFAULT_ZERO_READER = 'maichi';

// The reader a model falls back to.
export const defaultReaderOf = (model: VieneuModel) =>
  model === 'zero' ? DEFAULT_ZERO_READER : DEFAULT_VIENEU_READER;

// Sentences kept: about the last forty read, for replay, and those made ahead
// of playback.
const KEPT_SENTENCES = 80;

interface Job {
  // Everyone waiting for the sentence; nobody left means it is not worth making.
  signals: AbortSignal[];
  // Wanted for a paragraph further on, not the one being read.
  background: boolean;
  done: boolean;
  audio: Promise<Uint8Array<ArrayBuffer>>;
  make: () => Promise<void>;
  drop: () => void;
}

const aborted = () => new DOMException('Aborted', 'AbortError');

export class VieneuSpeechProvider implements SpeechProvider {
  readonly id: string;
  readonly label: string;
  readonly fallbackVoiceId: string;
  // Uncompressed, and as quick to make again as to write through the bridge.
  readonly cacheable = false;

  #jobs = new Map<string, Job>();
  // The model speaks one sentence at a time: these wait their turn, those for
  // the paragraph being read before those for paragraphs further on.
  #waiting: Job[] = [];
  #busy = false;

  constructor(private readonly model: VieneuModel) {
    this.id = vieneuEngineId(model);
    this.label = VIENEU_MODEL_NAMES[model];
    this.fallbackVoiceId = vieneuVoiceId(model, defaultReaderOf(model));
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
    options?: PrefetchOptions,
  ): Promise<SpeechSynthesisResult> {
    if (signal.aborted) throw aborted();
    const audio = await this.#audioOf(
      text,
      voice || this.fallbackVoiceId,
      signal,
      !!options?.background,
    );
    if (!audio.length) throw new SpeechSynthesisPermanentError('Nothing to say');
    return { audio: audio.slice().buffer, boundaries: [] };
  }

  // The sentences coming up, made one after another in this order while the
  // ones before them play, so the reading does not wait between sentences or
  // paragraphs. Kept in memory only.
  prefetch(
    reqs: SpeechSynthesisRequest[],
    _lane: TTSLane,
    signal: AbortSignal,
    options?: PrefetchOptions,
  ): void {
    for (const req of reqs) {
      if (signal.aborted) return;
      const voice = req.voice || this.fallbackVoiceId;
      this.#audioOf(req.text, voice, signal, !!options?.background)
        .then((audio) => {
          if (!audio.length || signal.aborted) return;
          options?.onDelivered?.(req, { audio: audio.slice().buffer, boundaries: [] });
        })
        .catch(() => {});
    }
  }

  #audioOf(text: string, voice: string, signal: AbortSignal, background: boolean) {
    const key = `${voice}\n${text}`;
    const known = this.#jobs.get(key);
    if (known) {
      if (!known.signals.includes(signal)) known.signals.push(signal);
      if (!background) known.background = false;
      // Most recently used last.
      this.#jobs.delete(key);
      this.#jobs.set(key, known);
      this.#next();
      return known.audio;
    }
    let settle!: {
      resolve: (audio: Uint8Array<ArrayBuffer>) => void;
      reject: (e: unknown) => void;
    };
    const job: Job = {
      signals: [signal],
      background,
      done: false,
      audio: new Promise((resolve, reject) => (settle = { resolve, reject })),
      make: () =>
        synthesizeVieneu(this.model, text, parseVieneuVoiceId(voice).readerId, 'wav').then(
          settle.resolve,
          settle.reject,
        ),
      drop: () => settle.reject(aborted()),
    };
    job.audio
      .catch(() => {
        // Asked again, it is made again.
        if (this.#jobs.get(key) === job) this.#jobs.delete(key);
      })
      .finally(() => {
        job.done = true;
      });
    this.#jobs.set(key, job);
    this.#waiting.push(job);
    this.#forgetOld();
    this.#next();
    return job.audio;
  }

  #next() {
    while (!this.#busy && this.#waiting.length) {
      const at = this.#waiting.findIndex((job) => !job.background);
      const [job] = this.#waiting.splice(at < 0 ? 0 : at, 1);
      if (job!.signals.every((s) => s.aborted)) {
        job!.drop();
        continue;
      }
      this.#busy = true;
      job!.make().finally(() => {
        this.#busy = false;
        this.#next();
      });
    }
  }

  // Sentences already made, oldest first, past what is kept; those still to
  // come stay.
  #forgetOld() {
    for (const [key, job] of this.#jobs) {
      if (this.#jobs.size <= KEPT_SENTENCES) return;
      if (job.done) this.#jobs.delete(key);
    }
  }

  async shutdown(): Promise<void> {
    this.#jobs.clear();
    for (const job of this.#waiting.splice(0)) job.drop();
    // Not awaited: it waits for the sentence being made.
    unloadVieneu(this.model).catch(() => {});
  }
}
