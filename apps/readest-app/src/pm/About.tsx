import React from 'react';
import Link from '@/components/Link';
import { useTranslation } from '@/hooks/useTranslation';
import { getAppVersion } from '@/utils/version';
import { CURRENT_BUILD, CURRENT_VERSION } from './appUpdate';
import { IconPreview } from './LookPage';
import { useLookStore } from './lookStore';
import { iconBirdOf } from './useLook';

const SOURCE = 'https://github.com/PrimoGin/readestPM';
const READEST = 'https://github.com/readest/readest';
const LICENSE = 'https://www.gnu.org/licenses/agpl-3.0.html';

const Row: React.FC<{ title: string; name: string; href: string }> = ({ title, name, href }) => (
  <div className='border-base-content/10 w-full border-t py-3'>
    <span className='block text-sm opacity-70'>{title}</span>
    <Link href={href} className='block break-words py-1 font-semibold underline'>
      {name}
    </Link>
  </div>
);

// What the about window shows in this app.
const About: React.FC<{ webview: string; onCopy: (text: string) => void }> = ({
  webview,
  onCopy,
}) => {
  const _ = useTranslation();
  const { look } = useLookStore();
  const version = `${CURRENT_VERSION} (${CURRENT_BUILD})`;
  return (
    <div className='mx-auto flex max-w-md flex-col items-center px-6 pb-10 pt-6'>
      <IconPreview bird={iconBirdOf(look)} size={88} />
      <h2 className='mt-4 text-2xl font-bold'>readestPM</h2>
      <button
        type='button'
        title={_('Copy')}
        className='mb-6 min-h-11 text-center text-sm opacity-70'
        onClick={() => onCopy(`readestPM ${version}, Readest ${getAppVersion()} (${webview})`)}
      >
        {_('Version {{version}}', { version })}
      </button>
      <Row
        title={_('Built by')}
        name='PrimoGin-Claude, github.com/PrimoGin/readestPM'
        href={SOURCE}
      />
      <Row
        title={_('Based on')}
        name={`Readest ${getAppVersion()}, github.com/readest/readest`}
        href={READEST}
      />
      <Row title={_('License')} name='GNU AGPL v3.0' href={LICENSE} />
      <p className='border-base-content/10 w-full border-t pt-3 text-xs opacity-70'>
        © {new Date().getFullYear()} Bilingify LLC (Readest).{' '}
        {_('Offline voices: VieNeu-TTS. Interface parts: Lucian UX/UI.')}
      </p>
    </div>
  );
};

export default About;
