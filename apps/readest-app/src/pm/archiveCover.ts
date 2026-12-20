// readestPM: the covers of Internet Archive audiobooks (AudiobooksDialog.tsx).
// Fetched through the app (no CORS limits), checked, and kept for the session:
// an item without a picture of its own gets archive.org's sound-wave drawing,
// which is shown as no cover.
import { useEffect, useState } from 'react';
import { fetch as tauriFetch } from '@tauri-apps/plugin-http';
import { isTauriAppPlatform } from '@/services/environment';
import { archiveCoverUrl, looksLikeWaveform } from './archive';

const covers = new Map<string, Promise<string | null>>();
let running = 0;
const waiting: (() => void)[] = [];

// A few at a time, so a page of thirty does not crowd the network.
const slot = async <T>(job: () => Promise<T>): Promise<T> => {
  if (running >= 4) await new Promise<void>((go) => waiting.push(go));
  running++;
  try {
    return await job();
  } finally {
    running--;
    waiting.shift()?.();
  }
};

const load = async (id: string): Promise<string | null> => {
  const response = await (isTauriAppPlatform() ? tauriFetch : fetch)(archiveCoverUrl(id));
  if (!response.ok) return null;
  const blob = await response.blob();
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 24;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (context) {
    context.drawImage(bitmap, 0, 0, 24, 24);
    if (looksLikeWaveform(context.getImageData(0, 0, 24, 24).data)) return null;
  }
  bitmap.close();
  return URL.createObjectURL(blob);
};

export const archiveCover = (id: string): Promise<string | null> => {
  let cover = covers.get(id);
  if (!cover) {
    cover = slot(() => load(id)).catch(() => null);
    covers.set(id, cover);
  }
  return cover;
};

/** The item's cover, null when it has none, undefined while it loads. */
export const useArchiveCover = (id: string): string | null | undefined => {
  const [cover, setCover] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    setCover(undefined);
    void archiveCover(id).then((url) => {
      if (live) setCover(url);
    });
    return () => {
      live = false;
    };
  }, [id]);
  return cover;
};
