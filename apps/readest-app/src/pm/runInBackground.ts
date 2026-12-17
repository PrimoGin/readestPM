// Whether the phone leaves readestPM running with the screen off (Android's
// battery optimization), shown in Settings, and asked once when reading aloud
// starts. Android only.

import { useCallback, useEffect, useState } from 'react';
import { isTauriAppPlatform } from '@/services/environment';
import { allowBackgroundWork, backgroundWorkAllowed } from '@/utils/bridge';
import { getOSPlatform } from '@/utils/misc';

const ASKED_WHILE_READING_KEY = 'pmAskedBackgroundReading';

const onAndroid = () => isTauriAppPlatform() && getOSPlatform() === 'android';

/** null until known, and off Android. */
export const useBackgroundAllowed = () => {
  const [allowed, setAllowed] = useState<boolean | null>(null);

  const refresh = useCallback(async () => {
    if (!onAndroid()) return;
    try {
      setAllowed((await backgroundWorkAllowed()).allowed);
    } catch (error) {
      console.warn('Could not read background work', error);
    }
  }, []);

  useEffect(() => {
    void refresh();
    // The phone's question is answered outside the app.
    const back = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', back);
    window.addEventListener('focus', back);
    return () => {
      document.removeEventListener('visibilitychange', back);
      window.removeEventListener('focus', back);
    };
  }, [refresh]);

  const ask = useCallback(async () => {
    try {
      setAllowed((await allowBackgroundWork()).allowed);
    } catch (error) {
      console.warn('Could not ask for background work', error);
    }
  }, []);

  return { allowed, ask };
};

/** The first time reading aloud starts while the phone may slow the app. */
export const askWhileReadingOnce = async () => {
  if (!onAndroid()) return;
  try {
    if (localStorage.getItem(ASKED_WHILE_READING_KEY)) return;
    if ((await backgroundWorkAllowed()).allowed) return;
    localStorage.setItem(ASKED_WHILE_READING_KEY, '1');
    await allowBackgroundWork();
  } catch (error) {
    console.warn('Could not ask for background work', error);
  }
};
