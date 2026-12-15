import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseServerOrigin } from "./routing.js";
import { parseWindowState, type WindowState } from "./windowState.js";
import { isZoomLevel } from "./zoom.js";

// ~/.config/Arcanum Messenger/config.json
export interface DesktopConfig {
    server?: string;
    // What the user picked on the server screen, so the messenger itself
    // opens in the same language and theme - it lives on another origin
    // and can't read the server screen's localStorage. The language then
    // follows whichever page is open, for the tray and right-click menus.
    language?: string;
    theme?: string;
    // Text size, as the window's zoom factor (one of ZOOM_LEVELS).
    zoom?: number;
    window?: WindowState;
}

export function loadConfig(file: string): DesktopConfig {
    let raw: unknown;
    try {
        raw = JSON.parse(readFileSync(file, "utf8"));
    } catch {
        return {};
    }
    if (typeof raw !== "object" || raw === null) return {};

    const r = raw as Record<string, unknown>;
    const config: DesktopConfig = {};
    const server = typeof r.server === "string" ? parseServerOrigin(r.server) : null;
    if (server) config.server = server;
    if (typeof r.language === "string") config.language = r.language;
    if (typeof r.theme === "string") config.theme = r.theme;
    if (isZoomLevel(r.zoom)) config.zoom = r.zoom;
    const window = parseWindowState(r.window);
    if (window) config.window = window;
    return config;
}

export function saveConfig(file: string, config: DesktopConfig) {
    mkdirSync(path.dirname(file), { recursive: true });
    // Write-then-rename, so a crash mid-write can't leave a half file behind.
    const tmp = file + ".tmp";
    writeFileSync(tmp, JSON.stringify(config, null, 2) + "\n");
    renameSync(tmp, file);
}
