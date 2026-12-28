import React, { useEffect, useMemo, useState } from 'react';
import { useEnv } from '@/context/EnvContext';
import { useKeyDownActions } from '@/hooks/useKeyDownActions';
import { useTranslation } from '@/hooks/useTranslation';
import { useThemeStore } from '@/store/themeStore';
import type { Book } from '@/types/book';
import { isAudiobook } from '@/utils/audiobook';
import { eventDispatcher } from '@/utils/event';
import { CURRENT_BUILD, CURRENT_VERSION, removeInstalledUpdates, useAppUpdate } from './appUpdate';
import ExportTab from './ExportTab';
import { useExportQueue } from './exportQueue';
import { useExportSound, useKeepScreenOn } from './keepScreenOn';
import { useLookStore } from './lookStore';
import SettingsTab from './SettingsTab';
import TabBar, { type PmTab } from './TabBar';
import { timeLabels } from './timeLeft';
import { useLook } from './useLook';
import VoicesTab from './VoicesTab';
import Welcome from './Welcome';
import AppChooser from './AppChooser';
import StoreScreen from './bookStore/StoreScreen';
import {
  nativeWelcomeReady,
  nativeWelcomeShown,
  saveNativeWelcome,
  takeNativeRequest,
} from './nativeWelcome';
import { useShelfGate } from './shelfGate';
import { markStartup } from './startupLog';
import { dropWaveformCovers, refreshArchiveCovers } from './archiveCoverRefresh';

// What the tabs over the bookshelf offer books from.
const usableBooks = (books: Book[]) =>
  books
    .filter((book) => !book.deletedAt && !isAudiobook(book) && (book.downloadedAt || book.filePath))
    .sort((a, b) => b.updatedAt - a.updatedAt);

const UPDATE_CHECK_DELAY = 60_000;
// After the start's busiest seconds, and again when the look changes.
const WELCOME_SAVE_DELAY = 3000;
// Older archive.org audiobooks get a sharper cover once the app has settled.
const COVER_REFRESH_DELAY = 20_000;

const SCREENS: PmTab[] = ['voices', 'export', 'settings'];

// The tab kept while a book is open, until the app closes.
let lastTab: PmTab = 'library';

// The books-or-manga choice is asked once each time the app starts.
let appChosen = false;

// An export the phone cut off is looked for once each time the app starts.
let resumeLookedFor = false;

