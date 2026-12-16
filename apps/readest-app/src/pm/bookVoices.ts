import { create } from 'zustand';
import {
  DEFAULT_VIENEU_READER,
  defaultReaderOf,
  parseVieneuVoiceId,
  VIENEU_READERS,
  VIENEU_VOICES,
  type VieneuReader,
  vieneuVoiceId,
} from '@/services/tts/providers/vieneu';
import type { TTSController } from '@/services/tts/TTSController';
import { TTSUtils } from '@/services/tts/TTSUtils';
import {
  VIENEU_MODELS,
  type VieneuModel,
  type VieneuStatus,
  vieneuEngineId,
} from '@/services/tts/vieneu';

// Which offline voice reads which book. A book without its own follows the
// voice for all books, which is the reader's default voice for Vietnamese.

const KEY = 'pmBookVoices';
const LANG = 'vi';

const isVoice = (id: unknown): id is string =>
  VIENEU_MODELS.some((model) => VIENEU_VOICES[model].some((voice) => voice.id === id));

export const readerOf = (voiceId: string): VieneuReader =>
  VIENEU_READERS.find((r) => r.id === parseVieneuVoiceId(voiceId).readerId) ?? VIENEU_READERS[0]!;

const load = (): Record<string, string> => {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return Object.fromEntries(
      Object.entries(stored as Record<string, unknown>).filter((entry): entry is [string, string] =>
        isVoice(entry[1]),
      ),
    );
  } catch {
    return {};
  }
};

// Null when another engine, or none, reads Vietnamese by default.
const loadCommon = (): string | null => {
  const chosen = TTSUtils.getDefaultVoice(LANG);
  return chosen && isVoice(chosen.voiceId) ? chosen.voiceId : null;
};

interface BookVoicesState {
  // By book hash.
  own: Record<string, string>;
  common: string | null;
  // Null for the voice of all books.
  setVoice(bookHash: string | null, voiceId: string): void;
  clearVoice(bookHash: string): void;
  reload(): void;
}

export const useBookVoices = create<BookVoicesState>((set, get) => {
  const saveOwn = (own: Record<string, string>) => {
    set({ own });
    try {
      localStorage.setItem(KEY, JSON.stringify(own));
    } catch {
      // Kept until the app closes.
    }
  };
  return {
    own: typeof localStorage === 'undefined' ? {} : load(),
    common: typeof localStorage === 'undefined' ? null : loadCommon(),
    setVoice: (bookHash, voiceId) => {
      if (bookHash) {
        saveOwn({ ...get().own, [bookHash]: voiceId });
        return;
      }
      TTSUtils.setDefaultVoice(vieneuEngineId(parseVieneuVoiceId(voiceId).model), LANG, voiceId);
      set({ common: voiceId });
    },
    clearVoice: (bookHash) => {
      const { [bookHash]: _removed, ...own } = get().own;
      saveOwn(own);
    },
    reload: () => set({ own: load(), common: loadCommon() }),
  };
});

// A book whose file is replaced gets a new hash.
export const moveBookVoice = (from: string, to: string) => {
  const { own, setVoice, clearVoice } = useBookVoices.getState();
  const voiceId = own[from];
  if (!voiceId || from === to) return;
  clearVoice(from);
  setVoice(to, voiceId);
};

type Models = Record<VieneuModel, VieneuStatus> | null;

// The chosen voice, or the same person in the model that is on the phone.
export const playableVoice = (voiceId: string, models: Models): string | null => {
  if (!models) return null;
  const { model, readerId } = parseVieneuVoiceId(voiceId);
  if (models[model].installed) return voiceId;
  const here = VIENEU_MODELS.filter((m) => m !== model && models[m].installed);
  const same = here.find((m) => readerOf(voiceId).models.includes(m));
  if (same) return vieneuVoiceId(same, readerId);
  const other = here[0];
  return other ? vieneuVoiceId(other, defaultReaderOf(other)) : null;
};

export const voiceForBook = (
  { own, common }: Pick<BookVoicesState, 'own' | 'common'>,
  bookHash: string | null,
): string => (bookHash && own[bookHash]) || common || vieneuVoiceId('turbo', DEFAULT_VIENEU_READER);

// Reading starts with the book's own voice, if it has one.
export const applyBookVoice = (controller: TTSController, bookHash: string, lang: string) => {
  const voiceId = useBookVoices.getState().own[bookHash];
  if (!voiceId || !lang.toLowerCase().startsWith(LANG)) return;
  const { readerId } = parseVieneuVoiceId(voiceId);
  const others = readerOf(voiceId).models.map((model) => vieneuVoiceId(model, readerId));
  // Another model's voice of the same person, when only that one is here.
  const here = [voiceId, ...others].find((id) =>
    controller.ttsVieneuVoices.some((voice) => voice.id === id),
  );
  if (here) controller.readWithVoice(here);
};

// A voice picked while reading belongs to that book. Returns whether the other
// books should follow it: for other engines, and until they have a voice.
export const rememberBookVoice = (bookHash: string, voiceId: string): boolean => {
  const { common, own, setVoice, clearVoice, reload } = useBookVoices.getState();
  if (!isVoice(voiceId)) {
    if (own[bookHash]) clearVoice(bookHash);
    // The engine's choice is saved by the controller, after this.
    queueMicrotask(reload);
    return true;
  }
  setVoice(bookHash, voiceId);
  if (common) return false;
  setVoice(null, voiceId);
  return true;
};
