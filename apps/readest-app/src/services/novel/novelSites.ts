import { addWebSource } from '@/services/webBrowser/webSources';
import type { WebSource } from '@/types/webSource';

// The sites novels are picked from, kept on this phone.

const KEY = 'pmNovelSites';
const FIRST: WebSource[] = addWebSource([], 'Truyện Dịch', 'https://truyendich.vn/');

export const loadNovelSites = (): WebSource[] => {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return Array.isArray(stored) ? (stored as WebSource[]) : FIRST;
  } catch {
    return FIRST;
  }
};

export const saveNovelSites = (sites: WebSource[]) =>
  localStorage.setItem(KEY, JSON.stringify(sites));
