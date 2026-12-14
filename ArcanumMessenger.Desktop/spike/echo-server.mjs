// A stand-in for the real server, for spike/run.mjs: it reports back
// exactly what arrived (cookies, body bytes, WebSocket handshake), which
// the real API can't do without an account.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "node:https";

// protocol (optional): answer /api/server as an Arcanum server speaking
// that protocol - e2e/run.mjs uses it for the "update the app" screen.
const [certPath, keyPath, port, protocol] = process.argv.slice(2);

const json = (res, status, body) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(body));
};

const server = createServer({ cert: readFileSync(certPath), key: readFileSync(keyPath) }, (req, res) => {
    const url = new URL(req.url, "https://x");
    const cookie = req.headers.cookie ?? null;

    if (url.pathname === "/api/server" && protocol) {
        return json(res, 200, { name: "arcanum", protocol: Number(protocol) });
    }
    if (url.pathname === "/api/set-cookie") {
        res.setHeader("set-cookie", [
            "strict_c=s1; Path=/; Secure; HttpOnly; SameSite=Strict",
            "lax_c=l1; Path=/; Secure; HttpOnly; SameSite=Lax",
        ]);
        return json(res, 200, { ok: true });
    }
    if (url.pathname === "/api/echo") {
        return json(res, 200, { method: req.method, cookie, origin: req.headers.origin ?? null });
    }
    if (url.pathname === "/api/status") {
        return json(res, Number(url.searchParams.get("code")), { cookie });
    }
    if (url.pathname === "/api/upload") {
        const hash = createHash("sha256");
        let bytes = 0;
        req.on("data", chunk => { bytes += chunk.length; hash.update(chunk); });
        req.on("end", () => json(res, 200, {
            bytes, sha256: hash.digest("hex"), cookie, contentType: req.headers["content-type"] ?? null,
        }));
        return;
    }
    // Anything else: if the app ever shows this, the bundle wasn't used.
    res.writeHead(200, { "content-type": "text/html" });
    res.end("<!doctype html><title>FROM SERVER</title>FROM SERVER");
});

// Bare-minimum WebSocket handshake: accept, send one text frame with the
// Cookie header the upgrade request carried, close.
server.on("upgrade", (req, socket) => {
    const accept = createHash("sha1")
        .update(req.headers["sec-websocket-key"] + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11")
        .digest("base64");
    socket.write(
        "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n" +
        `Sec-WebSocket-Accept: ${accept}\r\n\r\n`,
    );
    const payload = Buffer.from(JSON.stringify({ cookie: req.headers.cookie ?? null }));
    socket.end(Buffer.concat([Buffer.from([0x81, payload.length]), payload]));
});

server.listen(Number(port), "127.0.0.1", () => console.log(`echo server on ${port}`));
