import clsx from 'clsx';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Virtuoso,
  VirtuosoGrid,
  type VirtuosoGridHandle,
  type VirtuosoHandle,
} from 'react-virtuoso';
import SegmentedTabs from '@/components/lucian/SegmentedTabs';
import { useEnv } from '@/context/EnvContext';
import { useTranslation } from '@/hooks/useTranslation';
import type { DownloadChapter } from '@/services/tts/downloadChapters';
import { parseVieneuVoiceId, vieneuVoiceId } from '@/services/tts/providers/vieneu';
import type { VieneuModel } from '@/services/tts/vieneu';
import { useSettingsStore } from '@/store/settingsStore';
import { useVieneuStore } from '@/store/vieneuStore';
import type { Book } from '@/types/book';
import { formatAuthors, formatTitle, getCoverFilename } from '@/utils/book';
import { eventDispatcher } from '@/utils/event';
import { makeSafeFilename } from '@/utils/misc';
import { type BookText, openBookText } from './bookText';
import { playableVoice, readerOf, useBookVoices, voiceForBook } from './bookVoices';
import { ChapterField } from './ChapterField';
import { type ExportChapter, loadSpeeds, useExportQueue } from './exportQueue';
import { filesPlace } from './filesPlace';
import { useLookStore } from './lookStore';
import { paceOf, sayDuration, timeLabels, wordsOf } from './timeLeft';
import { BigButton, CheckMark, Choices, SwitchRow } from './ui';

// A path component on the phone: 80 characters leave room for the extension
// and for what MediaStore adds to a duplicate name.
export const safeName = (name: string) =>
  makeSafeFilename(
    name
      .trim()
      .replace(/\s*:\s*/g, ' - ')
      .slice(0, 80),
  ).replace(/[. ]+$/, '') || '_';

export const chapterFileName = (number: number, count: number, title: string) =>
  `${String(number).padStart(Math.max(3, String(count).length), '0')} ${safeName(title)}.mp3`;

export type Split = 'chapter' | 'ten' | 'one';
const CHAPTERS_PER_FILE: Record<Split, number> = { chapter: 1, ten: 10, one: Infinity };

// The file each of the chosen chapters goes into, in their order.
export const planFiles = (
  chosen: { number: number; title: string }[],
  { split, count, bookTitle }: { split: Split; count: number; bookTitle: string },
  groupTitle: (first: number, last: number) => string,
): { fileName: string; fileTitle: string | null }[] => {
  const size = CHAPTERS_PER_FILE[split];
  const pad = (n: number) => String(n).padStart(Math.max(3, String(count).length), '0');
  return chosen.map(({ number, title }, i) => {
    if (split === 'chapter') {
      return { fileName: chapterFileName(number, count, title), fileTitle: null };
    }
    const start = split === 'one' ? 0 : i - (i % size);
    const first = chosen[start]!.number;
    const last = chosen[Math.min(start + size, chosen.length) - 1]!.number;
    const range = first === last ? pad(first) : `${pad(first)}-${pad(last)}`;
    return {
      fileName: `${range} ${safeName(bookTitle)}.mp3`,
      fileTitle: groupTitle(first, last),
    };
  });
};

const FORM_KEY = 'pmExportForm';
// How fast the MP3 files are read, at the same pitch.
export const EXPORT_SPEEDS = [0.8, 1, 1.25, 1.5, 1.75, 2];
// The share of the usual time a fast export of the light voice takes; as
// FAST_SHARE in the export queue.
export const FAST_EXPORT_SHARE = 0.77;

interface Form {
  split: Split;
  tags: boolean;
  speed: number;
  fast: boolean;
}
const loadForm = (): Form => {
  const form: Form = { split: 'chapter', tags: true, speed: 1, fast: false };
  try {
    const { single, ...stored } = JSON.parse(localStorage.getItem(FORM_KEY) ?? '{}');
    // Before 1.1 there was only a switch for one file.
    return { ...form, ...(single && { split: 'one' }), ...stored };
  } catch {
    return form;
  }
};

// The last chapter of each book that was put into the queue, so that the next
// ten can follow. By metadata: a web novel's file changes as it grows.
const EXPORTED_KEY = 'pmExportedTo';
const bookKey = (book: Book) => book.metaHash ?? book.hash;
const loadExported = (): Record<string, number> => {
  try {
    return JSON.parse(localStorage.getItem(EXPORTED_KEY) ?? '{}') as Record<string, number>;
  } catch {
    return {};
  }
};
const NEXT_CHAPTERS = 10;

