import React, { useState } from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

vi.mock('@/hooks/useTranslation', () => ({ useTranslation: () => (text: string) => text }));

import ThemedPickers from '@/pm/ThemedPickers';
import { askInApp } from '@/pm/askInApp';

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
