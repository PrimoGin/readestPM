import React, { useEffect, useMemo, useState } from 'react';
import { useEnv } from '@/context/EnvContext';
import { useKeyDownActions } from '@/hooks/useKeyDownActions';
import { useThemeStore } from '@/store/themeStore';
import type { Book } from '@/types/book';
import { isAudiobook } from '@/utils/audiobook';
import { useAppUpdate } from './appUpdate';
import ExportTab from './ExportTab';
import { useExportQueue } from './exportQueue';
import { useLookStore } from './lookStore';
import SettingsTab from './SettingsTab';
import TabBar, { type PmTab } from './TabBar';
import { useLook } from './useLook';
import VoicesTab from './VoicesTab';
import Welcome from './Welcome';

// What the tabs over the bookshelf offer books from.
const usableBooks = (books: Book[]) =>
  books
    .filter((book) => !book.deletedAt && !isAudiobook(book) && (book.downloadedAt || book.filePath))
    .sort((a, b) => b.updatedAt - a.updatedAt);

const SCREENS: PmTab[] = ['voices', 'export', 'settings'];

// The tab kept while a book is open, until the app closes.
let lastTab: PmTab = 'library';

// readestPM's tabs. The bookshelf is the page below; the other three cover it.
const PmShell: React.FC<{
  books: Book[];
  booksLoaded: boolean;
  // No tab bar over the actions for selected books.
  isSelectMode: boolean;
  onImport: (anchor: HTMLElement) => void;
}> = ({ books, booksLoaded, isSelectMode, onImport }) => {
  const { appService } = useEnv();
  const { look } = useLookStore();
  const insets = useThemeStore((state) => state.safeAreaInsets);
  const systemUIVisible = useThemeStore((state) => state.systemUIVisible);
  const statusBarHeight = useThemeStore((state) => state.statusBarHeight);
  const [tab, setTab] = useState<PmTab>(lastTab);
  const release = useAppUpdate((state) => state.release);
  const check = useAppUpdate((state) => state.check);
  const { entries, watch } = useExportQueue();
  const usable = useMemo(() => usableBooks(books), [books]);
  const isAndroid = !!appService?.isAndroidApp;
  useLook();

  useEffect(() => {
    if (!isAndroid) return;
    void check(true);
    return watch();
  }, [isAndroid, check, watch]);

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
    </>
  );
};

export default PmShell;
