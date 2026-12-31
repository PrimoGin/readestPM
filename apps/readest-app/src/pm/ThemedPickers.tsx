'use client';

import clsx from 'clsx';
import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { MdCheck } from 'react-icons/md';
import { useTranslation } from '@/hooks/useTranslation';
import { useDeviceControlStore } from '@/store/deviceStore';
import { eventDispatcher } from '@/utils/event';
import { getOSPlatform } from '@/utils/misc';
import { setAskInApp } from './askInApp';
import './pm.css';

// readestPM: Android draws a <select>'s options and the app's yes/no questions
// in its own grey dialogs (iOS in its own wheel and alerts). This puts both in a sheet in the app's colors
// instead, for every <select> in the app, without changing each one.

const ACTIVE_CLASS = 'pm-own-pickers';

interface Choice {
  value: string;
  label: string;
  disabled: boolean;
}

type Sheet =
  | { kind: 'select'; select: HTMLSelectElement; title: string; choices: Choice[]; value: string }
  | { kind: 'ask'; message: string; resolve: (yes: boolean) => void };

// Sets the value the way a tap on an option does, so React's onChange runs.
export const chooseOption = (select: HTMLSelectElement, value: string) => {
  const setValue = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
  if (setValue) setValue.call(select, value);
  else select.value = value;
  select.dispatchEvent(new Event('input', { bubbles: true }));
  select.dispatchEvent(new Event('change', { bubbles: true }));
};

const SLOP = 8;
const contains = (rect: DOMRect, x: number, y: number) =>
  rect.width > 0 &&
  rect.height > 0 &&
  x >= rect.left - SLOP &&
  x <= rect.right + SLOP &&
  y >= rect.top &&
  y <= rect.bottom;

// The select under a tap. Selects take no taps while the sheets are on, so the
// tap lands on what holds one, like the arrow drawn beside it. What lies over
// a select without holding it, like the sheet itself, keeps its own taps.
export const selectAt = (target: EventTarget | null, x: number, y: number) => {
  if (!(target instanceof Element)) return null;
  const own = target.closest('select');
  if (own) return own;
  const beside = target.parentElement?.querySelector(':scope > select');
  if (beside instanceof HTMLSelectElement && contains(beside.getBoundingClientRect(), x, y)) {
    return beside;
  }
  // The arrow and the label stand for their select; a heading beside it does not.
  const holder = target.closest('div,label');
  if (holder?.matches('label') || (target.closest('svg') && !target.closest('button,a'))) {
    const inHolder = holder?.querySelectorAll(':scope > select');
    if (inHolder?.length === 1) return inHolder[0] as HTMLSelectElement;
  }
  const under = [...target.querySelectorAll('select')].filter((select) =>
    contains(select.getBoundingClientRect(), x, y),
  );
  return under[under.length - 1] ?? null;
};

const titleOf = (select: HTMLSelectElement) =>
  select.getAttribute('aria-label') ||
  (select.labels?.[0]?.textContent ?? '').trim() ||
  select.closest('label')?.textContent?.trim().split('\n')[0] ||
  '';

