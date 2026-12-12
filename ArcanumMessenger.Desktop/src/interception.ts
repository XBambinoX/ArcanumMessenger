import type { Session } from "electron";
import { serveClientFile } from "./clientFiles.js";
import { routeRequest } from "./routing.js";

// The page lives at the server's own https origin, so cookies (SameSite=Strict
// included), relative /api paths and SignalR all behave exactly as in the
// browser - but the client's code (index.html, JS, CSS) is answered from the
// copy shipped inside the app, never from the server. That's what makes the
// desktop app worth having for an E2E messenger: a compromised server can't
// hand it different crypto code. WebSockets don't pass through protocol
// handlers and go straight to the server.
export function installInterception(ses: Session, serverOrigin: string, clientRoot: string) {
    ses.protocol.handle("https", request => {
        const route = routeRequest(new URL(request.url), serverOrigin);
        if (route.kind === "server") {
            return ses.fetch(request, { bypassCustomProtocolHandlers: true });
        }
        return serveClientFile(clientRoot, route.file, route.spaFallback);
    });
}
