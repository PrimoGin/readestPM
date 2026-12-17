import React, { useEffect, useRef, useState } from 'react';
import DownloadButton from '@/components/lucian/DownloadButton';
import HoldToDelete from '@/components/lucian/HoldToDelete';
import SpeedGauge from '@/components/lucian/SpeedGauge';
import { SectionTitle } from '@/components/settings/primitives';
import { useEnv } from '@/context/EnvContext';
import { useFileSelector } from '@/hooks/useFileSelector';
import { useScreenWakeLock } from '@/hooks/useScreenWakeLock';
import { useTranslation } from '@/hooks/useTranslation';
import {
  defaultReaderOf,
  VIENEU_MODEL_NAMES,
  VIENEU_VOICES,
} from '@/services/tts/providers/vieneu';
import {
  exportVieneu,
  importVieneu,
  measureVieneu,
  VIENEU_MODELS,
  type VieneuMeasurement,
  type VieneuModel,
  type VieneuStatus,
} from '@/services/tts/vieneu';
import { useVieneuStore } from '@/store/vieneuStore';
import { eventDispatcher } from '@/utils/event';
import { getLocale } from '@/utils/misc';

const THREADS = [2, 4, 6, 8, 10];
// How long the finished button shows its check before the voices take over.
const FOLD_MS = 650;
const DONE_MS = 2200;

const megabytes = (bytes: number) => Math.round(bytes / 1_000_000);

const toast = (type: 'info' | 'error', message: string) =>
  eventDispatcher.dispatch('toast', { type, message });

const BACKUP_BUTTON =
  'btn btn-ghost btn-sm text-base-content/80 mx-auto min-h-11 rounded-full px-5 font-normal';

// Copies one model's voices into a zip the user keeps, to bring back after a reinstall.
const BackUpVoices: React.FC<{ model: VieneuModel }> = ({ model }) => {
  const _ = useTranslation();
  const [copied, setCopied] = useState<[number, number] | null>(null);

  const start = async () => {
    const { save } = await import('@tauri-apps/plugin-dialog');
    const dest = await save({
      defaultPath: `readestpm-${model}-voices.zip`,
      filters: [{ name: 'ZIP', extensions: ['zip'] }],
    });
    if (!dest) return;
    setCopied([0, 0]);
    try {
      await exportVieneu(model, dest, (done, total) => setCopied([done, total]));
      toast('info', _('The voices are saved. Keep the file to bring them back later.'));
    } catch (error) {
      toast('error', _('Could not save the voices: {{error}}', { error: String(error) }));
    } finally {
      setCopied(null);
    }
  };

  return (
    <button className={BACKUP_BUTTON} disabled={!!copied} onClick={() => void start()}>
      {copied
        ? _('Saving {{done}} of {{total}} files…', { done: copied[0], total: copied[1] || '…' })
        : _('Back Up to a File')}
    </button>
  );
};

// Brings back voices from a file that BackUpVoices made, without downloading them again.
const ImportVoices: React.FC = () => {
  const _ = useTranslation();
  const { appService } = useEnv();
  const { selectFiles } = useFileSelector(appService, _);
  const { models, refresh } = useVieneuStore();
  const [copied, setCopied] = useState<[number, number] | null>(null);
  const busy = !!models && VIENEU_MODELS.some((model) => models[model].installing);

  const start = async () => {
    const result = await selectFiles({
      type: 'generic',
      accept: '.zip',
      extensions: ['zip'],
      dialogTitle: _('Choose a Voice Backup'),
    });
    const src = result.files[0]?.path;
    if (!src) return;
    setCopied([0, 0]);
    try {
      const model = await importVieneu(src, (done, total) => setCopied([done, total]));
      toast('info', _('{{name}} voices are back.', { name: VIENEU_MODEL_NAMES[model] }));
    } catch (error) {
      toast('error', _('Could not bring the voices back: {{error}}', { error: String(error) }));
    } finally {
      setCopied(null);
      await refresh();
    }
  };

  return (
    <div className='flex flex-col'>
      <button className={BACKUP_BUTTON} disabled={!!copied || busy} onClick={() => void start()}>
        {copied
          ? _('Copying {{done}} of {{total}} files…', { done: copied[0], total: copied[1] || '…' })
          : _('Bring Back Voices from a File')}
      </button>
      <p className='text-base-content/65 px-4 text-center text-[0.8em] leading-relaxed'>
        {_('Uses a backup file instead of downloading the voices again.')}
      </p>
    </div>
  );
};

