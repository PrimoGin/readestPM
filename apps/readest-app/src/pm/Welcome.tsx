import React, { useEffect } from 'react';
import { useEnv } from '@/context/EnvContext';
import { useScreenWakeLock } from '@/hooks/useScreenWakeLock';
import { useTranslation } from '@/hooks/useTranslation';
import { VIENEU_VOICES } from '@/services/tts/providers/vieneu';
import { VIENEU_MODELS, type VieneuModel } from '@/services/tts/vieneu';
import { useVieneuStore } from '@/store/vieneuStore';
import { dropBootCover } from './bootCover';
import { BirdPicker } from './LookPage';
import { useLookStore } from './lookStore';
import { BigButton } from './ui';

const megabytes = (bytes: number) => Math.round(bytes / 1_000_000);

// Shown once: pick the colors, download voices, add books. All of it can be
// skipped and found again in the tabs.
const Welcome: React.FC<{ hasBooks: boolean; onImport: (anchor: HTMLElement) => void }> = ({
  hasBooks,
  onImport,
}) => {
  const _ = useTranslation();
  const { appService } = useEnv();
  const { look, change } = useLookStore();
  const { models, refresh, install, cancelInstall } = useVieneuStore();
  useEffect(() => {
    dropBootCover();
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  const installing = !!models && VIENEU_MODELS.some((model) => models[model].installing);
  useScreenWakeLock(installing, appService?.hasWindow, appService?.isIOSApp);
  const close = () => change({ welcomed: true });

  const names: Record<VieneuModel, [string, string]> = {
    nano: [_('Light'), _('{{count}} voices, quick', { count: VIENEU_VOICES.nano.length })],
    turbo: [_('Heavy'), _('{{count}} voices, best sound', { count: VIENEU_VOICES.turbo.length })],
    zero: ['ZeroTTS', _('{{count}} voices of its own', { count: VIENEU_VOICES.zero.length })],
  };

  return (
    <div className='pm pm-screen !z-[45]' role='dialog' aria-modal='true' aria-label={_('Welcome')}>
      <div className='pm-body !pb-10'>
        <div className='pm-panel !pt-40'>
          <img src={`/pm/${look.bird}.png`} alt='' className='pm-bird !h-48 !w-52' />
          <span className='pm-title'>readestPM</span>
          <span className='text-sm font-medium'>{_('Set it up in three steps')}</span>
        </div>
        <section className='pm-card p-4 !pb-0'>
          <b>{`1. ${_('Pick your bird')}`}</b>
          <BirdPicker />
        </section>
        {models?.turbo.supported && (
          <section className='pm-card p-4'>
            <b>{`2. ${_('Download voices')}`}</b>
            {VIENEU_MODELS.map((model) => {
              const status = models[model];
              return (
                <div key={model} className='pm-row pt-2'>
                  <div className='min-w-0 flex-1'>
                    <span className='block font-semibold'>{names[model][0]}</span>
                    <small>
                      {`${names[model][1]}, ${megabytes(status.totalBytes - status.bytes)} MB`}
                    </small>
                  </div>
                  {status.installed ? (
                    <b className='pm-small'>{_('Downloaded')}</b>
                  ) : (
                    <BigButton
                      small
                      label={
                        status.installing
                          ? `${Math.floor((status.bytes / status.totalBytes) * 100)}%`
                          : _('Download')
                      }
                      progress={status.installing ? status.bytes / status.totalBytes : null}
                      onClick={() =>
                        status.installing ? cancelInstall(model) : void install(model)
                      }
                    />
                  )}
                </div>
              );
            })}
          </section>
        )}
        {!hasBooks && (
          <section className='pm-card flex items-center gap-3 p-4'>
            <b className='flex-1'>{`${models?.turbo.supported ? 3 : 2}. ${_('Add books')}`}</b>
            <button
              type='button'
              className='pm-button'
              onClick={(event) => {
                onImport(event.currentTarget);
              }}
            >
              {_('Pick Files')}
            </button>
          </section>
        )}
        <BigButton label={_('Start Reading')} onClick={close} />
      </div>
    </div>
  );
};

export default Welcome;
