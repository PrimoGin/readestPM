import { describe, expect, it } from 'vitest';
import { archiveQuery, archiveSearchUrl, parseArchiveBook, parseArchiveSearch } from '@/pm/archive';

describe('Internet Archive audiobooks', () => {
  it('looks for Vietnamese audiobooks when nothing is typed', () => {
    const q = archiveQuery('  ');
    expect(q.startsWith('mediatype:audio AND (')).toBe(true);
    expect(q).toContain('title:"sách nói"');
    expect(q).toContain('creator:"Nam Cao"');
  });

  it('matches the words in title, creator or subject, each term on its own', () => {
    expect(archiveQuery('Hồ Biểu Chánh; Tắt "đèn"')).toBe(
      'mediatype:audio AND (title:"Hồ Biểu Chánh" OR creator:"Hồ Biểu Chánh" OR subject:"Hồ Biểu Chánh" OR title:"Tắt \\"đèn\\"" OR creator:"Tắt \\"đèn\\"" OR subject:"Tắt \\"đèn\\"")',
    );
  });

  it('asks archive.org for one page in the chosen order', () => {
    const url = new URL(archiveSearchUrl('Nam Cao', 'downloads', 2));
    expect(url.origin + url.pathname).toBe('https://archive.org/advancedsearch.php');
    expect(url.searchParams.getAll('fl[]')).toEqual([
      'identifier',
      'title',
      'creator',
      'downloads',
    ]);
    expect(url.searchParams.get('sort[]')).toBe('downloads desc');
    expect(url.searchParams.get('page')).toBe('2');
    expect(url.searchParams.get('output')).toBe('json');
  });

  it('reads the results and drops odd identifiers', () => {
    const { total, items } = parseArchiveSearch({
      response: {
        numFound: 46,
        docs: [
          {
            identifier: 'buc-tho-hoi-han',
            title: 'Bức Thơ Hối Hận',
            creator: ['Hồ Biểu Chánh'],
            downloads: 12,
          },
          { identifier: '../bad', title: 'x' },
          { identifier: 'no-title' },
        ],
      },
    });
    expect(total).toBe(46);
    expect(items).toEqual([
      { id: 'buc-tho-hoi-han', title: 'Bức Thơ Hối Hận', creator: 'Hồ Biểu Chánh', downloads: 12 },
      { id: 'no-title', title: 'no-title', creator: '', downloads: 0 },
    ]);
  });

  it('keeps the uploaded MP3s in reading order, with their links and total length', () => {
    const book = parseArchiveBook('buc-tho', {
      metadata: {
        title: 'Bức Thơ',
        creator: 'Hồ Biểu Chánh',
        description: 'Một<br>hai &amp; <b>ba</b>',
      },
      files: [
        { name: 'cover.jpg', source: 'original' },
        { name: 'Phần 10.mp3', source: 'original', length: '10:00' },
        { name: 'Phần 2.mp3', source: 'original', length: '1:00:30' },
        { name: 'Phần 2_64kb.mp3', source: 'derivative', length: '1:00:30' },
      ],
    });
    expect(book.title).toBe('Bức Thơ');
    expect(book.description).toBe('Một\nhai & ba');
    expect(book.tracks.map((t) => t.title)).toEqual(['Phần 2', 'Phần 10']);
    expect(book.tracks[0]!.href).toBe('https://archive.org/download/buc-tho/Ph%E1%BA%A7n%202.mp3');
    expect(book.seconds).toBe(3630 + 600);
  });

  it('follows track numbers when every file has one, and takes copies when no MP3 was uploaded', () => {
    const book = parseArchiveBook('x', {
      files: [
        { name: 'b.mp3', source: 'derivative', track: '2' },
        { name: 'a.mp3', source: 'derivative', track: '1' },
      ],
    });
    expect(book.tracks.map((t) => t.title)).toEqual(['a', 'b']);
    expect(book.seconds).toBeNull();
  });
});
