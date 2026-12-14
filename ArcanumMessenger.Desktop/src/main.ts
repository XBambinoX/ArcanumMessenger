import { app, BrowserWindow, ipcMain, session, shell, type IpcMainEvent, type IpcMainInvokeEvent } from "electron";
import os from "node:os";
import path from "node:path";
import { dataHome, integrateAppImage } from "./appImage.js";
import { loadConfig, saveConfig, type DesktopConfig } from "./config.js";
import { installInterception, isSetupUrl, registerSetupScheme, SETUP_URL } from "./interception.js";
import { parseServerOrigin } from "./routing.js";
import { checkServer, normalizeServerInput, type ServerError } from "./serverCheck.js";

// Wayland's app_id: what KDE/GNOME match against the installed
// arcanum-messenger.desktop to give the window its icon in the taskbar.
app.setDesktopName("arcanum-messenger.desktop");
registerSetupScheme();

// --server=https://... (or ARCANUM_SERVER) overrides the saved server for
// this run without saving it - handy for development.
const serverOverride = process.argv.find(a => a.startsWith("--server="))?.slice("--server=".length)
    ?? process.env.ARCANUM_SERVER;
const overrideOrigin = parseServerOrigin(serverOverride);

if (serverOverride && !overrideOrigin) {
    console.error(`Not an https:// address: ${serverOverride}`);
    app.exit(1);
} else if (!app.requestSingleInstanceLock()) {
    app.quit();
} else {
    start();
}

function start() {
    const clientRoot = app.isPackaged
        ? path.join(process.resourcesPath, "client")
        : path.join(app.getAppPath(), "client");
    const configFile = path.join(app.getPath("userData"), "config.json");

    let config: DesktopConfig = loadConfig(configFile);
    let serverOrigin: string | null = overrideOrigin ?? config.server ?? null;
    // Why the server screen is showing, when it's because the saved server
    // didn't answer at startup.
    let startupError: ServerError | null = null;
    let mainWindow: BrowserWindow | null = null;

    const fetchFromMain = (url: string, init: { signal: AbortSignal }) =>
        session.defaultSession.fetch(url, { ...init, bypassCustomProtocolHandlers: true });

    const showSetup = () => mainWindow?.loadURL(SETUP_URL);
    const showMessenger = () => serverOrigin && mainWindow?.loadURL(serverOrigin + "/");

    // IPC from the setup page only - never from the messenger, which runs
    // on whatever origin the user typed in.
    const fromSetup = (e: IpcMainEvent | IpcMainInvokeEvent) =>
        e.senderFrame !== null && e.senderFrame.parent === null && isSetupUrl(e.senderFrame.url);
    const fromMessenger = (e: IpcMainEvent) =>
        serverOrigin !== null && e.senderFrame !== null && e.senderFrame.parent === null
        && originOf(e.senderFrame.url) === serverOrigin;

    ipcMain.handle("setup:state", e => {
        if (!fromSetup(e)) return null;
        return { current: serverOrigin, error: startupError };
    });

    ipcMain.handle("setup:connect", async (e, input: unknown, prefs: unknown) => {
        if (!fromSetup(e) || typeof input !== "string") return { ok: false, error: "invalid" };
        const normalized = normalizeServerInput(input);
        if (!normalized.ok) return normalized;
        const result = await checkServer(normalized.origin, fetchFromMain);
        if (!result.ok) return result;

        const p = (typeof prefs === "object" && prefs !== null ? prefs : {}) as Record<string, unknown>;
        config = {
            server: result.origin,
            language: typeof p.language === "string" ? p.language : config.language,
            theme: typeof p.theme === "string" ? p.theme : config.theme,
        };
        saveConfig(configFile, config);
        serverOrigin = result.origin;
        startupError = null;
        showMessenger();
        return { ok: true };
    });

    ipcMain.on("setup:cancel", e => {
        if (fromSetup(e)) showMessenger();
    });

    ipcMain.on("desktop:change-server", e => {
        if (fromMessenger(e)) showSetup();
    });

    // Read synchronously by the preload on every page, so the client knows
    // its default language and theme before its first render.
    ipcMain.on("desktop:prefs", e => {
        e.returnValue = {
            language: config.language ?? systemLanguage(),
            theme: config.theme ?? null,
        };
    });

    app.on("second-instance", () => {
        if (!mainWindow) return;
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.focus();
    });

    app.on("window-all-closed", () => app.quit());

    app.whenReady().then(async () => {
        // Set by the AppImage runtime to the .AppImage file's own path.
        if (process.env.APPIMAGE) {
            try {
                integrateAppImage(process.env.APPIMAGE, windowIcon(), dataHome(process.env, os.homedir()));
            } catch (err) {
                console.error("Could not add Arcanum to the application menu:", err);
            }
        }

        const ses = session.defaultSession;
        installInterception(ses, () => serverOrigin, clientRoot);

        ses.setPermissionRequestHandler((wc, permission, callback) => {
            const allowed = ["media", "notifications", "clipboard-sanitized-write", "fullscreen"];
            callback(originOf(wc.getURL()) === serverOrigin && allowed.includes(permission));
        });

        mainWindow = createWindow(() => serverOrigin);
        mainWindow.on("closed", () => { mainWindow = null; });

        if (!serverOrigin) {
            showSetup();
            return;
        }
        // Better the server screen with "can't reach chat.example.org" than
        // the messenger failing request by request.
        const check = await checkServer(serverOrigin, fetchFromMain, 5000);
        if (check.ok) {
            showMessenger();
        } else {
            startupError = check.error;
            showSetup();
        }
    });
}

function windowIcon(): string {
    return app.isPackaged
        ? path.join(process.resourcesPath, "icon.png")
        : path.join(app.getAppPath(), "build", "icons", "512x512.png");
}

function createWindow(getServerOrigin: () => string | null): BrowserWindow {
    const win = new BrowserWindow({
        icon: windowIcon(),
        width: 1280,
        height: 820,
        minWidth: 420,
        minHeight: 560,
        title: "Arcanum Messenger",
        show: false,
        autoHideMenuBar: true,
        backgroundColor: "#0d0b1e",
        webPreferences: {
            contextIsolation: true,
            sandbox: true,
            nodeIntegration: false,
            webviewTag: false,
            preload: path.join(import.meta.dirname, "preload.cjs"),
        },
    });

    win.once("ready-to-show", () => win.show());

    // The page itself may only move around inside the messenger; switching
    // between it and the server screen is done from here with loadURL,
    // which doesn't pass through will-navigate. Any other link opens in
    // the system browser.
    win.webContents.on("will-navigate", (event, url) => {
        const origin = getServerOrigin();
        if (origin && originOf(url) === origin) return;
        event.preventDefault();
        openExternal(url);
    });
    win.webContents.setWindowOpenHandler(({ url }) => {
        openExternal(url);
        return { action: "deny" };
    });

    return win;
}

function originOf(url: string): string | null {
    try {
        return new URL(url).origin;
    } catch {
        return null;
    }
}

// First run only: until the user picks one, match the system's language
// if the client has it.
function systemLanguage(): string {
    for (const tag of app.getPreferredSystemLanguages()) {
        const lang = tag.slice(0, 2).toLowerCase();
        if (lang === "uk" || lang === "de" || lang === "en") return lang;
    }
    return "en";
}

function openExternal(url: string) {
    const protocol = originOf(url) ? new URL(url).protocol : null;
    if (protocol === "https:" || protocol === "http:" || protocol === "mailto:") {
        void shell.openExternal(url);
    }
}
