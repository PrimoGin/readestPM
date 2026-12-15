import { useCallback, useEffect, useRef, useState } from 'react';
import { useEnv } from '@/context/EnvContext';
import { useScreenWakeLock } from '@/hooks/useScreenWakeLock';
import { useTranslation } from '@/hooks/useTranslation';
import { EdgeSpeechTTS } from '@/libs/edgeTTS';
import { type AudioExportProgress, exportBookAudio } from '@/services/tts/audioExport';
import { openMusicFile } from '@/services/tts/audioExportFile';
import type { DownloadChapter } from '@/services/tts/downloadChapters';
import { SpeechSynthesisPermanentError } from '@/services/tts/providers/types';
import type { TTSController } from '@/services/tts/TTSController';
import { synthesizeVieneu } from '@/services/tts/vieneu';
import { useBookDataStore } from '@/store/bookDataStore';
import { formatAuthors, formatTitle } from '@/utils/book';
import { eventDispatcher } from '@/utils/event';
import { makeSafeFilename } from '@/utils/misc';

export interface UseTTSExportResult {
  supported: boolean;
  // Null while nothing is being exported.
  progress: AudioExportProgress | null;
  // Chapters saved as their own file since the book was opened.
  saved: ReadonlySet<string>;
  // `offline`: with the VieNeu voice on the phone instead of Edge.
  start: (chapters: DownloadChapter[], singleFile: boolean, offline: boolean) => Promise<void>;
  stop: () => void;
}

// A path component on the phone: 80 characters leave room for the extension
// and for what MediaStore adds to a duplicate name.
const safeName = (name: string) => makeSafeFilename(name.slice(0, 80)).replace(/[. ]+$/, '') || '_';

// Exports Read Aloud audio as MP3 files into the phone's Music folder, while
// the book stays open.
export const useTTSExport = (
  bookKey: string,
  getController: () => TTSController | null,
  allChapters: DownloadChapter[],
): UseTTSExportResult => {
  const _ = useTranslation();
  const { appService } = useEnv();
  const [progress, setProgress] = useState<AudioExportProgress | null>(null);
  const [saved, setSaved] = useState<ReadonlySet<string>>(new Set());
  const abortRef = useRef<AbortController | null>(null);

  // Android freezes the page once the screen is off.
  useScreenWakeLock(progress !== null, appService?.hasWindow, appService?.isIOSApp);

  const stop = useCallback(() => abortRef.current?.abort(), []);
  useEffect(() => stop, [stop, bookKey]);

  const start = async (chapters: DownloadChapter[], singleFile: boolean, offline: boolean) => {
    const controller = getController();
    const book = useBookDataStore.getState().getBookData(bookKey)?.book;
    if (!controller || !appService || !book || abortRef.current || !chapters.length) return;
    const abort = new AbortController();
    abortRef.current = abort;

    const title = formatTitle(book.title);
    const folder = `Readest/${safeName(title)}`;
    const { enumerator, getVoice } = controller.getAudioExportSource(offline);
    const speech = new EdgeSpeechTTS('wss');
    setProgress({ done: 0, total: chapters.length, fraction: 0, label: chapters[0]!.label });
    try {
      await exportBookAudio({
        chapters: chapters.map((chapter) => ({
          number: allChapters.indexOf(chapter) + 1,
          chapter,
        })),
        chapterCount: allChapters.length,
        singleFile,
        bookTitle: title,
        author: formatAuthors(book.author),
        enumerateSection: (section) => enumerator.enumerateSection(section),
        synthesize: async (lang, text) => {
          const voice = await getVoice(lang);
          if (offline) {
            const audio = await synthesizeVieneu(text, voice, 'mp3');
            if (!audio.length) throw new SpeechSynthesisPermanentError('Nothing to say');
            return audio;
          }
          try {
            // Not createAudioData: that keeps the audio in memory for replay.
            const response = await speech.create({ lang, text, voice, rate: 1, pitch: 1 });
            return new Uint8Array(await response.arrayBuffer());
          } catch (err) {
            if (err instanceof Error && err.message === 'No audio data received.') {
              throw new SpeechSynthesisPermanentError(err.message, { cause: err });
            }
            throw err;
          }
        },
        openFile: (fileName) => openMusicFile(appService, fileName, folder),
        makeFileName: (name) => `${safeName(name)}.mp3`,
        onProgress: (next) => {
          if (!abort.signal.aborted) setProgress(next);
        },
        onChapterSaved: (chapter) => setSaved((prev) => new Set(prev).add(chapter.key)),
        signal: abort.signal,
        // The phone speaks one text at a time; the second is ready to go when
        // the first is done, and short ones keep Stop and the progress lively.
        ...(offline && { maxChunkBytes: 800, parallelRequests: 2 }),
      });
      eventDispatcher.dispatch('toast', {
        type: 'success',
        message: _('MP3 saved in {{folder}}', { folder: `Music/${folder}` }),
      });
    } catch (err) {
      if (!abort.signal.aborted) {
        console.error('MP3 export failed', err);
        eventDispatcher.dispatch('toast', {
          type: 'error',
          message: _('MP3 export failed: {{error}}', {
            error: err instanceof Error ? err.message : String(err),
          }),
        });
      }
    } finally {
      abortRef.current = null;
      setProgress(null);
    }
  };

  return { supported: !!appService?.isAndroidApp, progress, saved, start, stop };
};
