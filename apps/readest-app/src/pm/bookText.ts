import { type BookDoc, CFI, DocumentLoader } from '@/libs/document';
import { proofreadTransformer } from '@/services/transformers/proofread';
import type { TransformContext } from '@/services/transformers/types';
import { groupSentences } from '@/services/tts/audioExport';
import { deriveDownloadChapters, type DownloadChapter } from '@/services/tts/downloadChapters';
import { TTSController } from '@/services/tts/TTSController';
import type { SectionEnumerator } from '@/services/tts/TTSDownloader';
import type { Book } from '@/types/book';
import type { SystemSettings } from '@/types/settings';
import type { AppService } from '@/types/system';
import type { FoliateView } from '@/types/view';
import { getIndexFromCfi } from '@/utils/cfi';

// A book's chapters and text as Read Aloud would speak them, without opening
// the book on screen.

// What the voice reads in one go: short enough to pause soon.
const PIECE_BYTES = 800;

export interface BookText {
  chapters: DownloadChapter[];
  // The chapter's text in pieces; a new paragraph starts on its own line.
  textOf(chapter: DownloadChapter): Promise<string[]>;
  // A sentence from where the reader stopped, to try voices with.
  sampleAt(location: string | undefined): Promise<string | null>;
}

const languageOf = (doc: BookDoc) => {
  const lang = doc.metadata?.language;
  const code = Array.isArray(lang) ? lang[0] : lang;
  try {
    return { canonical: code ? Intl.getCanonicalLocales(code)[0] : undefined, isCJK: false };
  } catch {
    return { canonical: undefined, isCJK: false };
  }
};

// How far into its section's text a location is, 0..1.
const placeInSection = async (doc: BookDoc, index: number, location: string): Promise<number> => {
  try {
    const page = await doc.sections?.[index]?.createDocument();
    const total = page?.body.textContent?.length;
    if (!page || !total) return 0;
    const parts = CFI.parse(location);
    (parts.parent ?? parts).shift();
    const here = CFI.toRange(page, parts);
    const before = page.createRange();
    before.setStart(page.body, 0);
    before.setEnd(here.startContainer, here.startOffset);
    return Math.min(1, before.toString().length / total);
  } catch {
    return 0;
  }
};

const SAMPLE_CHARS = { least: 30, most: 160 };

// The first sentence of a pleasant length at or after `from` (0..1).
export const pickSample = (sentences: string[], from: number): string | null => {
  const start = Math.min(Math.floor(sentences.length * from), Math.max(0, sentences.length - 1));
  const ordered = [...sentences.slice(start), ...sentences.slice(0, start)].map((s) => s.trim());
  return (
    ordered.find((s) => s.length >= SAMPLE_CHARS.least && s.length <= SAMPLE_CHARS.most) ??
    ordered.find((s) => s.length > SAMPLE_CHARS.most)?.slice(0, SAMPLE_CHARS.most) ??
    ordered[0] ??
    null
  );
};

export const openBookText = async (
  appService: AppService,
  book: Book,
  settings: SystemSettings,
  sectionLabel: (n: number) => string,
): Promise<BookText> => {
  const [{ file }, config] = await Promise.all([
    appService.loadBookContent(book),
    appService.loadBookConfig(book, settings),
  ]);
  if (!file) throw new Error('The book is not on this phone');
  const { book: doc } = await new DocumentLoader(file).open();
  const language = languageOf(doc);

  // Names the reader taught Read Aloud to say.
  const respell = async (ssml: string) => {
    const ctx = {
      bookKey: book.hash,
      viewSettings: { proofreadRules: [], ...config.viewSettings },
      content: ssml,
      transformers: [],
    } as unknown as TransformContext;
    return proofreadTransformer.transform(ctx, { docType: 'text/xml', onlyForTTS: true });
  };
  // Only its text pipeline is used; nothing is played and no engine starts.
  const view = { book: doc, language, tts: null } as unknown as FoliateView;
  const controller = new TTSController(appService, view, false, respell);
  controller.ttsLang = language.canonical ?? 'vi';
  controller.setSkipInlineAnnotations(config.viewSettings?.ttsSkipInlineAnnotations ?? false);
  const enumerator: SectionEnumerator = controller.getAudioExportText();

  const sectionCount = doc.sections?.length ?? 0;
  const chapters = await deriveDownloadChapters(
    doc.toc ?? [],
    async (href) => {
      try {
        const { resolveHref } = doc as BookDoc & {
          // On the book itself in foliate-js, possibly asynchronous (KF8, PDF).
          resolveHref?: (
            href: string,
          ) => Promise<{ index: number } | null> | { index: number } | null;
        };
        return (await resolveHref?.call(doc, href))?.index ?? null;
      } catch {
        return null;
      }
    },
    sectionCount,
    sectionLabel,
  );

  return {
    chapters,
    textOf: async (chapter) => {
      const sentences = [];
      for (let section = chapter.startSection; section < chapter.endSection; section++) {
        const found = await enumerator.enumerateSection(section);
        if (!found) throw new Error(`Cannot read the text of "${chapter.label}"`);
        // Paragraph numbers restart in each section.
        sentences.push(...found.map((s) => ({ ...s, label: `${section}/${s.label}` })));
      }
      return groupSentences(sentences, PIECE_BYTES).map((piece) => piece.text);
    },
    sampleAt: async (location) => {
      const index = (location && getIndexFromCfi(location)) || 0;
      const from = location ? await placeInSection(doc, index, location) : 0;
      const order = [index, ...Array.from({ length: sectionCount }, (_, i) => i)];
      for (const section of order.slice(0, 8)) {
        const found = await enumerator.enumerateSection(section);
        const sample =
          found &&
          pickSample(
            found.map((s) => s.text),
            from,
          );
        if (sample) return sample;
      }
      return null;
    },
  };
};
