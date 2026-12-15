// Export a book's Read Aloud audio as MP3 files the user keeps.
//
// Text goes from the section enumerator to the voice and straight into a file. It never touches the per-book playback cache: an export is not an
// offline download for the player, which stays a separate feature.
//
// Edge and the offline engine both answer with constant-bitrate MP3 frames and
// no header, so joining the answers in order is a valid MP3.

import type { DownloadChapter } from './downloadChapters';
import { SpeechSynthesisPermanentError } from './providers/types';
import type { DownloadableSentence } from './TTSDownloader';

export interface AudioExportSink {
  append(data: Uint8Array): Promise<void>;
  // Publish the file under its final name.
  finish(): Promise<void>;
  // Drop whatever was written.
  discard(): Promise<void>;
}

export interface AudioExportTags {
  title: string;
  album: string;
  artist: string;
  track?: number;
}

export interface AudioExportProgress {
  // Chapters fully synthesized so far, and how far the current one is (0..1).
  done: number;
  total: number;
  fraction: number;
  label: string;
}

export interface AudioExportOptions {
  // Reading order. `number` is the chapter's 1-based place in the whole book,
  // so file names sort right even when only some chapters are exported.
  chapters: { number: number; chapter: DownloadChapter }[];
  // Total chapters in the book, for zero-padding.
  chapterCount: number;
  singleFile: boolean;
  bookTitle: string;
  author: string;
  enumerateSection: (section: number) => Promise<DownloadableSentence[] | null>;
  synthesize: (lang: string, text: string) => Promise<Uint8Array>;
  openFile: (fileName: string) => Promise<AudioExportSink>;
  makeFileName: (name: string) => string;
  onProgress?: (progress: AudioExportProgress) => void;
  // A chapter's own file was saved (never called with singleFile).
  onChapterSaved?: (chapter: DownloadChapter) => void;
  signal: AbortSignal;
  // How much text one request carries, and how many run at once.
  maxChunkBytes?: number;
  parallelRequests?: number;
  retryDelayMs?: number;
}

export interface SpeechChunk {
  lang: string;
  text: string;
}

// One request per sentence would be thousands of connections for a book, and
// a pause after each; a much longer text is cut off by the service.
const MAX_CHUNK_BYTES = 2500;
const PARALLEL_REQUESTS = 3;
const MAX_ATTEMPTS = 4;

const byteLength = (text: string) => new TextEncoder().encode(text).length;

const blockOf = (sentence: DownloadableSentence) => sentence.label.split(':')[0];

export const groupSentences = (
  sentences: DownloadableSentence[],
  maxBytes = MAX_CHUNK_BYTES,
): SpeechChunk[] => {
  const chunks: SpeechChunk[] = [];
  let previous: DownloadableSentence | null = null;
  let size = 0;
  for (const sentence of sentences) {
    const text = sentence.text.replace(/^<break\b[^>]*>/i, '').trim();
    if (!text) continue;
    const bytes = byteLength(text) + 1;
    const last = chunks[chunks.length - 1];
    if (last && previous && last.lang === sentence.lang && size + bytes <= maxBytes) {
      // A new paragraph starts on its own line, which the voice pauses at.
      last.text += (blockOf(previous) === blockOf(sentence) ? ' ' : '\n') + text;
      size += bytes;
    } else {
      chunks.push({ lang: sentence.lang, text });
      size = bytes;
    }
    previous = sentence;
  }
  return chunks;
};

