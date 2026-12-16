import { beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('@tauri-apps/plugin-http', () => ({ fetch: vi.fn() }));

import type { TOCItem } from '@/libs/document';
import { chapterStats, countSection, countWords, listChapters } from '@/pm/chapterStats';
import { planFiles } from '@/pm/ExportPanel';
import { usePageFont } from '@/pm/pageFont';
import { interfaceFontFamily } from '@/pm/useInterfaceFont';
import type { ViewSettings } from '@/types/book';

const chosen = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => ({ number: from + i, title: `C${from + i}` }));
const plan = (list: ReturnType<typeof chosen>, split: 'chapter' | 'ten' | 'one') =>
  planFiles(list, { split, count: 58, bookTitle: 'Bến: Đêm' }, (a, b) => `${a} đến ${b}`);

describe('MP3 files', () => {
  test('ten chapters share a file, the rest goes into the last one', () => {
    const files = plan(chosen(1, 23), 'ten');
    expect([...new Set(files.map((f) => f.fileName))]).toEqual([
      '001-010 Bến - Đêm.mp3',
      '011-020 Bến - Đêm.mp3',
      '021-023 Bến - Đêm.mp3',
    ]);
    expect(files[9]!.fileTitle).toBe('1 đến 10');
    expect(files[10]!.fileTitle).toBe('11 đến 20');
  });
  test('groups start at the first chosen chapter', () => {
    const files = plan(chosen(5, 15), 'ten');
    expect(files[0]!.fileName).toBe('005-014 Bến - Đêm.mp3');
    expect(files[10]!.fileName).toBe('015 Bến - Đêm.mp3');
  });
  test('one each, or all in one', () => {
    expect(plan(chosen(1, 2), 'chapter')).toEqual([
      { fileName: '001 C1.mp3', fileTitle: null },
      { fileName: '002 C2.mp3', fileTitle: null },
    ]);
    expect(new Set(plan(chosen(1, 23), 'one').map((f) => f.fileName)).size).toBe(1);
  });
});

describe('chapters', () => {
  const item = (href: string, subitems?: TOCItem[]) =>
    ({ href, label: href, subitems }) as unknown as TOCItem;
  const a = item('0');
  const b1 = item('1#x');
  const b2 = item('1#y');
  const b = item('1', [b1, b2]);
  const c = item('3');
  const locate = (href: string) => {
    const [section, fragment] = href.split('#');
    return { section: Number(section), fragment: fragment ?? null };
  };
  const chapters = listChapters([a, b, c], locate);
  const doc = (html: string) => new DOMParser().parseFromString(html, 'text/html');
  const counted = new Map([
    [0, countSection(doc('<p>một hai</p>'), [null])],
    [
      1,
      countSection(doc('<h1>Phần</h1><p id="x">ba bốn năm</p><p id="y">sáu</p>'), [null, 'x', 'y']),
    ],
    // Goes on with the chapter before it.
    [2, countSection(doc('<p>bảy tám</p>'), [])],
    [3, countSection(doc('<p>chín</p>'), [null])],
  ]);

  test('words are split at the chapters, and a part has those of its chapters', () => {
    const stats = chapterStats(chapters, counted, 4, null);
    expect([a, b, b1, b2, c].map((i) => stats.get(i)!.words)).toEqual([2, 7, 3, 3, 1]);
  });
  test('nothing is shown before all of a chapter is counted', () => {
    const some = new Map(counted);
    some.delete(2);
    const stats = chapterStats(chapters, some, 4, null);
    expect([a, b, b1, b2, c].map((i) => stats.get(i)!.words)).toEqual([2, null, 3, null, 1]);
  });
  test('a part is behind the reader only after its last chapter', () => {
    const read = (href: string | null) => {
      const stats = chapterStats(chapters, counted, 4, href);
      return [a, b, b1, b2, c].filter((i) => stats.get(i)!.read).map((i) => i.href);
    };
    expect(read('1#y')).toEqual(['0', '1#x']);
    expect(read('3')).toEqual(['0', '1', '1#x', '1#y']);
    expect(read(null)).toEqual([]);
  });
  test('Vietnamese words in either form, and Chinese characters', () => {
    expect(countWords('Đêm ấy, trời… 7 giờ!')).toBe(5);
    expect(countWords('Đêm ấy'.normalize('NFD'))).toBe(2);
    expect(countWords('你好')).toBe(2);
  });
});

describe('interface font', () => {
  const settings = {
    serifFont: 'Bitter',
    sansSerifFont: 'Roboto',
    monospaceFont: 'Consolas',
    defaultFont: 'Sans-serif',
    defaultCJKFont: 'LXGW WenKai',
  } as ViewSettings;
  beforeEach(() => localStorage.clear());

  test('follows the page last read until the setting changes', () => {
    document.body.innerHTML = '<p style="font-family: Literata">Con tàu rời bến.</p>';
    usePageFont.getState().see([document], settings);
    const { seen } = usePageFont.getState();
    const look = { font: 'reading', fontName: '' } as const;
    expect(interfaceFontFamily(look, seen, settings)).toMatch(/^"?Literata/);
    expect(interfaceFontFamily(look, seen, undefined)).toMatch(/^"?Literata/);
    const changed = { ...settings, defaultFont: 'Serif' };
    expect(interfaceFontFamily(look, seen, changed)).toMatch(/^"Bitter"/);
    expect(interfaceFontFamily(look, null, undefined)).toBeNull();
  });
  test('the other choices', () => {
    expect(interfaceFontFamily({ font: 'inter', fontName: '' }, null, settings)).toBeNull();
    expect(interfaceFontFamily({ font: 'system', fontName: '' }, null, settings)).toMatch(
      /^system/,
    );
    expect(interfaceFontFamily({ font: 'other', fontName: 'Vollkorn' }, null, settings)).toMatch(
      /^"Vollkorn"/,
    );
  });
});
