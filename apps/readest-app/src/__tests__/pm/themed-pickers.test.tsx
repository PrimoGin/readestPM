import React, { useState } from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

vi.mock('@/hooks/useTranslation', () => ({ useTranslation: () => (text: string) => text }));

const os = vi.hoisted(() => ({ name: 'linux' }));
vi.mock('@/utils/misc', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/misc')>()),
  getOSPlatform: () => os.name,
}));
vi.mock('@/utils/bridge', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/bridge')>()),
  interceptKeys: vi.fn(async () => {}),
}));

import ThemedPickers from '@/pm/ThemedPickers';
import { askInApp } from '@/pm/askInApp';
import { eventDispatcher } from '@/utils/event';

afterEach(cleanup);

const Book: React.FC = () => {
  const [book, setBook] = useState('a');
  return (
    <div>
      <select aria-label='Book' value={book} onChange={(event) => setBook(event.target.value)}>
        <option value='a'>Tiên Nghịch</option>
        <option value='b'>Tôi Đọc Sách Ít</option>
      </select>
      <output>{book}</output>
    </div>
  );
};

test('a select opens the app’s own sheet, and its choice reaches onChange', () => {
  render(
    <>
      <ThemedPickers force />
      <Book />
    </>,
  );
  expect(document.documentElement.classList.contains('pm-own-pickers')).toBe(true);
  fireEvent.click(screen.getByLabelText('Book'));
  const sheet = within(screen.getByRole('dialog', { name: 'Book' }));
  expect(sheet.getByRole('option', { name: 'Tiên Nghịch' }).getAttribute('aria-selected')).toBe(
    'true',
  );
  fireEvent.click(sheet.getByRole('option', { name: 'Tôi Đọc Sách Ít' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.getByText('b')).toBeTruthy();
});

test('a question is asked in the app’s own sheet', async () => {
  render(<ThemedPickers force />);
  let answer: Promise<boolean> | null = null;
  act(() => {
    answer = askInApp('Delete this conversation?');
  });
  expect(screen.getByText('Delete this conversation?')).toBeTruthy();
  fireEvent.click(screen.getByText('OK'));
  await expect(answer).resolves.toBe(true);
});

test('off the phone, the system draws them as before', () => {
  render(<ThemedPickers />);
  expect(askInApp('?')).toBeNull();
});

test('Android’s Back closes the sheet and not what is behind it', () => {
  os.name = 'android';
  const behind = vi.fn(() => true);
  eventDispatcher.onSync('native-key-down', behind);
  const back = () => {
    let used = false;
    act(() => {
      used = eventDispatcher.dispatchSync('native-key-down', { keyName: 'Back' });
    });
    return used;
  };
  try {
    render(
      <>
        <ThemedPickers />
        <Book />
      </>,
    );
    fireEvent.click(screen.getByLabelText('Book'));
    expect(screen.getByRole('dialog', { name: 'Book' })).toBeTruthy();
    expect(back()).toBe(true);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(behind).not.toHaveBeenCalled();
    back();
    expect(behind).toHaveBeenCalledTimes(1);
  } finally {
    eventDispatcher.offSync('native-key-down', behind);
    os.name = 'linux';
  }
});

test('a question that takes the place of another answers it with no', async () => {
  render(<ThemedPickers force />);
  let first: Promise<boolean> | null = null;
  act(() => {
    first = askInApp('First?');
  });
  act(() => {
    void askInApp('Second?');
  });
  await expect(first).resolves.toBe(false);
  expect(screen.getByText('Second?')).toBeTruthy();
});

// jsdom lays nothing out: the select gets a place on the screen here.
const placeAt = (element: Element, left: number, top: number, width: number, height: number) => {
  element.getBoundingClientRect = () => new DOMRect(left, top, width, height);
};

test('a choice lying over a select behind the sheet is the one taken', () => {
  render(
    <>
      <ThemedPickers force />
      <Book />
    </>,
  );
  const select = screen.getByLabelText('Book');
  placeAt(select, 0, 0, 400, 800);
  fireEvent.click(select, { clientX: 100, clientY: 100 });
  const sheet = within(screen.getByRole('dialog', { name: 'Book' }));
  fireEvent.click(sheet.getByRole('option', { name: 'Tôi Đọc Sách Ít' }), {
    clientX: 100,
    clientY: 100,
  });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.getByText('b')).toBeTruthy();
});

test('OK over a select behind the question answers the question', async () => {
  render(
    <>
      <ThemedPickers force />
      <Book />
    </>,
  );
  placeAt(screen.getByLabelText('Book'), 0, 0, 400, 800);
  let answer: Promise<boolean> | null = null;
  act(() => {
    answer = askInApp('Delete?');
  });
  fireEvent.click(screen.getByText('OK'), { clientX: 100, clientY: 100 });
  expect(screen.queryByRole('dialog')).toBeNull();
  await expect(answer).resolves.toBe(true);
});

test('beside a select, its arrow opens it and a heading does not', () => {
  render(
    <>
      <ThemedPickers force />
      <div data-testid='row'>
        <h1>Reading Voices</h1>
        <select aria-label='Which book'>
          <option value='a'>All Books</option>
        </select>
        <svg data-testid='arrow'>
          <path data-testid='line' />
        </svg>
      </div>
    </>,
  );
  placeAt(screen.getByLabelText('Which book'), 200, 0, 100, 40);
  fireEvent.click(screen.getByText('Reading Voices'), { clientX: 20, clientY: 20 });
  expect(screen.queryByRole('dialog')).toBeNull();
  // The select takes no taps itself, so one on it lands on the row.
  fireEvent.click(screen.getByTestId('row'), { clientX: 250, clientY: 20 });
  expect(screen.getByRole('dialog', { name: 'Which book' })).toBeTruthy();
  fireEvent.keyDown(document, { key: 'Escape' });
  fireEvent.click(screen.getByTestId('line'), { clientX: 320, clientY: 20 });
  expect(screen.getByRole('dialog', { name: 'Which book' })).toBeTruthy();
});
