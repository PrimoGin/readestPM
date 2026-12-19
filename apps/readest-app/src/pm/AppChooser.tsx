// Lucian UX/UI Prompt #216 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#216
// Lucian UX/UI Prompt #425 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#425
import React, { useEffect, useState } from 'react';
import { useEnv } from '@/context/EnvContext';
import { useKeyDownActions } from '@/hooks/useKeyDownActions';
import { useTranslation } from '@/hooks/useTranslation';
import { useThemeStore } from '@/store/themeStore';
import { openManga } from '@/utils/bridge';
import { eventDispatcher } from '@/utils/event';
import { useLookStore } from './lookStore';
import './pm.css';
import './appChooser.css';

// How long the entrance lasts: the note's delay and its slide.
const ENTRANCE_LENGTH = 620 + 500;

const Arrow = () => (
  <svg viewBox='0 0 12 12' aria-hidden='true'>
    <path d='M2.5 6h7M6.5 3l3 3-3 3' />
  </svg>
);

// Each word of the headline slides up from under a hidden line (#216).
const Words: React.FC<{ lines: string[]; start: number }> = ({ lines, start }) => {
  let delay = start;
  return (
    <>
      {lines.map((line, l) => (
        <span key={l} className='pmc-ln'>
          {line.split(' ').map((word, w, all) => {
            const d = delay;
            delay += 45;
            return (
              <React.Fragment key={w}>
                <span className='pmc-w'>
                  <span style={{ ['--d' as string]: d }}>{word}</span>
                </span>
                {w < all.length - 1 ? ' ' : null}
              </React.Fragment>
            );
          })}
        </span>
      ))}
    </>
  );
};

// Shown each time the app starts on Android: open readestPM (books) or
// readestPMG (manga, from Mihon). The open-book button in the Library still
// opens readestPMG later on.
const AppChooser: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const _ = useTranslation();
  const { appService } = useEnv();
  const { look } = useLookStore();
  const insets = useThemeStore((state) => state.safeAreaInsets);
  const [entered, setEntered] = useState(false);
  const [settled, setSettled] = useState(false);
  const [leaving, setLeaving] = useState(false);

  // The entrance starts on the first frames; the cards' glow and shine only
  // once everything is in place, so each card slides in as one flat picture.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        setEntered(true);
        timer = setTimeout(() => setSettled(true), ENTRANCE_LENGTH);
      });
    });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, []);

  const leave = () => {
    setLeaving(true);
    setTimeout(onDone, 250);
  };
  const openBooks = () => leave();
  const openMangaPart = () => {
    openManga()
      .catch((e) => {
        console.warn('readestPMG not opened', e);
        eventDispatcher.dispatch('toast', {
          type: 'error',
          message: _('readestPMG could not be opened'),
          timeout: 4000,
        });
      })
      .finally(leave);
  };
  useKeyDownActions({ enabled: !leaving, onCancel: openBooks });

  // The glow follows the finger on the card (#425).
  const follow = (event: React.PointerEvent<HTMLButtonElement>) => {
    const card = event.currentTarget;
    const r = card.getBoundingClientRect();
    card.style.setProperty('--mx', `${(((event.clientX - r.left) / r.width) * 100).toFixed(1)}%`);
    card.style.setProperty('--my', `${(((event.clientY - r.top) / r.height) * 100).toFixed(1)}%`);
  };

  const top = appService?.hasSafeAreaInset ? (insets?.top ?? 0) : 0;
  const bottom = appService?.hasSafeAreaInset ? (insets?.bottom ?? 0) : 0;
  return (
    <div
      className={`pm ux pmc${entered ? ' is-in' : ''}${settled ? ' is-settled' : ''}${leaving ? ' is-out' : ''}`}
      role='dialog'
      aria-modal='true'
      aria-label={_('Choose what to read')}
    >
      <div className='pmc-in' style={{ paddingTop: 28 + top, paddingBottom: 24 + bottom }}>
        <div className='pmc-bd' data-s style={{ ['--d' as string]: 0 }}>
          <span>
            <img src={`/pm/${look.bird}.png`} alt='' />
            <i aria-hidden='true' />
            PrimoGin
          </span>
        </div>
        <h1 className='pmc-h' aria-label={`${_('Welcome to')} ${_("PrimoGin's reading corner")}`}>
          <Words lines={[_('Welcome to'), _("PrimoGin's reading corner")]} start={120} />
        </h1>
        <p className='pmc-p' data-s style={{ ['--d' as string]: 380 }}>
          {_('What would you like to read today?')}
        </p>
        <div className='pmc-cards'>
          <button
            type='button'
            className='pmc-cd is-book'
            data-s
            style={{ ['--d' as string]: 460 }}
            onPointerMove={follow}
            onClick={openBooks}
          >
            <i className='b b1' aria-hidden='true' />
            <i className='b b2' aria-hidden='true' />
            <span className='pmc-gl' aria-hidden='true' />
            <span>
              <b className='pmc-t'>readestPM</b>
              <small>{_('Books and novels, read aloud and MP3 export')}</small>
            </span>
            <span className='pmc-go'>
              {_('Read books')}
              <Arrow />
            </span>
          </button>
          <button
            type='button'
            className='pmc-cd is-manga'
            data-s
            style={{ ['--d' as string]: 540 }}
            onPointerMove={follow}
            onClick={openMangaPart}
          >
            <i className='b b1' aria-hidden='true' />
            <i className='b b2' aria-hidden='true' />
            <span className='pmc-gl' aria-hidden='true' />
            <span>
              <b className='pmc-t'>readestPMG</b>
              <small>{_('Comics and manga, from your files or online sources')}</small>
            </span>
            <span className='pmc-go'>
              {_('Read manga')}
              <Arrow />
            </span>
          </button>
        </div>
        <p className='pmc-note' data-s style={{ ['--d' as string]: 620 }}>
          {_('The open-book button in the Library also opens readestPMG')}
        </p>
      </div>
    </div>
  );
};

export default AppChooser;
