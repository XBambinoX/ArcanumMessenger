import {
    app, BrowserWindow, clipboard, ipcMain, Menu, safeStorage, screen, session, shell,
    type IpcMainEvent, type IpcMainInvokeEvent, type MenuItemConstructorOptions,
} from "electron";
import os from "node:os";
import path from "node:path";
import { announceNewIcon, dataHome, integrateAppImage } from "./appImage.js";
import { loadConfig, saveConfig, type DesktopConfig } from "./config.js";
import { contextMenuItems } from "./contextMenu.js";
import { forgetIdentity, loadIdentity, saveIdentity } from "./identityStore.js";
import { installInterception, isSetupUrl, registerSetupScheme, SETUP_URL } from "./interception.js";
import { parseServerOrigin } from "./routing.js";
import { checkServer, normalizeServerInput, type ServerError } from "./serverCheck.js";
import { AppTray, hasTrayHost } from "./tray.js";
import { initialBounds, MIN_SIZE, type WindowState } from "./windowState.js";
import { DEFAULT_ZOOM, isZoomLevel, stepZoom, ZOOM_LEVELS, zoomKey } from "./zoom.js";

// Wayland's app_id: what KDE/GNOME match against the installed
// arcanum-messenger.desktop to give the window its icon in the taskbar.
app.setDesktopName("arcanum-messenger.desktop");
registerSetupScheme();

// --server=https://... (or ARCANUM_SERVER) overrides the saved server for
// this run without saving it - handy for development.
const serverOverride = process.argv.find(a => a.startsWith("--server="))?.slice("--server=".length)
    ?? process.env.ARCANUM_SERVER;
const overrideOrigin = parseServerOrigin(serverOverride);

// A release build never opens a debugging port: whatever connects to it
// gets the page, keys and messages included. (--inspect and the like are
// switched off in the binary itself, by the fuses in electron-builder.yml.)
const debugSwitch = app.isPackaged
    ? ["remote-debugging-port", "remote-debugging-pipe"].find(s => app.commandLine.hasSwitch(s))
    : undefined;

if (debugSwitch) {
    console.error(`--${debugSwitch} is for development builds only`);
    app.exit(1);
} else if (serverOverride && !overrideOrigin) {
    console.error(`Not an https:// address: ${serverOverride}`);
    app.exit(1);
} else if (!app.requestSingleInstanceLock()) {
    app.quit();
} else {
    start();
}

