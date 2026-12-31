import { describe, expect, it, vi } from 'vitest';
import { findCovers, looksLikeNovel } from '@/services/novel/chapterList';
import { findRepeatedLines, removeLines } from '@/services/novel/novelClean';
import {
  buildNovel,
  downloadChapters,
  extractChapterHtml,
  fetchNovelToc,
  type NovelChapter,
  NovelStoppedError,
} from '@/services/novel/novelImport';
import { NOVEL_SOURCE, novelSourceOf } from '@/services/novel/novelRecord';
import {
  currentGap,
  resetPace,
  saveNovelSpeed,
  siteAnswered,
  siteRefused,
} from '@/services/novel/pace';
import { chaptersSoFar } from '@/services/novel/novelStore';
import { extendNovel, findNews, readNovelRecord } from '@/services/novel/novelUpdate';
import { configureZip } from '@/utils/zip';

const SITE = 'https://truyen.example.vn';
const LIST = `${SITE}/tien-nghich/`;

// A Vietnamese site: 50 chapters a page, "C 32 : Giao Dịch", a box with the
// latest chapters on every page, and page links that skip the middle.
const listPage = (page: number, chapters: number, perPage = 50) => {
  const pages = Math.ceil(chapters / perPage);
  const chapter = (n: number) =>
    `<li><a href="${SITE}/tien-nghich/chuong-${n}/">C ${n} : Tên ${n}</a></li>`;
  const first = (page - 1) * perPage + 1;
  const numbers = [...new Set([1, 2, 3, page, pages - 1, pages])].filter(
    (n) => n >= 1 && n <= pages,
  );
  return `<html><head><title>Đọc truyện Tiên Nghịch - Trang ${page}</title></head><body>
    <div class="info">Tác giả: <a href="/tac-gia/nhi-can/">Nhĩ Căn</a> Thể loại: Tiên hiệp</div>
    <div class="latest"><ul>${[0, 1, 2, 3, 4].map((i) => chapter(chapters - i)).join('')}</ul></div>
    <div class="list"><ul>${Array.from(
      { length: Math.min(perPage, chapters - first + 1) },
      (_, i) => chapter(first + i),
    ).join('')}</ul></div>
    <ul class="pagination">${numbers
      .map((n) => `<li><a href="${n === 1 ? LIST : `${LIST}trang-${n}/`}">${n}</a></li>`)
      .join('')}<li><a href="${LIST}trang-${Math.min(page + 1, pages)}/">›</a></li></ul>
    </body></html>`;
};

