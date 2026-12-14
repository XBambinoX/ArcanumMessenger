// Set by the desktop app's preload (ArcanumMessenger.Desktop/src/preload.cts)
// before any page script runs, so this is already final at import time.

export type ServerError =
    | "invalid" | "insecure" | "certificate" | "unreachable" | "not-arcanum"
    | "app-outdated" | "server-outdated";

// Where the desktop app is downloaded from - installed by hand, no updater.
export const DESKTOP_RELEASES_URL = "https://github.com/XBambinoX/ArcanumMessenger/releases/latest";

export interface ArcanumDesktop {
    platform: string;
    // The defaults the desktop app wants: what was picked on the server
    // screen, or the system language on first run. Only used while this
    // origin has nothing of its own in localStorage.
    prefs: { language: string; theme: string | null };
    changeServer(): void;
    // Only answered on the server screen (app://setup).
    setup: {
        state(): Promise<{ current: string | null; error: ServerError | null }>;
        connect(input: string, prefs: { language: string; theme: string }): Promise<{ ok: true } | { ok: false; error: ServerError }>;
        cancel(): void;
    };
}

declare global {
    interface Window {
        arcanumDesktop?: ArcanumDesktop;
    }
}

export const desktop: ArcanumDesktop | undefined = typeof window !== "undefined" ? window.arcanumDesktop : undefined;
export const isDesktop = desktop !== undefined;

// For the desktop-only look of the sign-in screens - see desktopAuth.css.
if (isDesktop) document.documentElement.dataset.desktop = "";
