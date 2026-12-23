import { describe, expect, it } from 'vitest';
import { archiveQuery, archiveSearchUrl, parseArchiveBook, parseArchiveSearch } from '@/pm/archive';

describe('Internet Archive audiobooks', () => {
  it('looks for Vietnamese literature when nothing is typed', () => {
    const q = archiveQuery('  ');
    expect(q.startsWith('mediatype:audio AND (')).toBe(true);
    expect(q).toContain('title:"Truyện Kiều"');
    expect(q).toContain('creator:"Nam Cao"');
    expect(q).toContain('title:"Văn học Việt Nam"');
  });

  it('also looks for the words without accents, and more words for a few', () => {
    const q = archiveQuery('Nam Cao');
    expect(q).toContain('title:"Chí Phèo"');
    expect(archiveQuery('Tiên nghịch')).toContain('title:"Tien nghich"');
  });

  it('suggests only Vietnamese literature', async () => {
    const { isVietnameseLiterature } = await import('@/pm/archive');
    const item = (title: string, creator = '', language = '') => ({
      id: 'x',
      title,
      creator,
      language,
      downloads: 0,
    });
    expect(isVietnameseLiterature(item('Lão Hạc - đọc truyện'))).toBe(true);
    expect(isVietnameseLiterature(item('Truyện ngắn', 'Nam Cao'))).toBe(true);
    expect(isVietnameseLiterature(item('Tiên Nghịch tập 1', 'AudioGiaiTri'))).toBe(false);
    expect(isVietnameseLiterature(item('Truyện Kiều', '', 'English'))).toBe(false);
    expect(isVietnameseLiterature(item('Truyện Kiều English translation'))).toBe(false);
  });

  it('matches the words in title, creator or subject, each term on its own', () => {
    const q = archiveQuery('Hồ Biểu Chánh; Tắt "đèn"');
    expect(q).toContain(
      'title:"Hồ Biểu Chánh" OR creator:"Hồ Biểu Chánh" OR subject:"Hồ Biểu Chánh"',
    );
    expect(q).toContain('title:"Tắt \\"đèn\\""');
    expect(q).toContain('title:"Ho Bieu Chanh"');
  });

  it('asks archive.org for one page in the chosen order', () => {
    const url = new URL(archiveSearchUrl('Nam Cao', 'downloads', 2));
    expect(url.origin + url.pathname).toBe('https://archive.org/advancedsearch.php');
    expect(url.searchParams.getAll('fl[]')).toEqual([
      'identifier',
      'title',
      'creator',
      'downloads',
      'language',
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
      {
        id: 'buc-tho-hoi-han',
        title: 'Bức Thơ Hối Hận',
        creator: 'Hồ Biểu Chánh',
        downloads: 12,
        language: '',
      },
      { id: 'no-title', title: 'no-title', creator: '', downloads: 0, language: '' },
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

describe('Internet Archive extras', () => {
  it('filters by audio format and sorts Z to A', async () => {
    const { archiveQuery, archiveSearchUrl } = await import('@/pm/archive');
    expect(archiveQuery('x', 'ogg')).toContain('AND format:("Ogg Vorbis")');
    expect(new URL(archiveSearchUrl('x', 'za', 1)).searchParams.get('sort[]')).toBe(
      'titleSorter desc',
    );
  });

  it('gives each track its length and where each chapter starts', async () => {
    const { parseArchiveBook, trackStart } = await import('@/pm/archive');
    const book = parseArchiveBook('x', {
      files: [
        { name: '1.mp3', source: 'original', length: '60' },
        { name: '1.ogg', source: 'derivative', length: '60' },
        { name: '2.mp3', source: 'original', length: '1:30' },
      ],
    });
    expect(book.tracks.map((t) => t.duration)).toEqual([60, 90]);
    expect(trackStart(book.tracks, 1)).toBe(60);
    expect(trackStart([{}, {}], 1)).toBeNull();
    const ogg = parseArchiveBook('x', { files: [{ name: '1.ogg' }, { name: '1.mp3' }] }, 'ogg');
    expect(ogg.tracks.map((t) => t.mimeType)).toEqual(['audio/ogg']);
  });

  it('tells archive.org’s sound-wave picture from a cover', async () => {
    const { looksLikeWaveform } = await import('@/pm/archive');
    const grey = new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255]);
    const colour = new Uint8ClampedArray([200, 40, 40, 255, 30, 90, 200, 255]);
    expect(looksLikeWaveform(grey)).toBe(true);
    expect(looksLikeWaveform(colour)).toBe(false);
  });
});

describe('archive.org cover picture', () => {
  it('takes the biggest uploaded picture that is small enough', () => {
    const book = parseArchiveBook('x', {
      files: [
        { name: 'a.mp3', source: 'original' },
        { name: 'small.jpg', source: 'original', size: '20000' },
        { name: 'big cover.jpg', source: 'original', size: '900000' },
        { name: 'huge.png', source: 'original', size: '9000000' },
        { name: '__ia_thumb.jpg', source: 'derivative', size: '950000' },
      ],
    });
    expect(book.image).toBe('https://archive.org/download/x/big%20cover.jpg');
  });

  it("takes archive.org's own thumbnail for no picture, though it is listed as an original", () => {
    const files = [
      { name: 'a.mp3', source: 'original' },
      { name: '__ia_thumb.jpg', source: 'original', format: 'Item Tile', size: '2850' },
    ];
    expect(parseArchiveBook('x', { files }).image).toBe(undefined);
  });

  it('has none without an uploaded picture', () => {
    expect(parseArchiveBook('x', { files: [{ name: 'a.mp3', source: 'original' }] }).image).toBe(
      undefined,
    );
  });

  it('keeps the discs of a book apart when each counts from 1', () => {
    const file = (name: string, track: string) => ({ name, track, source: 'original' });
    const { tracks } = parseArchiveBook('x', {
      files: [
        file('cd2-01.mp3', '1'),
        file('cd1-02.mp3', '2'),
        file('cd1-01.mp3', '1'),
        file('cd2-02.mp3', '2'),
      ],
    });
    expect(tracks.map(({ href }) => href.split('/').pop())).toEqual([
      'cd1-01.mp3',
      'cd1-02.mp3',
      'cd2-01.mp3',
      'cd2-02.mp3',
    ]);
  });
});
