import { app, BrowserWindow, session, shell } from "electron";
import path from "node:path";
import { installInterception } from "./interception.js";
import { parseServerOrigin } from "./routing.js";

// Wayland's app_id: what KDE/GNOME match against the installed
// arcanum-messenger.desktop to give the window its icon in the taskbar.
app.setDesktopName("arcanum-messenger.desktop");

// Phase 0: the server comes from --server=https://... or ARCANUM_SERVER.
// A first-run screen for it is phase 1.
const serverArg = process.argv.find(a => a.startsWith("--server="))?.slice("--server=".length);
const serverOrigin = parseServerOrigin(serverArg ?? process.env.ARCANUM_SERVER);

if (!serverOrigin) {
    console.error("Usage: arcanum-messenger --server=https://your-server (or set ARCANUM_SERVER)");
    app.exit(1);
} else if (!app.requestSingleInstanceLock()) {
    app.quit();
} else {
    start(serverOrigin);
}

function start(origin: string) {
    const clientRoot = app.isPackaged
        ? path.join(process.resourcesPath, "client")
        : path.join(app.getAppPath(), "client");

    let mainWindow: BrowserWindow | null = null;

    app.on("second-instance", () => {
        if (!mainWindow) return;
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.focus();
    });

    app.on("window-all-closed", () => app.quit());

    app.whenReady().then(() => {
        const ses = session.defaultSession;
        installInterception(ses, origin, clientRoot);

        ses.setPermissionRequestHandler((wc, permission, callback) => {
            const allowed = ["media", "notifications", "clipboard-sanitized-write", "fullscreen"];
            callback(new URL(wc.getURL()).origin === origin && allowed.includes(permission));
        });

        mainWindow = createWindow(origin);
        mainWindow.on("closed", () => { mainWindow = null; });
    });
}

function createWindow(origin: string): BrowserWindow {
    const icon = app.isPackaged
        ? path.join(process.resourcesPath, "icon.png")
        : path.join(app.getAppPath(), "build", "icons", "512x512.png");

    const win = new BrowserWindow({
        icon,
        width: 1280,
        height: 820,
        minWidth: 420,
        minHeight: 560,
        title: "Arcanum Messenger",
        show: false,
        autoHideMenuBar: true,
        webPreferences: {
            contextIsolation: true,
            sandbox: true,
            nodeIntegration: false,
            webviewTag: false,
            preload: path.join(import.meta.dirname, "preload.cjs"),
        },
    });

    win.once("ready-to-show", () => win.show());

    // The window only ever shows the messenger; any other link opens in
    // the system browser.
    win.webContents.on("will-navigate", (event, url) => {
        if (new URL(url).origin === origin) return;
        event.preventDefault();
        openExternal(url);
    });
    win.webContents.setWindowOpenHandler(({ url }) => {
        openExternal(url);
        return { action: "deny" };
    });

    win.loadURL(origin + "/");
    return win;
}

function openExternal(url: string) {
    const protocol = new URL(url).protocol;
    if (protocol === "https:" || protocol === "http:" || protocol === "mailto:") {
        void shell.openExternal(url);
    }
}
