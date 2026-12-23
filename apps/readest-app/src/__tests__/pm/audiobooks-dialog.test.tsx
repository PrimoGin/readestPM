import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// readestPM: the online audiobooks dialog: Back goes from a book to the list
// first, a book opens at its top, and the list comes back where it was.
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {} }) }));
vi.mock('@/hooks/useTranslation', () => ({ useTranslation: () => (key: string) => key }));
vi.mock('@/context/EnvContext', () => ({ useEnv: () => ({ appService: null }) }));
vi.mock('@/pm/archiveCover', () => ({
  archiveCover: async () => null,
  useArchiveCover: () => null,
}));
vi.mock('@/pm/MyAudiobooks', () => ({ default: () => null }));
vi.mock('@/components/Dialog', () => ({
  default: ({
    children,
    onClose,
    onBack,
  }: {
    children: React.ReactNode;
    onClose: () => void;
    onBack?: () => void;
  }) => (
    <div>
      <button type='button' onClick={onBack ?? onClose}>
        android back
      </button>
      <div data-testid='scroller' className='overflow-y-auto'>
        {children}
      </div>
    </div>
  ),
}));

const answer = (url: string) =>
  url.includes('/metadata/')
    ? {
        metadata: { title: 'Chí Phèo' },
        files: [{ name: '01.mp3', source: 'original', length: '60' }],
      }
    : {
        response: {
          numFound: 1,
          docs: [
            { identifier: 'chi-pheo', title: 'Chí Phèo', creator: 'Nam Cao', language: 'vie' },
          ],
        },
      };

beforeEach(() => {
  vi.stubGlobal('fetch', async (url: string) => ({ ok: true, json: async () => answer(url) }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Back in the online audiobooks dialog', () => {
  it('leaves the book for the list, then the dialog', async () => {
    const { default: AudiobooksDialog } = await import('@/pm/AudiobooksDialog');
    const onClose = vi.fn();
    render(<AudiobooksDialog isOpen onClose={onClose} />);
    const item = await screen.findByText('Chí Phèo');
    const scroller = screen.getByTestId('scroller');
    scroller.scrollTop = 640;

    fireEvent.click(item);
    await screen.findByText('Play from the first chapter');
    expect(scroller.scrollTop).toBe(0);

    fireEvent.click(screen.getByText('android back'));
    await waitFor(() => expect(screen.queryByText('Play from the first chapter')).toBeNull());
    expect(scroller.scrollTop).toBe(640);
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('android back'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('two searches at once', () => {
  it('shows the last one asked for, whichever answers last', async () => {
    const answers: ((title: string) => void)[] = [];
    vi.stubGlobal(
      'fetch',
      () =>
        new Promise((resolve) => {
          answers.push((title) =>
            resolve({
              ok: true,
              json: async () => ({
                response: {
                  numFound: 1,
                  docs: [
                    {
                      identifier: title.replaceAll(' ', '-'),
                      title,
                      creator: 'Nam Cao',
                      language: 'vie',
                    },
                  ],
                },
              }),
            }),
          );
        }),
    );
    const { default: AudiobooksDialog } = await import('@/pm/AudiobooksDialog');
    render(<AudiobooksDialog isOpen onClose={() => {}} />);
    fireEvent.click(screen.getByLabelText('Customize'));
    fireEvent.click(screen.getByText('Newest'));
    fireEvent.click(screen.getByText('Oldest'));
    expect(answers.length).toBeGreaterThanOrEqual(2);
    answers.at(-1)!('Nam Cao oldest');
    await screen.findByText('Nam Cao oldest');
    answers.at(-2)!('Nam Cao newest');
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByText('Nam Cao newest')).toBeNull();
    expect(screen.getByText('Nam Cao oldest')).toBeTruthy();
  });
});