const SpeedTest: React.FC<{ model: VieneuModel }> = ({ model }) => {
  const _ = useTranslation();
  const [results, setResults] = useState<VieneuMeasurement[]>([]);
  const [state, setState] = useState<'idle' | 'run' | 'done'>('idle');

  const start = async () => {
    setResults([]);
    setState('run');
    try {
      await measureVieneu(model, defaultReaderOf(model), (result) =>
        setResults((all) => [...all, result]),
      );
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
  // As the speed test tries them: no more than the phone has cores.
  const cores = navigator.hardwareConcurrency || THREADS.length * 2;
  const shown = THREADS.filter((threads) => threads <= Math.max(2, cores));
  const tried = (threads: number) => results.find((result) => result.threads === threads);
  const measuring = state === 'run' ? shown.find((threads) => !tried(threads)) : undefined;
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
        tiles={shown.map((threads) => {
          const result = tried(threads);
          return {
            label: _('{{count}} threads', { count: threads }),
            value: result ? times(result.speed) : null,
            active: measuring === threads,
          };
        })}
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

// Download, test and delete one of the two models.
const ModelVoices: React.FC<{ model: VieneuModel; status: VieneuStatus }> = ({ model, status }) => {
  const _ = useTranslation();
  const { errors, refresh, install, cancelInstall, remove } = useVieneuStore();
  const [celebrating, setCelebrating] = useState<'fold' | 'done' | null>(null);
  const wasInstalling = useRef(false);
  const { installing, installed, started } = status;
  const error = errors[model];
  const name = VIENEU_MODEL_NAMES[model];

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

  const total = megabytes(status.totalBytes);
  const done = megabytes(status.bytes);

  const handleRemove = async () => {
    try {
      await remove(model);
    } catch (removeError) {
      eventDispatcher.dispatch('toast', { type: 'error', message: String(removeError) });
      await refresh();
    }
  };

  return (
    <section aria-label={name} className='flex flex-col gap-4'>
      <div className='px-4 text-center'>
        <p className='text-[1.1em] font-semibold tracking-tight'>{name}</p>
        <p className='text-base-content/70 mt-1 text-balance leading-relaxed'>
          {model === 'nano'
            ? _('Light: {{count}} voices, quick and easy on the battery.', {
                count: VIENEU_VOICES.nano.length,
              })
            : model === 'turbo'
              ? _('Heavy: {{count}} voices, the best sound.', {
                  count: VIENEU_VOICES.turbo.length,
                })
              : _('ZeroTTS: {{count}} voices of its own, clear and lively.', {
                  count: VIENEU_VOICES.zero.length,
                })}
        </p>
      </div>

      {installed && !celebrating ? (
        <>
          <SpeedTest model={model} />
          <HoldToDelete
            name={name}
            detail={_('{{size}} MB on this phone', { size: total })}
            label={_('Hold to Delete')}
            onDelete={() => void handleRemove()}
          />
          <BackUpVoices model={model} />
        </>
      ) : (
        <div>
          <DownloadButton
            state={celebrating ?? (installing ? 'run' : 'idle')}
            progress={celebrating ? 1 : status.bytes / status.totalBytes}
            label={started ? _('Continue') : _('Download')}
            size={`${total - done} MB`}
            detail={`${done} / ${total} MB`}
            doneLabel={_('Voices Ready')}
            ariaLabel={
              installing
                ? _('Stop the download, {{percent}}% done', {
                    percent: Math.floor((status.bytes / status.totalBytes) * 100),
                  })
                : _('Download the voices, {{size}} MB', { size: total - done })
            }
            onClick={() => (installing ? cancelInstall(model) : void install(model))}
          />
          <p className='text-base-content/65 px-4 text-center text-[0.85em] leading-relaxed'>
            {error
              ? _('The download stopped: {{error}}', { error })
              : installing
                ? _('Tap to pause. Keep the app open until it is done.')
                : _('Downloaded once, then works without internet.')}
          </p>
        </div>
      )}
    </section>
  );
};

// The models of offline Vietnamese voices.
const OfflineVoices: React.FC = () => {
  const _ = useTranslation();
  const { appService } = useEnv();
  const { models, refresh } = useVieneuStore();
  const installing = !!models && VIENEU_MODELS.some((model) => models[model].installing);

  // Android freezes the app once the screen is off.
  useScreenWakeLock(installing, appService?.hasWindow, appService?.isIOSApp);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  if (!models) return null;
  if (!models.turbo.supported) {
    return (
      <p className='text-base-content/70 px-4 py-6 text-center'>
        {_('This phone cannot run the offline voices.')}
      </p>
    );
  }
  return (
    <div className='settings-content flex w-full flex-col gap-8 pb-6 pt-2'>
      {VIENEU_MODELS.map((model) => (
        <ModelVoices key={model} model={model} status={models[model]} />
      ))}
      <ImportVoices />
    </div>
  );
};

export default OfflineVoices;
