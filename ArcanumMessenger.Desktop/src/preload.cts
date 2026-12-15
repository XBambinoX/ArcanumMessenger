// CommonJS on purpose: sandboxed preloads can't be ES modules.
//
// The page's only window into the desktop app. Keep it to plain data and
// narrow functions - never hand the page ipcRenderer or anything Node.
// main.ts checks which page every call comes from, so the setup functions
// do nothing for the messenger and the other way round.
import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("arcanumDesktop", {
    platform: process.platform,
    prefs: ipcRenderer.sendSync("desktop:prefs") as { language: string; theme: string | null },
    changeServer: () => ipcRenderer.send("desktop:change-server"),
    // The language the page shows, for the tray and right-click menus.
    setLanguage: (language: string) => ipcRenderer.send("desktop:language", language),
    showWindow: () => ipcRenderer.send("desktop:show"),
    setUnreadCount: (count: number) => ipcRenderer.send("desktop:unread", count),
    // Returns the unsubscribe function. The page gets the bare boolean,
    // never the IPC event.
    onWindowVisibility: (callback: (visible: boolean) => void) => {
        const listener = (_: unknown, visible: boolean) => callback(visible);
        ipcRenderer.on("desktop:window-visible", listener);
        return () => { ipcRenderer.removeListener("desktop:window-visible", listener); };
    },
    // The unlocked E2EE identity, kept encrypted between runs - nothing is
    // kept without a system password store to encrypt it with.
    identity: {
        load: () => ipcRenderer.invoke("desktop:identity-load") as Promise<string | null>,
        save: (identity: string) => ipcRenderer.send("desktop:identity-save", identity),
        forget: () => ipcRenderer.send("desktop:identity-forget"),
    },
    // Text size: the window's zoom factor, one of `levels`.
    zoom: {
        get: () => ipcRenderer.invoke("desktop:zoom-get") as Promise<{ factor: number; levels: number[] } | null>,
        set: (factor: number) => ipcRenderer.send("desktop:zoom-set", factor),
        onChange: (callback: (factor: number) => void) => {
            const listener = (_: unknown, factor: number) => callback(factor);
            ipcRenderer.on("desktop:zoom", listener);
            return () => { ipcRenderer.removeListener("desktop:zoom", listener); };
        },
    },
    setup: {
        state: () => ipcRenderer.invoke("setup:state"),
        connect: (input: string, prefs: { language: string; theme: string }) =>
            ipcRenderer.invoke("setup:connect", input, prefs),
        cancel: () => ipcRenderer.send("setup:cancel"),
    },
});
