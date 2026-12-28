import React from 'react';
import { useEnv } from '@/context/EnvContext';
import { useTranslation } from '@/hooks/useTranslation';
import type { Book } from '@/types/book';
import { useBookStore } from './storeState';

const CLOUD = 'M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6 9.5 4.3 4.3 0 0 0 7 18z';
const PATHS = {
  cloud: CLOUD,
  up: 'M8 18H7a4.3 4.3 0 0 1-1-8.5 6 6 0 0 1 11.6.55A4 4 0 0 1 17 18h-1M12 20v-7M9.2 15.4 12 12.6l2.8 2.8',
  kept: `${CLOUD}M9.3 13.2l2 2 3.6-3.9`,
};

export const CloudIcon: React.FC<{ name: keyof typeof PATHS; size?: number }> = ({
  name,
  size = 18,
}) => (
  <svg
    width={size}
    height={size}
    viewBox='0 0 24 24'
    fill='none'
    stroke='currentColor'
    strokeWidth='2'
    strokeLinecap='round'
    strokeLinejoin='round'
    aria-hidden='true'
    className='shrink-0'
  >
    <path d={PATHS[name]} />
  </svg>
);

// Under a book on the shelf: send it to the store, how far it is, or that it
// is there.
const StoreButton: React.FC<{ book: Book }> = ({ book }) => {
  const _ = useTranslation();
  const { appService } = useEnv();
  const job = useBookStore((state) => state.jobs[book.hash]);
  const kept = useBookStore(
    ({ choices, index }) =>
      (!!choices.nas && !!index.nas[book.hash]) || (!!choices.drive && !!index.drive[book.hash]),
  );
  // Only the phone apps can reach a NAS or keep a Google sign-in.
  if (!appService?.isAndroidApp && !appService?.isIOSApp) return null;

  const open = () => {
    if (job) return;
    const { choices, open: openPage, askToSend } = useBookStore.getState();
    if (choices.nas || choices.drive) askToSend(book);
    else openPage('settings');
  };
  const label = job
    ? `${Math.floor(job.share * 100)}%`
    : kept
      ? _('In the store')
      : _('Send to store');
  return (
    <button
      type='button'
      className='-my-3 -me-1 flex min-w-0 items-center gap-1 py-3 pe-1 ps-2 text-xs'
      aria-label={
        job
          ? _('Sending to the store, {{percent}}%', { percent: Math.floor(job.share * 100) })
          : label
      }
      onPointerDown={(event) => event.stopPropagation()}
      onClick={open}
    >
      <CloudIcon name={kept && !job ? 'kept' : 'up'} size={16} />
      <span className='truncate tabular-nums'>{label}</span>
    </button>
  );
};

export default StoreButton;
