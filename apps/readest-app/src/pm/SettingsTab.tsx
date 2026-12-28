import React, { useEffect, useState } from 'react';
import { setAboutDialogVisible } from '@/components/AboutWindow';
import { useEnv } from '@/context/EnvContext';
import { useKeyDownActions } from '@/hooks/useKeyDownActions';
import { useTranslation } from '@/hooks/useTranslation';
import { useProofreadStore } from '@/store/proofreadStore';
import { useSettingsStore } from '@/store/settingsStore';
import { CURRENT_BUILD, CURRENT_VERSION, useAppUpdate } from './appUpdate';
import { connectedPlaces, useBookStore } from './bookStore/storeState';
import { placeName } from './bookStore/useStoreActions';
import LookPage, { IconPreview } from './LookPage';
import { useLookStore } from './lookStore';
import NamesPage from './NamesPage';
import { useBackgroundAllowed } from './runInBackground';
import StoragePage from './StoragePage';
import { startupLogs } from './startupLog';
import { writeTextToClipboard } from '@/utils/clipboard';
import { eventDispatcher } from '@/utils/event';
import { BigButton, StrokeIcon, SubPage, SwitchRow } from './ui';
import { iconBirdOf } from './useLook';

const UpdateCard: React.FC = () => {
  const _ = useTranslation();
  const { appService } = useEnv();
  const { look } = useLookStore();
  const update = useAppUpdate();
  const { release, checking, checked, progress, file, error } = update;
  const here = `readestPM ${CURRENT_VERSION} (${CURRENT_BUILD})`;

  const download = async () => {
    if (!appService) return;
    await update.download(await appService.resolveFilePath('', 'Cache'));
  };

  return (
    <div className='pm-card p-4'>
      <div className='flex items-center gap-3.5'>
        <IconPreview bird={iconBirdOf(look)} size={58} />
        <div className='min-w-0 flex-1'>
          <b className='block text-lg leading-tight'>
            {release
              ? _('Version {{version}} is out', {
                  version: `${release.version} (${release.build})`,
                })
              : checked
                ? _('You have the latest version')
                : 'readestPM'}
          </b>
          <small>{here}</small>
        </div>
        {!release && (
          <button
            type='button'
            className='pm-button'
            disabled={checking}
            onClick={() => void update.check()}
          >
            {checking ? <span className='loading loading-spinner loading-sm' /> : _('Check')}
          </button>
        )}
      </div>
      {release && (
        <>
          <ul className='pm-small my-3.5 list-disc ps-5'>
            {release.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
          <BigButton
            label={
              progress !== null
                ? `${Math.floor(progress * 100)}%`
                : file
                  ? _('Install')
                  : _('Download and Update')
            }
            detail={
              progress !== null
                ? _('Downloading')
                : file
                  ? _('Books stay as they are')
                  : `${Math.round(release.bytes / 1_000_000)} MB`
            }
            progress={progress}
            onClick={() => {
              if (progress !== null) return;
              void (file ? update.install() : download());
            }}
          />
        </>
      )}
      {error && <p className='pm-small mt-3'>{_('The update stopped: {{error}}', { error })}</p>}
    </div>
  );
};

const LinkRow: React.FC<{
  title: string;
  detail: string;
  picture?: React.ReactNode;
  onClick: () => void;
}> = ({ title, detail, picture, onClick }) => (
  <button type='button' className='pm-row w-full py-2.5 text-start' onClick={onClick}>
    {picture}
    <span className='min-w-0 flex-1'>
      <b className='block'>{title}</b>
      <small className='block'>{detail}</small>
    </span>
    <span className='rtl:-scale-x-100'>
      <StrokeIcon name='next' />
    </span>
  </button>
);

const SettingsTab: React.FC = () => {
  const _ = useTranslation();
  const { appService } = useEnv();
  const { look, change } = useLookStore();
  const { auto, setAuto } = useAppUpdate();
  const { setSettingsDialogOpen } = useSettingsStore();
  const { getGlobalRules } = useProofreadStore();
  const background = useBackgroundAllowed();
  const store = useBookStore((state) => state.choices);
  const [page, setPage] = useState<'main' | 'look' | 'names' | 'storage'>('main');

  useKeyDownActions({ enabled: page !== 'main', onCancel: () => setPage('main') });

  useEffect(() => {
    document.querySelector('.pm-screen:not([hidden])')?.scrollTo(0, 0);
  }, [page]);

  if (page !== 'main') {
    return (
      <div className='pm-body'>
        <SubPage
          title={
            page === 'look'
              ? _('Appearance')
              : page === 'storage'
                ? _('Storage Space')
                : _('How Names Are Said')
          }
          backLabel={_('Back')}
          onBack={() => setPage('main')}
        >
          {page === 'look' ? <LookPage /> : page === 'storage' ? <StoragePage /> : <NamesPage />}
        </SubPage>
      </div>
    );
  }

  const taught = getGlobalRules().filter((rule) => rule.onlyForTTS).length;
  return (
    <div className='pm-body'>
      <h1>{_('Settings')}</h1>
      {appService?.isAndroidApp && <UpdateCard />}
      <div className='pm-card px-4 py-1'>
        <LinkRow
          title={_('Appearance')}
          detail={_('Colors, icon, styles, dark background')}
          picture={<img src={`/pm/${look.bird}.png`} alt='' className='h-10 w-11 object-contain' />}
          onClick={() => setPage('look')}
        />
        <LinkRow
          title={_('How Names Are Said')}
          detail={
            taught ? _('{{count}} words', { count: taught }) : _('Teach the voices your names')
          }
          onClick={() => setPage('names')}
        />
        {(appService?.isAndroidApp || appService?.isIOSApp) && (
          <LinkRow
            title={_('Book Store')}
            detail={
              connectedPlaces(store)
                .map((id) => placeName(_, id))
                .join(', ') || _('Keep books on your NAS or Google Drive')
            }
            onClick={() => useBookStore.getState().open('settings')}
          />
        )}
        {(appService?.isAndroidApp || appService?.isIOSApp) && (
          <LinkRow
            title={_('Storage Space')}
            detail={_('See what takes room and delete what you don’t need')}
            onClick={() => setPage('storage')}
          />
        )}
        {appService?.isAndroidApp && background.allowed !== null && (
          <LinkRow
            title={_('Run in the Background')}
            detail={
              background.allowed
                ? _('On, reading and exporting go on with the screen off')
                : _('Off, the phone slows reading and exporting with the screen off')
            }
            onClick={() => void background.ask()}
          />
        )}
        {(appService?.isAndroidApp || appService?.isIOSApp) && (
          <LinkRow
            title={_('Startup Log')}
            detail={_('Copy how the last starts went, to send for checking')}
            onClick={() => {
              const logs = startupLogs();
              void writeTextToClipboard(logs.join('\n\n') || 'No startup recorded yet').then(
                (done) =>
                  eventDispatcher.dispatch('toast', {
                    type: done ? 'info' : 'error',
                    message: done
                      ? _('Copied {{count}} starts', { count: logs.length })
                      : _('Could not copy'),
                  }),
              );
            }}
          />
        )}
        <LinkRow
          title={_('All of Readest’s Settings')}
          detail={_('Reading screen, fonts, backup, sync')}
          onClick={() => setSettingsDialogOpen(true)}
        />
        <LinkRow
          title={_('About readestPM')}
          detail={_('Version, source code')}
          onClick={() => setAboutDialogVisible(true)}
        />
      </div>
      <div className='pm-card px-4 py-1.5'>
        <SwitchRow
          label={_('Readest Account')}
          detail={_('Show Sign In and Cloud File Transfers in the menu')}
          checked={look.account}
          onChange={(account) => change({ account })}
        />
        {appService?.isAndroidApp && (
          <SwitchRow
            label={_('Look for new versions')}
            detail={_('A dot on this tab shows when there is one')}
            checked={auto}
            onChange={setAuto}
          />
        )}
      </div>
    </div>
  );
};

export default SettingsTab;
