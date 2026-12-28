import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// readestPM: signing in to Google Drive. On Android the reader signs in in any
// browser and pastes the address it ends on; the iPhone does it by itself.
const connectDrive = vi.hoisted(() => vi.fn());
const connectDriveWithCode = vi.hoisted(() => vi.fn());
const saveDrive = vi.hoisted(() => vi.fn());
const phone = vi.hoisted(() => ({ isIOSApp: false, copied: '' }));
vi.mock('@/hooks/useTranslation', () => {
  const translate = (key: string) => key;
  return { useTranslation: () => translate };
});
vi.mock('@/context/EnvContext', () => ({ useEnv: () => ({ appService: phone }) }));
vi.mock('@/utils/clipboard', () => ({
  writeTextToClipboard: async (text: string) => {
    phone.copied = text;
    return true;
  },
}));
vi.mock('@/pm/bookStore/googleClient', async (original) => ({
  ...(await original<object>()),
  GOOGLE_PASTE_SECRET: 'secret',
}));
vi.mock('@/pm/bookStore/drive', () => ({ connectDrive, connectDriveWithCode }));
vi.mock('@/pm/bookStore/accounts', () => ({
  saveDrive,
  saveNas: vi.fn(),
  forgetPlace: vi.fn(),
  nasPassword: async () => '',
}));

import { DRIVE_SCOPES, readPasted, signInLink } from '@/pm/bookStore/driveSignIn';
import { DrivePage } from '@/pm/bookStore/StoreSettings';

const press = (name: string) =>
  act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
    await new Promise((resolve) => setTimeout(resolve, 5));
  });
const paste = (text: string) =>
  fireEvent.change(screen.getByLabelText('Address of the last page'), { target: { value: text } });
// As the browser of the Huawei phone showed it.
const addressFor = (link: string, scope = DRIVE_SCOPES.join('%20')) =>
  `http://127.0.0.1:47631/?state=${new URL(link).searchParams.get('state')}&iss=https://accounts.google.com&code=4/0Abc_-dEf&scope=${scope}`;

beforeEach(() => {
  localStorage.clear();
  phone.isIOSApp = false;
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('the address Google ends on', () => {
  it('gives the code, also broken over lines', async () => {
    const link = await signInLink();
    expect(new URL(link).searchParams.get('redirect_uri')).toBe('http://127.0.0.1:47631');
    const address = addressFor(link);
    const verifier = expect.any(String);
    expect(readPasted(address)).toEqual({ code: '4/0Abc_-dEf', verifier });
    const broken = `${address.slice(0, 60)}\n${address.slice(60)} `;
    expect(readPasted(broken)).toEqual({ code: '4/0Abc_-dEf', verifier });
    expect(readPasted(addressFor(link, encodeURIComponent(DRIVE_SCOPES.join(' '))))).toEqual({
      code: '4/0Abc_-dEf',
      verifier,
    });
  });

  it('says what is wrong with any other', async () => {
    expect(readPasted(addressFor('https://a/?state=x'))).toEqual({ problem: 'old' });
    const link = await signInLink();
    expect(readPasted('')).toEqual({ problem: 'notit' });
    expect(readPasted(link)).toEqual({ problem: 'notit' });
    expect(readPasted('http://127.0.0.1:47631/?error=access_denied')).toEqual({
      problem: 'denied',
    });
    expect(readPasted(addressFor(link, DRIVE_SCOPES[0]))).toEqual({ problem: 'boxes' });
  });

  it('is still known after the app was closed', async () => {
    const link = await signInLink();
    expect(await signInLink()).toBe(link);
  });
});

describe('signing in on Android', () => {
  it('copies the link, takes the address and keeps the account', async () => {
    connectDriveWithCode.mockResolvedValue('son@example.com');
    render(<DrivePage />);
    await press('Copy link');
    paste(addressFor(phone.copied));
    await press('Connect');
    expect(connectDriveWithCode).toHaveBeenCalledWith('4/0Abc_-dEf', expect.any(String));
    expect(saveDrive).toHaveBeenCalledWith('son@example.com');
  });

  it('gives a new link once Google has refused a code', async () => {
    connectDriveWithCode.mockRejectedValue(new Error('HTTP 400: invalid_grant'));
    render(<DrivePage />);
    await press('Copy link');
    const first = phone.copied;
    paste('nothing');
    await press('Connect');
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(await signInLink()).toBe(first);
    paste(addressFor(first));
    await press('Connect');
    expect(saveDrive).not.toHaveBeenCalled();
    expect(await signInLink()).not.toBe(first);
  });
});

describe('signing in on the iPhone', () => {
  it('goes through the page over the app', async () => {
    phone.isIOSApp = true;
    connectDrive.mockResolvedValue('son@example.com');
    render(<DrivePage />);
    await press('Sign in to Google');
    expect(saveDrive).toHaveBeenCalledWith('son@example.com');
  });
});