const ROW_HEIGHT = 52;
// Counted before the time is shown; the rest is taken as about as long.
const COUNT_FIRST = 12;
const COUNT_DELAY_MS = 300;

// Picks chapters of one book and puts them into the export queue.
const ExportPanel: React.FC<{
  book: Book;
  ring?: boolean;
  onChangeVoice?: () => void;
  onQueued?: () => void;
}> = ({ book, ring = false, onChangeVoice, onQueued }) => {
  const _ = useTranslation();
  const { appService } = useEnv();
  const { look } = useLookStore();
  const { models, refresh } = useVieneuStore();
  const bookVoices = useBookVoices();
  const { entries, add, start } = useExportQueue();
  const [text, setText] = useState<BookText | null>(null);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [form, setForm] = useState(loadForm);
  const [model, setModel] = useState<VieneuModel | null>(null);
  // Chapters read so far while the queue entry is being prepared.
  const [prepared, setPrepared] = useState<{ done: number; of: number } | null>(null);
  const [exported, setExported] = useState(loadExported);
  const [speeds, setSpeeds] = useState<Awaited<ReturnType<typeof loadSpeeds>>>({});
  // Words of each chapter counted so far, by key.
  const wordsByKey = useRef(new Map<string, number>());
  // Shows the time again as chapters are counted.
  const [, setCounted] = useState(0);

  const hash = book.hash;
  useEffect(() => {
    void refresh();
    void loadSpeeds().then(setSpeeds);
  }, [refresh]);
  useEffect(() => {
    setText(null);
    setFailed(false);
    setSelected(new Set());
    wordsByKey.current = new Map();
    if (!appService) return;
    let current = true;
    openBookText(appService, book, useSettingsStore.getState().settings, (n) =>
      _('Section {{index}}', { index: n }),
    ).then(
      (opened) => current && setText(opened),
      (error) => {
        console.warn('Could not read the chapters', error);
        if (current) setFailed(true);
      },
    );
    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hash, appService]);

  const changeForm = (changes: Partial<Form>) => {
    const next = { ...form, ...changes };
    setForm(next);
    localStorage.setItem(FORM_KEY, JSON.stringify(next));
  };

  const chapters = useMemo(() => text?.chapters ?? [], [text]);
  const chosen = chapters.filter(({ key }) => selected.has(key));
  const numberOf = (chapter: DownloadChapter) => chapters.indexOf(chapter) + 1;

  // Counts the chosen chapters' words in the background, a few first.
  useEffect(() => {
    if (!text || !selected.size) return;
    const known = wordsByKey.current;
    const todo = chapters.filter(({ key }) => selected.has(key) && !known.has(key));
    if (!todo.length) return;
    let stopped = false;
    const timer = setTimeout(async () => {
      for (const chapter of todo) {
        if (stopped) return;
        try {
          known.set(chapter.key, wordsOf(await text.textOf(chapter)));
        } catch {
          known.set(chapter.key, 0);
        }
        if (!stopped) setCounted(known.size);
      }
    }, COUNT_DELAY_MS);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [text, chapters, selected]);

  const wanted = voiceForBook(bookVoices, hash);
  const reader = readerOf(wanted);
  const offered = reader.models.filter((m) => models?.[m].installed);
  const picked =
    model && offered.includes(model)
      ? vieneuVoiceId(model, reader.id)
      : playableVoice(wanted, models);
  const voice = picked && parseVieneuVoiceId(picked);

  const toggle = (key: string) =>
    setSelected((before) => {
      const next = new Set(before);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  const selectRange = (from: number, to: number) =>
    setSelected(new Set(chapters.slice(Math.max(0, from - 1), to).map(({ key }) => key)));
  const grid = useRef<VirtuosoGridHandle>(null);
  const list = useRef<VirtuosoHandle>(null);
  const toField = useRef<HTMLInputElement>(null);
  // A range typed in: either end first, the grid moves to show it.
  const chooseRange = (a: number, b: number) => {
    const from = Math.min(a, b);
    selectRange(from, Math.max(a, b));
    const index = from - 1;
    grid.current?.scrollToIndex({ index, align: 'start' });
    list.current?.scrollToIndex({ index, align: 'start' });
  };
  const first = chosen[0] ? numberOf(chosen[0]) : 1;
  const last = chosen.length ? numberOf(chosen[chosen.length - 1]!) : 1;

  const titleOf = (chapter: DownloadChapter) => chapter.label.trim() || String(numberOf(chapter));
  const bookTitle = formatTitle(book.title);
  const filesFor = (list: DownloadChapter[], split = form.split) =>
    planFiles(
      list.map((chapter) => ({ number: numberOf(chapter), title: titleOf(chapter) })),
      { split, count: chapters.length, bookTitle },
      (from, to) =>
        from === to
          ? _('{{title}}, chapter {{number}}', { title: bookTitle, number: from })
          : _('{{title}}, chapters {{first}} to {{last}}', {
              title: bookTitle,
              first: from,
              last: to,
            }),
    );

  const exportedTo = Math.max(
    exported[bookKey(book)] ?? 0,
    ...entries.filter((entry) => entry.bookHash === hash).map(({ lastNumber }) => lastNumber),
  );
  const following = chapters.slice(exportedTo, exportedTo + NEXT_CHAPTERS);

  const queue = async (chosen: DownloadChapter[], split = form.split) => {
    if (!text || !voice || !appService || prepared !== null) return;
    setPrepared({ done: 0, of: chosen.length });
    try {
      const ready: ExportChapter[] = [];
      const files = filesFor(chosen, split);
      for (const [i, chapter] of chosen.entries()) {
        ready.push({
          number: numberOf(chapter),
          title: titleOf(chapter),
          ...files[i]!,
          texts: await text.textOf(chapter),
        });
        setPrepared({ done: ready.length, of: chosen.length });
      }
      // What this screen shows as the expected time, kept to compare with.
      const startPace = paceOf(voice.model, speeds);
      const expectedSeconds = startPace
        ? (wordsOf(ready.flatMap(({ texts }) => texts)) / startPace.wordsPerSecond) *
          (voice.model === 'nano' && form.fast ? FAST_EXPORT_SHARE : 1)
        : null;
      const cover = getCoverFilename(book);
      const hasCover = form.tags && (await appService.exists(cover, 'Books'));
      await add(
        {
          bookHash: hash,
          title: bookTitle,
          author: formatAuthors(book.author),
          folder: `readestPM/${safeName(bookTitle)}`,
          model: voice.model,
          voice: voice.readerId,
          tags: form.tags,
          speed: EXPORT_SPEEDS.includes(form.speed) ? form.speed : 1,
          fast: voice.model === 'nano' && form.fast,
          expectedSeconds,
          chapters: ready,
        },
        hasCover ? await appService.resolveFilePath(cover, 'Books') : null,
      );
      const reached = { ...loadExported(), [bookKey(book)]: ready[ready.length - 1]!.number };
      localStorage.setItem(EXPORTED_KEY, JSON.stringify(reached));
      setExported(reached);
      await start(timeLabels(_));
      setSelected(new Set());
      eventDispatcher.dispatch('toast', {
        type: 'success',
        message: _('{{count}} chapters added to the queue', { count: ready.length }),
      });
      onQueued?.();
    } catch (error) {
      console.error('Could not queue the book', error);
      eventDispatcher.dispatch('toast', {
        type: 'error',
        message: _('MP3 export failed: {{error}}', {
          error: error instanceof Error ? error.message : String(error),
        }),
      });
    } finally {
      setPrepared(null);
    }
  };

  if (failed) {
    return <p className='pm-card px-4 py-6 text-center'>{_('The chapters cannot be read.')}</p>;
  }
  if (!text) {
    return (
      <p className='pm-card flex items-center justify-center gap-3 px-4 py-6'>
        <span className='loading loading-spinner loading-sm' />
        {_('Reading the chapters…')}
      </p>
    );
  }

  const share = chapters.length ? chosen.length / chapters.length : 0;
  const pace = voice ? paceOf(voice.model, speeds) : null;
  const fast = !!voice && voice.model === 'nano' && form.fast;
  const countedWords = chosen.flatMap(({ key }) => {
    const words = wordsByKey.current.get(key);
    return words === undefined ? [] : [words];
  });
  const enoughCounted = countedWords.length >= Math.min(chosen.length, COUNT_FIRST);
  const chosenWords = countedWords.length
    ? (countedWords.reduce((sum, n) => sum + n, 0) / countedWords.length) * chosen.length
    : 0;
  const waitingBooks = entries.filter(({ done }) => !done).length;
  const files = filesFor(chosen.length ? chosen : chapters.slice(0, CHAPTERS_PER_FILE[form.split]));
  const fileCount = new Set(files.map(({ fileName }) => fileName)).size;
  const listHeight = Math.min(chapters.length, 6.5) * ROW_HEIGHT;

  return (
    <>
      {ring && (
        <div className='text-center'>
          <div className='relative mx-auto size-56'>
            <svg viewBox='0 0 232 232' className='absolute inset-0' aria-hidden='true'>
              <circle
                cx='116'
                cy='116'
                r='105'
                fill='var(--panel)'
                stroke='var(--track)'
                strokeWidth='14'
              />
              <circle
                cx='116'
                cy='116'
                r='105'
                fill='none'
                stroke='var(--accent)'
                strokeWidth='14'
                strokeLinecap='round'
                pathLength='100'
                strokeDasharray='100'
                strokeDashoffset={100 * (1 - share)}
                transform='rotate(-90 116 116)'
                style={{
                  opacity: share ? 1 : 0,
                  transition: 'stroke-dashoffset .4s var(--ease)',
                }}
              />
            </svg>
            <img
              src={`/pm/${look.bird}.png`}
              alt=''
              className='absolute inset-11 size-[calc(100%-5.5rem)] object-contain'
            />
          </div>
          <b className='mt-2 block text-xl tracking-tight'>
            {_('{{count}} of {{total}} chapters', { count: chosen.length, total: chapters.length })}
          </b>
        </div>
      )}

      {voice ? (
        <div className='pm-card pm-row py-2.5 pe-2.5 ps-4'>
          <div className='min-w-0 flex-1'>
            <b className='block truncate'>
              {_('Voice: {{name}}', { name: readerOf(picked).name })}
            </b>
            <small>
              {voice.model === 'nano'
                ? _('Light, exports quickly')
                : voice.model === 'turbo'
                  ? _('Heavy, sounds better')
                  : _('ZeroTTS, its own eight voices')}
            </small>
          </div>
          {onChangeVoice && (
            <button type='button' className='pm-button' onClick={onChangeVoice}>
              {_('Change Voice')}
            </button>
          )}
        </div>
      ) : (
        <div className='pm-card pm-row py-2.5 pe-2.5 ps-4'>
          <span className='min-w-0 flex-1'>{_('Download a voice before exporting.')}</span>
          {onChangeVoice && (
            <button type='button' className='pm-button' onClick={onChangeVoice}>
              {_('Reading Voices')}
            </button>
          )}
        </div>
      )}
      {voice && offered.length > 1 && (
        <SegmentedTabs
          label={_('Voice Engine')}
          options={offered.map((value) => ({
            value,
            label: value === 'nano' ? _('Light, quick') : _('Heavy, better'),
          }))}
          value={voice.model}
          onChange={setModel}
        />
      )}

      {voice && exportedTo > 0 && (
        <div className='pm-card pm-row py-2.5 pe-2.5 ps-4'>
          <div className='min-w-0 flex-1'>
            <b className='block'>
              {_('Exported up to chapter {{number}}', { number: exportedTo })}
            </b>
            <small className='block'>
              {following.length
                ? _('Next, in one file: {{first}} to {{last}}', {
                    first: exportedTo + 1,
                    last: exportedTo + following.length,
                  })
                : _('That was the last one')}
            </small>
          </div>
          {following.length > 0 && (
            <button
              type='button'
              className='pm-button'
              style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
              disabled={prepared !== null}
              onClick={() => void queue(following, 'ten')}
            >
              {_('Next {{count}} Chapters', { count: following.length })}
            </button>
          )}
        </div>
      )}

      <div className='pm-card flex items-center gap-2 p-3'>
        <ChapterField
          label={_('From chapter')}
          value={chosen.length ? first : null}
          max={chapters.length}
          next={toField}
          onCommit={(from) => chooseRange(from, chosen.length ? Math.max(from, last) : from)}
        />
        <ChapterField
          ref={toField}
          label={_('To chapter')}
          value={chosen.length ? last : null}
          max={chapters.length}
          onCommit={(to) => chooseRange(chosen.length ? first : to, to)}
        />
        <button
          type='button'
          className='pm-button self-end'
          onClick={() => (chosen.length ? setSelected(new Set()) : selectRange(1, chapters.length))}
        >
          {chosen.length ? _('Deselect') : _('Select All')}
        </button>
      </div>

      {ring ? (
        <VirtuosoGrid
          ref={grid}
          style={{ height: Math.min(Math.ceil(chapters.length / 6), 4) * 58, flex: 'none' }}
          data={chapters}
          listClassName='grid grid-cols-6 gap-1.5'
          computeItemKey={(_index, { key }) => key}
          itemContent={(index, chapter) => (
            <button
              type='button'
              className='pm-chip w-full !rounded-2xl !px-0'
              style={{ minHeight: 50 }}
              aria-label={chapter.label}
              aria-pressed={selected.has(chapter.key)}
              onClick={() => toggle(chapter.key)}
            >
              {index + 1}
            </button>
          )}
        />
      ) : (
        <div className='pm-card shrink-0 overflow-hidden'>
          <Virtuoso
            ref={list}
            style={{ height: listHeight }}
            data={chapters}
            fixedItemHeight={ROW_HEIGHT}
            computeItemKey={(_index, { key }) => key}
            itemContent={(_index, chapter) => (
              <button
                type='button'
                className='flex w-full items-center gap-3.5 px-4 text-start'
                style={{ height: ROW_HEIGHT, borderBottom: '1px solid var(--line)' }}
                aria-pressed={selected.has(chapter.key)}
                onClick={() => toggle(chapter.key)}
              >
                <CheckMark />
                <span
                  className={clsx('min-w-0 flex-1 truncate font-semibold')}
                  style={{ paddingInlineStart: `${Math.min(chapter.depth, 3) * 0.75}rem` }}
                >
                  {chapter.label}
                </span>
              </button>
            )}
          />
        </div>
      )}

      <div className='pm-card px-4 py-1.5'>
        <div className='pt-2.5'>
          <Choices<Split>
            label={_('MP3 Files')}
            value={form.split}
            options={[
              { value: 'chapter', label: _('One per chapter') },
              { value: 'ten', label: _('10 chapters each') },
              { value: 'one', label: _('One file') },
            ]}
            onChange={(split) => changeForm({ split })}
          />
        </div>
        <div className='pt-2.5'>
          <Choices<string>
            label={_('Reading Speed')}
            value={String(form.speed)}
            options={EXPORT_SPEEDS.map((speed) => ({ value: String(speed), label: `${speed}x` }))}
            onChange={(speed) => changeForm({ speed: Number(speed) })}
          />
        </div>
        {!!voice && voice.model === 'nano' && (
          <SwitchRow
            label={_('Fast export')}
            detail={_('About a quarter quicker; the voice sounds a little rougher')}
            checked={form.fast}
            onChange={(fast) => changeForm({ fast })}
          />
        )}
        <SwitchRow
          label={_('Add cover and chapter names')}
          detail={_('In the right order in any music app')}
          checked={form.tags}
          onChange={(tags) => changeForm({ tags })}
        />
      </div>
      {files[0] && (
        <div className='pm-card px-4 py-3.5'>
          <small className='block'>
            {chosen.length
              ? _('{{count}} files, the first one', { count: fileCount })
              : _('Saved as')}
          </small>
          <b className='block truncate'>{files[0].fileName}</b>
          <small className='block truncate'>{filesPlace(`readestPM/${safeName(bookTitle)}`)}</small>
        </div>
      )}
      {chosen.length > 0 && voice && (
        <div className='pm-card px-4 py-3.5' role='status'>
          <small className='block'>{_('Expected export time')}</small>
          <b className='block'>
            {!pace
              ? _('Shown after the first paragraphs are read')
              : enoughCounted
                ? sayDuration(
                    _,
                    (chosenWords / pace.wordsPerSecond) * (fast ? FAST_EXPORT_SHARE : 1),
                  )
                : _('Counting the words…')}
          </b>
          {pace && enoughCounted && (
            <small className='block'>
              {pace.guessed
                ? _('A first guess; it gets closer after the first export on this phone')
                : _('At the speed this phone showed while exporting')}
            </small>
          )}
          {waitingBooks > 0 && (
            <small className='block'>
              {_('Starts after {{count}} books in the queue', { count: waitingBooks })}
            </small>
          )}
        </div>
      )}
      {(chosen.length > 0 || prepared !== null) && (
        <div className='pm-sticky'>
          <BigButton
            label={prepared === null ? _('Add to Queue') : _('Preparing…')}
            detail={
              prepared === null
                ? _('{{count}} chapters', { count: chosen.length })
                : `${prepared.done}/${prepared.of}`
            }
            progress={prepared === null ? null : prepared.done / Math.max(1, prepared.of)}
            disabled={!voice}
            onClick={() => void queue(chosen)}
          />
        </div>
      )}
    </>
  );
};

export default ExportPanel;
