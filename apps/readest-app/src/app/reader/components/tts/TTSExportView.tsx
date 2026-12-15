import React, { useState } from 'react';
import { useTranslation } from '@/hooks/useTranslation';
import SegmentedTabs from '@/components/lucian/SegmentedTabs';
import { BoxedList, SettingsRow } from '@/components/settings/primitives';
import { useVieneuStore } from '@/store/vieneuStore';
import type { UseTTSExportResult } from '@/app/reader/hooks/useTTSExport';
import type { DownloadChapter } from '@/services/tts/downloadChapters';
import { TTSUtils } from '@/services/tts/TTSUtils';
import { VIENEU_TTS_ENGINE } from '@/services/tts/vieneu';

interface TTSExportViewProps {
  chapters: DownloadChapter[];
  // The language being read.
  lang: string;
  exporter: UseTTSExportResult;
}

// Pick chapters and turn them into MP3 files.
const TTSExportView: React.FC<TTSExportViewProps> = ({ chapters, lang, exporter }) => {
  const _ = useTranslation();
  const { progress, saved, start, stop } = exporter;
  const [singleFile, setSingleFile] = useState(false);
  const hasOfflineVoices = useVieneuStore((s) => !!s.status?.installed);
  const [engine, setEngine] = useState<'edge' | 'vieneu'>(() =>
    hasOfflineVoices && TTSUtils.getPreferredClient(lang) === VIENEU_TTS_ENGINE ? 'vieneu' : 'edge',
  );
  const offline = hasOfflineVoices && engine === 'vieneu';
  // Chapters already saved start unticked, so an interrupted export goes on
  // where it stopped.
  const [selected, setSelected] = useState<ReadonlySet<string>>(
    () => new Set(chapters.filter((c) => !saved.has(c.key)).map((c) => c.key)),
  );
  const isSelected = (key: string) => selected.has(key);
  const chosen = chapters.filter((c) => isSelected(c.key));

  const toggle = (key: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  if (progress) {
    const percent = Math.round(((progress.done + progress.fraction) / progress.total) * 100);
    return (
      <div className='flex w-full flex-col gap-3 px-2 py-4'>
        <div className='flex items-center justify-between gap-2 text-sm'>
          <span className='line-clamp-1 font-semibold'>{progress.label}</span>
          <span className='text-base-content/60 shrink-0 tabular-nums'>
            {`${progress.done + 1}/${progress.total} · ${percent}%`}
          </span>
        </div>
        <progress
          className='progress eink-bordered w-full'
          aria-label={_('Export MP3')}
          value={percent}
          max={100}
        />
        <p className='text-base-content/60 text-xs'>
          {_('Keep the app and this book open until the export is done.')}
        </p>
        <button type='button' className='btn eink-bordered w-full rounded-lg' onClick={stop}>
          {_('Stop')}
        </button>
      </div>
    );
  }

  return (
    <div className='flex w-full flex-col gap-3 pb-4'>
      {hasOfflineVoices && (
        <SegmentedTabs
          label={_('Voice Engine')}
          options={[
            { value: 'edge', label: 'Edge' },
            { value: 'vieneu', label: 'VieNeu Turbo' },
          ]}
          value={engine}
          onChange={setEngine}
        />
      )}
      <BoxedList>
        <SettingsRow asLabel label={_('One file for the whole selection')}>
          <input
            type='checkbox'
            className='toggle'
            checked={singleFile}
            onChange={() => setSingleFile(!singleFile)}
          />
        </SettingsRow>
      </BoxedList>
      <button
        type='button'
        className='btn btn-contrast w-full rounded-lg'
        disabled={!chosen.length}
        onClick={() => void start(chosen, singleFile, offline)}
      >
        {_('Export {{count}} chapters', { count: chosen.length })}
      </button>
      <div className='flex items-center justify-between px-2'>
        <span className='text-base-content/60 text-xs'>
          {offline
            ? _('Uses the VieNeu voice on this phone. No internet needed.')
            : _('Uses the Edge voice. Needs internet.')}
        </span>
        <button
          type='button'
          className='touch-target text-primary eink:text-base-content shrink-0 text-sm font-medium'
          onClick={() =>
            setSelected(chosen.length ? new Set() : new Set(chapters.map((c) => c.key)))
          }
        >
          {chosen.length ? _('Deselect') : _('Select All')}
        </button>
      </div>
      <BoxedList>
        {chapters.map((chapter) => (
          <SettingsRow
            key={chapter.key}
            asLabel
            label={chapter.label}
            description={saved.has(chapter.key) ? _('Saved') : undefined}
          >
            <input
              type='checkbox'
              className='checkbox checkbox-sm'
              checked={isSelected(chapter.key)}
              onChange={() => toggle(chapter.key)}
            />
          </SettingsRow>
        ))}
      </BoxedList>
    </div>
  );
};

export default TTSExportView;
