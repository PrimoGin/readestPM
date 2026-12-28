import { invoke } from '@tauri-apps/api/core';
import type { AppService } from '@/types/system';
import { isMetered } from '@/utils/network';
import { askInApp } from '../askInApp';
import { useBookStore } from './storeState';

/** On mobile data now, as far as the phone says. */
export const onMobileData = async (appService: AppService): Promise<boolean> => {
  if (!appService.isIOSApp) return isMetered();
  try {
    const { metered } = await invoke<{ metered: boolean }>('plugin:native-bridge|network_metered');
    return metered;
  } catch (error) {
    console.info('Kind of connection not known', error);
    return false;
  }
};

/** Asks before a book goes over mobile data, unless the reader allows it. */
export const mayTransfer = async (appService: AppService, question: string): Promise<boolean> => {
  if (!useBookStore.getState().choices.wifiOnly) return true;
  if (!(await onMobileData(appService))) return true;
  // eslint-disable-next-line no-alert
  return askInApp(question) ?? Promise.resolve(window.confirm(question));
};
