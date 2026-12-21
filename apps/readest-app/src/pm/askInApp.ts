// readestPM: who shows the app's yes/no questions in its own colors, when
// ThemedPickers is on (Android and iOS). Kept apart so services need no UI code.
let showAsk: ((message: string) => Promise<boolean>) | null = null;

export const setAskInApp = (show: typeof showAsk) => {
  showAsk = show;
};

// The app's own question in place of the system's, or null while it is off.
export const askInApp = (message: string): Promise<boolean> | null =>
  showAsk ? showAsk(message) : null;
