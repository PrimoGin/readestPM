import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GOOGLE_CLIENT_ID } from '@/pm/bookStore/googleClient';

// readestPM: Google sends the reader back to an address made from the app
// code. Each phone must know that address, or the sign-in never returns.
const FILES = [
  'src-tauri/tauri.conf.json',
  'src-tauri/Info-ios.plist',
  'src-tauri/gen/android/app/src/main/AndroidManifest.xml',
];

describe('the Google app code', () => {
  it('is named wherever a phone needs it', () => {
    if (!GOOGLE_CLIENT_ID) return;
    expect(GOOGLE_CLIENT_ID).toMatch(/^[\w-]+\.apps\.googleusercontent\.com$/);
    const scheme = `com.googleusercontent.apps.${GOOGLE_CLIENT_ID.replace(/\.apps\..*$/, '')}`;
    for (const file of FILES) expect(readFileSync(file, 'utf8'), file).toContain(scheme);
  });
});
