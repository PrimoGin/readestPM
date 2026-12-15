import React, { useEffect, useState } from 'react';
import SegmentedTabs from '@/components/lucian/SegmentedTabs';
import { useTranslation } from '@/hooks/useTranslation';
import type { Book } from '@/types/book';
import ExportPanel from './ExportPanel';
import { useExportQueue } from './exportQueue';
import { useLookStore } from './lookStore';
import QueueList from './QueueList';

type Page = 'pick' | 'queue';

const ExportTab: React.FC<{
  books: Book[];
  current: Book | null;
  onChangeVoice: () => void;
}> = ({ books, current, onChangeVoice }) => {
  const _ = useTranslation();
  const { look } = useLookStore();
  const { entries, watch } = useExportQueue();
  const waiting = entries.filter(({ done }) => !done).length;
  const [page, setPage] = useState<Page>(waiting ? 'queue' : 'pick');
  const [hash, setHash] = useState(current?.hash ?? books[0]?.hash ?? '');
  const book = books.find((b) => b.hash === hash);
  useEffect(() => watch(), [watch]);

  return (
    <div className='pm-body'>
      <SegmentedTabs<Page>
        label={_('Export')}
        options={[
          { value: 'pick', label: _('Pick Chapters') },
          { value: 'queue', label: _('Queue ({{count}})', { count: waiting }) },
        ]}
        value={page}
        onChange={setPage}
      />
      {page === 'queue' ? (
        <QueueList />
      ) : (
        <>
          <div className='flex items-center justify-between gap-2.5'>
            <h1 className='whitespace-nowrap'>{_('Export MP3')}</h1>
            {books.length > 0 && (
              <select
                className='pm-select'
                aria-label={_('Book to export')}
                value={hash}
                onChange={(event) => setHash(event.target.value)}
              >
                {books.map((b) => (
                  <option key={b.hash} value={b.hash}>
                    {b.title}
                  </option>
                ))}
              </select>
            )}
          </div>
          {book ? (
            <ExportPanel
              key={book.hash}
              book={book}
              ring={look.export === 'ring'}
              onChangeVoice={onChangeVoice}
              onQueued={() => setPage('queue')}
            />
          ) : (
            <p className='pm-card px-4 py-6 text-center'>
              {_('Add a book to the bookshelf first.')}
            </p>
          )}
        </>
      )}
    </div>
  );
};

export default ExportTab;
