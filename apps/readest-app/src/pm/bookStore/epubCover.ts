import { configureZip } from '@/utils/zip';

// The cover of an EPUB that lies far away, without bringing the book: only the
// list at its end, the manifest and the picture are read.

export type ReadPart = (start: number, end: number) => Promise<Uint8Array>;

// Holds the list of files of most books.
const TAIL = 64 * 1024;
// What stands before an entry's data is not known exactly.
const HEADER_ROOM = 1024;
const MAX_COVER = 8 * 1024 * 1024;

const IMAGE = /\.(jpe?g|png|gif|webp|svg)$/i;
const UNNAMED_COVER = /(?:cover|couv|bia)\.(?:jpe?g|png|gif|webp|svg)$/i;

const typeOf = (name: string) => {
  const ext = (IMAGE.exec(name)?.[1] ?? 'jpeg').toLowerCase();
  return `image/${ext === 'jpg' ? 'jpeg' : ext === 'svg' ? 'svg+xml' : ext}`;
};

// The path in the zip that `href`, percent-encoded, points to from `from`.
const resolve = (from: string, href: string): string | null => {
  try {
    const base = from.split('/').map(encodeURIComponent).join('/');
    return decodeURIComponent(new URL(href, `https://book.invalid/${base}`).pathname.slice(1));
  } catch {
    return null;
  }
};

const elements = (text: string, name: string) => [
  ...new DOMParser().parseFromString(text, 'application/xml').getElementsByTagNameNS('*', name),
];

// As foliate-js picks it, of the pictures alone.
const coverHref = (opf: string): string | null => {
  const images = elements(opf, 'item').filter((item) =>
    item.getAttribute('media-type')?.startsWith('image/'),
  );
  const named = elements(opf, 'meta')
    .find((meta) => meta.getAttribute('name') === 'cover')
    ?.getAttribute('content');
  const cover =
    images.find((item) => item.getAttribute('properties')?.split(/\s+/).includes('cover-image')) ??
    images.find((item) => named && item.id === named) ??
    images.find((item) => named && item.getAttribute('href') === named) ??
    images.find((item) => item.id === 'cover') ??
    images.find((item) => /cover/i.test(item.getAttribute('href') ?? ''));
  return cover?.getAttribute('href') ?? null;
};

export const findCover = async (size: number, readPart: ReadPart): Promise<Blob | null> => {
  await configureZip();
  const { Reader, TextWriter, Uint8ArrayWriter, ZipReader } = await import('@zip.js/zip.js');

  // The last part read answers the small reads that fall into it.
  let part: { start: number; bytes: Uint8Array } = { start: 0, bytes: new Uint8Array() };
  const load = async (from: number, to: number) => {
    const start = Math.max(0, from);
    const end = Math.min(size, to);
    const inside = start >= part.start && end <= part.start + part.bytes.length;
    if (!inside) part = { start, bytes: await readPart(start, end) };
  };
  class PartReader extends Reader<null> {
    constructor() {
      super(null);
      this.size = size;
    }
    override async readUint8Array(index: number, length: number) {
      await load(index, index + length);
      return part.bytes.slice(index - part.start, index - part.start + length);
    }
  }

  await load(size - TAIL, size);
  const entries = (await new ZipReader(new PartReader()).getEntries()).filter(
    (entry) => !entry.directory,
  );
  const entryAt = (name: string | null) =>
    name === null
      ? undefined
      : (entries.find(({ filename }) => filename === name) ??
        entries.find(({ filename }) => filename.toLowerCase() === name.toLowerCase()));
  // In one go, not in the pieces zip.js would ask for.
  const ahead = ({ offset, compressedSize, rawFilename }: (typeof entries)[number]) =>
    load(offset, offset + rawFilename.length + compressedSize + HEADER_ROOM);
  const textAt = async (name: string | null) => {
    const entry = entryAt(name);
    if (!entry) return null;
    await ahead(entry);
    return entry.getData(new TextWriter());
  };

  const container = await textAt('META-INF/container.xml');
  const opfPath =
    (container && elements(container, 'rootfile')[0]?.getAttribute('full-path')) || null;
  const opf = await textAt(opfPath);
  const href = opf && coverHref(opf);
  const cover =
    (href && entryAt(resolve(opfPath!, href))) ||
    entries.find(({ filename }) => UNNAMED_COVER.test(filename));
  if (!cover || cover.encrypted || cover.compressedSize > MAX_COVER) return null;
  await ahead(cover);
  const data = await cover.getData(new Uint8ArrayWriter());
  return new Blob([data as Uint8Array<ArrayBuffer>], { type: typeOf(cover.filename) });
};
