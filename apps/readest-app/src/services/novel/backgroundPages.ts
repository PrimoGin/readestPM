// Pages of a web novel fetched by the app itself (src-tauri/src/novel_fetch.rs),
// so a download goes on with the screen off. The pages wait on the phone until
// this side takes them, in the order they arrived, and turns them into chapters.
// Android only.

import { invoke } from '@tauri-apps/api/core';
import { isTauriAppPlatform } from '@/services/environment';
import { allowBackgroundWork } from '@/utils/bridge';
import { getOSPlatform } from '@/utils/misc';

export type RunState = 'running' | 'finished' | 'paused' | 'refused' | 'offline';

export interface RunStatus {
  state: RunState;
  /** Pages dealt with, given or not. */
  done: number;
  failed: number;
  /** For the network. */
  waiting: boolean;
  /** The site did not bear full speed, so the app went slower. */
  slowed: boolean;
}

interface WirePage {
  url: string;
  status: number;
  contentType: string;
  /** Base64. */
  body: string;
}

interface Taken {
  delivery: { url: string; page: WirePage | null } | null;
  status: RunStatus;
}

export interface ArrivedPage {
  /** Where redirects led. */
  finalUrl: string;
  status: number;
  contentType: string;
  bytes: Uint8Array;
}

/** A page as it was asked for; without `page` the site never gave it. */
export interface Arrival {
  url: string;
  page: ArrivedPage | null;
}

/** Shown in the notification, in the reader's language. */
export interface BackgroundLabels {
  pause: string;
  waiting: string;
  finished: string;
  stopped: string;
}

export interface BackgroundRequest {
  id: string;
  title: string;
  urls: string[];
  headers: Record<string, string>;
  gapMs: number;
  /** Chapters that are here already, and all of them. */
  had: number;
  total: number;
  labels: BackgroundLabels;
}

export const canFetchInBackground = () => isTauriAppPlatform() && getOSPlatform() === 'android';

const ASKED_KEY = 'pmAskedBackground';

/** The phone's question is shown once; its settings can be changed any time. */
export const askForBackgroundOnce = async () => {
  try {
    if (localStorage.getItem(ASKED_KEY)) return;
    localStorage.setItem(ASKED_KEY, '1');
    await allowBackgroundWork();
  } catch (error) {
    console.warn('Could not ask for background work', error);
  }
};

const fromBase64 = (text: string): Uint8Array => {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
};

const arrival = ({ url, page }: NonNullable<Taken['delivery']>): Arrival => ({
  url,
  page: page && {
    finalUrl: page.url || url,
    status: page.status,
    contentType: page.contentType,
    bytes: fromBase64(page.body),
  },
});

/** Changes the pace of every download that is running. */
export const setBackgroundPace = (gapMs: number) => {
  if (!canFetchInBackground()) return;
  invoke('novel_fetch_pace', { gapMs: Math.round(gapMs) }).catch((error) =>
    console.warn('Could not change the pace', error),
  );
};

/** Throws away pages that were not taken. */
export const clearBackgroundPages = (id: string) =>
  invoke('novel_fetch_clear', { id }).catch((error) =>
    console.warn('Could not clear the pages', error),
  );

/** Replaces the notice of a finished download. */
export const showNovelNotice = (title: string, text: string, open: string) =>
  invoke('novel_notice', { title, text, open }).catch((error) => console.warn('No notice', error));

/** The novel whose notice opened the app, once. */
export const novelNoticeOpened = async (): Promise<string> => {
  if (!canFetchInBackground()) return '';
  try {
    return await invoke<string>('novel_notice_opened');
  } catch {
    return '';
  }
};

/**
 * Starts the download and yields each page as it arrives; returns how the run
 * ended. An abort pauses the run, and its pages stay for the next start.
 */
export async function* fetchInBackground(
  request: BackgroundRequest,
  signal: AbortSignal,
  onStatus?: (status: RunStatus) => void,
): AsyncGenerator<Arrival, RunStatus> {
  signal.throwIfAborted();
  await askForBackgroundOnce();
  await invoke('novel_fetch_start', { request });
  const pause = () => {
    invoke('novel_fetch_pause', { id: request.id }).catch(() => {});
  };
  signal.addEventListener('abort', pause, { once: true });
  try {
    while (true) {
      signal.throwIfAborted();
      const taken = await invoke<Taken>('novel_fetch_take', { id: request.id });
      onStatus?.(taken.status);
      if (taken.delivery) yield arrival(taken.delivery);
      else if (taken.status.state !== 'running') return taken.status;
    }
  } finally {
    signal.removeEventListener('abort', pause);
  }
}