const ThemedPickers: React.FC<{ force?: boolean }> = ({ force = false }) => {
  const _ = useTranslation();
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [active, setActive] = useState(force);

  useEffect(() => {
    // On iPhone too, so the two apps look the same.
    if (!force && ['android', 'ios'].includes(getOSPlatform())) setActive(true);
  }, [force]);

  useEffect(() => {
    if (!active) return;
    const root = document.documentElement;
    root.classList.add(ACTIVE_CLASS);
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented) return;
      const select = selectAt(event.target, event.clientX, event.clientY);
      if (!select || select.disabled || select.multiple) return;
      event.preventDefault();
      event.stopPropagation();
      setSheet({
        kind: 'select',
        select,
        title: titleOf(select),
        value: select.value,
        choices: [...select.options].map((option) => ({
          value: option.value,
          label: option.label || option.text,
          disabled: option.disabled,
        })),
      });
    };
    document.addEventListener('click', onClick, true);
    setAskInApp(
      (message) =>
        new Promise<boolean>((resolve) =>
          setSheet((open) => {
            // One question at a time; the one it takes the place of is a no.
            if (open?.kind === 'ask') open.resolve(false);
            return { kind: 'ask', message, resolve };
          }),
        ),
    );
    return () => {
      root.classList.remove(ACTIVE_CLASS);
      document.removeEventListener('click', onClick, true);
      setAskInApp(null);
    };
  }, [active]);

  const close = useCallback(() => {
    setSheet((open) => {
      if (open?.kind === 'ask') open.resolve(false);
      return null;
    });
  }, []);

  useEffect(() => {
    if (!sheet) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        close();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [sheet, close]);

  // Android's Back closes the sheet, not the screen behind it. Asked last, so
  // it is told first (dispatchSync).
  const isOpen = sheet !== null;
  useEffect(() => {
    if (!isOpen || getOSPlatform() !== 'android') return;
    const { acquireBackKeyInterception, releaseBackKeyInterception } =
      useDeviceControlStore.getState();
    const onBack = (event: CustomEvent) => {
      if (event.detail.keyName !== 'Back') return false;
      close();
      return true;
    };
    acquireBackKeyInterception();
    eventDispatcher.onSync('native-key-down', onBack);
    return () => {
      eventDispatcher.offSync('native-key-down', onBack);
      releaseBackKeyInterception();
    };
  }, [isOpen, close]);

  if (!sheet) return null;

  const pick = (value: string) => {
    if (sheet.kind !== 'select') return;
    setSheet(null);
    if (value !== sheet.select.value) chooseOption(sheet.select, value);
  };
  const answer = (yes: boolean) => {
    if (sheet.kind !== 'ask') return;
    setSheet(null);
    sheet.resolve(yes);
  };

  return createPortal(
    <div
      className='pm fixed inset-0 z-[2147483000] flex items-end justify-center bg-black/45 px-3'
      style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}
      onClick={close}
    >
      <div
        role='dialog'
        aria-modal='true'
        aria-label={sheet.kind === 'select' ? sheet.title : undefined}
        className='flex max-h-[70vh] w-full max-w-md flex-col overflow-hidden rounded-3xl shadow-2xl'
        style={{ background: 'var(--surface)', color: 'var(--ink)' }}
        onClick={(event) => event.stopPropagation()}
      >
        {sheet.kind === 'select' ? (
          <>
            {sheet.title && (
              <p
                className='px-5 pb-1 pt-4 text-[0.85em] font-semibold'
                style={{ color: 'var(--soft)' }}
              >
                {sheet.title}
              </p>
            )}
            <div role='listbox' className='overflow-y-auto px-2 pb-2 pt-1'>
              {sheet.choices.map((choice) => {
                const current = choice.value === sheet.value;
                return (
                  <button
                    key={choice.value}
                    type='button'
                    role='option'
                    aria-selected={current}
                    disabled={choice.disabled}
                    onClick={() => pick(choice.value)}
                    className={clsx(
                      'flex min-h-12 w-full items-center gap-3 rounded-2xl px-3 py-2 text-start disabled:opacity-40',
                      current && 'font-semibold',
                    )}
                    style={current ? { background: 'var(--control)' } : undefined}
                  >
                    <span className='min-w-0 flex-1 leading-snug'>{choice.label}</span>
                    <span
                      className='flex w-5 shrink-0 justify-center'
                      style={{ color: 'var(--accent)' }}
                    >
                      {current && <MdCheck className='h-5 w-5' aria-hidden='true' />}
                    </span>
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          <div className='p-5'>
            <p className='whitespace-pre-line leading-relaxed'>{sheet.message}</p>
            <div className='mt-5 flex justify-end gap-2'>
              <button type='button' className='pm-button' onClick={() => answer(false)}>
                {_('Cancel')}
              </button>
              <button
                type='button'
                className='pm-button'
                style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
                onClick={() => answer(true)}
              >
                {_('OK')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
};

export default ThemedPickers;
