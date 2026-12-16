import React from 'react';
import { Virtuoso } from 'react-virtuoso';
import { useTranslation } from '@/hooks/useTranslation';
import type { NovelChapterLink } from '@/services/novel/chapterList';
import type { RepeatedLine } from '@/services/novel/novelClean';
import type { NovelChapter } from '@/services/novel/novelImport';

// Parts of the "Import Web Novel" dialog.

// Longer lists only draw the rows on screen.
const DRAW_ALL_UP_TO = 200;

const boxClass =
  'eink-bordered border-base-200 bg-base-100 max-h-64 overflow-y-auto overscroll-contain rounded-lg border';
const rowClass = 'border-base-200 flex min-h-11 items-center gap-3 border-b px-3 py-2';

const NumberField: React.FC<{
  label: string;
  value: number | '';
  max: number;
  onChange: (value: number) => void;
}> = ({ label, value, max, onChange }) => {
  const [typed, setTyped] = React.useState<string | null>(null);
  return (
    <label className='min-w-0 flex-1'>
      <span className='text-base-content/70 text-xs'>{label}</span>
      <input
        type='number'
        inputMode='numeric'
        className='input eink-bordered w-full'
        min={1}
        max={max}
        value={typed ?? value}
        onChange={(e) => {
          setTyped(e.target.value);
          const number = Math.round(Number(e.target.value));
          if (number >= 1) onChange(Math.min(number, max));
        }}
        onBlur={() => setTyped(null)}
      />
    </label>
  );
};

/** From and to, by place in the list. */
export const ChapterRange: React.FC<{
  selected: Set<number>;
  count: number;
  /** New chapters go at the end of a book, so it must not skip any. */
  fixedStart?: boolean;
  onChange: (selected: Set<number>) => void;
}> = ({ selected, count, fixedStart, onChange }) => {
  const _ = useTranslation();
  let first = Infinity;
  let last = -1;
  for (const index of selected) {
    first = Math.min(first, index);
    last = Math.max(last, index);
  }
  const select = (from: number, to: number) =>
    onChange(new Set(Array.from({ length: Math.max(0, to - from + 1) }, (_x, i) => from + i)));
  const from = last < 0 ? 0 : first;
  return (
    <div className='flex gap-2'>
      {!fixedStart && (
        <NumberField
          label={_('From chapter')}
          value={last < 0 ? '' : first + 1}
          max={count}
          onChange={(number) => select(number - 1, Math.max(number - 1, last))}
        />
      )}
      <NumberField
        label={fixedStart ? _('How many to add') : _('To chapter')}
        value={last < 0 ? '' : last + 1}
        max={count}
        onChange={(number) => select(fixedStart ? 0 : Math.min(from, number - 1), number - 1)}
      />
    </div>
  );
};

export const ChapterChecklist: React.FC<{
  chapters: NovelChapterLink[];
  selected: Set<number>;
  readOnly?: boolean;
  onChange: (selected: Set<number>) => void;
}> = ({ chapters, selected, readOnly, onChange }) => {
  const _ = useTranslation();
  const toggle = (index: number) => {
    const next = new Set(selected);
    if (!next.delete(index)) next.add(index);
    onChange(next);
  };
  const row = (index: number) => {
    const { title } = chapters[index]!;
    return readOnly ? (
      <div className={rowClass} style={{ opacity: selected.has(index) ? undefined : 0.45 }}>
        <span className='min-w-0 break-words text-sm'>{title}</span>
      </div>
    ) : (
      <label
        className={`${rowClass} hover:bg-base-200/60 cursor-pointer transition-colors duration-150`}
      >
        <input
          type='checkbox'
          className='checkbox checkbox-sm shrink-0'
          checked={selected.has(index)}
          onChange={() => toggle(index)}
        />
        <span className='min-w-0 break-words text-sm'>{title}</span>
      </label>
    );
  };
  return (
    <div className={boxClass} role='group' aria-label={_('Chapters')}>
      {chapters.length > DRAW_ALL_UP_TO ? (
        <Virtuoso style={{ height: '16rem' }} totalCount={chapters.length} itemContent={row} />
      ) : (
        chapters.map(({ url }, index) => (
          <React.Fragment key={`${url}-${index}`}>{row(index)}</React.Fragment>
        ))
      )}
    </div>
  );
};

/** What to look at before the chapters become a book. */
export const NovelReview: React.FC<{
  chapters: NovelChapter[];
  lines: RepeatedLine[];
  removed: Set<string>;
  onRemovedChange: (removed: Set<string>) => void;
}> = ({ chapters, lines, removed, onRemovedChange }) => {
  const _ = useTranslation();
  const missing = chapters.filter(({ html }) => html === null);
  return (
    <>
      <p className='text-sm'>
        {_('{{done}} of {{total}} chapters are here.', {
          done: chapters.length - missing.length,
          total: chapters.length,
        })}
      </p>
      {missing.length > 0 && (
        <div className='flex flex-col gap-1.5'>
          <span className='font-medium'>
            {_('{{count}} chapters are missing', { count: missing.length })}
          </span>
          <ul className={boxClass} aria-label={_('Missing Chapters')}>
            {missing.slice(0, DRAW_ALL_UP_TO).map(({ url, title, failure }) => (
              <li key={url} className={`${rowClass} justify-between`}>
                <span className='min-w-0 break-words text-sm'>{title}</span>
                <span className='text-base-content/60 shrink-0 text-xs'>
                  {failure === 'empty' ? _('Locked or empty') : _('No answer')}
                </span>
              </li>
            ))}
          </ul>
          <p className='text-base-content/60 text-sm leading-relaxed'>
            {_('Each gets a page with its link. Update the book later to try them again.')}
          </p>
        </div>
      )}
      {lines.length > 0 && (
        <div className='flex flex-col gap-1.5'>
          <span className='font-medium'>{_('Lines to leave out')}</span>
          <p className='text-base-content/60 text-sm leading-relaxed'>
            {_('They repeat in many chapters and look like ads. Untick what belongs to the story.')}
          </p>
          <div className={boxClass} role='group' aria-label={_('Lines to leave out')}>
            {lines.map(({ key, text, count }) => (
              <label key={key} className={`${rowClass} cursor-pointer`}>
                <input
                  type='checkbox'
                  className='checkbox checkbox-sm shrink-0'
                  checked={removed.has(key)}
                  onChange={() => {
                    const next = new Set(removed);
                    if (!next.delete(key)) next.add(key);
                    onRemovedChange(next);
                  }}
                />
                <span className='min-w-0 flex-1 break-words text-sm'>{text}</span>
                <span className='text-base-content/60 shrink-0 text-xs tabular-nums'>{count}×</span>
              </label>
            ))}
          </div>
        </div>
      )}
    </>
  );
};
