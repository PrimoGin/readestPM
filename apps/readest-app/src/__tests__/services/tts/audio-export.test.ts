import { describe, expect, test, vi } from 'vitest';
import {
  type AudioExportOptions,
  buildId3Tag,
  exportBookAudio,
  groupSentences,
} from '@/services/tts/audioExport';
import { SpeechSynthesisPermanentError } from '@/services/tts/providers/types';
import type { DownloadableSentence } from '@/services/tts/TTSDownloader';

const sentence = (ordinal: number, block: number, text: string, lang = 'vi') =>
  ({ ordinal, label: `${block}:${ordinal}`, lang, text }) as DownloadableSentence;

const decoder = new TextDecoder();
const encoder = new TextEncoder();

const setup = (
  sections: (DownloadableSentence[] | null)[],
  overrides: Partial<AudioExportOptions> = {},
) => {
  const files: Record<string, string> = {};
  const discarded: string[] = [];
  const saved: string[] = [];
  const options: AudioExportOptions = {
    chapters: sections.map((_, i) => ({
      number: i + 1,
      chapter: {
        key: `k${i}`,
        label: `Chương ${i + 1}`,
        depth: 0,
        startSection: i,
        endSection: i + 1,
      },
    })),
    chapterCount: sections.length,
    singleFile: false,
    bookTitle: 'Sách',
    author: 'Tác giả',
    enumerateSection: async (i) => sections[i]!,
    synthesize: async (_lang, text) => encoder.encode(`[${text}]`),
    openFile: async (name) => {
      const parts: Uint8Array[] = [];
      return {
        append: async (data) => void parts.push(data),
        // The first part is the ID3 tag.
        finish: async () => {
          files[name] = parts
            .slice(1)
            .map((p) => decoder.decode(p))
            .join('');
        },
        discard: async () => void discarded.push(name),
      };
    },
    makeFileName: (name) => `${name}.mp3`,
    onChapterSaved: (c) => saved.push(c.key),
    signal: new AbortController().signal,
    retryDelayMs: 0,
    ...overrides,
  };
  return { options, files, discarded, saved };
};

describe('groupSentences', () => {
  test('joins sentences, breaking lines between paragraphs', () => {
    expect(
      groupSentences([sentence(0, 0, 'Một. '), sentence(1, 0, 'Hai.'), sentence(2, 1, 'Ba.')]),
    ).toEqual([{ lang: 'vi', text: 'Một. Hai.\nBa.' }]);
  });

  test('splits on language and on the UTF-8 size limit', () => {
    const chunks = groupSentences(
      [sentence(0, 0, 'ăăăă'), sentence(1, 0, 'ăăăă'), sentence(2, 0, 'abc', 'en')],
      10,
    );
    expect(chunks.map((c) => c.text)).toEqual(['ăăăă', 'ăăăă', 'abc']);
  });

  test('drops the leading break tag, which Edge rejects', () => {
    expect(groupSentences([sentence(0, 0, '<break time="1s"/>Chào')])[0]!.text).toBe('Chào');
  });
});

describe('exportBookAudio', () => {
  const long = (n: number) =>
    Array.from({ length: n }, (_, i) => sentence(i, i, `${i}`.padEnd(2000, 'x')));

  test('writes one numbered file per chapter and skips chapters without text', async () => {
    const { options, files, saved } = setup([
      [],
      [sentence(0, 0, 'Một.')],
      [sentence(0, 0, 'Hai.')],
    ]);
    await exportBookAudio(options);
    expect(files).toEqual({ '02 - Chương 2.mp3': '[Một.]', '03 - Chương 3.mp3': '[Hai.]' });
    expect(saved).toEqual(['k0', 'k1', 'k2']);
  });

  test('writes everything into one file in reading order', async () => {
    const { options, files } = setup([[sentence(0, 0, 'Một.')], [sentence(0, 0, 'Hai.')]], {
      singleFile: true,
    });
    await exportBookAudio(options);
    expect(files).toEqual({ 'Sách.mp3': '[Một.][Hai.]' });
  });

  test('keeps the order when later requests finish first', async () => {
    let calls = 0;
    const { options, files } = setup([long(7)], {
      synthesize: async (_lang, text) => {
        await new Promise((resolve) => setTimeout(resolve, (3 - (calls++ % 3)) * 5));
        return encoder.encode(text[0]!);
      },
    });
    await exportBookAudio(options);
    expect(Object.values(files)).toEqual(['0123456']);
  });

  test('retries a dropped connection, then gives up and discards the partial file', async () => {
    const flaky = vi
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue(encoder.encode('ok'));
    const first = setup([[sentence(0, 0, 'Một.')]], { synthesize: flaky });
    await exportBookAudio(first.options);
    expect(Object.values(first.files)).toEqual(['ok']);

    const second = setup([long(4)], {
      synthesize: async (_lang, text) => {
        if (text.startsWith('3')) throw new Error('offline');
        return encoder.encode(text[0]!);
      },
    });
    await expect(exportBookAudio(second.options)).rejects.toThrow('offline');
    expect(second.files).toEqual({});
    expect(second.discarded).toEqual(['01 - Chương 1.mp3']);
    expect(second.saved).toEqual([]);
  });

  test('skips text the voice cannot speak', async () => {
    const { options, files } = setup([long(2)], {
      synthesize: async (_lang, text) => {
        if (text.startsWith('0')) throw new SpeechSynthesisPermanentError('no audio');
        return encoder.encode(text[0]!);
      },
    });
    await exportBookAudio(options);
    expect(Object.values(files)).toEqual(['1']);
  });

  test('stops on abort, keeping finished chapters only', async () => {
    const abort = new AbortController();
    const { options, files, discarded } = setup([[sentence(0, 0, 'Một.')], long(6)], {
      signal: abort.signal,
      synthesize: async (_lang, text) => {
        if (text.startsWith('3')) abort.abort();
        return encoder.encode(text[0]!);
      },
    });
    await expect(exportBookAudio(options)).rejects.toThrow();
    expect(Object.keys(files)).toEqual(['01 - Chương 1.mp3']);
    expect(discarded).toEqual(['02 - Chương 2.mp3']);
  });

  test('fails rather than leaving out a chapter it cannot read', async () => {
    const { options } = setup([null]);
    await expect(exportBookAudio(options)).rejects.toThrow('Chương 1');
  });
});

describe('buildId3Tag', () => {
  test('declares its exact size, 7 bits per byte', () => {
    const tag = buildId3Tag({ title: 'ă'.repeat(200), album: 'b', artist: 'c', track: 3 });
    expect(decoder.decode(tag.subarray(0, 3))).toBe('ID3');
    const size = (tag[6]! << 21) | (tag[7]! << 14) | (tag[8]! << 7) | tag[9]!;
    expect(size).toBe(tag.length - 10);
  });
});
