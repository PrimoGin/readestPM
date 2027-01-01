import React, { useEffect, useRef, useState } from 'react';
import BookCover from '@/components/BookCover';
import { useDefaultBookshelfCovers } from '@/hooks/useDefaultBookshelfCovers';
import type { Book } from '@/types/book';
import { askCover, coverSeen } from './covers';
import type { PlaceId, StoreFile } from './place';
import { useStoreEnv } from './useStoreActions';

const COLORS = ['#5d6b32', '#7a5230', '#1f6b62', '#7b2f4d', '#37507a', '#a5402f', '#4d3f6b'];
const colorOf = (text: string) =>
  COLORS[[...text].reduce((sum, letter) => sum + letter.codePointAt(0)!, 0) % COLORS.length];

const BOX = 'h-[4.625rem] w-[3.25rem] shrink-0 overflow-hidden rounded-md';
// Rows this near to the screen get theirs too.
const MARGIN = '300px';

// The shelf's cover for a book on the phone, the file's own for one that is
// not, and until then, or without one, the title on a color.
const StoreCover: React.FC<{
  title: string;
  place: PlaceId;
  file: StoreFile;
  book: Book | null;
}> = ({ title, place, file, book }) => {
  const env = useStoreEnv();
  const { hideCovers } = useDefaultBookshelfCovers();
  const box = useRef<HTMLSpanElement>(null);
  const [failed, setFailed] = useState(false);
  const [url, setUrl] = useState(() => coverSeen(place, file) ?? null);
  const own = !!book?.coverImageUrl && !failed;
  const { id, stamp } = file;

  useEffect(() => {
    const known = coverSeen(place, file);
    setUrl(known ?? null);
    const element = box.current;
    if (!env || !element || own || hideCovers || known !== undefined) return;
    if (typeof IntersectionObserver === 'undefined') return;
    let takeBack: (() => void) | null = null;
    const observer = new IntersectionObserver(
      (entries) => {
        takeBack?.();
        takeBack = entries.at(-1)!.isIntersecting
          ? askCover(env.appService, place, file, (found) => found && setUrl(found))
          : null;
      },
      { rootMargin: MARGIN },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
      takeBack?.();
    };
    // `file` is made anew on each look; id and stamp say whether it changed.
  }, [env, place, id, stamp, own, hideCovers]);

  if (own) {
    return (
      <span className={`relative block ${BOX}`}>
        <BookCover book={book} mode='list' onImageError={() => setFailed(true)} />
      </span>
    );
  }
  return (
    <span ref={box} aria-hidden='true' className={`block ${BOX}`}>
      {url && !hideCovers ? (
        <img src={url} alt='' draggable={false} className='h-full w-full object-cover' />
      ) : (
        <span
          className='pm-plain-cover block h-full p-[0.3rem] text-[0.6rem] font-semibold leading-tight text-white'
          style={{ background: colorOf(title) }}
        >
          <span className='line-clamp-5 [overflow-wrap:anywhere]'>
            {title.replace(/_/g, ' ').trim()}
          </span>
        </span>
      )}
    </span>
  );
};

export default StoreCover;
