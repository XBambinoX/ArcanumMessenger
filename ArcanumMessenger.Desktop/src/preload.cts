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
    showWindow: () => ipcRenderer.send("desktop:show"),
    setUnreadCount: (count: number) => ipcRenderer.send("desktop:unread", count),
    // Returns the unsubscribe function. The page gets the bare boolean,
    // never the IPC event.
    onWindowVisibility: (callback: (visible: boolean) => void) => {
        const listener = (_: unknown, visible: boolean) => callback(visible);
        ipcRenderer.on("desktop:window-visible", listener);
        return () => { ipcRenderer.removeListener("desktop:window-visible", listener); };
    },
    setup: {
        state: () => ipcRenderer.invoke("setup:state"),
        connect: (input: string, prefs: { language: string; theme: string }) =>
            ipcRenderer.invoke("setup:connect", input, prefs),
        cancel: () => ipcRenderer.send("setup:cancel"),
    },
});
