// CommonJS on purpose: sandboxed preloads can't be ES modules.
//
// The page's only window into the desktop app. Keep it to plain data and
// narrow functions - never hand the page ipcRenderer or anything Node.
import { contextBridge } from "electron";

contextBridge.exposeInMainWorld("arcanumDesktop", {
    platform: process.platform,
});
