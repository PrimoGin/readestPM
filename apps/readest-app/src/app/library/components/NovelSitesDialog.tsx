import React, { useEffect, useState } from 'react';
import { MdClose, MdLanguage } from 'react-icons/md';
import Dialog from '@/components/Dialog';
import { useTranslation } from '@/hooks/useTranslation';
import { loadNovelSites, saveNovelSites } from '@/services/novel/novelSites';
import { openWebBrowser, type WebBrowserPage } from '@/services/webBrowser/webBrowser';
import { getWebBrowserOptions } from '@/services/webBrowser/webBrowserOptions';
import {
  addWebSource,
  normalizeWebSourceUrl,
  removeWebSource,
} from '@/services/webBrowser/webSources';
import type { WebSource } from '@/types/webSource';

/**
 * The novel sites of the reader's choice. A site opens as it is, with its own
 * search and lists, and a button takes the novel on screen.
 */
const NovelSitesDialog: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  onPick: (page: WebBrowserPage) => void;
}> = ({ isOpen, onClose, onPick }) => {
  const _ = useTranslation();
  const [sites, setSites] = useState<WebSource[]>(loadNovelSites);
  const [url, setUrl] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setUrl('');
    setError(null);
    setOpening(false);
  }, [isOpen]);

  const keep = (next: WebSource[]) => {
    setSites(next);
    saveNovelSites(next);
  };

  const add = () => {
    const address = normalizeWebSourceUrl(url);
    if (!address) {
      setError(_('Please enter a valid http(s) URL'));
      return;
    }
    setError(null);
    keep(addWebSource(sites, '', address));
    setUrl('');
  };

  const browse = async (site: WebSource) => {
    if (opening) return;
    setOpening(true);
    setError(null);
    try {
      const options = getWebBrowserOptions(_, document.documentElement.dataset['eink'] === 'true');
      const take = _('Get This Novel');
      const { page } = await openWebBrowser(site.url, {
        ...options,
        labels: { ...options.labels, clipPage: take, clipPageButton: take },
      });
      if (page) {
        onClose();
        onPick(page);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setOpening(false);
    }
  };

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title={_('Novel Sites')}
      boxClassName='sm:w-[480px]! sm:max-w-[480px]! sm:h-auto! sm:max-h-[80vh]!'
    >
      <div className='flex flex-col gap-4 pb-6 pt-2'>
        <p className='text-base-content/60 text-sm leading-relaxed'>
          {_('Open a site, find a novel and its chapter list, then tap “Get This Novel”.')}
        </p>
        <ul className='flex flex-col gap-2'>
          {sites.map((site) => (
            <li
              key={site.id}
              className='eink-bordered bg-base-200 flex items-center gap-1 rounded-lg pe-1'
            >
              <button
                type='button'
                className='flex min-h-14 min-w-0 flex-1 items-center gap-3 px-3 text-start'
                disabled={opening}
                onClick={() => void browse(site)}
              >
                <MdLanguage aria-hidden='true' className='text-base-content/60 h-5 w-5 shrink-0' />
                <span className='min-w-0'>
                  <span className='block truncate text-sm font-medium'>{site.name}</span>
                  <span className='text-base-content/60 block truncate text-xs' dir='ltr'>
                    {site.url}
                  </span>
                </span>
              </button>
              <button
                type='button'
                className='btn btn-ghost btn-circle h-11 min-h-11 w-11 p-0'
                aria-label={_('Remove {{name}}', { name: site.name })}
                disabled={opening}
                onClick={() => keep(removeWebSource(sites, site.id))}
              >
                <MdClose aria-hidden='true' className='h-4 w-4' />
              </button>
            </li>
          ))}
        </ul>
        <div className='flex gap-2'>
          <input
            type='url'
            dir='ltr'
            className='input eink-bordered placeholder:text-base-content/35 min-w-0 flex-1 rtl:text-right'
            aria-label={_('Address of another site')}
            placeholder='https://example.com'
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') add();
            }}
          />
          <button
            type='button'
            className='btn btn-contrast'
            onClick={add}
            disabled={opening || !url.trim()}
          >
            {_('Add')}
          </button>
        </div>
        {error && (
          <p role='alert' className='text-error text-sm leading-relaxed'>
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
};

export default NovelSitesDialog;
