import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// readestPM: the open book tells the store its place, and offers a later one
// from another phone.
const pushPosition = vi.fn(async (..._args: unknown[]) => {});
const newerPlace = vi.fn(async (..._args: unknown[]): Promise<unknown> => null);
const goTo = vi.fn(async () => {});
const reader = vi.hoisted(() => ({
  config: null as null | Record<string, unknown>,
  progress: null as null | { location: string },
}));
const env = { appService: { isIOSApp: false }, envConfig: {} };

vi.mock('@/context/EnvContext', () => ({ useEnv: () => env }));
const translate = (key: string, values: Record<string, unknown> = {}) =>
  key.replace(/{{(\w+)}}/g, (_, name) => String(values[name]));
vi.mock('@/hooks/useTranslation', () => ({ useTranslation: () => translate }));
vi.mock('@/pm/bookStore/sync', () => ({
  pushPosition: (...args: unknown[]) => pushPosition(...args),
  newerPlace: (...args: unknown[]) => newerPlace(...args),
}));
vi.mock('@/store/readerProgressStore', () => ({ useBookProgress: () => reader.progress }));
vi.mock('@/store/bookDataStore', () => ({
  useBookDataStore: {
    getState: () => ({
      getConfig: () => reader.config,
      setConfig: (_key: string, changes: object) => {
        reader.config = { ...reader.config, ...changes };
      },
    }),
  },
}));
vi.mock('@/store/readerStore', () => ({
  useReaderStore: {
    getState: () => ({ getViewState: () => ({ isPrimary: true }), getView: () => ({ goTo }) }),
  },
}));

import { setAskInApp } from '@/pm/askInApp';
import { useStorePosition } from '@/pm/bookStore/useStorePosition';
import { eventDispatcher } from '@/utils/event';

// The store's code is loaded on first use.
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

const show = (state: 'visible' | 'hidden') =>
  act(async () => {
    Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    await settle();
  });
const note = {
  device: 'iPhone',
  progress: [45, 100],
  book: { config: { location: 'theirs', updatedAt: 50 }, booknotes: [{ id: 'n', cfi: 'n' }] },
};
const openBook = async () => {
  const hook = renderHook(() => useStorePosition('h1-0'));
  await act(settle);
  return hook;
};

beforeEach(() => {
  reader.config = { location: 'mine', updatedAt: 10, booknotes: [] };
  reader.progress = { location: 'mine' };
  newerPlace.mockResolvedValue(null);
});
afterEach(() => {
  cleanup();
  setAskInApp(null);
  vi.clearAllMocks();
});

describe('the place in the open book', () => {
  it('goes up when the app is left, once for each place', async () => {
    await openBook();
    await show('hidden');
    expect(pushPosition).not.toHaveBeenCalled();
    reader.config = { ...reader.config, location: 'further' };
    await show('hidden');
    await show('hidden');
    expect(pushPosition).toHaveBeenCalledTimes(1);
    expect(pushPosition.mock.calls[0]!.slice(1)).toMatchObject(['h1', { location: 'further' }]);
  });

  it('goes up when the book is closed', async () => {
    await openBook();
    reader.config = { ...reader.config, location: 'further' };
    await act(async () => {
      await eventDispatcher.dispatch('sync-book-progress', { bookKey: 'other-0' });
      expect(pushPosition).not.toHaveBeenCalled();
      await eventDispatcher.dispatch('sync-book-progress', { bookKey: 'h1-0' });
      await settle();
    });
    expect(pushPosition).toHaveBeenCalledTimes(1);
  });

  it('follows the other phone when the reader says so', async () => {
    const ask = vi.fn(async (_question: string) => true);
    setAskInApp(ask);
    newerPlace.mockResolvedValue(note);
    await openBook();
    expect(newerPlace.mock.calls[0]!.slice(1)).toEqual(['h1', 10]);
    expect(ask).toHaveBeenCalledWith('iPhone is at 45% of this book. Go there?');
    expect(goTo).toHaveBeenCalledWith('theirs');
    expect(reader.config!['booknotes']).toHaveLength(1);
  });

  it('stays where it is when the reader says no, and does not ask again', async () => {
    const ask = vi.fn(async (_question: string) => false);
    setAskInApp(ask);
    newerPlace.mockImplementation(async (_env, _hash, since) =>
      (since as number) < 50 ? note : null,
    );
    await openBook();
    await show('visible');
    expect(ask).toHaveBeenCalledTimes(1);
    expect(goTo).not.toHaveBeenCalled();
  });
});
