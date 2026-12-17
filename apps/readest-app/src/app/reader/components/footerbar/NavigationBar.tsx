import clsx from 'clsx';
import React from 'react';
import {
  TbHeadphones as TTSIcon,
  TbList as TOCIcon,
  TbProgress as ProgressIcon,
  TbSun as ColorIcon,
  TbTypography as FontIcon,
} from 'react-icons/tb';
import { useEnv } from '@/context/EnvContext';
import { useReaderStore } from '@/store/readerStore';
import { useTranslation } from '@/hooks/useTranslation';
import { useSidebarStore } from '@/store/sidebarStore';
import { useResponsiveSize } from '@/hooks/useResponsiveSize';
import { Insets } from '@/types/misc';

interface NavigationBarProps {
  bookKey: string;
  actionTab: string;
  gridInsets: Insets;
  forceMobileLayout: boolean;
  // Keeps the row clear of iPhone Duo's side status strip (#6307).
  insetStyle?: React.CSSProperties;
  onSetActionTab: (tab: string) => void;
}

// readestPM: one set of outline icons, each with its name under it; the open
// one sits on a soft patch of the look's own color instead of turning blue.
const ACCENT = 'var(--pm-accent, var(--color-primary))';

const NavItem: React.FC<{
  label: string;
  name: string;
  icon: React.ReactNode;
  active?: boolean;
  onClick: () => void;
}> = ({ label, name, icon, active = false, onClick }) => (
  <button
    type='button'
    className={clsx(
      // The halo keeps a miss from falling through to the book (#5401).
      'touch-target flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-xl py-1.5',
      'text-[11px] leading-tight',
      !active && 'text-base-content/70',
    )}
    style={
      active
        ? { color: ACCENT, backgroundColor: `color-mix(in srgb, ${ACCENT} 14%, transparent)` }
        : undefined
    }
    title={label}
    aria-label={label}
    aria-pressed={active}
    onClick={onClick}
  >
    {icon}
    <span className='max-w-full truncate'>{name}</span>
  </button>
);

export const NavigationBar: React.FC<NavigationBarProps> = ({
  bookKey,
  actionTab,
  gridInsets,
  forceMobileLayout,
  insetStyle,
  onSetActionTab,
}) => {
  const isMobile = forceMobileLayout || window.innerWidth < 640 || window.innerHeight < 640;
  const _ = useTranslation();
  const { appService } = useEnv();
  const { getViewState } = useReaderStore();
  const { isSideBarVisible, isSideBarPinned } = useSidebarStore();

  const viewState = getViewState(bookKey);
  const iconSize = useResponsiveSize(21);
  const navPadding = isMobile ? `${gridInsets.bottom * 0.33 + 10}px` : '0px';

  return (
    <div
      className={clsx(
        'not-eink:bg-base-200 eink:bg-base-100 z-30 mt-auto flex w-full justify-between gap-1 px-3 pt-2',
        'eink:border-base-content eink:border-t',
        !forceMobileLayout && 'sm:hidden',
      )}
      style={{
        paddingBottom: appService?.isAndroidApp
          ? `calc(env(safe-area-inset-bottom) + 10px)`
          : navPadding,
        ...insetStyle,
      }}
    >
      {isSideBarVisible && isSideBarPinned ? null : (
        <NavItem
          label={_('Table of Contents')}
          name={_('Table of Contents')}
          icon={<TOCIcon size={iconSize} />}
          onClick={() => onSetActionTab('toc')}
        />
      )}
      <NavItem
        label={_('Color')}
        name={_('Color')}
        icon={<ColorIcon size={iconSize} />}
        active={actionTab === 'color'}
        onClick={() => onSetActionTab('color')}
      />
      <NavItem
        label={_('Reading Progress')}
        name={_('Progress')}
        icon={<ProgressIcon size={iconSize} />}
        active={actionTab === 'progress'}
        onClick={() => onSetActionTab('progress')}
      />
      <NavItem
        label={_('Font & Layout')}
        name={_('Font')}
        icon={<FontIcon size={iconSize} />}
        active={actionTab === 'font'}
        onClick={() => onSetActionTab('font')}
      />
      <NavItem
        label={_('Speak')}
        name={_('Listen')}
        icon={<TTSIcon size={iconSize} />}
        active={!!viewState?.ttsEnabled}
        onClick={() => onSetActionTab('tts')}
      />
    </div>
  );
};
