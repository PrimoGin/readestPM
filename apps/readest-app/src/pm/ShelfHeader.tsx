import React from 'react';
import BookCover from '@/components/BookCover';
import { useTranslation } from '@/hooks/useTranslation';
import type { Book } from '@/types/book';
import { formatTitle } from '@/utils/book';
import { useLookStore } from './lookStore';
import './pm.css';

export const progressOf = ({ progress }: Book): number | null =>
  progress && progress[1] > 0 ? Math.min(1, progress[0] / progress[1]) : null;

// The book read last, on top of the shelf: a small card, or the large panel
// with the bird.
const ShelfHeader: React.FC<{ book: Book; onOpen: (book: Book, readAloud: boolean) => void }> = ({
  book,
  onOpen,
}) => {
  const _ = useTranslation();
  const { look } = useLookStore();
  const progress = progressOf(book);
  const percent = progress === null ? null : `${Math.floor(progress * 100)}%`;
  const title = formatTitle(book.title);

  if (look.shelf === 'bird') {
    return (
      <div className='pm px-4 pb-4 pt-1'>
        <div className='pm-panel !p-5'>
          <img
            src={`/pm/${look.bird}.png`}
            alt=''
            className='pm-bird !end-4 !top-3.5 !h-32 !w-36'
          />
          <b className='mt-[6.25rem] block text-sm'>{_('Reading Now')}</b>
          <span className='pm-title line-clamp-2 py-1 !text-[1.75rem] !leading-[1.25] !tracking-[-0.025em]'>
            {title}
          </span>
          <span className='text-sm font-medium'>{percent ?? _('Not started')}</span>
          <div className='mt-3 flex gap-2.5'>
            <button type='button' className='pm-panel-button' onClick={() => onOpen(book, true)}>
              {_('Listen')}
            </button>
            <button
              type='button'
              className='pm-panel-button is-outline'
              onClick={() => onOpen(book, false)}
            >
              {_('Keep Reading')}
            </button>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className='pm px-4 pb-4 pt-1'>
      <div className='pm-card flex gap-4 p-3.5'>
        <button
          type='button'
          className='relative h-36 w-24 shrink-0 overflow-hidden rounded-xl'
          aria-label={title}
          onClick={() => onOpen(book, false)}
        >
          <BookCover book={book} mode='grid' />
        </button>
        <div className='flex min-w-0 flex-1 flex-col'>
          <small className='font-semibold'>{_('Reading Now')}</small>
          <b className='line-clamp-2 text-lg leading-tight tracking-tight'>{title}</b>
          <span className='pm-bar my-2' style={{ height: 6 }}>
            <span style={{ width: `${(progress ?? 0) * 100}%`, background: 'var(--warm)' }} />
          </span>
          <small>{percent ?? _('Not started')}</small>
          <div className='mt-auto flex gap-2 pt-2'>
            <button
              type='button'
              className='pm-button flex-1'
              style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
              onClick={() => onOpen(book, true)}
            >
              {_('Listen')}
            </button>
            <button type='button' className='pm-button flex-1' onClick={() => onOpen(book, false)}>
              {_('Read')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ShelfHeader;
