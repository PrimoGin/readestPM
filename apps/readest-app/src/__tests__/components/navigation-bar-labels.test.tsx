import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';

vi.mock('@/context/EnvContext', () => ({ useEnv: () => ({ appService: { isAndroidApp: true } }) }));
vi.mock('@/hooks/useTranslation', () => ({ useTranslation: () => (text: string) => text }));
vi.mock('@/hooks/useResponsiveSize', () => ({ useResponsiveSize: (size: number) => size }));
vi.mock('@/store/readerStore', () => ({
  useReaderStore: () => ({ getViewState: () => ({ ttsEnabled: false }) }),
}));
vi.mock('@/store/sidebarStore', () => ({
  useSidebarStore: () => ({ isSideBarVisible: false, isSideBarPinned: false }),
}));

const { NavigationBar } = await import('@/app/reader/components/footerbar/NavigationBar');

const renderBar = (actionTab: string, onSetActionTab = vi.fn()) =>
  render(
    <NavigationBar
      bookKey='book'
      actionTab={actionTab}
      gridInsets={{ top: 0, right: 0, bottom: 0, left: 0 }}
      forceMobileLayout
      onSetActionTab={onSetActionTab}
    />,
  );

describe('the icon bar under the book', () => {
  afterEach(cleanup);

  test('names every button under its icon', () => {
    renderBar('');
    for (const name of ['Table of Contents', 'Color', 'Progress', 'Font', 'Listen']) {
      expect(screen.getByText(name)).toBeTruthy();
    }
  });

  test('marks only the open panel', () => {
    renderBar('font');
    expect(screen.getByLabelText('Font & Layout').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByLabelText('Color').getAttribute('aria-pressed')).toBe('false');
  });

  test('opens the panel that was tapped', () => {
    const onSetActionTab = vi.fn();
    renderBar('', onSetActionTab);
    fireEvent.click(screen.getByLabelText('Reading Progress'));
    expect(onSetActionTab).toHaveBeenCalledWith('progress');
  });
});
