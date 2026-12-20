import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  firstFamily,
  nativeWelcomeReady,
  nativeWelcomeShown,
  saveNativeWelcome,
  toArgb,
  type WelcomeText,
} from '@/pm/nativeWelcome';

const text: WelcomeText = {
  label: 'Choose what to read',
  welcome: 'Welcome to',
  corner: "PrimoGin's reading corner",
  question: 'What would you like to read today?',
  booksSub: 'Books',
  booksGo: 'Read books',
  mangaSub: 'Manga',
  mangaGo: 'Read manga',
  note: 'Note',
  mangaFailed: 'Not opened',
};

const bridge = (state = 'showing') => {
  const save = vi.fn((_json: string) => true);
  const ready = vi.fn();
  window.pmWelcome = { state: () => state, ready, save };
  return { save, ready };
};

afterEach(() => {
  delete window.pmWelcome;
  vi.restoreAllMocks();
});

describe('Android welcome screen', () => {
  it('is not there outside the Android app', () => {
    expect(nativeWelcomeShown()).toBe(false);
    expect(saveNativeWelcome('swallow', false, text)).toBe(false);
    expect(() => nativeWelcomeReady()).not.toThrow();
  });

  it('counts as shown in every state but none', () => {
    bridge('showing');
    expect(nativeWelcomeShown()).toBe(true);
    bridge('closed');
    expect(nativeWelcomeShown()).toBe(true);
    bridge('none');
    expect(nativeWelcomeShown()).toBe(false);
    bridge('something else');
    expect(nativeWelcomeShown()).toBe(false);
  });

  it('turns colours into the ARGB numbers Android keeps', () => {
    expect(toArgb('rgb(16, 20, 27)')).toBe(0xff10141b | 0);
    expect(toArgb('rgba(255, 255, 255, 0.5)')).toBe(0x80ffffff | 0);
    expect(toArgb('rgb(0 0 0 / 12%)')).toBe(0x1f000000);
  });

  it('takes the first family of the interface font', () => {
    expect(firstFamily("'Bitter', 'Inter', sans-serif")).toBe('Bitter');
    expect(firstFamily('"Noto Sans", serif')).toBe('Noto Sans');
    expect(firstFamily('system-ui, sans-serif')).toBe('system-ui');
  });

  it('saves the colours, font, bird and words for the next start', () => {
    const { save } = bridge();
    vi.spyOn(window, 'getComputedStyle').mockReturnValue({
      color: 'rgb(16, 20, 27)',
      getPropertyValue: () => "'Bitter', 'Inter', sans-serif",
    } as unknown as CSSStyleDeclaration);
    expect(saveNativeWelcome('kingfisher', true, text)).toBe(true);
    const saved = JSON.parse(save.mock.calls[0]![0]);
    expect(saved).toMatchObject({
      page: 0xff10141b | 0,
      accent: 0xff10141b | 0,
      font: 'Bitter',
      dark: true,
      bird: 'kingfisher',
    });
    expect(saved.text).toEqual(text);
    expect(document.querySelector('.pm')).toBeNull();
  });

  it('tells Android when the books part is ready', () => {
    const { ready } = bridge();
    nativeWelcomeReady();
    expect(ready).toHaveBeenCalled();
  });
});
