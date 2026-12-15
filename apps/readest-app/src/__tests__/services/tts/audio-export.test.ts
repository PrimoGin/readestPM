import { describe, expect, test } from 'vitest';
import { groupSentences } from '@/services/tts/audioExport';
import type { DownloadableSentence } from '@/services/tts/TTSDownloader';

const sentence = (ordinal: number, block: number, text: string, lang = 'vi') =>
  ({ ordinal, label: `${block}:${ordinal}`, lang, text }) as DownloadableSentence;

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
