// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { FontLayoutPanel } from '@/app/reader/components/footerbar/FontLayoutPanel';
import { useSettingsStore } from '@/store/settingsStore';

vi.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => (key: string) => key,
}));

vi.mock('@/context/EnvContext', () => ({
  useEnv: () => ({ envConfig: {}, appService: { isAndroidApp: false } }),
}));

vi.mock('@/helpers/settings', () => ({ saveViewSettings: vi.fn() }));

const setHoveredBookKeyMock = vi.fn();
vi.mock('@/store/readerStore', () => ({
  useReaderStore: () => ({
    getView: () => null,
    getViewSettings: () => ({
      defaultFontSize: 16,
      lineHeight: 1.6,
      marginTopPx: 44,
      gapPercent: 5,
    }),
    setHoveredBookKey: setHoveredBookKeyMock,
  }),
}));

afterEach(() => {
  cleanup();
  setHoveredBookKeyMock.mockReset();
  useSettingsStore.setState({
    requestedPanel: null,
    settingsDialogBookKey: '',
    isSettingsDialogOpen: false,
  });
});

describe('FontLayoutPanel More Settings', () => {
  it('deep-links to the Font panel and dismisses the footer bar', () => {
    render(
      <FontLayoutPanel
        bookKey='book-1'
        actionTab='font'
        bottomOffset='64px'
        marginIconSize={20}
        forceMobileLayout={false}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'More Settings' }));

    const state = useSettingsStore.getState();
    expect(state.requestedPanel).toBe('Font');
    expect(state.settingsDialogBookKey).toBe('book-1');
    expect(state.isSettingsDialogOpen).toBe(true);
    // The footer bar is tied to hoveredBookKey; leaving it set would strand the
    // bar behind the dialog, which is why the header button used to clear it.
    expect(setHoveredBookKeyMock).toHaveBeenCalledWith('');
  });
});

describe('FontLayoutPanel steppers', () => {
  const renderPanel = () =>
    render(
      <FontLayoutPanel
        bookKey='book-1'
        actionTab='font'
        bottomOffset='64px'
        marginIconSize={20}
        forceMobileLayout={false}
      />,
    );

  it('shows each setting as a number between minus and plus', () => {
    renderPanel();
    const size = screen.getByRole('group', { name: 'Font Size' });
    expect(size.textContent).toContain('16');
    expect(screen.getByRole('group', { name: 'Line Spacing' }).textContent).toContain('1.6');
    expect(screen.getByRole('group', { name: 'Page Margin' }).textContent).toContain('5');
  });

  it('changes the font size one step per tap', async () => {
    const { saveViewSettings } = await import('@/helpers/settings');
    renderPanel();
    const size = screen.getByRole('group', { name: 'Font Size' });
    fireEvent.click(within(size).getByRole('button', { name: 'Increase' }));
    expect(size.textContent).toContain('17');
    expect(saveViewSettings).toHaveBeenCalledWith({}, 'book-1', 'defaultFontSize', 17);
  });

  it('changes the line spacing by a tenth with no rounding drift', async () => {
    const { saveViewSettings } = await import('@/helpers/settings');
    renderPanel();
    const spacing = screen.getByRole('group', { name: 'Line Spacing' });
    fireEvent.click(within(spacing).getByRole('button', { name: 'Decrease' }));
    expect(spacing.textContent).toContain('1.5');
    expect(saveViewSettings).toHaveBeenCalledWith({}, 'book-1', 'lineHeight', 1.5);
  });
});
