// readestPM: Internet Archive audiobooks marked with a heart in the online
// audiobooks dialog (AudiobooksDialog.tsx), shown under "Mine". Kept on this
// device only. A favourite need not be on the bookshelf: it is the archive.org
// item, opened again from there.

import { useSyncExternalStore } from 'react';

export interface FavoriteAudiobook {
  id: string;
  title: string;
  creator: string;
}

const KEY = 'pmAudioFavorites';
const listeners = new Set<() => void>();
let cache: FavoriteAudiobook[] | null = null;

const read = (): FavoriteAudiobook[] => {
  if (cache) return cache;
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    cache = Array.isArray(parsed)
      ? parsed.filter(
          (f): f is FavoriteAudiobook =>
            !!f && typeof f.id === 'string' && typeof f.title === 'string',
        )
      : [];
  } catch {
    cache = [];
  }
  return cache;
};

const write = (next: FavoriteAudiobook[]) => {
  cache = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Kept until the app closes.
  }
  for (const listener of listeners) listener();
};

export const isFavorite = (id: string) => read().some((f) => f.id === id);

/** Adds the book to the favourites, newest first, or takes it off. */
export const toggleFavorite = (book: FavoriteAudiobook) => {
  const list = read();
  write(
    list.some((f) => f.id === book.id)
      ? list.filter((f) => f.id !== book.id)
      : [{ id: book.id, title: book.title, creator: book.creator ?? '' }, ...list],
  );
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const EMPTY: FavoriteAudiobook[] = [];

export const useFavorites = (): FavoriteAudiobook[] =>
  useSyncExternalStore(subscribe, read, () => EMPTY);

/** For tests: forget what was read, as a fresh start of the app would. */
export const resetFavoritesCache = () => {
  cache = null;
};
