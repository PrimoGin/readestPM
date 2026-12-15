// Puts a chapter's sentences together into the pieces an MP3 export reads.

import type { DownloadableSentence } from './TTSDownloader';

export interface SpeechChunk {
  lang: string;
  text: string;
}

// One request per sentence would be thousands of connections for a book, and
// a pause after each; a much longer text is cut off by the service.
const MAX_CHUNK_BYTES = 2500;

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
