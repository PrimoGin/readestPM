import React, { useRef, useState } from 'react';
import BookCover from '@/components/BookCover';
import { useTranslation } from '@/hooks/useTranslation';
import type { Book } from '@/types/book';
import { formatTitle } from '@/utils/book';
import { progressOf } from './ShelfHeader';
import './pm.css';

// Covers drawn at first and around the one in the middle; the rest stay empty.
const AROUND = 4;

// One large cover at a time, the books read last first.
const BigCovers: React.FC<{ books: Book[]; onOpen: (book: Book, readAloud: boolean) => void }> = ({
  books,
  onOpen,
}) => {
  const _ = useTranslation();
  const strip = useRef<HTMLDivElement>(null);
  const [middle, setMiddle] = useState(0);
  const book = books[middle] ?? books[0];

  const follow = () => {
    const row = strip.current;
    const slide = row?.firstElementChild as HTMLElement | null;
    if (!row || !slide) return;
    const pitch = slide.offsetWidth + parseFloat(getComputedStyle(row).columnGap || '0');
    setMiddle(Math.min(books.length - 1, Math.round(Math.abs(row.scrollLeft) / pitch)));
  };

  if (!book) return null;
  const progress = progressOf(book);
  return (
    <div className='pm flex min-h-0 grow flex-col justify-center pb-40'>
      <div
        ref={strip}
        className='flex min-h-0 max-h-[28rem] grow snap-x snap-mandatory gap-4 overflow-x-auto py-3 [scrollbar-width:none]'
        style={{ paddingInline: '13%' }}
        onScroll={follow}
      >
        {books.map((b, index) => (
          <button
            key={b.hash}
            type='button'
            aria-label={formatTitle(b.title)}
            className='relative h-full w-full shrink-0 snap-center overflow-hidden rounded-3xl shadow-lg'
            style={{ background: 'var(--control)' }}
            onClick={() => onOpen(b, false)}
          >
            {Math.abs(index - middle) <= AROUND && <BookCover book={b} mode='grid' />}
          </button>
        ))}
      </div>
      <div className='shrink-0 px-5 pt-3 text-center'>
        <b className='line-clamp-1 text-lg tracking-tight'>{formatTitle(book.title)}</b>
        <small className='block'>
          {progress === null ? _('Not started') : `${Math.floor(progress * 100)}%`}
        </small>
        <div className='mt-3 flex gap-2.5'>
          <button type='button' className='pm-button flex-1' onClick={() => onOpen(book, false)}>
            {_('Read')}
          </button>
          <button
            type='button'
            className='pm-button flex-1'
            style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
            onClick={() => onOpen(book, true)}
          >
            {_('Listen')}
          </button>
        </div>
      </div>
    </div>
  );
};

export default BigCovers;
