import React, { useEffect, useRef, useState } from 'react';
import { MdMenuBook } from 'react-icons/md';
import { useTranslation } from '@/hooks/useTranslation';
import { fetchNovelCover, type NovelCover } from '@/services/novel/novelImport';

/** Shows the cover the site has, and lets the reader take another picture. */
const NovelCoverPicker: React.FC<{
  urls: string[];
  referer: string;
  /** Null for a cover drawn from the title. */
  onChange: (cover: NovelCover | null) => void;
}> = ({ urls, referer, onChange }) => {
  const _ = useTranslation();
  const [at, setAt] = useState(0);
  const [busy, setBusy] = useState(urls.length > 0);
  const [shown, setShown] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const shownRef = useRef<string | null>(null);

  const take = (cover: NovelCover | null) => {
    if (shownRef.current) URL.revokeObjectURL(shownRef.current);
    shownRef.current = cover
      ? URL.createObjectURL(new Blob([cover.bytes], { type: cover.mime }))
      : null;
    setShown(shownRef.current);
    onChange(cover);
  };

  useEffect(() => {
    if (!urls.length) return;
    let current = true;
    setBusy(true);
    // From this picture on, the first that the site hands out.
    const order = [...urls.slice(at), ...urls.slice(0, at)];
    void fetchNovelCover(order, referer).then((found) => {
      if (!current) return;
      setBusy(false);
      take(found && { bytes: found.bytes, mime: found.mime });
      if (found) setAt(urls.indexOf(found.url));
    });
    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at]);

  useEffect(
    () => () => {
      if (shownRef.current) URL.revokeObjectURL(shownRef.current);
    },
    [],
  );

  const pickFile = async (file: File | undefined) => {
    if (file?.type.startsWith('image/')) {
      take({ bytes: await file.arrayBuffer(), mime: file.type });
    }
  };

  return (
    <div className='flex items-center gap-4'>
      <div className='eink-bordered bg-base-200 text-base-content/50 flex h-32 w-[5.75rem] shrink-0 items-center justify-center overflow-hidden rounded-lg'>
        {busy ? (
          <span className='loading loading-spinner loading-sm' />
        ) : shown ? (
          <img src={shown} alt={_('Book Cover')} className='h-full w-full object-cover' />
        ) : (
          <MdMenuBook aria-hidden='true' className='h-8 w-8' />
        )}
      </div>
      <div className='flex min-w-0 flex-1 flex-col items-start gap-2'>
        <span className='text-base-content/60 text-sm'>
          {busy
            ? _('Looking for the cover…')
            : shown
              ? _('Cover from the site, or your own')
              : _('No cover. One is drawn from the title.')}
        </span>
        <div className='flex flex-wrap gap-2'>
          {urls.length > 1 && (
            <button
              type='button'
              className='btn btn-ghost btn-sm eink-bordered'
              disabled={busy}
              onClick={() => setAt((at + 1) % urls.length)}
            >
              {_('Another Picture')}
            </button>
          )}
          <button
            type='button'
            className='btn btn-ghost btn-sm eink-bordered'
            onClick={() => fileRef.current?.click()}
          >
            {_('From the Phone')}
          </button>
          {shown && (
            <button
              type='button'
              className='btn btn-ghost btn-sm eink-bordered'
              onClick={() => take(null)}
            >
              {_('No Picture')}
            </button>
          )}
        </div>
        <input
          ref={fileRef}
          type='file'
          accept='image/*'
          className='hidden'
          aria-label={_('From the Phone')}
          onChange={(event) => {
            void pickFile(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
      </div>
    </div>
  );
};

export default NovelCoverPicker;
