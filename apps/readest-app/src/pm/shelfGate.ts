import { create } from 'zustand';
import { isTauriAppPlatform } from '@/services/environment';
import { getOSPlatform } from '@/utils/misc';
import { markStartup } from './startupLog';

// On Android the app opens on the welcome screen (AppChooser). Building the
// bookshelf behind it took the phone about a second of busy work, right when
// the welcome screen should play, so the shelf waits until the entrance is done
// or a choice is made, and at most LONGEST_HOLD after the page starts.
const LONGEST_HOLD = 5000;

const startsHeld = () =>
  typeof navigator !== 'undefined' && isTauriAppPlatform() && getOSPlatform() === 'android';

export const useShelfGate = create<{ held: boolean; release: () => void }>((set, get) => ({
  held: startsHeld(),
  release: () => {
    if (!get().held) return;
    markStartup('bookshelf allowed');
    set({ held: false });
  },
}));

if (useShelfGate.getState().held) {
  setTimeout(() => useShelfGate.getState().release(), LONGEST_HOLD);
}
