// Everything the server screen can tell the user about an address. The
// renderer turns these into translated messages.
export type ServerError =
    | "invalid"       // not an address at all
    | "insecure"      // http:// - the app needs https
    | "certificate"   // https, but this machine doesn't trust the certificate
    | "unreachable"   // DNS, refused, timeout, offline
    | "not-arcanum"   // something answered, but not Arcanum
    | "app-outdated"  // the server speaks a newer protocol than this app
    | "server-outdated"; // ...or an older one

// The API protocol versions the bundled client understands - see
// ArcanumMessenger.Api/Controllers/ServerController.cs. When the server
// bumps its Protocol, the client is changed to match and this range moves
// (or widens, if the client keeps working with the old one too).
export const SUPPORTED_PROTOCOLS = { min: 1, max: 1 };

// Servers from before /api/server existed: what they speak is protocol 1.
const LEGACY_PROTOCOL = 1;

export type CheckResult = { ok: true; origin: string } | { ok: false; error: ServerError };

// "chat.example.org", "192.168.1.5:8443", "https://chat.example.org/app" ->
// "https://chat.example.org". A bare host means https; http:// is refused
// rather than quietly upgraded, so it's clear what's going on.
export function normalizeServerInput(input: string): CheckResult {
    const text = input.trim();
    if (!text) return { ok: false, error: "invalid" };

    const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : "https://" + text;
    let url: URL;
    try {
        url = new URL(withScheme);
    } catch {
        return { ok: false, error: "invalid" };
    }
    if (url.protocol === "http:") return { ok: false, error: "insecure" };
    if (url.protocol !== "https:" || !url.hostname || url.username || url.password) {
        return { ok: false, error: "invalid" };
    }
    return { ok: true, origin: url.origin };
}

// The check goes without cookies: what a server is mustn't depend on
// whether this app is signed in to it.
type Fetch = (url: string, init: { credentials: "omit"; signal: AbortSignal }) => Promise<{ status: number; json(): Promise<unknown> }>;

export async function checkServer(origin: string, fetch: Fetch, timeoutMs = 8000): Promise<CheckResult> {
    let res;
    try {
        res = await fetch(origin + "/api/server", { credentials: "omit", signal: AbortSignal.timeout(timeoutMs) });
    } catch (err) {
        return { ok: false, error: classifyNetworkError(err) };
    }

    if (res.status === 200) {
        const body = await res.json().catch(() => null) as { name?: unknown; protocol?: unknown } | null;
        if (body?.name !== "arcanum" || !Number.isInteger(body.protocol)) return { ok: false, error: "not-arcanum" };
        return checkProtocol(origin, body.protocol as number);
    }

    // Servers from before /api/server existed. /api/auth/me answering 401
    // isn't proof, but it's the best those can offer - drop this once every
    // released server has /api/server.
    if (res.status === 404) {
        try {
            const legacy = await fetch(origin + "/api/auth/me", { credentials: "omit", signal: AbortSignal.timeout(timeoutMs) });
            if (legacy.status === 401) return checkProtocol(origin, LEGACY_PROTOCOL);
        } catch (err) {
            return { ok: false, error: classifyNetworkError(err) };
        }
    }
    return { ok: false, error: "not-arcanum" };
}

function checkProtocol(origin: string, protocol: number): CheckResult {
    if (protocol > SUPPORTED_PROTOCOLS.max) return { ok: false, error: "app-outdated" };
    if (protocol < SUPPORTED_PROTOCOLS.min) return { ok: false, error: "server-outdated" };
    return { ok: true, origin };
}

// Electron's net.fetch rejects with Chromium's net error name in the
// message, e.g. "net::ERR_CERT_AUTHORITY_INVALID".
export function classifyNetworkError(err: unknown): ServerError {
    const message = err instanceof Error ? err.message : String(err);
    if (/ERR_CERT_|ERR_SSL_|ERR_BAD_SSL_|ERR_CERTIFICATE_/.test(message)) return "certificate";
    return "unreachable";
}
