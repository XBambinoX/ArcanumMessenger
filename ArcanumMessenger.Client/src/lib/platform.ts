// Set by the desktop app's preload (ArcanumMessenger.Desktop/src/preload.cts)
// before any page script runs, so this is already final at import time.
declare global {
    interface Window {
        arcanumDesktop?: { platform: string };
    }
}

export const isDesktop = typeof window !== "undefined" && window.arcanumDesktop !== undefined;
