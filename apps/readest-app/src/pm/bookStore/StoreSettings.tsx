import React, { useEffect, useState } from 'react';
import { useEnv } from '@/context/EnvContext';
import { useTranslation } from '@/hooks/useTranslation';
import { BigButton, SwitchRow } from '../ui';
import { forgetPlace, nasPassword, saveDrive, saveNas } from './accounts';
import { writeTextToClipboard } from '@/utils/clipboard';
import { connectDrive, connectDriveWithCode } from './drive';
import { forgetSignIn, type PasteProblem, readPasted, signInLink } from './driveSignIn';
import { GOOGLE_CLIENT_ID, GOOGLE_PASTE_SECRET } from './googleClient';
import { cleanAddress, type NasAccount, type NasAnswer, tryNas } from './nas';
import { STORE_FOLDER, StoreError } from './place';
import { useBookStore } from './storeState';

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

// iPhone: Google's page opens over the app and comes back by itself.
const SignInHere: React.FC = () => {
  const _ = useTranslation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const connect = async () => {
    setBusy(true);
    setError(null);
    try {
      saveDrive(await connectDrive());
    } catch (failure) {
      console.warn('Google Drive not connected', failure);
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <p>{_('Google’s own sign-in page opens, then you come back here.')}</p>
      <AboutDrive />
      <BigButton
        label={busy ? _('Waiting for Google…') : _('Sign in to Google')}
        disabled={busy || !GOOGLE_CLIENT_ID}
        onClick={() => void connect()}
      />
      {error && <NotConnected error={error} />}
    </>
  );
};

const Step: React.FC<{ number: number; children: React.ReactNode }> = ({ number, children }) => (
  <li className='flex gap-3'>
    <b
      aria-hidden='true'
      className='flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm'
      style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
    >
      {number}
    </b>
    <div className='flex min-w-0 flex-1 flex-col gap-2.5 pt-0.5 text-sm'>{children}</div>
  </li>
);

// Android: the reader signs in in a browser of their choice and brings back
// the address it ends on (driveSignIn.ts).
const SignInByAddress: React.FC = () => {
  const _ = useTranslation();
  const [copied, setCopied] = useState(false);
  // Shown only when the phone would not copy it.
  const [link, setLink] = useState('');
  const [address, setAddress] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const problems: Record<PasteProblem, string> = {
    notit: _(
      'That is not the address of the last page. It begins with 127.0.0.1 and holds “code=”.',
    ),
    old: _('That address is from an earlier link. Copy the link again and sign in once more.'),
    denied: _('Google was told no. Copy the link again and press Continue on the last page.'),
    boxes: _('A box was left without its tick. Copy the link again and tick them all.'),
  };

  const copy = async () => {
    setError(null);
    const url = await signInLink();
    const done = await writeTextToClipboard(url);
    setCopied(done);
    setLink(done ? '' : url);
  };
  const connect = async () => {
    const pasted = readPasted(address);
    if ('problem' in pasted) {
      // Another try needs another link; not after a slip in the pasting.
      if (pasted.problem !== 'notit') forgetSignIn();
      setError(problems[pasted.problem]);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      saveDrive(await connectDriveWithCode(pasted.code, pasted.verifier));
    } catch (failure) {
      console.warn('Google Drive not connected', failure);
      // Google takes a code once, whatever came of it.
      if (!(failure instanceof StoreError && failure.code === 'offline')) forgetSignIn();
      const reason = failure instanceof Error ? failure.message : String(failure);
      setError(
        /invalid_grant/.test(reason)
          ? _('This address was used already or is too old. Copy the link again.')
          : reason,
      );
    } finally {
      setBusy(false);
    }
  };

  if (!GOOGLE_PASTE_SECRET) {
    return <p className='pm-card p-4 text-sm'>{_('This build has no Google app code yet.')}</p>;
  }
  return (
    <>
      <ol className='pm-card flex flex-col gap-5 p-4'>
        <Step number={1}>
          <span>
            {_('Copy the link and open it in a browser where you are signed in to Google.')}
          </span>
          <button type='button' className='pm-button self-start' onClick={() => void copy()}>
            {copied ? _('Copied') : _('Copy link')}
          </button>
          {link && <span className='select-text break-all text-xs'>{link}</span>}
        </Step>
        <Step number={2}>
          <span>
            {_(
              'Google says the app is not verified: this one is yours alone. Press Advanced, then go on. Tick every box and press Continue.',
            )}
          </span>
        </Step>
        <Step number={3}>
          <span>
            {_(
              'The last page cannot be opened, and that is right. Copy its whole address and paste it here.',
            )}
          </span>
          <input
            type='text'
            inputMode='url'
            autoCapitalize='off'
            autoCorrect='off'
            autoComplete='off'
            spellCheck={false}
            dir='ltr'
            className='pm-input rtl:text-right'
            placeholder='http://127.0.0.1:47631/?…code=…'
            aria-label={_('Address of the last page')}
            value={address}
            onChange={(event) => setAddress(event.target.value)}
          />
        </Step>
      </ol>
      <BigButton
        label={busy ? _('Connecting…') : _('Connect')}
        disabled={busy || !address.trim()}
        onClick={() => void connect()}
      />
      {error && <NotConnected error={error} />}
      <AboutDrive />
    </>
  );
};

const NotConnected: React.FC<{ error: string }> = ({ error }) => {
  const _ = useTranslation();
  return (
    <p className='pm-card break-words p-4 text-sm' role='alert'>
      {_('Not connected: {{error}}', { error })}
    </p>
  );
};

const AboutDrive: React.FC = () => {
  const _ = useTranslation();
  return (
    <ul className='pm-card flex flex-col gap-3 p-4 text-sm'>
      <li>{_('The app makes a readestPM folder in your Drive and writes only its own files.')}</li>
      <li>
        {_(
          'It asks to see your Drive, so that books you put into the folder yourself show. It looks only into the readestPM folder.',
        )}
      </li>
    </ul>
  );
};

export const DrivePage: React.FC = () => {
  const _ = useTranslation();
  const { appService } = useEnv();
  const { choices, open } = useBookStore();
  const { drive } = choices;
  if (!drive) return appService?.isIOSApp ? <SignInHere /> : <SignInByAddress />;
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
};