function start() {
    // No menu bar in a release build, and with it go its shortcuts: Ctrl+R
    // would reload the messenger, Ctrl+Shift+I would open DevTools.
    // Development builds keep Electron's default menu.
    if (app.isPackaged) Menu.setApplicationMenu(null);

    const clientRoot = app.isPackaged
        ? path.join(process.resourcesPath, "client")
        : path.join(app.getAppPath(), "client");
    const configFile = path.join(app.getPath("userData"), "config.json");
    const identityFile = path.join(app.getPath("userData"), "identity");

    let config: DesktopConfig = loadConfig(configFile);
    let serverOrigin: string | null = overrideOrigin ?? config.server ?? null;
    // Why the server screen is showing, when it's because the saved server
    // didn't answer at startup.
    let startupError: ServerError | null = null;
    let mainWindow: BrowserWindow | null = null;
    let tray: AppTray | null = null;
    // Set once the user really quits (tray menu, or no tray to hide to), so
    // the window's close stops meaning "hide".
    let quitting = false;

    const fetchFromMain = (url: string, init: { signal: AbortSignal }) =>
        session.defaultSession.fetch(url, { ...init, bypassCustomProtocolHandlers: true });

    const showSetup = () => {
        setUnread(0);
        return mainWindow?.loadURL(SETUP_URL);
    };
    const showMessenger = () => serverOrigin && mainWindow?.loadURL(serverOrigin + "/");

    // IPC from the setup page only - never from the messenger, which runs
    // on whatever origin the user typed in.
    const fromSetup = (e: IpcMainEvent | IpcMainInvokeEvent) =>
        e.senderFrame !== null && e.senderFrame.parent === null && isSetupUrl(e.senderFrame.url);
    const fromMessenger = (e: IpcMainEvent | IpcMainInvokeEvent) =>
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
            ...config,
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

    // A notification was clicked: the window may be hidden in the tray,
    // where the page's own window.focus() can't reach it.
    ipcMain.on("desktop:show", e => {
        if (fromMessenger(e)) showWindow();
    });

    ipcMain.on("desktop:unread", (e, count: unknown) => {
        if (fromMessenger(e) && Number.isInteger(count) && (count as number) >= 0) setUnread(count as number);
    });

    // The language the open page shows - it can change in the messenger's
    // settings - so the tray and right-click menus speak it too.
    ipcMain.on("desktop:language", (e, language: unknown) => {
        if (!(fromSetup(e) || fromMessenger(e)) || !isAppLanguage(language) || language === config.language) return;
        config = { ...config, language };
        saveConfig(configFile, config);
        tray?.setLanguage(language);
    });

    // The unlocked E2EE identity, kept between runs (see identityStore.ts) -
    // for the messenger of the server it was unlocked on only.
    ipcMain.handle("desktop:identity-load", e =>
        fromMessenger(e) && serverOrigin ? loadIdentity(identityFile, safeStorage, serverOrigin) : null);
    ipcMain.on("desktop:identity-save", (e, identity: unknown) => {
        if (fromMessenger(e) && serverOrigin && typeof identity === "string") {
            saveIdentity(identityFile, safeStorage, serverOrigin, identity);
        }
    });
    ipcMain.on("desktop:identity-forget", e => {
        if (fromMessenger(e)) forgetIdentity(identityFile);
    });

    // Text size, from the settings' slider.
    ipcMain.handle("desktop:zoom-get", e => fromMessenger(e) ? { factor: zoom(), levels: ZOOM_LEVELS } : null);
    ipcMain.on("desktop:zoom-set", (e, factor: unknown) => {
        if (fromMessenger(e) && isZoomLevel(factor)) setZoom(factor);
    });

    const zoom = () => config.zoom ?? DEFAULT_ZOOM;

    // The whole window's zoom, kept in config.json. Chromium keeps zoom per
    // site, and the server screen and the messenger are different sites,
    // so it's also applied again on every page load.
    function setZoom(factor: number) {
        if (factor !== zoom()) {
            config = { ...config, zoom: factor };
            saveConfig(configFile, config);
        }
        mainWindow?.webContents.setZoomFactor(factor);
        // So an open settings page moves its slider along.
        mainWindow?.webContents.send("desktop:zoom", factor);
    }

    function setUnread(count: number) {
        tray?.setUnread(count);
        // The taskbar's badge, where the desktop supports it (KDE does).
        app.setBadgeCount(count);
    }

    function showWindow() {
        if (!mainWindow) return;
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
    }

    function toggleWindow() {
        if (mainWindow?.isVisible() && mainWindow.isFocused()) mainWindow.hide();
        else showWindow();
    }

    // Read synchronously by the preload on every page, so the client knows
    // its default language and theme before its first render.
    ipcMain.on("desktop:prefs", e => {
        e.returnValue = {
            language: config.language ?? systemLanguage(),
            theme: config.theme ?? null,
        };
    });

    // Starting the app again (menu, AppImage) while it sits in the tray
    // brings the window back rather than doing nothing.
    app.on("second-instance", () => showWindow());

    app.on("before-quit", () => { quitting = true; });

    app.on("window-all-closed", () => app.quit());

    app.whenReady().then(async () => {
        // Set by the AppImage runtime to the .AppImage file's own path.
        if (process.env.APPIMAGE) {
            try {
                const result = integrateAppImage(process.env.APPIMAGE, windowIcon(), dataHome(process.env, os.homedir()));
                if (result === "added" || result === "updated") announceNewIcon();
            } catch (err) {
                console.error("Could not add Arcanum to the application menu:", err);
            }
        }

        const ses = session.defaultSession;
        installInterception(ses, () => serverOrigin, clientRoot);
        // Electron's spellchecker fetches its dictionaries from Google's
        // servers - not something a private messenger should do behind
        // the user's back. Switching it off isn't enough: a dictionary is
        // fetched for every language on its list (the system's, to begin
        // with) all the same. With the list empty, nothing is.
        ses.setSpellCheckerEnabled(false);
        ses.setSpellCheckerLanguages([]);

        ses.setPermissionRequestHandler((wc, permission, callback) => {
            const allowed = ["media", "notifications", "clipboard-sanitized-write", "fullscreen"];
            callback(originOf(wc.getURL()) === serverOrigin && allowed.includes(permission));
        });

        mainWindow = createWindow(() => serverOrigin, config.window);
        mainWindow.on("closed", () => { mainWindow = null; });
        const win = mainWindow;

        // Remember the window as it's left, to open it that way next time.
        // Wayland neither tells an app where its window is nor lets it put
        // it anywhere, so there it's the size and maximized only.
        const placeable = !(process.platform === "linux" && process.env.WAYLAND_DISPLAY
            && app.commandLine.getSwitchValue("ozone-platform") !== "x11");
        let rememberTimer: NodeJS.Timeout | undefined;
        const rememberWindow = () => {
            clearTimeout(rememberTimer);
            // Minimized or a fullscreen video isn't how it should reopen.
            if (win.isDestroyed() || win.isMinimized() || win.isFullScreen()) return;
            const bounds = win.getNormalBounds();
            const state: WindowState = { width: bounds.width, height: bounds.height, maximized: win.isMaximized() };
            if (placeable) {
                state.x = bounds.x;
                state.y = bounds.y;
            }
            if (JSON.stringify(state) === JSON.stringify(config.window)) return;
            config = { ...config, window: state };
            saveConfig(configFile, config);
        };
        const rememberSoon = () => {
            clearTimeout(rememberTimer);
            rememberTimer = setTimeout(rememberWindow, 500);
        };
        win.on("resize", rememberSoon);
        win.on("move", rememberSoon);
        win.on("maximize", rememberSoon);
        win.on("unmaximize", rememberSoon);

        // Closing the window hides it to the tray: the messenger keeps its
        // connection, so messages and notifications keep coming.
        win.on("close", event => {
            rememberWindow();
            if (tray && !quitting) {
                event.preventDefault();
                win.hide();
            }
        });
        // So the client stops treating the open chat as being read the
        // moment the window goes away, not 30 s later.
        const sendVisibility = (visible: boolean) => win.webContents.send("desktop:window-visible", visible);
        win.on("hide", () => sendVisibility(false));
        win.on("minimize", () => sendVisibility(false));
        win.on("show", () => sendVisibility(true));
        win.on("restore", () => sendVisibility(true));

        // Text size from the keyboard and Ctrl + mouse wheel, as in a
        // browser. Handled before the page and the menu see the keys.
        const wc = win.webContents;
        wc.on("did-navigate", () => wc.setZoomFactor(zoom()));
        wc.on("zoom-changed", (_, direction) => setZoom(stepZoom(zoom(), direction === "in" ? 1 : -1)));
        wc.on("before-input-event", (event, input) => {
            const key = zoomKey(input);
            if (!key) return;
            event.preventDefault();
            setZoom(key === "reset" ? DEFAULT_ZOOM : stepZoom(zoom(), key === "in" ? 1 : -1));
        });

        // Right-click: Cut/Copy/Paste in text fields, Copy Link on links.
        wc.on("context-menu", (_, params) => {
            const items = contextMenuItems(params, config.language ?? systemLanguage());
            if (items.length === 0) return;
            Menu.buildFromTemplate(items.map((item): MenuItemConstructorOptions => {
                if (item === "separator") return { type: "separator" };
                if (item.action === "copyLink") return { label: item.label, click: () => clipboard.writeText(params.linkURL) };
                return { label: item.label, role: item.action, enabled: item.enabled };
            })).popup({ window: win });
        });

        if (await hasTrayHost()) {
            const trayIcons = app.isPackaged
                ? path.join(process.resourcesPath, "tray")
                : path.join(app.getAppPath(), "build", "tray");
            tray = new AppTray(trayIcons, config.language ?? systemLanguage(), toggleWindow, () => app.quit());
        }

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

function createWindow(getServerOrigin: () => string | null, state: WindowState | undefined): BrowserWindow {
    const win = new BrowserWindow({
        icon: windowIcon(),
        ...initialBounds(state, screen.getAllDisplays().map(d => d.workArea)),
        minWidth: MIN_SIZE.width,
        minHeight: MIN_SIZE.height,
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
            // Not even from code, in a release build.
            devTools: !app.isPackaged,
            // See setSpellCheckerEnabled in start().
            spellcheck: false,
            // Hidden in the tray, the page must keep its timers running at
            // full speed - throttled, SignalR's keep-alive lapses and the
            // connection drops.
            backgroundThrottling: false,
        },
    });

    win.once("ready-to-show", () => {
        if (state?.maximized) win.maximize();
        win.show();
    });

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
        if (isAppLanguage(lang)) return lang;
    }
    return "en";
}

function isAppLanguage(value: unknown): value is string {
    return value === "en" || value === "uk" || value === "de";
}

function openExternal(url: string) {
    const protocol = originOf(url) ? new URL(url).protocol : null;
    if (protocol === "https:" || protocol === "http:" || protocol === "mailto:") {
        void shell.openExternal(url);
    }
}
