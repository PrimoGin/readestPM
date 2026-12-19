// readestPM: no colour flashes while the app starts.
//
// Android shows the window, then an empty WebView, then the page's first paint
// before the welcome screen is ready, each in its own colour. The native side
// (BootColor.kt) paints the window and the WebView in the welcome screen's
// colour from the last start, and BOOT_SCRIPT below covers the page in the
// welcome screen's background until the welcome screen itself is on screen.

const STORE_KEY = 'pmBootBg';
const FALLBACK = '#10141b';

interface PmBoot {
  save(argb: number): void;
}

declare global {
  interface Window {
    pmBoot?: PmBoot;
  }
}

/**
 * Runs in <head> before the page draws. Android only: `window.pmBoot` exists
 * there alone. Sets `data-pm-boot` on <html>, which globals.css turns into a
 * cover; the attribute is dropped again after 4 s whatever happens, so a
 * start that never reaches the welcome screen (a book opened from another app)
 * is not held behind it.
 */
export const BOOT_SCRIPT = `(function(){try{if(!window.pmBoot)return;var d=document.documentElement,b=localStorage.getItem('${STORE_KEY}');if(!b||/[;{}<>]/.test(b))b='${FALLBACK}';var c=(b.match(/rgba?\\([^)]*\\)\\s*$/)||[b])[0];d.style.setProperty('--pm-boot',b);d.style.setProperty('--pm-boot-color',/^(#|rgb)/.test(c)?c:'${FALLBACK}');d.setAttribute('data-pm-boot','');setTimeout(function(){d.removeAttribute('data-pm-boot')},4000)}catch(e){}})();`;

const toArgb = (color: string): number | null => {
  const m = color.match(/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/);
  if (!m) return null;
  const [r, g, b] = [m[1], m[2], m[3]].map((n) => Math.min(255, Number(n)));
  return (0xff << 24) | (r! << 16) | (g! << 8) | b! | 0;
};

/** Takes the cover away now: for a first start, which shows another screen. */
export const dropBootCover = () => {
  if (typeof document !== 'undefined') document.documentElement.removeAttribute('data-pm-boot');
};

/**
 * Called once the welcome screen is drawn: keeps its background for the next
 * start, then takes the cover away on the next frame, when nothing changes
 * on screen because the welcome screen underneath has the same background.
 */
export const welcomeDrawn = (welcome: HTMLElement | null) => {
  if (welcome && typeof window !== 'undefined') {
    try {
      const style = getComputedStyle(welcome);
      const color = style.backgroundColor;
      const image = style.backgroundImage;
      const full = image && image !== 'none' ? `${image}, ${color}` : color;
      if (!/[;{}<>]/.test(full)) localStorage.setItem(STORE_KEY, full);
      const argb = toArgb(color);
      if (argb !== null) window.pmBoot?.save(argb);
    } catch {
      // A missing colour only means the next start uses the default.
    }
  }
  requestAnimationFrame(dropBootCover);
};
