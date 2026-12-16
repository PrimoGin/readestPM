// Lucian UX/UI Prompt #041 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#041
import React, { useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from '@/hooks/useTranslation';
import './pm.css';

export type PmTab = 'library' | 'voices' | 'export' | 'settings';

const TABS: PmTab[] = ['library', 'voices', 'export', 'settings'];
// The list's side padding.
const PAD = 14;

const ICONS: Record<PmTab, React.ReactNode> = {
  library: <path d='M5 4h4v16H5zM10.5 4h4v16h-4zM16.2 5.2l3.4-.8 3 15-3.4.8z' />,
  voices: <path d='M4 10v4M8 6.5v11M12 4v16M16 7.5v9M20 10v4' />,
  export: <path d='M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 20h14' />,
  settings: (
    <>
      <path d='M4 7h9M19 7h1M4 17h1M11 17h9' />
      <circle cx='16' cy='7' r='2.6' />
      <circle cx='8' cy='17' r='2.6' />
    </>
  ),
};

// The notched bar at the bottom. `marked` tabs carry a dot.
const TabBar: React.FC<{
  tab: PmTab;
  marked: PmTab[];
  bottom: number;
  onChange: (tab: PmTab) => void;
}> = ({ tab, marked, bottom, onChange }) => {
  const _ = useTranslation();
  const ref = useRef<HTMLElement>(null);
  const [width, setWidth] = useState(0);
  const labels: Record<PmTab, string> = {
    library: _('My Shelf'),
    voices: _('Reading Voices'),
    export: _('Export'),
    settings: _('Settings'),
  };

  useLayoutEffect(() => {
    const bar = ref.current;
    if (!bar) return;
    const measure = () => setWidth(bar.clientWidth);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    return () => observer.disconnect();
  }, []);

  const isRtl = typeof document !== 'undefined' && document.documentElement.dir === 'rtl';
  const index = TABS.indexOf(tab);
  const place = isRtl ? TABS.length - 1 - index : index;
  // Moved by transforms alone, so the phone's graphics chip keeps it smooth
  // while the next screen is being built.
  const x = PAD + ((width - 2 * PAD) / TABS.length) * (place + 0.5);

  return (
    <div className='pm'>
      {/* Over the screens, but under what floats on the bookshelf. */}
      <div
        className='pm-fade'
        aria-hidden='true'
        style={{ zIndex: tab === 'library' ? undefined : 43 }}
      />
      <nav
        ref={ref}
        className='pm-tabs'
        aria-label={_('Main Screens')}
        style={{ '--pm-x': `${x}px`, bottom } as React.CSSProperties}
      >
        <span className='pm-tabs-bar' aria-hidden='true'>
          <i />
        </span>
        <span className='pm-tabs-bubble' aria-hidden='true'>
          {TABS.map((name) => (
            <svg key={name} viewBox='0 0 24 24' data-on={name === tab || undefined}>
              {ICONS[name]}
            </svg>
          ))}
        </span>
        <div className='pm-tabs-list'>
          {TABS.map((name) => (
            <button
              key={name}
              type='button'
              className='pm-tab'
              aria-current={name === tab ? 'page' : undefined}
              aria-label={labels[name]}
              onClick={() => onChange(name)}
            >
              <svg viewBox='0 0 24 24' aria-hidden='true'>
                {ICONS[name]}
              </svg>
              {marked.includes(name) && name !== tab && <i className='pm-tab-dot' />}
              <b aria-hidden='true'>{labels[name]}</b>
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
};

export default TabBar;
