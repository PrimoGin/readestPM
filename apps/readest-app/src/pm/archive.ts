// readestPM: audiobooks from the Internet Archive (archive.org), free audio
// that people upload there. Searched and streamed straight from archive.org,
// with the source always named (AudiobooksDialog.tsx). The search follows the
// MeloPlay app: audio items whose title, creator or subject match, and by
// default a list of Vietnamese works and authors.
import type { OpdsAudioTrackLink } from '@/services/opds/audiobook';

/** The catalog id the player's stubs carry; no catalog of that id holds credentials. */
export const ARCHIVE_CATALOG = 'archive.org';
export const ARCHIVE_SITE = 'https://archive.org';

export type ArchiveSort = 'newest' | 'oldest' | 'az' | 'za' | 'downloads';
export type ArchiveFormat = 'all' | 'mp3' | 'ogg';

const SORTS: Record<ArchiveSort, string> = {
  newest: 'addeddate desc',
  oldest: 'addeddate asc',
  az: 'titleSorter asc',
  za: 'titleSorter desc',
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

const FORMATS: Record<ArchiveFormat, string> = {
  all: '',
  mp3: ' AND format:("VBR MP3" OR "MP3" OR "128Kbps MP3" OR "64Kbps MP3")',
  ogg: ' AND format:("Ogg Vorbis")',
};

/** The search: the reader's words, or Vietnamese audiobooks when there are none. */
export const archiveQuery = (words: string, format: ArchiveFormat = 'all'): string =>
  baseQuery(words) + FORMATS[format];

const baseQuery = (words: string): string => {
  const terms = words
    .split(/[,;\n]/)
    .map((term) => term.trim())
    .filter(Boolean);
  if (terms.length === 0) {
    const parts = [
      'title:"sách nói"',
      'subject:"sách nói"',
      'subject:"audiobook" AND language:(vie OR vi OR Vietnamese)',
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

export const archiveSearchUrl = (
  words: string,
  sort: ArchiveSort,
  page: number,
  format: ArchiveFormat = 'all',
): string => {
  const params = new URLSearchParams();
  params.set('q', archiveQuery(words, format));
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
const AUDIO: Record<ArchiveFormat, RegExp> = {
  all: /\.(mp3|ogg)$/i,
  mp3: /\.mp3$/i,
  ogg: /\.ogg$/i,
};

export const parseArchiveBook = (
  id: string,
  json: unknown,
  format: ArchiveFormat = 'all',
): ArchiveBook => {
  const data = json as { metadata?: Record<string, unknown>; files?: ArchiveFile[] };
  const audio = (data.files ?? []).filter((f) => AUDIO[format].test(f.name ?? ''));
  // The same recording in both formats: one of them, MP3 first.
  const mp3Only = audio.some((f) => /\.mp3$/i.test(f.name ?? ''));
  const mp3s =
    format === 'all' && mp3Only ? audio.filter((f) => /\.mp3$/i.test(f.name ?? '')) : audio;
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
    tracks: sorted.map((f, i) => ({
      href: `${ARCHIVE_SITE}/download/${encodeURIComponent(id)}/${(f.name ?? '')
        .split('/')
        .map(encodeURIComponent)
        .join('/')}`,
      mimeType: /\.ogg$/i.test(f.name ?? '') ? 'audio/ogg' : 'audio/mpeg',
      title: f.title || (f.name ?? '').replace(/^.*\//, '').replace(/\.(mp3|ogg)$/i, ''),
      ...(lengths[i] ? { duration: lengths[i]! } : {}),
    })),
    seconds:
      lengths.every((n) => n !== null) && lengths.length > 0
        ? lengths.reduce((sum: number, n) => sum + (n ?? 0), 0)
        : null,
  };
};

/** Where a track starts in the whole book, when every length before it is known. */
export const trackStart = (tracks: { duration?: number }[], index: number): number | null => {
  let start = 0;
  for (let i = 0; i < index; i++) {
    const d = tracks[i]?.duration;
    if (!d) return null;
    start += d;
  }
  return start;
};

/**
 * archive.org draws a sound wave as the picture of an audio item without one:
 * black and white, every pixel grey. Such a picture is no cover.
 */
export const looksLikeWaveform = (rgba: Uint8ClampedArray): boolean => {
  let grey = 0;
  let pixels = 0;
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    const r = rgba[i]!;
    const g = rgba[i + 1]!;
    const b = rgba[i + 2]!;
    pixels++;
    if (Math.max(r, g, b) - Math.min(r, g, b) <= 10) grey++;
  }
  return pixels > 0 && grey / pixels > 0.97;
};
