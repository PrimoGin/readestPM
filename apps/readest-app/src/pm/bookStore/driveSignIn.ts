import { GOOGLE_AUTH_ENDPOINT } from '@/services/sync/providers/gdrive/googleOAuthConfig';
import { buildAuthUrl, createPkcePair } from '@/services/sync/providers/oauth/pkce';
import { GOOGLE_PASTE_CLIENT_ID } from './googleClient';

// Signing in to Google in any browser, on this phone or another machine. At
// the end Google sends that browser to an address of the machine itself, where
// nothing answers; the address holds the code, and the reader pastes it here.

export const DRIVE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.readonly',
];
export const PASTE_REDIRECT = 'http://127.0.0.1:47631';

// Kept outside the page: Android may close the app while the reader is in the
// browser. Worth nothing without the code, and forgotten once used.
const KEY = 'pmDriveSignIn';
const KEPT_MS = 60 * 60_000;

interface Started {
  url: string;
  verifier: string;
  state: string;
  at: number;
}

const started = (): Started | null => {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Started | null;
    return kept?.verifier && Date.now() - kept.at < KEPT_MS ? kept : null;
  } catch {
    return null;
  }
};

/** The address to open; the same one until it is used or too old. */
export const signInLink = async (): Promise<string> => {
  const before = started();
  if (before) return before.url;
  const { verifier, challenge } = await createPkcePair();
  const state = crypto.randomUUID();
  const url = buildAuthUrl({
    clientId: GOOGLE_PASTE_CLIENT_ID,
    redirectUri: PASTE_REDIRECT,
    scope: DRIVE_SCOPES.join(' '),
    challenge,
    state,
    authEndpoint: GOOGLE_AUTH_ENDPOINT,
    extraParams: { access_type: 'offline', prompt: 'consent' },
  });
  localStorage.setItem(KEY, JSON.stringify({ url, verifier, state, at: Date.now() }));
  return url;
};

export const forgetSignIn = () => localStorage.removeItem(KEY);

export type PasteProblem =
  // Not the address Google ends on.
  | 'notit'
  // From a link copied earlier, or this sign-in is too old.
  | 'old'
  // The reader said no.
  | 'denied'
  // A box was left without its tick.
  | 'boxes';

export type Pasted = { code: string; verifier: string } | { problem: PasteProblem };

/** What the pasted address holds. */
export const readPasted = (text: string): Pasted => {
  // Messaging apps may break a long address over lines.
  const address = text.replace(/\s+/g, '');
  const query = address.slice(address.indexOf('?') + 1);
  if (!address.includes('?') || !/127\.0\.0\.1/.test(address)) return { problem: 'notit' };
  const params = new URLSearchParams(query);
  if (params.get('error')) return { problem: 'denied' };
  const code = params.get('code');
  if (!code) return { problem: 'notit' };
  const mine = started();
  if (!mine || params.get('state') !== mine.state) return { problem: 'old' };
  // Google names what was granted. Separated by spaces, which are gone here if
  // the browser showed them as such.
  const granted = params.get('scope') ?? '';
  if (granted && !DRIVE_SCOPES.every((scope) => granted.includes(scope))) {
    return { problem: 'boxes' };
  }
  return { code, verifier: mine.verifier };
};
