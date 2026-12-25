import { protocol, type Session } from "electron";
import { serveClientFile } from "./clientFiles.js";
import { clientFile, routeRequest } from "./routing.js";

// The server screen: a page of the same client build (setup.html), on a
// local origin of its own, since there's no server to put it on yet.
export const SETUP_URL = "app://setup/";

export function isSetupUrl(raw: string): boolean {
    try {
        const url = new URL(raw);
        return url.protocol === "app:" && url.host === "setup";
    } catch {
        return false;
    }
}

// Has to run before the app is ready. "standard" gives app:// real origins
// and relative URLs, "secure" makes it a secure context (crypto.subtle).
export function registerSetupScheme() {
    protocol.registerSchemesAsPrivileged([
        { scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true } },
    ]);
}

// The page lives at the server's own https origin, so cookies (SameSite=Strict
// included), relative /api paths and SignalR all behave exactly as in the
// browser - but the client's code (index.html, JS, CSS) is answered from the
// copy shipped inside the app, never from the server. That's what makes the
// desktop app worth having for an E2E messenger: a compromised server can't
// hand it different crypto code. WebSockets don't pass through protocol
// handlers and go straight to the server.
//
// getServerOrigin is asked on every request, since the server can be changed
// while the app runs; null means none is chosen yet.
export function installInterception(ses: Session, getServerOrigin: () => string | null, clientRoot: string) {
    ses.protocol.handle("https", async request => {
        const origin = getServerOrigin();
        const route = origin ? routeRequest(new URL(request.url), origin) : { kind: "server" as const };
        if (route.kind === "server") {
            const response = await ses.fetch(request, { bypassCustomProtocolHandlers: true });
            // Chromium writes cookies to disk up to 30 s late. The refresh
            // token changes on every refresh and the old one stops working,
            // so a crash or power-off in those seconds would leave a dead
            // one on disk - and the next start at the sign-in screen.
            if (response.headers.has("set-cookie")) ses.cookies.flushStore().catch(() => {});
            return response;
        }
        return serveClientFile(clientRoot, route.file, route.spaFallback);
    });

    ses.protocol.handle("app", request => {
        if (!isSetupUrl(request.url)) return new Response("Not found", { status: 404 });
        const { pathname } = new URL(request.url);
        if (pathname === "/") return serveClientFile(clientRoot, "setup.html", false);
        return serveClientFile(clientRoot, clientFile(pathname).file, false);
    });
}
