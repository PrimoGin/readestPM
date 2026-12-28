import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import BookCover from '@/components/BookCover';
import { useKeyDownActions } from '@/hooks/useKeyDownActions';
import { useTranslation } from '@/hooks/useTranslation';
import type { Book } from '@/types/book';
import { formatAuthors, formatTitle } from '@/utils/book';
import { BigButton, CheckMark } from '../ui';
import type { PlaceId } from './place';
import { connectedPlaces, useBookStore } from './storeState';
import { placeName, useStoreActions } from './useStoreActions';

// Which place one book goes to.
const SendSheet: React.FC<{ book: Book }> = ({ book }) => {
  const _ = useTranslation();
  const { choices, index, askToSend } = useBookStore();
  const { send } = useStoreActions();
  const places = connectedPlaces(choices);
  const isThere = (id: PlaceId) => !!index[id][book.hash];
  const [chosen, setChosen] = useState<PlaceId[]>(() => {
    const missing = places.filter((id) => !isThere(id));
    return missing.length ? missing : places;
  });
  const close = () => askToSend(null);
  useKeyDownActions({ onCancel: close });

  const detailOf = (id: PlaceId) => {
    if (isThere(id)) return _('Already there');
    const older =
      !!book.metaHash && Object.values(index[id]).some((note) => note.metaHash === book.metaHash);
    return older
      ? _('Another file of this book is there and will be replaced')
      : _('Not there yet');
  };

  return createPortal(
    <div
      className='pm fixed inset-0 z-[70] flex items-end justify-center bg-black/45'
      onClick={close}
    >
      <div
        role='dialog'
        aria-modal='true'
        aria-label={_('Send to the store')}
        className='flex w-full max-w-md flex-col gap-4 rounded-t-3xl p-5 shadow-2xl'
        style={{
          background: 'var(--surface)',
          color: 'var(--ink)',
          paddingBottom: 'calc(env(safe-area-inset-bottom) + 1.25rem)',
        }}
        onClick={(event) => event.stopPropagation()}
      >
        <div className='flex items-center gap-3.5'>
          <div className='relative h-20 w-14 shrink-0 overflow-hidden rounded-md'>
            <BookCover book={book} mode='grid' />
          </div>
          <div className='min-w-0'>
            <b className='line-clamp-2 text-lg leading-tight'>{formatTitle(book.title)}</b>
            <small className='line-clamp-1'>
              {formatAuthors(book.author, book.primaryLanguage)}
            </small>
          </div>
        </div>
        <div className='pm-card px-4 py-1'>
          {places.map((id) => {
            const on = chosen.includes(id);
            return (
              <button
                key={id}
                type='button'
                className='pm-row w-full py-2.5 text-start'
                aria-pressed={on}
                onClick={() =>
                  setChosen(on ? chosen.filter((other) => other !== id) : [...chosen, id])
                }
              >
                <span className='min-w-0 flex-1'>
                  <b className='block'>{placeName(_, id)}</b>
                  <small className='block'>{detailOf(id)}</small>
                </span>
                <CheckMark />
              </button>
            );
          })}
        </div>
        <small>
          {_('Its place, bookmarks and highlights go along. The book stays on this phone.')}
        </small>
        <BigButton
          label={
            chosen.length > 1
              ? _('Send to both')
              : chosen.length
                ? _('Send to {{place}}', { place: placeName(_, chosen[0]!) })
                : _('Choose a place')
          }
          disabled={!chosen.length}
          onClick={() => {
            close();
            void send(
              book,
              places.filter((id) => chosen.includes(id)),
            );
          }}
        />
        <button type='button' className='pm-button self-center' onClick={close}>
          {_('Not now')}
        </button>
      </div>
    </div>,
    document.body,
  );
};

export default SendSheet;
