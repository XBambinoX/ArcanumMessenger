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
    // The language this page shows, so the app's own menus (tray,
    // right-click) match it.
    setLanguage(language: string): void;
    // Brings the window up, also from the tray, where window.focus() can't.
    showWindow(): void;
    // For the tray icon's and the taskbar's badge.
    setUnreadCount(count: number): void;
    // false when the window is hidden to the tray or minimized. The page
    // keeps running then, and document.visibilityState stays "visible".
    onWindowVisibility(callback: (visible: boolean) => void): () => void;
    // The unlocked E2EE identity (sessionKeys' JSON), kept between runs
    // encrypted with the system's password store, for this server only.
    // load() gives null when none is kept or there's no password store.
    identity: {
        load(): Promise<string | null>;
        save(identity: string): void;
        forget(): void;
    };
    // Text size: the window's zoom factor, one of `levels`. Ctrl +/−/0 and
    // Ctrl + mouse wheel change it too; onChange hears about every change.
    zoom: {
        get(): Promise<{ factor: number; levels: number[] } | null>;
        set(factor: number): void;
        onChange(callback: (factor: number) => void): () => void;
    };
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
