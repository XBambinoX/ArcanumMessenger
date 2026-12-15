import path from "node:path";

// Paths the server answers itself - mirrors the proxied locations in
// ArcanumMessenger.Client/nginx/nginx.conf. Everything else on the server's
// origin is the web client, which the desktop app serves from its own
// bundled copy instead of downloading it.
const SERVER_PATH_PREFIXES = ["/api/", "/hubs/"];

export type Route =
    | { kind: "server" }
    | { kind: "client"; file: string; spaFallback: boolean };

export function routeRequest(url: URL, serverOrigin: string): Route {
    if (url.origin !== serverOrigin) return { kind: "server" };

    const pathname = url.pathname;
    if (SERVER_PATH_PREFIXES.some(p => pathname.startsWith(p) || pathname === p.slice(0, -1))) {
        return { kind: "server" };
    }

    return { kind: "client", ...clientFile(pathname) };
}

// A request path -> the file in the client build that answers it.
export function clientFile(pathname: string): { file: string; spaFallback: boolean } {
    let decoded: string;
    try {
        decoded = decodeURIComponent(pathname);
    } catch {
        return { file: "index.html", spaFallback: true };
    }

    // Normalising against "/" can never climb above it, so the result is
    // always inside the client root - clientFiles.ts checks again anyway.
    const file = path.posix.normalize("/" + decoded).slice(1);

    if (file === "" || decoded.includes("\0")) {
        return { file: "index.html", spaFallback: true };
    }

    // Like nginx's try_files: a path without an extension is a
    // react-router route (/app, /chat/123), so it gets index.html when
    // there's no such file.
    return { file, spaFallback: path.posix.extname(file) === "" };
}

export function parseServerOrigin(raw: string | undefined): string | null {
    if (!raw) return null;
    let url: URL;
    try {
        url = new URL(raw);
    } catch {
        return null;
    }
    // crypto.subtle needs a secure context, and the auth cookies are Secure.
    if (url.protocol !== "https:") return null;
    if (url.username || url.password) return null;
    return url.origin;
}
