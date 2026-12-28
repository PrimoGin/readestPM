import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from '@/hooks/useTranslation';
import { BigButton, SwitchRow } from '../ui';
import { forgetPlace, nasPassword, saveDrive, saveNas } from './accounts';
import { connectDrive } from './drive';
import { GOOGLE_CLIENT_ID } from './googleClient';
import { cleanAddress, type NasAccount, type NasAnswer, tryNas } from './nas';
import { STORE_FOLDER } from './place';
import { useBookStore } from './storeState';

// Google's answer comes with the app's return, or not at all.
const ANSWER_AFTER_BACK_MS = 3000;

const PlaceRow: React.FC<{
  title: string;
  detail: string;
  connected: boolean;
  onClick: () => void;
}> = ({ title, detail, connected, onClick }) => {
  const _ = useTranslation();
  return (
    <div className='pm-row py-2.5'>
      <span className='min-w-0 flex-1'>
        <b className='block'>{title}</b>
        <small className='block truncate'>{detail}</small>
      </span>
      <button
        type='button'
        className='pm-button'
        aria-label={`${connected ? _('Change') : _('Connect')} ${title}`}
        style={connected ? undefined : { background: 'var(--accent)', color: 'var(--on-accent)' }}
        onClick={onClick}
      >
        {connected ? _('Change') : _('Connect')}
      </button>
    </div>
  );
};

export const StoreSettings: React.FC = () => {
  const _ = useTranslation();
  const { choices, change, open } = useBookStore();
  const { nas, drive } = choices;
  return (
    <>
      <div className='pm-card px-4 py-1'>
        <PlaceRow
          title={_('NAS at Home')}
          detail={nas ? nas.home || nas.away : _('Not connected')}
          connected={!!nas}
          onClick={() => open('nas')}
        />
        <PlaceRow
          title='Google Drive'
          detail={drive ? drive.account || _('Connected') : _('Not connected')}
          connected={!!drive}
          onClick={() => open('drive')}
        />
      </div>
      <div className='pm-card px-4 py-1.5'>
        <SwitchRow
          label={_('Remember My Place')}
          detail={_('Another phone goes on where this one stopped')}
          checked={choices.rememberPlace}
          onChange={(rememberPlace) => change({ rememberPlace })}
        />
        <SwitchRow
          label={_('Send New Books by Themselves')}
          detail={_('When off, a book goes up only when you press the cloud')}
          checked={choices.auto}
          onChange={(auto) => change({ auto, autoSince: Date.now() })}
        />
        <SwitchRow
          label={_('Books Over Wi-Fi Only')}
          detail={_('Asks first on mobile data')}
          checked={choices.wifiOnly}
          onChange={(wifiOnly) => change({ wifiOnly })}
        />
      </div>
      <small>{_('Deleting a book on the phone leaves the one in the store.')}</small>
    </>
  );
};

const Field: React.FC<{
  label: string;
  value: string;
  placeholder?: string;
  type?: 'text' | 'password' | 'url';
  onChange: (value: string) => void;
}> = ({ label, type = 'text', placeholder, value, onChange }) => (
  <label className='flex min-w-0 flex-col gap-1.5 text-sm font-bold'>
    {label}
    <input
      type={type}
      inputMode={type === 'url' ? 'url' : undefined}
      autoCapitalize='off'
      autoCorrect='off'
      autoComplete='off'
      spellCheck={false}
      className='pm-input font-normal'
      placeholder={placeholder}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  </label>
);

