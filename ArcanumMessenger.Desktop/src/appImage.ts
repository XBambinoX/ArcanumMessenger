import { execFile } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";

// An AppImage is one file the user downloaded somewhere, so nothing puts it
// in the application menu. Like Telegram Desktop's own binary, the app adds
// itself there on every start - which also fixes the entry up when the
// AppImage was moved or replaced by a newer one. The .deb and .rpm install
// a system-wide entry of their own and don't come through here.

const DESKTOP_FILE = "arcanum-messenger.desktop";
const ICON_NAME = "arcanum-messenger";
// Marks the entry as written by us, so it's never mixed up with one the
// user wrote or edited themselves.
const MARKER = "X-Arcanum-AppImage=true";

export function desktopEntry(appImagePath: string): string {
    return [
        "[Desktop Entry]",
        "Type=Application",
        "Name=Arcanum Messenger",
        "Comment=End-to-end encrypted messenger",
        `Exec=${quoteExec(appImagePath)} %U`,
        `Icon=${ICON_NAME}`,
        "Terminal=false",
        "Categories=Network;InstantMessaging;",
        "StartupWMClass=Arcanum Messenger",
        MARKER,
        "",
    ].join("\n");
}

// Desktop Entry spec, "The Exec key": an argument with spaces goes in double
// quotes, inside which ", `, $ and \ are backslash-escaped - and the whole
// value is a string-type value, so each of those backslashes is escaped
// once more. A literal % is written %%.
export function quoteExec(arg: string): string {
    const quoted = '"' + arg.replace(/["`$\\]/g, c => "\\" + c) + '"';
    return quoted.replace(/\\/g, "\\\\").replace(/%/g, "%%");
}

export type IntegrateResult = "added" | "updated" | "unchanged" | "not-ours";

export function integrateAppImage(appImagePath: string, iconPath: string, dataHome: string): IntegrateResult {
    const appsDir = path.join(dataHome, "applications");
    const entryFile = path.join(appsDir, DESKTOP_FILE);
    const wanted = desktopEntry(appImagePath);

    let existing: string | null = null;
    try {
        existing = readFileSync(entryFile, "utf8");
    } catch { /* not there yet */ }

    if (existing !== null && !existing.includes(MARKER)) return "not-ours";
    if (existing === wanted) return "unchanged";

    const iconDir = path.join(dataHome, "icons", "hicolor", "512x512", "apps");
    mkdirSync(iconDir, { recursive: true });
    copyFileSync(iconPath, path.join(iconDir, ICON_NAME + ".png"));

    mkdirSync(appsDir, { recursive: true });
    const tmp = entryFile + ".tmp";
    writeFileSync(tmp, wanted, { mode: 0o644 });
    renameSync(tmp, entryFile);
    return existing === null ? "added" : "updated";
}

// KWin and the Plasma panel remember icon lookups for as long as they run,
// misses included: a window opened after the icon was installed would get
// the grey "unknown" icon until the next login. This is KDE's own "icons
// changed" broadcast; on other desktops nobody listens and nothing happens.
export function announceNewIcon() {
    execFile("dbus-send", ["--session", "--type=signal", "/KIconLoader", "org.kde.KIconLoader.iconChanged", "int32:0"],
        () => { /* no D-Bus, no KDE: nothing to tell */ });
}

// $XDG_DATA_HOME, or ~/.local/share when it's unset or not absolute.
export function dataHome(env: NodeJS.ProcessEnv, home: string): string {
    const xdg = env.XDG_DATA_HOME;
    return xdg && path.isAbsolute(xdg) ? xdg : path.join(home, ".local", "share");
}