// readestPM's tabs. The bookshelf is the page below; the other three cover it.
const PmShell: React.FC<{
  books: Book[];
  booksLoaded: boolean;
  // No tab bar over the actions for selected books.
  isSelectMode: boolean;
  onImport: (anchor: HTMLElement) => void;
}> = ({ books, booksLoaded, isSelectMode, onImport }) => {
  const _ = useTranslation();
  const { appService } = useEnv();
  const { look } = useLookStore();
  const insets = useThemeStore((state) => state.safeAreaInsets);
  const systemUIVisible = useThemeStore((state) => state.systemUIVisible);
  const statusBarHeight = useThemeStore((state) => state.statusBarHeight);
  const [tab, setTab] = useState<PmTab>(lastTab);
  // Android drew the welcome screen itself (NativeWelcome.kt): no second one.
  const [chosen, setChosen] = useState(() => {
    if (!appChosen && nativeWelcomeShown()) appChosen = true;
    return appChosen;
  });
  const isDarkMode = useThemeStore((state) => state.isDarkMode);
  const release = useAppUpdate((state) => state.release);
  const check = useAppUpdate((state) => state.check);
  const { entries, running, watch, resume } = useExportQueue();
  const usable = useMemo(() => usableBooks(books), [books]);
  const isAndroid = !!appService?.isAndroidApp;
  // The offline voices and MP3 export run on Android and iOS.
  const exportsHere = isAndroid || !!appService?.isIOSApp;
  useLook();
  useKeepScreenOn(exportsHere && running && look.exportScreenOn);
  useExportSound(look.exportSound, exportsHere);

  useEffect(() => {
    if (!exportsHere) return;
    return watch();
  }, [exportsHere, watch]);

  // Not while the app starts: a minute later, when it has nothing else to do.
  useEffect(() => {
    if (!isAndroid) return;
    const timer = setTimeout(() => {
      markStartup('update check');
      void check(true);
    }, UPDATE_CHECK_DELAY);
    return () => clearTimeout(timer);
  }, [isAndroid, check]);

  useEffect(() => {
    if (booksLoaded) markStartup('books loaded');
  }, [booksLoaded]);

  // Android's welcome screen plays on its own thread whatever the page does,
  // so the bookshelf need not wait for it as it does for the page's own.
  useEffect(() => {
    if (isAndroid && nativeWelcomeShown()) useShelfGate.getState().release();
  }, [isAndroid]);

  useEffect(() => {
    if (isAndroid && booksLoaded) nativeWelcomeReady();
  }, [isAndroid, booksLoaded]);

  // readestPMG's update card closes readestPMG to update readestPM here.
  useEffect(() => {
    if (!isAndroid) return;
    const look = () => {
      if (document.visibilityState !== 'visible' || takeNativeRequest() !== 'update') return;
      lastTab = 'settings';
      setTab('settings');
      void check();
    };
    look();
    document.addEventListener('visibilitychange', look);
    return () => document.removeEventListener('visibilitychange', look);
  }, [isAndroid, check]);

  // What Android's welcome screen looks like at the next start.
  useEffect(() => {
    if (!isAndroid || !booksLoaded) return;
    const timer = setTimeout(() => {
      saveNativeWelcome(
        look.bird,
        isDarkMode,
        {
          label: _('Choose what to read'),
          welcome: _('Welcome to'),
          corner: _("PrimoGin's reading corner"),
          question: _('What would you like to read today?'),
          booksSub: _('Books and novels, read aloud and MP3 export'),
          booksGo: _('Read books'),
          mangaSub: _('Comics and manga, from your files or online sources'),
          mangaGo: _('Read manga'),
          note: _('The open-book button in the Library also opens readestPMG'),
          mangaFailed: _('readestPMG could not be opened'),
        },
        { version: CURRENT_VERSION, build: CURRENT_BUILD },
      );
    }, WELCOME_SAVE_DELAY);
    return () => clearTimeout(timer);
  }, [isAndroid, booksLoaded, look, isDarkMode, _]);

  // Audiobooks from archive.org added before covers came from the uploader's
  // own picture get that picture now, once each (archiveCoverRefresh.ts).
  useEffect(() => {
    if (!appService || !booksLoaded) return;
    const timer = setTimeout(() => {
      void dropWaveformCovers(appService).then(() => refreshArchiveCovers(appService));
    }, COVER_REFRESH_DELAY);
    return () => clearTimeout(timer);
  }, [appService, booksLoaded]);

  // The update that was downloaded is installed by now; its file can go.
  useEffect(() => {
    if (!isAndroid || !appService) return;
    removeInstalledUpdates(appService).catch((error) =>
      console.warn('Old updates not removed', error),
    );
  }, [isAndroid, appService]);

  // The phone may close the app while it exports with the screen off; the
  // export then goes on where it stopped. One the reader paused stays paused.
  useEffect(() => {
    if (!exportsHere || resumeLookedFor) return;
    resumeLookedFor = true;
    resume(timeLabels(_))
      .then((resumed) => {
        if (!resumed) return;
        eventDispatcher.dispatch('toast', {
          type: 'info',
          message: _('The MP3 export goes on where it stopped'),
        });
      })
      .catch((error) => console.warn('Export not resumed', error));
  }, [exportsHere, resume, _]);

  // The bar moves first; the screen follows once that is on its way, and stays
  // built after that.
  const [shown, setShown] = useState<PmTab>(tab);
  const [opened, setOpened] = useState<PmTab[]>([tab]);
  useEffect(() => {
    if (tab === shown) return;
    const show = () => {
      setShown(tab);
      setOpened((before) => (before.includes(tab) ? before : [...before, tab]));
    };
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(show);
    });
    return () => cancelAnimationFrame(frame);
  }, [tab, shown]);

  const open = (next: PmTab) => {
    lastTab = next;
    setTab(next);
  };
  const openVoices = () => open('voices');
  useKeyDownActions({ enabled: tab !== 'library', onCancel: () => open('library') });

  if (!look.welcomed && booksLoaded) {
    return <Welcome hasBooks={usable.length > 0} onImport={onImport} />;
  }
  // readestPMG is only in the Android app.
  if (isAndroid && !chosen) {
    return (
      <AppChooser
        onDone={() => {
          appChosen = true;
          setChosen(true);
        }}
      />
    );
  }
  if (isSelectMode) return null;

  const top = appService?.hasSafeAreaInset
    ? Math.max(insets?.top ?? 0, systemUIVisible ? statusBarHeight : 0)
    : 0;
  const marked: PmTab[] = [
    ...(release ? (['settings'] as const) : []),
    ...(entries.some(({ done }) => !done) ? (['export'] as const) : []),
  ];
  const current = usable[0] ?? null;
  return (
    <>
      {SCREENS.filter((name) => opened.includes(name)).map((name) => (
        <div
          key={name}
          className='pm pm-screen'
          hidden={name !== shown}
          style={{ paddingTop: top }}
        >
          {name === 'voices' && <VoicesTab books={usable} current={current} />}
          {name === 'export' && (
            <ExportTab books={usable} current={current} onChangeVoice={openVoices} />
          )}
          {name === 'settings' && <SettingsTab />}
        </div>
      ))}
      <TabBar tab={tab} marked={marked} bottom={14 + (insets?.bottom ?? 0) * 0.5} onChange={open} />
      {exportsHere && <StoreScreen books={books} booksLoaded={booksLoaded} top={top} />}
    </>
  );
};

export default PmShell;
