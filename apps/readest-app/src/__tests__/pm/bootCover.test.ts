import { afterEach, describe, expect, it, vi } from 'vitest';
import { BOOT_SCRIPT, dropBootCover, welcomeDrawn } from '@/pm/bootCover';

const root = () => document.documentElement;

afterEach(() => {
  delete window.pmBoot;
  localStorage.clear();
  dropBootCover();
  root().style.removeProperty('--pm-boot');
  root().style.removeProperty('--pm-boot-color');
  vi.useRealTimers();
});

describe('boot cover', () => {
  it('does nothing outside the Android app', () => {
    new Function(BOOT_SCRIPT)();
    expect(root().hasAttribute('data-pm-boot')).toBe(false);
  });

  it('covers the page in the saved welcome background, and lifts after 4 s', () => {
    vi.useFakeTimers();
    window.pmBoot = { save: vi.fn() };
    localStorage.setItem('pmBootBg', 'radial-gradient(red, blue), rgb(16, 20, 27)');
    new Function(BOOT_SCRIPT)();
    expect(root().hasAttribute('data-pm-boot')).toBe(true);
    expect(root().style.getPropertyValue('--pm-boot-color')).toBe('rgb(16, 20, 27)');
    vi.advanceTimersByTime(4000);
    expect(root().hasAttribute('data-pm-boot')).toBe(false);
  });

  it('ignores a saved value that could break out of the style', () => {
    window.pmBoot = { save: vi.fn() };
    localStorage.setItem('pmBootBg', 'red;} body{display:none');
    new Function(BOOT_SCRIPT)();
    expect(root().style.getPropertyValue('--pm-boot')).toBe('#10141b');
  });

  it('keeps the welcome background for the next start and lifts the cover', () => {
    const save = vi.fn();
    window.pmBoot = { save };
    root().setAttribute('data-pm-boot', '');
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(0);
      return 0;
    });
    const welcome = document.createElement('div');
    welcome.style.backgroundColor = 'rgb(16, 20, 27)';
    document.body.appendChild(welcome);
    welcomeDrawn(welcome);
    expect(save).toHaveBeenCalledWith(0xff10141b | 0);
    expect(localStorage.getItem('pmBootBg')).toBe('rgb(16, 20, 27)');
    expect(root().hasAttribute('data-pm-boot')).toBe(false);
    welcome.remove();
  });
});
