import { execFile } from "node:child_process";
import path from "node:path";
import { Menu, nativeImage, Tray } from "electron";
import { trayIconFile, trayLabels } from "./trayIcons.js";

// The icon in the system tray (StatusNotifierItem - KDE's panel, and GNOME
// with the AppIndicator extension): it keeps the messenger reachable while
// its window is hidden, and shows the unread count. The badged icons are
// pre-rendered by build/make-icons.sh.

// Whether anything on this desktop shows tray icons. Without that host the
// icon would go nowhere, and hiding the window to it would lose the app -
// so then closing the window quits, as it would without a tray.
export function hasTrayHost(): Promise<boolean> {
    return new Promise(resolve => {
        execFile("dbus-send", [
            "--session", "--print-reply", "--dest=org.freedesktop.DBus", "/org/freedesktop/DBus",
            "org.freedesktop.DBus.NameHasOwner", "string:org.kde.StatusNotifierWatcher",
        ], { timeout: 2000 }, (err, stdout) => resolve(!err && /boolean true/.test(stdout)));
    });
}

export class AppTray {
    private readonly tray: Tray;
    private unread = 0;

    constructor(
        private readonly iconDir: string,
        language: string | undefined,
        private readonly onToggle: () => void,
        private readonly onQuit: () => void,
    ) {
        this.tray = new Tray(this.icon());
        this.tray.setToolTip("Arcanum Messenger");
        this.tray.on("click", onToggle);
        this.setLanguage(language);
    }

    setLanguage(language: string | undefined) {
        const labels = trayLabels(language);
        this.tray.setContextMenu(Menu.buildFromTemplate([
            { label: labels.open, click: this.onToggle },
            { type: "separator" },
            { label: labels.quit, click: this.onQuit },
        ]));
    }

    setUnread(count: number) {
        if (count === this.unread) return;
        this.unread = count;
        this.tray.setImage(this.icon());
        this.tray.setToolTip(count > 0 ? `Arcanum Messenger (${count})` : "Arcanum Messenger");
    }

    private icon() {
        return nativeImage.createFromPath(path.join(this.iconDir, trayIconFile(this.unread)));
    }
}
