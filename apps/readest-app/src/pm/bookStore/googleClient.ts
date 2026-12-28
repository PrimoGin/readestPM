// The reader's own Google app code (an OAuth client of the iOS type, which has
// no secret), used by the Google Drive store on every phone. Not Readest's.
// It is no secret. google-client.test.ts checks the files that must name it too.
export const GOOGLE_CLIENT_ID: string =
  '476011046205-9m56fcmjvfcfoeo134qfnabhpvn5pdid.apps.googleusercontent.com';

// Android: a client of the desktop type, whose sign-in ends on an address of
// the phone itself that the reader copies back (driveSignIn.ts). In 卓易通 the
// ordinary sign-in cannot end: Google's "is it you?" covers its page, which
// then starts over. Google gives this type a secret and does not count on it
// staying one in an app, but it is not for the source: the builds take it from
// the repository's secret GOOGLE_DRIVE_SECRET.
export const GOOGLE_PASTE_CLIENT_ID =
  '476011046205-s0v989dkubtmhneq4ka7hbgm8vk9i5l5.apps.googleusercontent.com';
export const GOOGLE_PASTE_SECRET = process.env['NEXT_PUBLIC_PM_GOOGLE_SECRET']?.trim() ?? '';
