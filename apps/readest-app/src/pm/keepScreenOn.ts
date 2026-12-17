import { useEffect } from 'react';
import { setExportSound, setScreenWakeLock } from '@/utils/bridge';
import type { ExportSound } from './lookStore';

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

// Tells the phone which sound to play while MP3 files are exported; it keeps
// the choice for an export that starts before this page opens.
export const useExportSound = (sound: ExportSound, on: boolean) => {
  useEffect(() => {
    if (!on) return;
    setExportSound(sound).catch((error) => console.info('Export sound not set', error));
  }, [sound, on]);
};
