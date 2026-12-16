import { useEffect } from 'react';
import { setScreenWakeLock } from '@/utils/bridge';

// Keeps the phone's screen on while `on`, for an MP3 export the reader wants
// to watch or that the phone would stop with the screen off.
export const useKeepScreenOn = (on: boolean) => {
  useEffect(() => {
    if (!on) return;
    const keep = (enabled: boolean) =>
      setScreenWakeLock(enabled).catch((error) => console.info('Screen not kept on', error));
    void keep(true);
    return () => void keep(false);
  }, [on]);
};
