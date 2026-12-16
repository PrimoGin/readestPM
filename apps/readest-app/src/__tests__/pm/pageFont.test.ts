import { expect, test } from 'vitest';
import { pageFontFamily } from '@/pm/pageFont';
import type { ViewSettings } from '@/types/book';

const settings = {
  serifFont: 'Bitter',
  sansSerifFont: 'Roboto',
  monospaceFont: 'Consolas',
  defaultFont: 'Sans-serif',
  defaultCJKFont: 'LXGW WenKai',
} as ViewSettings;

test('the list takes the font of the page’s text, then the reader’s setting', () => {
  document.body.innerHTML =
    '<p style="font-family: Arial">Chương 1</p>' +
    '<p style="font-family: Bitter">Lý Tra không dám đến gần, đành lặng lẽ vòng ra phía sau lều.</p>';
  expect(pageFontFamily([document], settings)).toMatch(/^"?Bitter"?, "Roboto"/);
  expect(pageFontFamily([], settings)).toMatch(/^"Roboto"/);
});
