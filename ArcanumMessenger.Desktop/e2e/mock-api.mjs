// A stand-in Arcanum API for e2e/session.mjs, with a session but no
// account: the refresh endpoint can be told to fail the ways the real one
// does. Like the real server, a refresh token works once - each refresh
// hands out the next one, and only the newest is accepted.
//   node mock-api.mjs <crt> <key> <https port> <control port> <public key>
// The control port (plain http, localhost) sets what the API answers:
//   GET /?refresh=502|401|rotate|grant&expired=0|1  -> { mode, hits, token }
//   502     what the proxy says while the server restarts
//   401     the session is over
//   rotate  normal: the newest token gets the next one, any other a 401
//   grant   signs in: issues a token whatever was presented, then rotate
//   expired the access token ran out, so /api/auth/me answers 401 until
//           the next successful refresh
import { readFileSync } from "node:fs";
import { createServer as createHttpServer } from "node:http";
import { createServer } from "node:https";

const [cert, key, port, controlPort, publicKey] = process.argv.slice(2);
const mode = { refresh: "401", expired: false };
const hits = {};
let issued = 0;
let token = null; // the one refresh token that works

const json = (res, status, body, headers = {}) => {
    res.writeHead(status, { "content-type": "application/json", ...headers });
    res.end(JSON.stringify(body));
};
const cookie = (req, name) => req.headers.cookie?.match(new RegExp(`(?:^|; )${name}=([^;]*)`))?.[1] ?? null;

createServer({ cert: readFileSync(cert), key: readFileSync(key) }, (req, res) => {
    const { pathname } = new URL(req.url, "https://x");
    hits[pathname] = (hits[pathname] ?? 0) + 1;
    const signedIn = token !== null && cookie(req, "access_token") === "valid" && !mode.expired;

    if (pathname === "/api/server") return json(res, 200, { name: "arcanum", protocol: 1 });
    if (pathname === "/api/auth/me") return signedIn ? json(res, 200, { success: true, userId: "u1" }) : json(res, 401, {});
    if (pathname === "/api/auth/refresh") {
        if (mode.refresh === "502") {
            res.writeHead(502, { "content-type": "text/html" });
            return res.end("<html><body>502 Bad Gateway</body></html>");
        }
        const granted = mode.refresh === "grant" || (mode.refresh === "rotate" && token !== null && cookie(req, "refresh_token") === token);
        if (!granted) {
            token = null;
            return json(res, 401, { success: false, reason: "session_expired" }, { "set-cookie": [
                "access_token=; Path=/; Secure; HttpOnly; Max-Age=0",
                "refresh_token=; Path=/; Secure; HttpOnly; Max-Age=0",
            ] });
        }
        token = `r${++issued}`;
        mode.refresh = "rotate";
        mode.expired = false;
        return json(res, 200, { success: true }, { "set-cookie": [
            "access_token=valid; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=300",
            `refresh_token=${token}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=86400`,
        ] });
    }
    if (pathname === "/api/settings/identity-keys") {
        return signedIn ? json(res, 200, { ecdhPublicKey: publicKey, wrappedEcdhPrivateKey: "unused" }) : json(res, 401, {});
    }
    // The chat list and the rest: an account with nothing in it.
    if (pathname.startsWith("/api/")) return signedIn ? json(res, 200, req.method === "GET" ? [] : {}) : json(res, 401, {});
    res.writeHead(404);
    res.end();
}).listen(Number(port), "127.0.0.1");

createHttpServer((req, res) => {
    const params = new URL(req.url, "http://x").searchParams;
    if (params.has("refresh")) mode.refresh = params.get("refresh");
    if (params.has("expired")) mode.expired = params.get("expired") === "1";
    if (params.has("reset")) for (const k of Object.keys(hits)) delete hits[k];
    json(res, 200, { mode, hits, token });
}).listen(Number(controlPort), "127.0.0.1");
