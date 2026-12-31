import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('@/hooks/useTranslation', () => ({ useTranslation: () => (key: string) => key }));
vi.mock('@/hooks/useScreenWakeLock', () => ({ useScreenWakeLock: () => {} }));
vi.mock('@/services/novel/backgroundPages', () => ({
  canFetchInBackground: () => true,
  novelNoticeOpened: async () => null,
}));

import NovelBar from '@/pm/NovelBar';
import { type DownloadState, useNovelDownloads } from '@/services/novel/novelDownloads';

const show = (state: DownloadState) => {
  const job = { id: 'a', toc: { title: 'Kiều' }, links: [{}, {}] };
  useNovelDownloads.setState({
    load: async () => {},
    downloads: [{ job, state, done: 0, minutesLeft: null, error: null }] as never,
  });
  render(<NovelBar onOpen={() => {}} />);
  return screen.getByRole('status').textContent;
};

afterEach(cleanup);

it('says downloading only of a novel that is', () => {
  expect(show('waiting')).toBe('Waiting');
  cleanup();
  expect(show('downloading')).toContain('Downloading');
});
