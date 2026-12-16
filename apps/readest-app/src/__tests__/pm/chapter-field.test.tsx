import React, { useRef, useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { ChapterField } from '@/pm/ChapterField';

afterEach(cleanup);

// The two ends as the export panel keeps them, with its rules for each end.
const Range: React.FC = () => {
  const [range, setRange] = useState<[number, number] | null>([8, 8]);
  const toField = useRef<HTMLInputElement>(null);
  const choose = (a: number, b: number) => setRange([Math.min(a, b), Math.max(a, b)]);
  return (
    <div>
      <ChapterField
        label='From chapter'
        value={range?.[0] ?? null}
        max={2086}
        next={toField}
        onCommit={(from) => choose(from, range ? Math.max(from, range[1]) : from)}
      />
      <ChapterField
        ref={toField}
        label='To chapter'
        value={range?.[1] ?? null}
        max={2086}
        onCommit={(to) => choose(range ? range[0] : to, to)}
      />
      <output>{range ? range.join('-') : 'none'}</output>
    </div>
  );
};

const field = (label: string) => screen.getByLabelText(label) as HTMLInputElement;
const type = (input: HTMLInputElement, text: string) => {
  fireEvent.focus(input);
  for (let i = 1; i <= text.length; i++)
    fireEvent.change(input, { target: { value: text.slice(0, i) } });
};

test('a number on its way to the end of the range leaves the start alone', () => {
  render(<Range />);
  type(field('To chapter'), '81');
  expect(screen.getByText('8-8')).toBeTruthy();
  expect(field('To chapter').value).toBe('81');
  fireEvent.blur(field('To chapter'));
  expect(screen.getByText('8-81')).toBeTruthy();
});

test('Next on the start goes to the end, and an end below the start swaps them', () => {
  render(<Range />);
  type(field('From chapter'), '874');
  fireEvent.keyDown(field('From chapter'), { key: 'Enter' });
  fireEvent.blur(field('From chapter'));
  expect(screen.getByText('874-874')).toBeTruthy();
  type(field('To chapter'), '20');
  fireEvent.blur(field('To chapter'));
  expect(screen.getByText('20-874')).toBeTruthy();
});

test('a number past the last chapter stops at it; an empty field changes nothing', () => {
  render(<Range />);
  type(field('To chapter'), '99999');
  fireEvent.blur(field('To chapter'));
  expect(screen.getByText('8-2086')).toBeTruthy();
  type(field('From chapter'), '');
  fireEvent.change(field('From chapter'), { target: { value: '' } });
  fireEvent.blur(field('From chapter'));
  expect(screen.getByText('8-2086')).toBeTruthy();
  expect(field('From chapter').value).toBe('8');
});
