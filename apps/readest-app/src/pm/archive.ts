// readestPM: audiobooks from the Internet Archive (archive.org), free audio
// that people upload there. Searched and streamed straight from archive.org,
// with the source always named (AudiobooksDialog.tsx). The search follows the
// MeloPlay app: audio items whose title, creator or subject match, and by
// default a list of Vietnamese works and authors.
import type { OpdsAudioTrackLink } from '@/services/opds/audiobook';

/** The catalog id the player's stubs carry; no catalog of that id holds credentials. */
export const ARCHIVE_CATALOG = 'archive.org';
export const ARCHIVE_SITE = 'https://archive.org';

export type ArchiveSort = 'newest' | 'oldest' | 'az' | 'downloads';

const SORTS: Record<ArchiveSort, string> = {
  newest: 'addeddate desc',
  oldest: 'addeddate asc',
  az: 'titleSorter asc',
  downloads: 'downloads desc',
};

export const PAGE_SIZE = 30;

const WORKS = [
  'Truyện Kiều',
  'Lục Vân Tiên',
  'Tắt đèn',
  'Lão Hạc',
  'Chí Phèo',
  'Số đỏ',
  'Vợ chồng A Phủ',
  'Đất rừng phương Nam',
  'Hai đứa trẻ',
  'Chữ người tử tù',
  'Truyện cổ tích Việt Nam',
  'Việt Nam sử lược',
];

const AUTHORS = [
  'Nam Cao',
  'Vũ Trọng Phụng',
  'Ngô Tất Tố',
  'Nguyễn Tuân',
  'Thạch Lam',
  'Nguyễn Du',
  'Hồ Biểu Chánh',
  'Nguyễn Công Hoan',
  'Bình Nguyên Lộc',
  'Kim Dung',
];

const quoted = (term: string) => `"${term.trim().replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

/** The search: the reader's words, or Vietnamese audiobooks when there are none. */
export const archiveQuery = (words: string): string => {
  const terms = words
    .split(/[,;\n]/)
    .map((term) => term.trim())
    .filter(Boolean);
  if (terms.length === 0) {
    const parts = [
      'title:"sách nói"',
      ...WORKS.map((work) => `title:${quoted(work)}`),
      ...AUTHORS.map((author) => `creator:${quoted(author)}`),
    ];
    return `mediatype:audio AND (${parts.join(' OR ')})`;
  }
  const parts = terms.map((term) => {
    const q = quoted(term);
    return `title:${q} OR creator:${q} OR subject:${q}`;
  });
  return `mediatype:audio AND (${parts.join(' OR ')})`;
};

export const archiveSearchUrl = (words: string, sort: ArchiveSort, page: number): string => {
  const params = new URLSearchParams();
  params.set('q', archiveQuery(words));
  for (const field of ['identifier', 'title', 'creator', 'downloads']) params.append('fl[]', field);
  params.append('sort[]', SORTS[sort]);
  params.set('rows', String(PAGE_SIZE));
  params.set('page', String(page));
  params.set('output', 'json');
  return `${ARCHIVE_SITE}/advancedsearch.php?${params.toString()}`;
};

export interface ArchiveItem {
  id: string;
  title: string;
  creator: string;
  downloads: number;
}

const text = (value: unknown): string =>
  Array.isArray(value) ? value.map(String).join(', ') : typeof value === 'string' ? value : '';

export const parseArchiveSearch = (json: unknown): { total: number; items: ArchiveItem[] } => {
  const response = (json as { response?: { numFound?: number; docs?: unknown[] } })?.response;
  const items = (response?.docs ?? [])
    .map((doc) => {
      const d = doc as Record<string, unknown>;
      return {
        id: text(d['identifier']),
        title: text(d['title']) || text(d['identifier']),
        creator: text(d['creator']),
        downloads: Number(d['downloads']) || 0,
      };
    })
    .filter((item) => /^[\w.-]+$/.test(item.id));
  return { total: response?.numFound ?? items.length, items };
};

export const archiveCoverUrl = (id: string) =>
  `${ARCHIVE_SITE}/services/img/${encodeURIComponent(id)}`;
export const archiveMetadataUrl = (id: string) =>
  `${ARCHIVE_SITE}/metadata/${encodeURIComponent(id)}`;
export const archiveItemUrl = (id: string) => `${ARCHIVE_SITE}/details/${encodeURIComponent(id)}`;

export interface ArchiveBook {
  id: string;
  title: string;
  creator: string;
  description: string;
  tracks: OpdsAudioTrackLink[];
  /** Seconds, when archive.org knows the lengths of every track. */
  seconds: number | null;
}

interface ArchiveFile {
  name?: string;
  source?: string;
  format?: string;
  title?: string;
  track?: string;
  length?: string;
}

// "1:02:03", "62:03" or "3723.5" to seconds.
const toSeconds = (length: string | undefined): number | null => {
  if (!length) return null;
  const parts = length.split(':').map(Number);
  if (parts.some((n) => !Number.isFinite(n))) return null;
  return parts.reduce((sum, n) => sum * 60 + n, 0);
};

const trackNumber = (file: ArchiveFile) => parseInt(file.track ?? '', 10);

/**
 * The MP3 files of an item, in reading order: the uploaded ones when there
 * are any, so archive.org's smaller copies of the same files are left out;
 * by track number when every file has one, else by name, counting numbers as
 * numbers ("2" before "10").
 */
export const parseArchiveBook = (id: string, json: unknown): ArchiveBook => {
  const data = json as { metadata?: Record<string, unknown>; files?: ArchiveFile[] };
  const mp3s = (data.files ?? []).filter((f) => /\.mp3$/i.test(f.name ?? ''));
  const originals = mp3s.filter((f) => f.source === 'original');
  const files = originals.length > 0 ? originals : mp3s;
  const byTrack = files.length > 0 && files.every((f) => Number.isFinite(trackNumber(f)));
  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
  const sorted = [...files].sort((a, b) =>
    byTrack ? trackNumber(a) - trackNumber(b) : collator.compare(a.name ?? '', b.name ?? ''),
  );
  const lengths = sorted.map((f) => toSeconds(f.length));
  const meta = data.metadata ?? {};
  return {
    id,
    title: text(meta['title']) || id,
    creator: text(meta['creator']),
    description: text(meta['description'])
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .trim(),
    tracks: sorted.map((f) => ({
      href: `${ARCHIVE_SITE}/download/${encodeURIComponent(id)}/${(f.name ?? '')
        .split('/')
        .map(encodeURIComponent)
        .join('/')}`,
      mimeType: 'audio/mpeg',
      title: f.title || (f.name ?? '').replace(/^.*\//, '').replace(/\.mp3$/i, ''),
    })),
    seconds:
      lengths.every((n) => n !== null) && lengths.length > 0
        ? lengths.reduce((sum: number, n) => sum + (n ?? 0), 0)
        : null,
  };
};
