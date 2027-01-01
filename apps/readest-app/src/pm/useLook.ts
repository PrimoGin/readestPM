import { useEffect } from 'react';
import { useEnv } from '@/context/EnvContext';
import { useThemeStore } from '@/store/themeStore';
import { setAppIcon } from '@/utils/bridge';
import { type Bird, BIRD_SETS, shadesOf, themeNameOf } from './birds';
import { PAPER_SHADES, paperTheme } from './paper';
import { isNight, type Look, useLookStore } from './lookStore';

const ICONS: Record<Bird, string> = {
  bunting: 'Bunting',
  kingfisher: 'Kingfisher',
  swallow: 'Swallow',
};

export const iconBirdOf = ({ iconFollows, bird }: Look): Bird => (iconFollows ? bird : 'bunting');

// How often the night hours are looked at.
const CHECK_MS = 30_000;

const themeModeOf = ({ night, nightFrom, nightTo }: Look) => {
  if (night === 'system') return 'auto' as const;
  const dark = night === 'on' || (night === 'hours' && isNight(nightFrom, nightTo, new Date()));
  return dark ? ('dark' as const) : ('light' as const);
};

// Paints the library in the chosen look, for as long as it is on screen. Only
// the library's theme is written: the reading screen keeps its own.
export const useLook = () => {
  const { appService } = useEnv();
  const look = useLookStore((state) => state.look);
  const isDarkMode = useThemeStore((state) => state.isDarkMode);
  const { bird, ground, accent, textSize, eink, paper } = look;
  // What is on screen: the library menu's light/dark button changes only that.
  const shownPaper = isDarkMode ? 'dark' : paper === 'dark' ? 'gray' : paper;

  useEffect(() => {
    const apply = () => {
      const { libraryThemeMode, libraryThemeColor, setScopedThemeMode, setScopedThemeColor } =
        useThemeStore.getState();
      const worn = eink ? paperTheme(paper) : null;
      const color = worn?.color ?? themeNameOf(bird, ground);
      if (libraryThemeColor !== color) setScopedThemeColor('library', color);
      const mode = worn?.mode ?? themeModeOf(look);
      if (libraryThemeMode !== mode) setScopedThemeMode('library', mode);
    };
    apply();
    if (eink || look.night !== 'hours') return;
    const timer = setInterval(apply, CHECK_MS);
    // The timer sleeps with the app.
    document.addEventListener('visibilitychange', apply);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', apply);
    };
  }, [look, bird, ground, eink, paper]);

  useEffect(() => {
    const shades = eink ? PAPER_SHADES[shownPaper] : shadesOf(bird, ground, isDarkMode);
    const main = shades.accents[accent] ?? shades.accents[0];
    const set = eink
      ? {
          fill: shownPaper === 'dark' ? shades.control : main,
          panel: shades.control,
          onPanel: shades.ink,
          warm: shades.ink,
          male: shades.control,
          female: shades.track,
        }
      : {
          ...BIRD_SETS[bird],
          fill: BIRD_SETS[bird].light.accents[accent] ?? BIRD_SETS[bird].light.accents[0],
        };
    const root = document.documentElement;
    const values: Record<string, string> = {
      '--pm-surface': shades.surface,
      '--pm-control': shades.control,
      '--pm-track': shades.track,
      '--pm-soft': shades.softInk,
      '--pm-faint': shades.faintInk,
      '--pm-line': shades.line,
      '--pm-accent': main,
      '--pm-on-accent': shades.onAccent,
      // Under white text, so never a light one.
      '--pm-fill': set.fill,
      '--pm-panel': set.panel,
      '--pm-on-panel': set.onPanel,
      '--pm-warm': set.warm,
      '--pm-male': set.male,
      '--pm-female': set.female,
      '--color-primary': main,
      '--color-primary-content': shades.onAccent,
    };
    for (const [name, value] of Object.entries(values)) root.style.setProperty(name, value);
    root.dataset['pmText'] = textSize;
    return () => {
      for (const name of Object.keys(values)) root.style.removeProperty(name);
      delete root.dataset['pmText'];
    };
  }, [bird, ground, accent, textSize, isDarkMode, eink, shownPaper]);

  const icon = iconBirdOf(look);
  useEffect(() => {
    if (!appService?.isAndroidApp && !appService?.isIOSApp) return;
    setAppIcon({ name: ICONS[icon] }).catch((error) => {
      console.warn('The launcher icon did not change', error);
    });
  }, [appService, icon]);
};
