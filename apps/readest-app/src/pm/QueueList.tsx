import React, { useEffect } from 'react';
import PlayPauseGlyph from '@/components/lucian/PlayPauseGlyph';
import BookCover from '@/components/BookCover';
import { useEnv } from '@/context/EnvContext';
import { useTranslation } from '@/hooks/useTranslation';
import { VIENEU_READERS } from '@/services/tts/providers/vieneu';
import { useLibraryStore } from '@/store/libraryStore';
import { eventDispatcher } from '@/utils/event';
import { type ExportEntry, useExportQueue } from './exportQueue';
import { type ExportSound, useLookStore } from './lookStore';
import { modelLabel } from './modelNames';
import { doneText, sayDuration, timeLabels } from './timeLeft';
import { Choices, StrokeIcon, SwitchRow } from './ui';

// The books being read into MP3 files, and the ones waiting.
const QueueList: React.FC = () => {
  const _ = useTranslation();
  const { appService } = useEnv();
  const { look, change } = useLookStore();
  const { running, entries, watch, start, pause, remove } = useExportQueue();
  const getBookByHash = useLibraryStore((state) => state.getBookByHash);
  useEffect(() => watch(), [watch]);

  const waiting = entries.filter(({ done }) => !done);
  const complain = (error: unknown) =>
    eventDispatcher.dispatch('toast', { type: 'error', message: String(error) });

  const stateOf = (entry: ExportEntry) => {
    const { done, active, error, progress, folder, secondsLeft } = entry;
    const percent = Math.floor(progress * 100);
    if (done) return doneText(_, entry, `Music/${folder}`);
    if (error) return _('Stopped: {{error}}', { error });
    if (active && running && secondsLeft !== null) {
      return _('Exporting, {{percent}}%, {{time}} left', {
        percent,
        time: sayDuration(_, secondsLeft),
      });
    }
    if (active && running) return _('Exporting, {{percent}}%', { percent });
    if (progress > 0) return _('Interrupted at {{percent}}%, goes on from there', { percent });
    return _('Waiting');
  };

  return (
    <>
      <div className='pm-panel'>
        <img src={`/pm/${look.bird}.png`} alt='' className='pm-bird' />
        <b className='text-sm'>{_('Export Queue')}</b>
        <span className='pm-title mt-8' role='status'>
          {!entries.length
            ? _('Empty')
            : !waiting.length
              ? _('All Done')
              : running
                ? _('Exporting')
                : _('Paused')}
        </span>
        <span className='text-sm font-medium'>
          {entries.length
            ? _('{{count}} of {{total}} books done', {
                count: entries.length - waiting.length,
                total: entries.length,
              })
            : _('Pick chapters and add them here')}
        </span>
        {waiting.length > 0 && (
          <div className='mt-3.5 flex'>
            <button
              type='button'
              className='pm-panel-button'
              onClick={() => (running ? pause() : start(timeLabels(_))).catch(complain)}
            >
              <PlayPauseGlyph playing={running} height={17} />
              {running ? _('Pause') : _('Go On')}
            </button>
          </div>
        )}
      </div>
      {waiting.length > 0 && (
        <div className='pm-card shrink-0 px-4 py-1.5'>
          <SwitchRow
            label={_('Keep the screen on')}
            detail={_('While MP3 files are exported, so the phone does not stop it')}
            checked={look.exportScreenOn}
            onChange={(exportScreenOn) => change({ exportScreenOn })}
          />
          {/* iOS has no export sound yet: a locked iPhone pauses the export. */}
          {!appService?.isIOSApp && (
            <div className='pb-2.5 pt-1'>
              <Choices<ExportSound>
                label={_('Sound while exporting')}
                value={look.exportSound}
                options={[
                  { value: 'rain', label: _('Rain') },
                  { value: 'waves', label: _('Sea Waves') },
                  { value: 'off', label: _('Off, stops when locked') },
                ]}
                onChange={(exportSound) => change({ exportSound })}
              />
              <small className='mt-1.5 block'>
                {look.exportSound === 'off'
                  ? _('With no sound the phone stops exporting when the screen goes off')
                  : _('The phone keeps exporting with the screen off while a sound plays')}
              </small>
            </div>
          )}
        </div>
      )}
      {entries.map((entry) => {
        const book = getBookByHash(entry.bookHash);
        const name = VIENEU_READERS.find(({ id }) => id === entry.voice)?.name ?? entry.voice;
        return (
          <div key={entry.id} className='pm-card shrink-0 py-3 pe-1.5 ps-3.5'>
            <div className='flex items-center gap-3'>
              {book && (
                <div className='relative h-[3.75rem] w-11 shrink-0 overflow-hidden rounded-lg'>
                  <BookCover book={book} mode='list' />
                </div>
              )}
              <div className='min-w-0 flex-1'>
                <b className='block truncate'>{entry.title}</b>
                <small className='block truncate'>
                  {entry.firstNumber === entry.lastNumber
                    ? _('Chapter {{number}}', { number: entry.firstNumber })
                    : _('Chapters {{first}} to {{last}}', {
                        first: entry.firstNumber,
                        last: entry.lastNumber,
                      })}
                </small>
                <small className='block truncate'>{`${name}, ${modelLabel(_, entry.model)}`}</small>
              </div>
              <button
                type='button'
                className='pm-round'
                style={{ color: 'var(--soft)' }}
                aria-label={_('Remove {{title}} from the queue', { title: entry.title })}
                onClick={() => remove(entry.id).catch(complain)}
              >
                <StrokeIcon name='close' size={18} />
              </button>
            </div>
            <span className='pm-bar my-2 me-2'>
              <span
                style={{
                  width: `${entry.progress * 100}%`,
                  background: entry.done
                    ? 'var(--ok)'
                    : entry.active && running
                      ? undefined
                      : 'var(--warm)',
                }}
              />
            </span>
            <b className='pm-small block break-words pe-2' style={{ color: 'var(--ink)' }}>
              {stateOf(entry)}
            </b>
          </div>
        );
      })}
    </>
  );
};

export default QueueList;