const site = (chapters: number, perPage?: number) =>
  vi.fn(async (url: string) => {
    if (url === LIST) return { html: listPage(1, chapters, perPage), finalUrl: url };
    const page = url.match(/trang-(\d+)\/$/);
    if (page) return { html: listPage(Number(page[1]), chapters, perPage), finalUrl: url };
    const n = Number(url.match(/chuong-(\d+)\//)?.[1]);
    if (!n) throw new Error(`unexpected ${url}`);
    return { html: chapterPage(n), finalUrl: url };
  });

const WORDS =
  'gió mưa núi sông trăng sao đất trời rừng biển mây tuyết lửa đá cây hoa chim cá hổ rồng kiếm đao thuyền cầu thành làng chùa tháp đèn sách'.split(
    ' ',
  );

const chapterPage = (n: number) => `<html><body><div id="content">
  Menu<br>Chương ${n}: Tên ${n}<br>Đọc truyện tại truyen.example.vn<br>
  ${Array.from({ length: 12 }, (_, i) => `Câu thứ ${i} của chương ${n}, ${WORDS[(n * 5 + i) % WORDS.length]}, đủ dài để được coi là nội dung.${i === 6 ? '<br>Hừ!' : ''}`).join('<br>')}
  <br>* * *<br>Chúc bạn đọc vui vẻ cùng nhóm dịch Ánh Trăng</div></body></html>`;

const unzip = async (blob: Blob) => {
  await configureZip();
  const { BlobReader, ZipReader, TextWriter } = await import('@zip.js/zip.js');
  const reader = new ZipReader(new BlobReader(blob));
  const files = new Map<string, string>();
  for (const entry of await reader.getEntries()) {
    if (!entry.directory) files.set(entry.filename, await entry.getData(new TextWriter()));
  }
  await reader.close();
  return files;
};

describe('a chapter list on many pages', () => {
  it('is read to its end, also where the last page has few chapters', async () => {
    const onPage = vi.fn();
    const toc = await fetchNovelToc(LIST, { fetchPage: site(2052), onPage });
    expect(toc.chapters).toHaveLength(2052);
    expect(toc.chapters.map(({ title }) => title)).toEqual(
      Array.from({ length: 2052 }, (_, i) => `C ${i + 1} : Tên ${i + 1}`),
    );
    expect(toc.listUrl).toBe(LIST);
    expect(toc.author).toBe('Nhĩ Căn');
    expect(toc.title).toBe('Tiên Nghịch');
    expect(onPage).toHaveBeenLastCalledWith(42, 42);
  });

  const BLOCKED = '<html><body><h1>Checking your browser</h1><p>One moment…</p></body></html>';
  const blocking = (chapters: number, page: number, times: number) => {
    const answer = site(chapters);
    let left = times;
    return vi.fn(async (url: string) =>
      url.endsWith(`trang-${page}/`) && left-- > 0 ? { html: BLOCKED, finalUrl: url } : answer(url),
    );
  };

  it('asks again for a page the site turned down with a 200', async () => {
    const toc = await fetchNovelToc(LIST, { fetchPage: blocking(500, 4, 1) });
    expect(toc.chapters).toHaveLength(500);
  });

  it('says so rather than leaving out the chapters after a page it cannot read', async () => {
    await expect(
      fetchNovelToc(LIST, { fetchPage: blocking(500, 4, Infinity) }),
    ).rejects.toMatchObject({ code: 'fetch_failed' });
    await expect(
      fetchNovelToc(LIST, { fetchPage: blocking(500, 10, Infinity) }),
    ).rejects.toMatchObject({ code: 'fetch_failed' });
  });

  it('ends at a page of the site that has no chapters', async () => {
    const answer = site(500);
    const fetchPage = async (url: string) =>
      /trang-(9|10)\/$/.test(url)
        ? { html: `<body><p>Hết</p><a href="${LIST}">1</a></body>`, finalUrl: url }
        : answer(url);
    expect((await fetchNovelToc(LIST, { fetchPage })).chapters).toHaveLength(400);
  });

  it('starts at page 1 when the link is to a later page', async () => {
    const toc = await fetchNovelToc(`${LIST}trang-3/`, { fetchPage: site(140) });
    expect(toc.chapters).toHaveLength(140);
    expect(toc.chapters[0]!.title).toBe('C 1 : Tên 1');
    expect(toc.listUrl).toBe(LIST);
  });

  it('follows ?page= links and "Trang sau" links', async () => {
    const rows = (from: number) =>
      Array.from(
        { length: 10 },
        (_, i) => `<a href="/doc/${from + i}.html">Chương ${from + i}</a>`,
      ).join('');
    const byQuery = async (url: string) => {
      const page = Number(new URL(url).searchParams.get('page') ?? 1);
      return {
        html: `<body><div>${rows(page * 10 - 9)}</div><a href="?page=1">1</a><a href="?page=2">2</a><a href="?page=3">3</a></body>`,
        finalUrl: url,
      };
    };
    expect((await fetchNovelToc(`${SITE}/truyen`, { fetchPage: byQuery })).chapters).toHaveLength(
      30,
    );

    const byName = async (url: string) => {
      const page = Number(url.match(/p(\d)$/)?.[1] ?? 1);
      return {
        html: `<body><div>${rows(page * 10 - 9)}</div>${page < 3 ? `<a href="/ds/p${page + 1}">Trang sau »</a>` : ''}</body>`,
        finalUrl: url,
      };
    };
    expect((await fetchNovelToc(`${SITE}/ds/p1`, { fetchPage: byName })).chapters).toHaveLength(30);
  });

  it('puts a list that runs from the newest chapter in reading order', async () => {
    const fetchPage = async (url: string) => {
      const page = Number(new URL(url).searchParams.get('page') ?? 1);
      const top = 30 - (page - 1) * 10;
      const rows = Array.from(
        { length: 10 },
        (_, i) => `<a href="/c/${top - i}">Chương ${top - i}</a>`,
      );
      return {
        html: `<body><div>${rows.join('')}</div><a href="?page=1">1</a><a href="?page=2">2</a><a href="?page=3">3</a></body>`,
        finalUrl: url,
      };
    };
    const toc = await fetchNovelToc(`${SITE}/t`, { fetchPage });
    expect(toc.chapters.map(({ title }) => title)).toEqual(
      Array.from({ length: 30 }, (_, i) => `Chương ${i + 1}`),
    );
  });

  it('does not take chapters named by number for page links', async () => {
    const html = `<body><div>${Array.from({ length: 12 }, (_, i) => `<a href="/truyen/x/${i + 1}">${i + 1}</a>`).join('')}</div></body>`;
    const fetchPage = vi.fn(async (url: string) => ({ html, finalUrl: url }));
    const toc = await fetchNovelToc(`${SITE}/truyen/x`, { fetchPage });
    expect(toc.chapters).toHaveLength(12);
  });

  it('says so when a page in the middle cannot be read', async () => {
    const good = site(140);
    const fetchPage = async (url: string) => {
      if (url.includes('trang-2')) throw new Error('HTTP 500');
      return good(url);
    };
    await expect(fetchNovelToc(LIST, { fetchPage })).rejects.toThrow('could not be read');
  });
});

const links = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => ({
    title: `C ${from + i} : Tên ${from + i}`,
    url: `${LIST}chuong-${from + i}/`,
  }));

describe('downloading', () => {
  it('goes on from the chapters that were kept', async () => {
    const kept = new Map<string, NovelChapter>();
    const keeper = {
      load: async () => new Map(kept),
      keep: async (chapter: NovelChapter) => void kept.set(chapter.url, chapter),
    };
    await downloadChapters(links(1, 4), { fetchPage: site(10), keeper });
    expect(kept.size).toBe(4);
    const fetchPage = site(10);
    const all = await downloadChapters(links(1, 6), { fetchPage, keeper });
    expect(fetchPage).toHaveBeenCalledTimes(2);
    expect(all.every(({ html }) => html)).toBe(true);
  });

  it('stops when the site no longer answers', async () => {
    const fetchPage = vi.fn(async () => {
      throw new Error('HTTP 403');
    });
    await expect(
      downloadChapters(links(1, 100), { fetchPage, stopAfter: 8 }),
    ).rejects.toBeInstanceOf(NovelStoppedError);
    expect(fetchPage.mock.calls.length).toBeLessThan(30);
  });

  it('hands over what is here, up to the last chapter', () => {
    const list = links(1, 6);
    const here = (i: number): [string, NovelChapter] => [
      list[i]!.url,
      { ...list[i]!, html: '<p>x</p>', images: [] },
    ];
    const some = chaptersSoFar(list, new Map([here(0), here(2)]));
    expect(some.map(({ html }) => !!html)).toEqual([true, false, true]);
  });
});

describe('cleaning', () => {
  it('finds the lines of the site, not those of the story', () => {
    const pages = [1, 2, 3, 4, 5, 6].map(
      (n) => extractChapterHtml(chapterPage(n), `C ${n} : Tên ${n}`, SITE)!,
    );
    // The title is the heading; a voice should not read it again.
    expect(pages[0]).not.toContain('Chương 1: Tên 1');
    const lines = findRepeatedLines(pages);
    expect(lines.map(({ text }) => text).sort()).toEqual([
      'Chúc bạn đọc vui vẻ cùng nhóm dịch Ánh Trăng',
      'Menu',
      'Đọc truyện tại truyen.example.vn',
    ]);
    const clean = removeLines(
      pages[0]!,
      lines.map(({ key }) => key),
    );
    expect(clean).not.toContain('example.vn');
    expect(clean).toContain('Câu thứ 0 của chương 1');
    expect(clean).toContain('Hừ!');
    expect(clean).toContain('<h1>C 1 : Tên 1</h1>');
  });
});

describe('updating a book', () => {
  const toc = {
    title: 'Tiên Nghịch',
    author: 'Nhĩ Căn',
    coverUrl: null,
    weak: { title: false, author: false },
    chapters: links(1, 5),
  };
  const make = async () => {
    const good = site(9);
    const fetchPage = async (url: string) => {
      if (url.includes('chuong-3/')) throw new Error('HTTP 500');
      return good(url);
    };
    const chapters = await downloadChapters(toc.chapters, { fetchPage });
    return buildNovel(toc, chapters, LIST, { removedLines: ['* * *'] });
  };

  it('keeps old chapters as they are, fills the gap and adds the new ones', async () => {
    const before = await make();
    expect(before.failures).toBe(1);
    const record = (await readNovelRecord(before.file))!;
    const news = findNews(record, links(1, 9))!;
    expect(news.missing.map(({ title }) => title)).toEqual(['C 3 : Tên 3']);
    expect(news.added.map(({ title }) => title)).toEqual(links(6, 9).map(({ title }) => title));

    const fresh = await downloadChapters([...news.missing, ...news.added], { fetchPage: site(9) });
    const after = await extendNovel(before.file, fresh, {
      removedLines: ['x'],
      translate: (key) => key,
    });
    expect(after).toMatchObject({ chapterCount: 9, failures: 0, title: 'Tiên Nghịch' });

    const [old, now] = [await unzip(before.file), await unzip(after.file)];
    for (const n of [1, 2, 4, 5]) {
      expect(now.get(`OEBPS/chapter${n}.xhtml`)).toBe(old.get(`OEBPS/chapter${n}.xhtml`));
    }
    expect(now.get('OEBPS/chapter3.xhtml')).toContain('Câu thứ 0 của chương 3');
    expect(now.get('OEBPS/chapter9.xhtml')).toContain('Câu thứ 0 của chương 9');
    const id = (files: Map<string, string>) =>
      files.get('content.opf')!.match(/<dc:identifier[^>]*>([^<]*)/)![1];
    expect(id(now)).toBe(id(old));
    expect((await readNovelRecord(after.file))!.removedLines).toEqual(['* * *', 'x']);
    expect(findNews((await readNovelRecord(after.file))!, links(1, 9))).toEqual({
      added: [],
      missing: [],
    });
  });

  it('finds its place by title when the site changed its addresses', async () => {
    const record = (await readNovelRecord((await make()).file))!;
    const moved = links(1, 7).map((link) => ({ ...link, url: link.url.replace('.vn', '.com') }));
    expect(findNews(record, moved)!.added).toHaveLength(2);
    expect(findNews(record, [{ title: 'Khác', url: 'https://other.example/1' }])).toBeNull();
  });

  it('is known by its metadata', () => {
    expect(novelSourceOf({ metadata: { source: [`${NOVEL_SOURCE}${LIST}`] } as never })).toBe(LIST);
    expect(novelSourceOf({ metadata: { source: 'https://gutenberg.org/1' } as never })).toBeNull();
  });
});

describe('the cover', () => {
  const page = (body: string, head = '') =>
    new DOMParser().parseFromString(
      `<html><head>${head}</head><body>${body}</body></html>`,
      'text/html',
    );
  const covers = (body: string, head?: string) => findCovers(page(body, head), LIST, 'Tiên Nghịch');

  it('is the picture under the title, not the logo or the other novels', () => {
    expect(
      covers(`<header><img src="/logo.png" alt="Truyện"></header>
        <h3>TIÊN NGHỊCH</h3><div><img src="/uploads/8812.jpg"></div>
        <aside><img src="/uploads/cau-ma.jpg" alt="Cầu Ma"></aside>`)[0],
    ).toBe(`${SITE}/uploads/8812.jpg`);
  });

  it('is found by its name and behind lazy loading', () => {
    expect(
      covers(
        '<img src="data:image/gif;base64,R0" data-src="/img/tien-nghich.jpg" alt="Tiên Nghịch">',
        `<meta property="og:image" content="${SITE}/logo.png">`,
      )[0],
    ).toBe(`${SITE}/img/tien-nghich.jpg`);
  });

  it('falls back to the picture for sharing', () => {
    const shared = `<meta property="og:image" content="${SITE}/cover/1.jpg">`;
    expect(covers('<p>x</p>', shared)).toEqual([`${SITE}/cover/1.jpg`]);
    expect(covers('<p>x</p>')).toEqual([]);
  });

  it('replaces a drawn one when the book is updated', async () => {
    const chapters = await downloadChapters(links(1, 5), { fetchPage: site(9) });
    const toc = {
      title: 'T',
      author: '',
      coverUrl: null,
      weak: { title: false, author: false },
      chapters: links(1, 5),
    };
    const before = await buildNovel(toc, chapters, LIST);
    expect((await readNovelRecord(before.file))!.drawnCover).toBe(true);
    const cover = { bytes: new Uint8Array([1, 2, 3]).buffer, mime: 'image/jpeg' };
    const after = await extendNovel(before.file, [], {
      removedLines: [],
      translate: (key) => key,
      cover,
    });
    expect((await readNovelRecord(after.file))!.drawnCover).toBe(false);
    const files = await unzip(after.file);
    expect(files.has('OEBPS/cover.jpg')).toBe(true);
    expect(files.has('OEBPS/cover.svg')).toBe(false);
    expect(files.get('content.opf')).toContain('href="OEBPS/cover.jpg" media-type="image/jpeg"');
  });
});

describe('the pace', () => {
  it('slows down when a site refuses and recovers when it answers', () => {
    resetPace();
    saveNovelSpeed('fast');
    expect(currentGap()).toBe(250);
    siteRefused();
    siteRefused();
    expect(currentGap()).toBe(1250);
    for (let i = 0; i < 40; i++) siteAnswered(300);
    expect(currentGap()).toBe(250);
    saveNovelSpeed('fastest');
    expect(currentGap()).toBe(0);
    for (let i = 0; i < 20; i++) siteRefused();
    expect(currentGap()).toBe(8000);
    resetPace();
    localStorage.clear();
  });
});

it('tells a novel from an ordinary page', () => {
  expect(looksLikeNovel(listPage(1, 60), LIST)).toBe(true);
  const blog = Array.from({ length: 9 }, (_, i) => `<a href="/bai/${i}">Bài viết ${i}</a>`).join(
    '',
  );
  expect(looksLikeNovel(`<body><div>${blog}</div></body>`, SITE)).toBe(false);
});
