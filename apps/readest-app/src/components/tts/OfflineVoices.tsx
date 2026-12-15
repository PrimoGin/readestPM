import React, { useEffect, useRef, useState } from 'react';
import DownloadButton from '@/components/lucian/DownloadButton';
import HoldToDelete from '@/components/lucian/HoldToDelete';
import SpeedGauge from '@/components/lucian/SpeedGauge';
import { SectionTitle } from '@/components/settings/primitives';
import { useEnv } from '@/context/EnvContext';
import { useScreenWakeLock } from '@/hooks/useScreenWakeLock';
import { useTranslation } from '@/hooks/useTranslation';
import { DEFAULT_VIENEU_VOICE, VIENEU_VOICES } from '@/services/tts/providers/vieneu';
import { measureVieneu, type VieneuMeasurement } from '@/services/tts/vieneu';
import { useVieneuStore } from '@/store/vieneuStore';
import { eventDispatcher } from '@/utils/event';
import { getLocale } from '@/utils/misc';

const THREADS = [2, 4, 6];
// How long the finished button shows its check before the voices take over.
const FOLD_MS = 650;
const DONE_MS = 2200;

const megabytes = (bytes: number) => Math.round(bytes / 1_000_000);

const SpeedTest: React.FC = () => {
  const _ = useTranslation();
  const [results, setResults] = useState<VieneuMeasurement[]>([]);
  const [state, setState] = useState<'idle' | 'run' | 'done'>('idle');

  const start = async () => {
    setResults([]);
    setState('run');
    try {
      await measureVieneu(DEFAULT_VIENEU_VOICE, (result) => setResults((all) => [...all, result]));
      setState('done');
    } catch (error) {
      console.error('Speed test failed', error);
      setState('idle');
      eventDispatcher.dispatch('toast', {
        type: 'error',
        message: _('The speed test failed: {{error}}', { error: String(error) }),
      });
    }
  };

  const times = (speed: number) =>
    `${speed.toLocaleString(getLocale(), { maximumFractionDigits: 1 })}×`;
  const best = results.reduce((top, { speed }) => Math.max(top, speed), 0);
  const last = results[results.length - 1];
  const measuring = state === 'run' ? THREADS[results.length] : undefined;
  return (
    <div>
      <SectionTitle className='mb-2'>{_('Speed on This Phone')}</SectionTitle>
      <SpeedGauge
        state={state}
        value={state === 'done' ? best : (last?.speed ?? 0)}
        readout={state === 'done' ? times(best) : last ? times(last.speed) : '…'}
        caption={
          state === 'done'
            ? _('faster than speech')
            : measuring
              ? _('Trying {{count}} threads', { count: measuring })
              : ''
        }
        button={state === 'done' ? _('Run Again') : _('Test')}
        buttonLabel={_('Start Speed Test')}
        tiles={THREADS.map((threads, i) => ({
          label: _('{{count}} threads', { count: threads }),
          value: results[i] ? times(results[i].speed) : null,
          active: measuring === threads,
        }))}
        onStart={() => void start()}
      />
      <p className='text-base-content/65 mt-2 px-4 text-center text-[0.8em] leading-relaxed'>
        {state !== 'done'
          ? _('Finds the setting this phone speaks fastest with and keeps it.')
          : best >= 1.3
            ? _('Fast enough to read aloud without waiting. The fastest setting is kept.')
            : _('Too slow to read aloud smoothly. These voices still work for MP3 export.')}
      </p>
    </div>
  );
};

// Download, test and delete the offline VieNeu voices.
const OfflineVoices: React.FC = () => {
  const _ = useTranslation();
  const { appService } = useEnv();
  const { status, error, refresh, install, cancelInstall, remove } = useVieneuStore();
  const [celebrating, setCelebrating] = useState<'fold' | 'done' | null>(null);
  const wasInstalling = useRef(false);
  const installing = !!status?.installing;
  const installed = !!status?.installed;

  // Android freezes the app once the screen is off.
  useScreenWakeLock(installing, appService?.hasWindow, appService?.isIOSApp);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const finished = wasInstalling.current && !installing && installed;
    wasInstalling.current = installing;
    if (!finished) return;
    setCelebrating('fold');
    const timers = [
      setTimeout(() => setCelebrating('done'), FOLD_MS),
      setTimeout(() => setCelebrating(null), DONE_MS),
    ];
    return () => timers.forEach(clearTimeout);
  }, [installing, installed]);

  if (!status) return null;
  if (!status.supported) {
    return (
      <p className='text-base-content/70 px-4 py-6 text-center'>
        {_('This phone cannot run the offline voices.')}
      </p>
    );
  }

  const total = megabytes(status.totalBytes);
  const done = megabytes(status.bytes);
  const started = status.bytes > 0;

  const handleRemove = async () => {
    try {
      await remove();
    } catch (removeError) {
      eventDispatcher.dispatch('toast', { type: 'error', message: String(removeError) });
      await refresh();
    }
  };

  return (
    <div className='settings-content flex w-full flex-col gap-6 pb-6 pt-2'>
      <div className='px-4 text-center'>
        <p className='text-[1.1em] font-semibold tracking-tight'>VieNeu Turbo</p>
        <p className='text-base-content/70 mt-1 text-balance leading-relaxed'>
          {_('{{count}} Vietnamese voices that read on this phone, without internet.', {
            count: VIENEU_VOICES.length,
          })}
        </p>
      </div>

      {installed && !celebrating ? (
        <>
          <SpeedTest />
          <HoldToDelete
            name='VieNeu Turbo'
            detail={_('{{size}} MB on this phone', { size: total })}
            label={_('Hold to Delete')}
            onDelete={() => void handleRemove()}
          />
        </>
      ) : (
        <div>
          <DownloadButton
            state={celebrating ?? (installing ? 'run' : 'idle')}
            progress={celebrating ? 1 : status.bytes / status.totalBytes}
            label={started ? _('Continue') : _('Download')}
            size={`${started ? total - done : total} MB`}
            detail={`${done} / ${total} MB`}
            doneLabel={_('Voices Ready')}
            ariaLabel={
              installing
                ? _('Stop the download, {{percent}}% done', {
                    percent: Math.floor((status.bytes / status.totalBytes) * 100),
                  })
                : _('Download the voices, {{size}} MB', { size: total })
            }
            onClick={() => (installing ? cancelInstall() : void install())}
          />
          <p className='text-base-content/65 px-4 text-center text-[0.85em] leading-relaxed'>
            {error
              ? _('The download stopped: {{error}}', { error })
              : installing
                ? _('Tap to pause. Keep the app open until it is done.')
                : _('Downloaded once from the authors on Hugging Face and GitHub.')}
          </p>
        </div>
      )}
    </div>
  );
};

export default OfflineVoices;
