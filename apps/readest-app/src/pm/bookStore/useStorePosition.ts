import { useCallback, useEffect, useRef } from 'react';
import { useEnv } from '@/context/EnvContext';
import { useTranslation } from '@/hooks/useTranslation';
import { mergeBookConfig } from '@/services/sync/file/merge';
import { useBookDataStore } from '@/store/bookDataStore';
import { useBookProgress } from '@/store/readerProgressStore';
import { useReaderStore } from '@/store/readerStore';
import { eventDispatcher } from '@/utils/event';
import { askInApp } from '../askInApp';
import type { StoreNote } from './note';

// Loaded with the first book, so the reading screen does not wait for it.
const loadSync = () => import('./sync');

// While reading for long, or listening with the screen off.
const SEND_EVERY_MS = 3 * 60_000;

const percentOf = ({ progress }: StoreNote) =>
  progress && progress[1] > 0 ? Math.floor((100 * progress[0]) / progress[1]) : null;

// The open book: its place goes to the store when the app is left or the book
// closed, and a later place from another phone is offered.
export const useStorePosition = (bookKey: string) => {
  const _ = useTranslation();
  const { appService, envConfig } = useEnv();
  const location = useBookProgress(bookKey)?.location;
  const hash = bookKey.split('-')[0]!;
  // Places written after this moment are news to this phone.
  const since = useRef<number | null>(null);
  const sentLocation = useRef<string | null | undefined>(undefined);
  const looking = useRef(false);
  // One book can be open twice side by side; the first speaks for it.
  const speaks = () => !!useReaderStore.getState().getViewState(bookKey)?.isPrimary;

  const send = useCallback(() => {
    const config = useBookDataStore.getState().getConfig(bookKey);
    if (!appService || !config || since.current === null || !speaks()) return;
    // Opened but not read any further: another phone's place stays.
    if (config.location === sentLocation.current) return;
    sentLocation.current = config.location;
    since.current = Date.now();
    const place = { ...config, updatedAt: Date.now() };
    void loadSync().then(({ pushPosition }) =>
      pushPosition({ appService, envConfig }, hash, place),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appService, envConfig, bookKey, hash]);

  const look = useCallback(async () => {
    if (!appService || since.current === null || looking.current || !speaks()) return;
    looking.current = true;
    try {
      const { newerPlace } = await loadSync();
      const note = await newerPlace({ appService, envConfig }, hash, since.current);
      const { getConfig, setConfig } = useBookDataStore.getState();
      const config = getConfig(bookKey);
      const theirs = note?.book.config.location;
      if (!note || !config || !theirs) return;
      since.current = Math.max(since.current, note.book.config.updatedAt ?? 0);
      if (theirs === config.location) return;
      const percent = percentOf(note);
      const question =
        percent === null
          ? _('{{device}} read further in this book. Go there?', { device: note.device })
          : _('{{device}} is at {{percent}}% of this book. Go there?', {
              device: note.device,
              percent,
            });
      // eslint-disable-next-line no-alert
      if (!(await (askInApp(question) ?? Promise.resolve(window.confirm(question))))) return;
      const view = useReaderStore.getState().getView(bookKey);
      const latest = getConfig(bookKey);
      if (!view || !latest) return;
      setConfig(bookKey, { booknotes: mergeBookConfig(latest, note.book).notes });
      await view.goTo(theirs);
      sentLocation.current = theirs;
    } finally {
      looking.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appService, envConfig, bookKey, hash, _]);

  // The first place shown is where the book was left on this phone.
  const shown = !!location;
  useEffect(() => {
    if (!shown || since.current !== null) return;
    const config = useBookDataStore.getState().getConfig(bookKey);
    since.current = config?.updatedAt || 1;
    sentLocation.current = config?.location;
    void look();
  }, [shown, bookKey, look]);

  useEffect(() => {
    const onChange = () => {
      if (document.visibilityState === 'visible') void look();
      else send();
    };
    document.addEventListener('visibilitychange', onChange);
    const timer = setInterval(send, SEND_EVERY_MS);
    return () => {
      document.removeEventListener('visibilitychange', onChange);
      clearInterval(timer);
    };
  }, [look, send]);

  // Said as the book is closed, while its view and place are still there.
  useEffect(() => {
    const onClose = (event: CustomEvent) => {
      if (event.detail?.bookKey === bookKey) send();
    };
    eventDispatcher.on('sync-book-progress', onClose);
    return () => eventDispatcher.off('sync-book-progress', onClose);
  }, [bookKey, send]);
};
