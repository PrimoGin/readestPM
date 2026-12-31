import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { Book } from '@/types/book';
import type { ExportEntry } from '@/pm/exportQueue';

const invoke = vi.fn();
vi.mock('@tauri-apps/api/core', () => ({ invoke: (...args: unknown[]) => invoke(...args) }));
vi.mock('@tauri-apps/api/event', () => ({ listen: async () => () => {} }));
vi.mock('@/services/novel/backgroundPages', () => ({ askForBackgroundOnce: async () => {} }));

import { useLibraryStore } from '@/store/libraryStore';
import { exportedTo, useExportQueue } from '@/pm/exportQueue';

const book = (hash: string) => ({ hash, metaHash: 'novel', title: 'Tiên Nghịch' }) as Book;
const entry = (id: string, lastNumber: number, more: Partial<ExportEntry> = {}) =>
  ({ id, bookHash: 'n1', lastNumber, done: false, error: null, ...more }) as ExportEntry;
const holds = (...entries: ExportEntry[]) => useExportQueue.setState({ entries });
const removing = async (id: string) => {
  const entries = useExportQueue.getState().entries.filter((other) => other.id !== id);
  invoke.mockResolvedValue({ running: false, entries });
  await useExportQueue.getState().remove(id);
};
const reached = (hash = 'n1') => exportedTo(book(hash), useExportQueue.getState().entries);

beforeEach(() => {
  localStorage.clear();
  useLibraryStore.getState().setLibrary([{ ...book('n1'), deletedAt: 1 }, book('n2')]);
});

describe('the chapter a book was exported to', () => {
  test('counts what waits, and not what was taken out unfinished', async () => {
    holds(entry('1', 10, { done: true }), entry('2', 20));
    expect(reached()).toBe(20);
    await removing('2');
    expect(reached()).toBe(10);
  });

  test('forgets a failed export that was taken out', async () => {
    holds(entry('1', 10, { error: 'no space left' }));
    await removing('1');
    expect(reached()).toBe(0);
  });

  test('is kept when a finished one leaves the list, also for a longer file', async () => {
    holds(entry('1', 10, { done: true }));
    expect(reached('n2')).toBe(10);
    await removing('1');
    expect(reached('n1')).toBe(10);
    expect(reached('n2')).toBe(10);
  });
});
