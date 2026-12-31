import { useMemo } from 'react';
import { useEnv } from '@/context/EnvContext';
import { useTranslation } from '@/hooks/useTranslation';
import type { Book } from '@/types/book';
import { eventDispatcher } from '@/utils/event';
import { mayTransfer } from './network';
import { type PlaceId, StoreError } from './place';
import { downloadBook, sendBook, type StoreEnv, type StoreItem } from './sync';

export const useStoreEnv = (): StoreEnv | null => {
  const { appService, envConfig } = useEnv();
  return useMemo(() => (appService ? { appService, envConfig } : null), [appService, envConfig]);
};

type Translate = ReturnType<typeof useTranslation>;

export const placeName = (_: Translate, id: PlaceId) =>
  id === 'nas' ? _('NAS at Home') : 'Google Drive';

export const storeErrorText = (_: Translate, id: PlaceId, error: unknown): string => {
  const place = placeName(_, id);
  const code = error instanceof StoreError ? error.code : 'other';
  switch (code) {
    case 'offline':
      return id === 'nas'
        ? _('The NAS did not answer. Check that it is on, and that Tailscale is on when away.')
        : _('Google Drive did not answer. Check the connection.');
    case 'auth':
      return _('{{place}} asks to sign in again, in Store Settings.', { place });
    case 'missing':
      return _('The file is no longer there.');
    case 'notOurs':
      return _(
        'You put this file there yourself, so the app may only read it. Delete it in {{place}}.',
        { place },
      );
    case 'refused':
      return _('{{place}} does not allow this. Check the rights and the free space.', { place });
    default:
      return _('{{place}} answered with an error.', { place });
  }
};

// What the buttons of the store do, with a word to the reader at the end.
export const useStoreActions = () => {
  const _ = useTranslation();
  const env = useStoreEnv();
  return useMemo(() => {
    const say = (
      type: 'success' | 'error',
      message: string,
      timeout = type === 'error' ? 6000 : 2500,
    ) => eventDispatcher.dispatch('toast', { type, message, timeout });
    const question = _('You are on mobile data. Go on all the same?');
    return {
      send: async (book: Book, ids: PlaceId[]) => {
        if (!env || !(await mayTransfer(env.appService, question))) return;
        // One at a time, to say which place failed.
        for (const id of ids) {
          try {
            const left = await sendBook(env, book, [id]);
            const place = placeName(_, id);
            const sent = _('“{{title}}” is in {{place}}', { title: book.title, place });
            if (!left) say('success', sent);
            else {
              const older = _(
                'The older file “{{file}}” stays beside it: you put it there yourself, so only you can delete it, in {{place}}.',
                { file: left, place },
              );
              say('success', `${sent}. ${older}`, 8000);
            }
          } catch (error) {
            say('error', `${book.title}: ${storeErrorText(_, id, error)}`);
          }
        }
      },
      bring: async (id: PlaceId, item: StoreItem) => {
        if (!env || !(await mayTransfer(env.appService, question))) return;
        try {
          const book = await downloadBook(env, id, item);
          say('success', _('“{{title}}” is on the shelf', { title: book.title }));
        } catch (error) {
          console.warn('Book not brought down', error);
          say('error', storeErrorText(_, id, error));
        }
      },
    };
  }, [env, _]);
};
