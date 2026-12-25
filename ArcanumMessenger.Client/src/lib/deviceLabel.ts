// What the device list calls a session, from the User-Agent it signed in
// with: "Firefox · Windows", "Arcanum Desktop · Linux". null when there's
// nothing to go on. Order matters: Edge, Opera and the desktop app all say
// Chrome too, Chrome says Safari, and Android says Linux.

export interface DeviceLabel {
    name: string | null;
    mobile: boolean;
}

export function deviceLabel(userAgent: string | null): DeviceLabel {
    const ua = userAgent ?? "";
    const app =
        /Electron\//.test(ua) ? "Arcanum Desktop"
        : /Edg(e|A|iOS)?\//.test(ua) ? "Edge"
        : /OPR\/|Opera/.test(ua) ? "Opera"
        : /SamsungBrowser\//.test(ua) ? "Samsung Internet"
        : /Firefox\/|FxiOS\//.test(ua) ? "Firefox"
        : /Chrome\/|CriOS\//.test(ua) ? "Chrome"
        : /Safari\//.test(ua) ? "Safari"
        : null;
    const os =
        /iPhone/.test(ua) ? "iPhone"
        : /iPad/.test(ua) ? "iPad"
        : /Android/.test(ua) ? "Android"
        : /Windows/.test(ua) ? "Windows"
        : /Macintosh|Mac OS X/.test(ua) ? "macOS"
        : /CrOS/.test(ua) ? "ChromeOS"
        : /Linux/.test(ua) ? "Linux"
        : null;
    const parts = [app, os].filter((p) => p !== null);
    return {
        name: parts.length > 0 ? parts.join(" · ") : null,
        mobile: os === "iPhone" || os === "iPad" || os === "Android",
    };
}
