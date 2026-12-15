// The tray's pure parts, apart from tray.ts so tests can run without Electron.

export function trayIconFile(unread: number): string {
    if (!(unread > 0)) return "tray.png";
    if (unread > 9) return "tray-9plus.png";
    return `tray-${Math.floor(unread)}.png`;
}

const LABELS: Record<string, { open: string; quit: string }> = {
    en: { open: "Open Arcanum", quit: "Quit" },
    uk: { open: "Відкрити Arcanum", quit: "Вийти" },
    de: { open: "Arcanum öffnen", quit: "Beenden" },
};

export function trayLabels(language: string | undefined) {
    return LABELS[language ?? ""] ?? LABELS.en;
}