// A minimal ID3v2.3 tag, so music players show the book and chapter names.
export const buildId3Tag = ({ title, album, artist, track }: AudioExportTags): Uint8Array => {
  const frame = (id: string, value: string): number[] => {
    // Encoding 1: UTF-16 with a byte order mark, the only one v2.3 players
    // agree on for text outside Latin-1.
    const body = [1, 0xff, 0xfe];
    for (let i = 0; i < value.length; i++) {
      const code = value.charCodeAt(i);
      body.push(code & 0xff, code >> 8);
    }
    const n = body.length;
    return [
      ...Array.from(id, (c) => c.charCodeAt(0)),
      (n >>> 24) & 0xff,
      (n >>> 16) & 0xff,
      (n >>> 8) & 0xff,
      n & 0xff,
      0,
      0,
      ...body,
    ];
  };
  const frames = [
    ...frame('TIT2', title),
    ...frame('TALB', album),
    ...(artist ? frame('TPE1', artist) : []),
    ...(track ? frame('TRCK', String(track)) : []),
  ];
  const n = frames.length;
  // The tag size is stored 7 bits per byte.
  const size = [(n >>> 21) & 0x7f, (n >>> 14) & 0x7f, (n >>> 7) & 0x7f, n & 0x7f];
  return new Uint8Array([0x49, 0x44, 0x33, 3, 0, 0, ...size, ...frames]);
};

const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', finish);
      resolve();
    };
    const timer = setTimeout(finish, ms);
    signal.addEventListener('abort', finish);
  });

export const exportBookAudio = async (options: AudioExportOptions): Promise<void> => {
  const { chapters, chapterCount, singleFile, bookTitle, author, signal } = options;
  const retryDelayMs = options.retryDelayMs ?? 2000;
  const parallel = options.parallelRequests ?? PARALLEL_REQUESTS;
  const digits = Math.max(2, String(chapterCount).length);

  // Null: the voice has nothing to say for this text.
  const synthesize = async ({ lang, text }: SpeechChunk): Promise<Uint8Array | null> => {
    for (let attempt = 1; ; attempt++) {
      signal.throwIfAborted();
      try {
        return await options.synthesize(lang, text);
      } catch (err) {
        if (err instanceof SpeechSynthesisPermanentError) return null;
        if (attempt >= MAX_ATTEMPTS) throw err;
        await wait(retryDelayMs * attempt, signal);
      }
    }
  };

  let sink: AudioExportSink | null = null;
  const append = async (data: Uint8Array, fileName: string, tags: AudioExportTags) => {
    if (!sink) {
      // Opened on the first audio, so a chapter without text leaves no file.
      sink = await options.openFile(options.makeFileName(fileName));
      await sink.append(buildId3Tag(tags));
    }
    await sink.append(data);
  };

  try {
    for (const [index, { number, chapter }] of chapters.entries()) {
      const report = (fraction: number) =>
        options.onProgress?.({
          done: index,
          total: chapters.length,
          fraction,
          label: chapter.label,
        });
      signal.throwIfAborted();
      report(0);

      const sentences: DownloadableSentence[] = [];
      for (let section = chapter.startSection; section < chapter.endSection; section++) {
        const found = await options.enumerateSection(section);
        if (!found) throw new Error(`Cannot read the text of "${chapter.label}"`);
        // Paragraph numbers restart in each section.
        sentences.push(...found.map((s) => ({ ...s, label: `${section}/${s.label}` })));
      }

      const label = chapter.label.trim();
      const fileName = singleFile
        ? bookTitle
        : `${String(number).padStart(digits, '0')} - ${label}`;
      const tags: AudioExportTags = singleFile
        ? { title: bookTitle, album: bookTitle, artist: author }
        : { title: label, album: bookTitle, artist: author, track: number };

      const chunks = groupSentences(sentences, options.maxChunkBytes);
      for (let start = 0; start < chunks.length; start += parallel) {
        const batch = chunks.slice(start, start + parallel);
        for (const audio of await Promise.all(batch.map(synthesize))) {
          signal.throwIfAborted();
          if (audio?.length) await append(audio, fileName, tags);
        }
        report(Math.min(1, (start + batch.length) / chunks.length));
      }

      if (!singleFile) {
        await (sink as AudioExportSink | null)?.finish();
        sink = null;
        options.onChapterSaved?.(chapter);
      }
    }
    if (singleFile) {
      const file = sink as AudioExportSink | null;
      if (!file) throw new Error('No text to read');
      await file.finish();
      sink = null;
    }
  } catch (err) {
    await (sink as AudioExportSink | null)?.discard();
    throw err;
  }
};
