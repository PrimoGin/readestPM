// Lucian UX/UI Prompt #216 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#216
// Lucian UX/UI Prompt #425 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#425
import React, { useEffect, useRef, useState } from 'react';
import { useEnv } from '@/context/EnvContext';
import { useKeyDownActions } from '@/hooks/useKeyDownActions';
import { useTranslation } from '@/hooks/useTranslation';
import { useThemeStore } from '@/store/themeStore';
import { openManga } from '@/utils/bridge';
import { eventDispatcher } from '@/utils/event';
import { useLookStore } from './lookStore';
import { welcomeDrawn } from './bootCover';
import { useShelfGate } from './shelfGate';
import { markStartup, noteFrame } from './startupLog';
import './pm.css';
import './appChooser.css';

// Frames that come within EVEN_FRAME ms of each other (60 a second or more),
// so many in a row, mean the phone has time to draw the entrance.
const EVEN_FRAME = 20;
const EVEN_FRAMES = 12;
const QUIET_WAIT = 1500;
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
  const rootRef = useRef<HTMLDivElement>(null);
  const [entered, setEntered] = useState(false);
  const [settled, setSettled] = useState(false);
  const [leaving, setLeaving] = useState(false);

  // The app is still starting while this shows, and a busy phone draws only
  // every other frame. So the entrance waits until frames come evenly for a
  // moment (at most QUIET_WAIT), then plays; the cards' glow and shine start
  // once everything is in place, so each card slides in as one flat picture.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let frame = 0;
    let previous = 0;
    let even = 0;
    const began = performance.now();
    markStartup('welcome screen shown');
    welcomeDrawn(rootRef.current);
    const start = (why: string) => {
      markStartup(`welcome entrance started (${why})`);
      setEntered(true);
      timer = setTimeout(() => {
        markStartup('welcome entrance done');
        setSettled(true);
        useShelfGate.getState().release();
      }, ENTRANCE_LENGTH);
    };
    // Frames are also counted through the entrance, for the startup log.
    const count = (now: number) => {
      if (previous) noteFrame(now - previous);
      previous = now;
      if (now - began < QUIET_WAIT + ENTRANCE_LENGTH) frame = requestAnimationFrame(count);
    };
    const watch = (now: number) => {
      if (previous) {
        noteFrame(now - previous);
        even = now - previous <= EVEN_FRAME ? even + 1 : 0;
      }
      previous = now;
      if (even >= EVEN_FRAMES || now - began >= QUIET_WAIT) {
        start(even >= EVEN_FRAMES ? 'frames even' : 'waited the longest');
        frame = requestAnimationFrame(count);
      } else frame = requestAnimationFrame(watch);
    };
    frame = requestAnimationFrame(watch);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, []);

  const leave = () => {
    useShelfGate.getState().release();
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
      ref={rootRef}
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
