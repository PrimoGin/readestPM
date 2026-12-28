import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// readestPM: signing in to Google Drive. The page in the browser may be closed
// half way, and then Google never answers.
const connectDrive = vi.hoisted(() => vi.fn());
const saveDrive = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/useTranslation', () => {
  const translate = (key: string) => key;
  return { useTranslation: () => translate };
});
vi.mock('@/pm/bookStore/drive', () => ({ connectDrive }));
vi.mock('@/pm/bookStore/accounts', () => ({
  saveDrive,
  saveNas: vi.fn(),
  forgetPlace: vi.fn(),
  nasPassword: async () => '',
}));

import { DrivePage } from '@/pm/bookStore/StoreSettings';

const show = (state: 'visible' | 'hidden') =>
  act(async () => {
    Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
const press = (name: string) =>
  act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe('signing in to Google Drive', () => {
  it('offers to sign in again when the reader is back without an answer', async () => {
    const answers: ((account: string) => void)[] = [];
    connectDrive.mockImplementation(() => new Promise((resolve) => answers.push(resolve)));
    render(<DrivePage />);
    await press('Sign in to Google');
    await show('hidden');
    await act(async () => vi.advanceTimersByTime(60_000));
    expect(screen.getByRole('button', { name: 'Waiting for Google…' })).toHaveProperty(
      'disabled',
      true,
    );
    await show('visible');
    await act(async () => vi.advanceTimersByTime(3000));
    await press('Sign in again');
    await act(async () => answers[1]!('son@example.com'));
    expect(saveDrive).toHaveBeenCalledWith('son@example.com');
  });

  it('goes on when Google answers, and says why when that fails', async () => {
    let fail!: (error: Error) => void;
    connectDrive.mockImplementation((onBack: () => void) => {
      setTimeout(onBack, 100);
      return new Promise((_, reject) => (fail = reject));
    });
    render(<DrivePage />);
    await press('Sign in to Google');
    await show('visible');
    await act(async () => vi.advanceTimersByTime(100));
    await act(async () => vi.advanceTimersByTime(10_000));
    expect(screen.getByRole('button', { name: 'Connecting…' })).toBeTruthy();
    await act(async () => fail(new Error('refused')));
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sign in to Google' })).toBeTruthy();
    expect(saveDrive).not.toHaveBeenCalled();
  });
});
