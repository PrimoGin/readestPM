import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import tinycolor from 'tinycolor2';

vi.mock('@/hooks/useTranslation', () => ({ useTranslation: () => (key: string) => key }));
vi.mock('@/context/EnvContext', () => ({ useEnv: () => ({ appService: null, envConfig: {} }) }));

import LookPage from '@/pm/LookPage';
import { DEFAULT_LOOK, useLookStore } from '@/pm/lookStore';
import { PAPER_SHADES, PAPERS, paperTheme } from '@/pm/paper';
import {
  flashPage,
  leavePaper,
  setPaper,
  setPaperReading,
  useEinkPaper,
  wearPaper,
} from '@/pm/paperLook';
import { useLook } from '@/pm/useLook';
import { useThemeStore } from '@/store/themeStore';
import { themes } from '@/styles/themes';
import { getThemeCode } from '@/utils/style';

const theme = () => useThemeStore.getState();
const reader = () => [theme().readerThemeColor, theme().readerThemeMode];

const Worn = () => {
  useLook();
  useEinkPaper();
  return null;
};

beforeEach(() => {
  localStorage.clear();
  useLookStore.setState({ look: DEFAULT_LOOK });
  theme().setScopedThemeColor('reader', 'sunset');
  theme().setScopedThemeMode('reader', 'light');
  theme().setThemeScope('library');
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('the e-ink paper', () => {
  test('is gray, readable, and a theme the settings do not list', () => {
    for (const paper of PAPERS) {
      const s = PAPER_SHADES[paper];
      for (const under of [s.page, s.surface, s.control]) {
        expect(tinycolor.readability(s.ink, under)).toBeGreaterThan(7);
        expect(tinycolor.readability(s.softInk, under)).toBeGreaterThan(4.5);
      }
      expect(tinycolor.readability(s.accents[0], s.onAccent)).toBeGreaterThan(7);
      expect(tinycolor(s.page).toHsv().s).toBeLessThan(0.05);
      const { color, mode } = paperTheme(paper);
      const found = themes.find(({ name }) => name === color);
      expect(found?.hidden).toBe(true);
      expect(found?.colors[mode]['base-100']).toBe(s.page);
    }
  });

  test('covers the book too, and gives its own colors back', () => {
    wearPaper();
    expect(reader()).toEqual(['paper-gray', 'light']);
    expect(getThemeCode().bg).toBe(PAPER_SHADES.gray.page);
    setPaper('dark');
    expect(reader()).toEqual(['paper-gray', 'dark']);
    expect(getThemeCode().bg).toBe(PAPER_SHADES.dark.page);
    leavePaper();
    expect(reader()).toEqual(['sunset', 'light']);
  });

  test('leaves a book color picked while reading alone', () => {
    wearPaper();
    theme().setScopedThemeColor('reader', 'contrast');
    setPaper('light');
    leavePaper();
    expect(theme().readerThemeColor).toBe('contrast');
  });

  test('can stay off the book', () => {
    wearPaper();
    setPaperReading(false);
    expect(reader()).toEqual(['sunset', 'light']);
    leavePaper();
    wearPaper();
    expect(reader()).toEqual(['sunset', 'light']);
  });

  test('paints the library whatever the night setting says', () => {
    useLookStore.getState().change({ night: 'on' });
    wearPaper();
    render(<Worn />);
    const root = document.documentElement;
    expect(root.dataset['theme']).toBe('paper-gray-light');
    expect(root.style.getPropertyValue('--pm-accent')).toBe(PAPER_SHADES.gray.ink);
    expect(root.dataset['pmGrain']).toBe('');
    // The library menu's light/dark button.
    act(() => theme().setThemeMode('dark'));
    expect(root.dataset['theme']).toBe('paper-gray-dark');
    expect(root.style.getPropertyValue('--pm-accent')).toBe(PAPER_SHADES.dark.ink);
    act(() => setPaper('dark'));
    act(() => theme().setThemeMode('light'));
    expect(root.dataset['theme']).toBe('paper-gray-light');
    expect(root.style.getPropertyValue('--pm-accent')).toBe(PAPER_SHADES.gray.ink);
    act(() => setPaper('gray'));
    cleanup();
    leavePaper();
    render(<Worn />);
    expect(root.dataset['theme']).toBe('bunting-dark');
    expect(root.dataset['pmGrain']).toBeUndefined();
  });
});

describe('choosing it', () => {
  test('the card turns it on and a bird turns it off', () => {
    render(<LookPage />);
    expect(screen.queryByRole('group', { name: 'Paper Ground' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /E-Ink Paper/ }));
    expect(useLookStore.getState().look.eink).toBe(true);
    expect(screen.getByRole('group', { name: 'Paper Ground' })).toBeTruthy();
    // They do nothing on paper.
    expect(screen.queryByText('Accent Color')).toBeNull();
    expect(screen.queryByRole('group', { name: 'Dark Background' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Swallow' }));
    expect(useLookStore.getState().look).toMatchObject({ eink: false, bird: 'swallow' });
  });

  test('the reading switch follows a color picked while reading', () => {
    wearPaper();
    render(<LookPage />);
    const name = 'Also While Reading';
    expect(screen.getByRole('switch', { name }).getAttribute('aria-checked')).toBe('true');
    cleanup();
    theme().setScopedThemeColor('reader', 'contrast');
    render(<LookPage />);
    expect(screen.getByRole('switch', { name }).getAttribute('aria-checked')).toBe('false');
  });
});

describe('the page flash', () => {
  const TRANSIENT = '[data-capture-invalidating-overlay="true"]';
  const flashes = () => document.querySelectorAll('.pm-flash').length;

  test('shows on paper only when asked for, and never fast', () => {
    vi.useFakeTimers({ now: 1_000_000 });
    flashPage('page');
    wearPaper();
    theme().setThemeScope('reader');
    flashPage('page');
    expect(flashes()).toBe(0);
    useLookStore.getState().change({ pageFlash: true });
    flashPage('scroll');
    expect(flashes()).toBe(0);
    flashPage('page');
    expect(flashes()).toBe(1);
    // Kept out of the page pictures the curl is drawn from (useCapturedTurn).
    expect(document.querySelector('.pm-flash')?.matches(TRANSIENT)).toBe(true);
    vi.advanceTimersByTime(300);
    expect(flashes()).toBe(0);
    flashPage('snap');
    expect(flashes()).toBe(0);
    vi.advanceTimersByTime(400);
    flashPage('snap');
    expect(flashes()).toBe(1);
    vi.advanceTimersByTime(300);
  });
});
