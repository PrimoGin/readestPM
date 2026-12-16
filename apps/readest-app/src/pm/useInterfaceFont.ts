import { useEffect } from 'react';
import { useEnv } from '@/context/EnvContext';
import { useBookProgress } from '@/store/readerProgressStore';
import { useReaderStore } from '@/store/readerStore';
import { useCustomFontStore } from '@/store/customFontStore';
import { useSettingsStore } from '@/store/settingsStore';
import { mountAdditionalFonts } from '@/styles/fonts';
import type { ViewSettings } from '@/types/book';
import { getBaseFontFamily } from '@/utils/style';
import { type Look, useLookStore } from './lookStore';
import { usePageFont } from './pageFont';

// Fonts that come with the app and have all Vietnamese letters.
export const INTERFACE_FONTS = [
  'Bitter',
  'Literata',
  'Merriweather',
  'Noto Sans',
  'Open Sans',
  'Roboto',
  'Roboto Slab',
  'Vollkorn',
];

// The `font-family` of menus and buttons; null leaves the app's own, Inter.
export const interfaceFontFamily = (
  { font, fontName }: Pick<Look, 'font' | 'fontName'>,
  seen: { family: string; setting: string } | null,
  settings: ViewSettings | undefined,
): string | null => {
  if (font === 'system') return 'system-ui, sans-serif';
  if (font === 'other') return `${JSON.stringify(fontName)}, 'Inter', sans-serif`;
  if (font !== 'reading') return null;
  const setting = settings?.defaultFont ? getBaseFontFamily(settings) : null;
  // Settings load after the first paint.
  return seen && (!setting || seen.setting === setting) ? seen.family : setting;
};

let mounted = false;

// Sets the font of everything around the book's pages.
export const useInterfaceFont = () => {
  const { envConfig, appService } = useEnv();
  const { font, fontName } = useLookStore((state) => state.look);
  const seen = usePageFont((state) => state.seen);
  const viewSettings = useSettingsStore((state) => state.settings?.globalViewSettings);
  const customFonts = useSettingsStore((state) => state.settings?.customFonts);
  const loadCustomFonts = useCustomFontStore((state) => state.loadCustomFonts);
  const family = interfaceFontFamily({ font, fontName }, seen, viewSettings);
  const needsFonts = font === 'reading' || font === 'other';

  useEffect(() => {
    const { style } = document.documentElement;
    if (family) style.setProperty('--font-sans', family);
    else style.removeProperty('--font-sans');
  }, [family]);

  useEffect(() => {
    if (!needsFonts || mounted) return;
    mounted = true;
    void mountAdditionalFonts(document);
  }, [needsFonts]);

  useEffect(() => {
    if (needsFonts && appService && customFonts?.length) void loadCustomFonts(envConfig);
  }, [needsFonts, appService, customFonts, envConfig, loadCustomFonts]);
};

// Once the page has its styles.
const SETTLE_MS = 800;

// Remembers the font of the page being read. A component of its own, as it
// renders with every page turn.
export const PageFontWatcher = ({ bookKey }: { bookKey: string }) => {
  const section = useBookProgress(bookKey)?.sectionHref;
  const see = usePageFont((state) => state.see);
  const viewSettings = useReaderStore((state) => state.getViewSettings(bookKey));
  useEffect(() => {
    if (!section || !viewSettings?.defaultFont) return;
    const timer = setTimeout(() => {
      const contents = useReaderStore.getState().getView(bookKey)?.renderer.getContents() ?? [];
      if (contents.length)
        see(
          contents.map(({ doc }) => doc),
          viewSettings,
        );
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [bookKey, section, viewSettings, see]);
  return null;
};
