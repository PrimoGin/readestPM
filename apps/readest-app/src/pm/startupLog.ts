// A record of how the app starts on the phone: when each step was done, how
// long the page was too busy to draw, and how the welcome screen played. Kept
// for the last few starts and copied from Settings, to see what to move out of
// the way. Times are in milliseconds from the start of the app's process when
// the phone gives it, otherwise from the start of the page.

import { useSettingsStore } from '@/store/settingsStore';

type Startup = {
  // Epoch ms, from MainActivity's `pmStartup` (Android only).
  process?: number;
  activity?: number;
  webView?: number;
  welcome?: number;
  welcomeEntrance?: number;
};

const KEY = 'pmStartupLog';
const KEPT = 3;
// How long after the page started the record is written.
const RECORD_FOR = 8000;
const LONG_TASK = 50;
const LONG_FRAME = 40;

const marks: [string, number][] = [];
const busy: [number, number][] = [];
// Long animation frames with the scripts that ran in them, where the WebView
// reports them (Chromium 123 and later).
type Script = { what: string; length: number };
const slowFrames: { start: number; length: number; scripts: Script[] }[] = [];
let framesReported: boolean | undefined;
const frames = { count: 0, long: 0, longest: 0 };
let written = false;

const native = (): Startup => {
  try {
    const bridge = (window as unknown as { pmStartup?: { times(): string } }).pmStartup;
    return bridge ? (JSON.parse(bridge.times()) as Startup) : {};
  } catch {
    return {};
  }
};

export const markStartup = (name: string) => {
  if (!written && typeof performance !== 'undefined')
    marks.push([name, performance.timeOrigin + performance.now()]);
};

// Frames seen while the welcome screen waits and plays.
export const noteFrame = (gap: number) => {
  if (written) return;
  frames.count += 1;
  if (gap > LONG_FRAME) frames.long += 1;
  frames.longest = Math.max(frames.longest, gap);
};

const report = () => {
  const start = native();
  const page = performance.timeOrigin;
  const zero = start.process ?? page;
  const at = (epoch: number) => `${String(Math.round(epoch - zero)).padStart(6)} ms`;
  const lines = [`readestPM ${new Date(page).toLocaleString()}`];
  const steps: [string, number][] = [];
  if (start.process) steps.push(['app process started', start.process]);
  if (start.activity)
    steps.push(['Android window created (after readestPMG set-up)', start.activity]);
  if (start.webView) steps.push(['WebView created', start.webView]);
  if (start.welcome) steps.push(['Android welcome screen shown', start.welcome]);
  if (start.welcomeEntrance)
    steps.push(['Android welcome entrance started', start.welcomeEntrance]);
  steps.push(['page started', page]);
  const navigation = performance.getEntriesByType('navigation')[0] as
    | PerformanceNavigationTiming
    | undefined;
  if (navigation?.domContentLoadedEventEnd)
    steps.push(['page parsed', page + navigation.domContentLoadedEventEnd]);
  for (const entry of performance.getEntriesByType('paint'))
    steps.push([`page ${entry.name}`, page + entry.startTime]);
  steps.push(...marks);
  steps.sort((a, b) => a[1] - b[1]);
  for (const [name, epoch] of steps) lines.push(`${at(epoch)}  ${name}`);
  const total = busy.reduce((sum, [, length]) => sum + length, 0);
  lines.push(
    `page busy (tasks over ${LONG_TASK} ms): ${busy.length}, ${Math.round(total)} ms in all`,
  );
  for (const [begin, length] of busy.slice(0, 40))
    lines.push(`${at(page + begin)}  busy for ${Math.round(length)} ms`);
  if (!framesReported) lines.push('slow frames: this WebView does not say which code ran');
  else {
    lines.push(`slow frames with the code in them: ${slowFrames.length}`);
    for (const frame of slowFrames.slice(0, 25)) {
      lines.push(`${at(page + frame.start)}  frame ${Math.round(frame.length)} ms`);
      for (const script of frame.scripts)
        lines.push(`            ${Math.round(script.length)} ms  ${script.what}`);
    }
  }
  lines.push(
    `welcome frames: ${frames.count}, over ${LONG_FRAME} ms: ${frames.long}, longest ${Math.round(frames.longest)} ms`,
  );
  return lines.join('\n');
};

const write = () => {
  if (written) return;
  try {
    const text = report();
    written = true;
    const kept = JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[];
    localStorage.setItem(KEY, JSON.stringify([text, ...kept].slice(0, KEPT)));
  } catch (error) {
    console.warn('Startup log not written', error);
  }
};

export const startupLogs = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[];
  } catch {
    return [];
  }
};

// Runs once, as early as the page imports this.
if (typeof window !== 'undefined' && typeof performance !== 'undefined') {
  markStartup('startup log loaded');
  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) busy.push([entry.startTime, entry.duration]);
    }).observe({ type: 'longtask', buffered: true });
  } catch {
    // Not every WebView reports long tasks.
  }
  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        const scripts = ((entry as { scripts?: Record<string, unknown>[] }).scripts ?? [])
          .map((s) => {
            const file =
              String(s['sourceURL'] ?? '')
                .split('/')
                .pop() ?? '';
            const name = String(s['sourceFunctionName'] ?? '');
            const where = file ? ` ${file}:${s['sourceCharPosition'] ?? '?'}` : '';
            return {
              what: `${s['invoker'] ?? s['name'] ?? '?'}${name ? ` → ${name}` : ''}${where}`,
              length: Number(s['duration'] ?? 0),
            };
          })
          .sort((a, b) => b.length - a.length)
          .slice(0, 3);
        slowFrames.push({ start: entry.startTime, length: entry.duration, scripts });
      }
    }).observe({ type: 'long-animation-frame', buffered: true });
    framesReported = PerformanceObserver.supportedEntryTypes?.includes('long-animation-frame');
  } catch {
    framesReported = false;
  }
  if (useSettingsStore.getState().settings) markStartup('settings loaded');
  else {
    const unsubscribe = useSettingsStore.subscribe((state) => {
      if (!state.settings) return;
      markStartup('settings loaded');
      unsubscribe();
    });
  }
  document.fonts?.ready.then(() => markStartup('fonts ready')).catch(() => undefined);
  setTimeout(write, Math.max(0, RECORD_FOR - performance.now()));
}
