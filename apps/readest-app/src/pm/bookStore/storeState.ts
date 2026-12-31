import { create } from 'zustand';
import type { Book } from '@/types/book';
import type { NasAccount } from './nas';
import type { NoteSummary } from './note';
import type { PlaceId } from './place';

// What the phone keeps about the book store, and what is going on in it.

export interface StoreChoices {
  // The password is kept by the phone's own safe (accounts.ts).
  nas: Omit<NasAccount, 'password'> | null;
  drive: { account: string } | null;
  // The place in each book follows the reader from phone to phone.
  rememberPlace: boolean;
  // Books added after `autoSince` go up by themselves.
  auto: boolean;
  autoSince: number;
  // Books taken out of a store, which do not go up by themselves again: the
  // place and the book's metadata (keptOutKey).
  keptOut: string[];
  wifiOnly: boolean;
}

const NO_CHOICES: StoreChoices = {
  nas: null,
  drive: null,
  rememberPlace: true,
  auto: false,
  autoSince: 0,
  keptOut: [],
  wifiOnly: true,
};

export type StorePage = 'shelf' | 'settings' | 'nas' | 'drive';

export interface StoreJob {
  place: PlaceId;
  kind: 'up' | 'down';
  // 0..1
  share: number;
}

// By book hash, for each place.
export type StoreIndex = Record<PlaceId, Record<string, NoteSummary>>;

const CHOICES_KEY = 'pmBookStore';
const INDEX_KEY = 'pmBookStoreIndex';

const load = <T extends object>(key: string, fallback: T): T => {
  try {
    return { ...fallback, ...(JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<T>) };
  } catch {
    return fallback;
  }
};
const keep = (key: string, value: object) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Kept until the app closes.
  }
};

interface BookStoreState {
  choices: StoreChoices;
  index: StoreIndex;
  // By book hash going up, by file id coming down.
  jobs: Record<string, StoreJob>;
  // The store's screen over the bookshelf, null while closed.
  page: StorePage | null;
  // The book whose "send to the store" sheet is open.
  sending: Book | null;
  change(changes: Partial<StoreChoices>): void;
  setIndex(place: PlaceId, notes: Record<string, NoteSummary>): void;
  setJob(key: string, job: StoreJob | null): void;
  open(page: StorePage | null): void;
  askToSend(book: Book | null): void;
}

export const useBookStore = create<BookStoreState>((set, get) => ({
  choices: load(CHOICES_KEY, NO_CHOICES),
  index: load<StoreIndex>(INDEX_KEY, { nas: {}, drive: {} }),
  jobs: {},
  page: null,
  sending: null,
  change: (changes) => {
    const before = get().choices;
    const choices = { ...before, ...changes };
    set({ choices });
    // Places read while this was off were not taken over: read them again.
    if (choices.rememberPlace && !before.rememberPlace) {
      const unread = (notes: Record<string, NoteSummary>) =>
        Object.fromEntries(
          Object.entries(notes).map(([hash, note]) => [hash, { ...note, stamp: '' }]),
        );
      const { index, setIndex } = get();
      for (const id of ['nas', 'drive'] as const) setIndex(id, unread(index[id]));
    }
    keep(CHOICES_KEY, choices);
  },
  setIndex: (place, notes) => {
    const index = { ...get().index, [place]: notes };
    set({ index });
    keep(INDEX_KEY, index);
  },
  setJob: (key, job) => {
    const { [key]: _gone, ...others } = get().jobs;
    set({ jobs: job ? { ...others, [key]: job } : others });
  },
  open: (page) => set({ page }),
  askToSend: (sending) => set({ sending }),
}));

// By metadata: a web novel's file changes as it grows.
export const keptOutKey = (id: PlaceId, { hash, metaHash }: Pick<Book, 'hash' | 'metaHash'>) =>
  `${id}:${metaHash || hash}`;

export const connectedPlaces = ({ nas, drive }: StoreChoices): PlaceId[] => [
  ...(nas ? (['nas'] as const) : []),
  ...(drive ? (['drive'] as const) : []),
];

/** The connected places that hold this book. */
export const placesWith = (hash: string): PlaceId[] => {
  const { choices, index } = useBookStore.getState();
  return connectedPlaces(choices).filter((id) => index[id][hash]);
};