export const NasPage: React.FC = () => {
  const _ = useTranslation();
  const { choices, open } = useBookStore();
  const saved = choices.nas;
  const [account, setAccount] = useState<NasAccount>({
    home: saved?.home ?? '',
    away: saved?.away ?? '',
    username: saved?.username ?? '',
    password: '',
    folder: saved?.folder ?? `/${STORE_FOLDER}`,
  });
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<{
    home: NasAnswer | null;
    away: NasAnswer | null;
    writes: boolean;
    kept: boolean;
  } | null>(null);
  const put = (changes: Partial<NasAccount>) => {
    setResult(null);
    setAccount((before) => ({ ...before, ...changes }));
  };

  useEffect(() => {
    if (!saved) return;
    let gone = false;
    void nasPassword().then((password) => {
      if (!gone) setAccount((before) => ({ ...before, password: before.password || password }));
    });
    return () => {
      gone = true;
    };
    // Once, for the fields as they open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const check = async () => {
    const clean: NasAccount = {
      ...account,
      home: cleanAddress(account.home),
      away: cleanAddress(account.away),
      username: account.username.trim(),
      folder: account.folder.trim() || `/${STORE_FOLDER}`,
    };
    setAccount(clean);
    setChecking(true);
    try {
      const answers = await tryNas(clean);
      const kept = answers.writes ? await saveNas(clean) : true;
      setResult({ ...answers, kept });
    } finally {
      setChecking(false);
    }
  };

  const words: Record<NasAnswer, string> = {
    ok: _('Works'),
    folder: _('Works'),
    auth: _('Name or password not accepted'),
    offline: _('Does not answer'),
    other: _('Answers, but not as WebDAV'),
  };
  const rows = result
    ? [
        ...(result.home ? [[_('At home'), words[result.home]]] : []),
        ...(result.away ? [['Tailscale', words[result.away]]] : []),
        [_('Writing a file'), result.writes ? _('Works') : _('Did not work')],
      ]
    : [];

  return (
    <>
      <Field
        label={_('Address at home')}
        type='url'
        placeholder='http://192.168.x.x:5005'
        value={account.home}
        onChange={(home) => put({ home })}
      />
      <Field
        label={_('Tailscale address, for when away')}
        type='url'
        placeholder='http://100.x.x.x:5005'
        value={account.away}
        onChange={(away) => put({ away })}
      />
      <div className='grid grid-cols-2 gap-3'>
        <Field
          label={_('User name')}
          value={account.username}
          onChange={(username) => put({ username })}
        />
        <Field
          label={_('Password')}
          type='password'
          value={account.password}
          onChange={(password) => put({ password })}
        />
      </div>
      <Field
        label={_('Folder for the books')}
        placeholder={`/${STORE_FOLDER}`}
        value={account.folder}
        onChange={(folder) => put({ folder })}
      />
      <BigButton
        label={checking ? _('Checking…') : _('Check and Save')}
        disabled={checking || (!account.home.trim() && !account.away.trim())}
        onClick={() => void check()}
      />
      {result && (
        <div className='pm-card px-4 py-3 text-sm' role='status'>
          {rows.map(([name, answer]) => (
            <div key={name} className='flex justify-between gap-3 py-1'>
              <span>{name}</span>
              <b className='text-end'>{answer}</b>
            </div>
          ))}
          <p className='pt-1.5'>
            {result.writes
              ? result.kept
                ? _('Saved. The store is ready.')
                : _('Saved, but this phone cannot keep the password: type it again next time.')
              : _('Not saved. Check the address, the folder and the rights to write in it.')}
          </p>
          {result.writes && (
            <button type='button' className='pm-button mt-3' onClick={() => open('shelf')}>
              {_('Open the store')}
            </button>
          )}
        </div>
      )}
      <small>
        {_('The address at home is tried first, then Tailscale. The password stays on this phone.')}
      </small>
      {saved && (
        <button
          type='button'
          className='pm-button self-start'
          onClick={() => {
            void forgetPlace('nas');
            open('settings');
          }}
        >
          {_('Disconnect')}
        </button>
      )}
    </>
  );
};

export const DrivePage: React.FC = () => {
  const _ = useTranslation();
  const { choices, open } = useBookStore();
  // In the browser; back without an answer from Google; Google has answered.
  const [step, setStep] = useState<'browser' | 'unanswered' | 'answered' | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Only the last attempt counts: one given up in the browser never ends.
  const attempt = useRef(0);
  const { drive } = choices;

  const connect = async () => {
    const mine = ++attempt.current;
    const isLast = () => mine === attempt.current;
    setStep('browser');
    setError(null);
    try {
      const account = await connectDrive(() => isLast() && setStep('answered'));
      if (isLast()) saveDrive(account);
    } catch (failure) {
      if (!isLast()) return;
      console.warn('Google Drive not connected', failure);
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      if (isLast()) setStep(null);
    }
  };

  useEffect(() => {
    if (step !== 'browser') return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onShown = () => {
      clearTimeout(timer);
      if (document.visibilityState !== 'visible') return;
      timer = setTimeout(() => setStep('unanswered'), ANSWER_AFTER_BACK_MS);
    };
    document.addEventListener('visibilitychange', onShown);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onShown);
    };
  }, [step]);

  if (drive) {
    return (
      <>
        <div className='pm-card flex flex-col gap-2 p-4'>
          <b className='text-lg'>{_('Google Drive is connected')}</b>
          {drive.account && <span className='break-words'>{drive.account}</span>}
          <small>
            {_(
              'Books lie in the readestPM folder of your Drive. Put your own files into it and they show here too.',
            )}
          </small>
        </div>
        <BigButton label={_('Open the store')} onClick={() => open('shelf')} />
        <button
          type='button'
          className='pm-button self-start'
          onClick={() => void forgetPlace('drive')}
        >
          {_('Disconnect')}
        </button>
      </>
    );
  }
  return (
    <>
      <p>{_('Google’s own sign-in page opens, then you come back here.')}</p>
      <ul className='pm-card flex flex-col gap-3 p-4 text-sm'>
        <li>
          {_('The app makes a readestPM folder in your Drive and writes only its own files.')}
        </li>
        <li>
          {_(
            'It asks to see your Drive, so that books you put into the folder yourself show. It looks only into the readestPM folder.',
          )}
        </li>
        <li>
          {_(
            'Google says the app is not verified: this one is yours alone. Press Advanced, then go on.',
          )}
        </li>
      </ul>
      <BigButton
        label={
          step === 'browser'
            ? _('Waiting for Google…')
            : step === 'answered'
              ? _('Connecting…')
              : step === 'unanswered'
                ? _('Sign in again')
                : _('Sign in to Google')
        }
        disabled={step === 'browser' || step === 'answered' || !GOOGLE_CLIENT_ID}
        onClick={() => void connect()}
      />
      {step === 'unanswered' && (
        <p className='pm-card p-4 text-sm' role='status'>
          {_(
            'Google has not answered yet. Go on in the browser if its page is still open, or sign in again. It is done only after the page that asks to let readestPM see your Drive.',
          )}
        </p>
      )}
      {!GOOGLE_CLIENT_ID && <small>{_('This build has no Google app code yet.')}</small>}
      {error && (
        <p className='pm-card p-4 text-sm' role='alert'>
          {_('Not connected: {{error}}', { error })}
        </p>
      )}
    </>
  );
};
