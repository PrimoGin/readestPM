import React, { useEffect, useRef } from 'react';
import { useKeyDownActions } from '@/hooks/useKeyDownActions';
import { useTranslation } from '@/hooks/useTranslation';
import { useLibraryStore } from '@/store/libraryStore';
import type { Book } from '@/types/book';
import { StrokeIcon, SubPage } from '../ui';
import { onMobileData } from './network';
import SendSheet from './SendSheet';
import { DrivePage, NasPage, StoreSettings } from './StoreSettings';
import StoreShelf from './StoreShelf';
import { type StorePage, useBookStore } from './storeState';
import { autoSendable, sendBook, syncPositions } from './sync';
import { useStoreEnv } from './useStoreActions';
import '../pm.css';

// The places are looked at again when the app is shown after this long.
const LOOK_AGAIN_MS = 60_000;
const FIRST_LOOK_MS = 1500;
const AUTO_SEND_MS = 8000;

let lastLook = 0;
// Not tried again until the app restarts, so a NAS that is off is not asked
// over and over.
const autoFailed = new Set<string>();

const usable = (books: Book[]) =>
  books.filter((book) => !book.deletedAt && (book.downloadedAt || book.filePath));

// The store over the bookshelf, and what it does by itself while the library
// is open.
const StoreScreen: React.FC<{ books: Book[]; booksLoaded: boolean; top: number }> = ({
  books,
  booksLoaded,
  top,
}) => {
  const _ = useTranslation();
  const env = useStoreEnv();
  const { page, sending, open, choices } = useBookStore();
  const body = useRef<HTMLDivElement>(null);
  const connected = !!choices.nas || !!choices.drive;

  const back = () => open(page === 'nas' || page === 'drive' ? 'settings' : null);
  useKeyDownActions({ enabled: page !== null && !sending, onCancel: back });

  useEffect(() => {
    body.current?.scrollTo(0, 0);
  }, [page]);

  useEffect(() => {
    if (!env || !booksLoaded || !connected) return;
    const look = () => {
      if (document.visibilityState !== 'visible' || Date.now() - lastLook < LOOK_AGAIN_MS) return;
      lastLook = Date.now();
      void syncPositions(env);
    };
    // A book just closed is on its way up; its place is not read back at once.
    const timer = setTimeout(look, FIRST_LOOK_MS);
    document.addEventListener('visibilitychange', look);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', look);
    };
  }, [env, booksLoaded, connected]);

  const { auto, wifiOnly } = choices;
  useEffect(() => {
    if (!env || !booksLoaded || !connected || !auto) return;
    const timer = setTimeout(async () => {
      const waiting = autoSendable(usable(useLibraryStore.getState().library)).filter(
        ({ book }) => !autoFailed.has(book.hash),
      );
      if (!waiting.length || (wifiOnly && (await onMobileData(env.appService)))) return;
      for (const { book, ids } of waiting) {
        await sendBook(env, book, ids).catch(() => autoFailed.add(book.hash));
      }
    }, AUTO_SEND_MS);
    return () => clearTimeout(timer);
  }, [env, booksLoaded, connected, auto, wifiOnly, books]);

  const titles: Record<StorePage, string> = {
    shelf: _('Book Store'),
    settings: _('Store Settings'),
    nas: _('Connect a NAS (WebDAV)'),
    drive: _('Connect Google Drive'),
  };
  return (
    <>
      {page && (
        <div
          ref={body}
          className='pm pm-screen !fixed !z-[60]'
          style={{ paddingTop: top }}
          role='dialog'
          aria-label={titles[page]}
        >
          <div className='pm-body !pb-16'>
            <SubPage title={titles[page]} backLabel={_('Back')} onBack={back}>
              {page === 'shelf' && (
                <>
                  <button
                    type='button'
                    className='pm-button self-start'
                    onClick={() => open('settings')}
                  >
                    {_('Store Settings')}
                    <span className='rtl:-scale-x-100'>
                      <StrokeIcon name='next' size={16} />
                    </span>
                  </button>
                  <StoreShelf />
                </>
              )}
              {page === 'settings' && <StoreSettings />}
              {page === 'nas' && <NasPage />}
              {page === 'drive' && <DrivePage />}
            </SubPage>
          </div>
        </div>
      )}
      {sending && <SendSheet key={sending.hash} book={sending} />}
    </>
  );
};

export default StoreScreen;
