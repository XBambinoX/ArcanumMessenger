// Phase 0 spike: does serving the client from the bundle while staying on
// the server's https origin keep everything the web client relies on?
//   npm run build && npm run build:client
//   npm run spike [-- <cert.crt> <cert.key>]
// The cert must be one this machine trusts; by default it's the one the
// installer issues from its own CA (~/.arcanum/certs).
// Prints one line per check and exits 0 only if all pass.
import { app, BrowserWindow, session } from "electron";
import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { installInterception } from "../dist/interception.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2).filter(a => !a.startsWith("-") && a !== fileURLToPath(import.meta.url));
const certDir = path.join(os.homedir(), ".arcanum", "certs");
const [certPath, keyPath] = args.length >= 2
    ? args.slice(-2)
    : [path.join(certDir, "arcanum-lan.crt"), path.join(certDir, "arcanum-lan.key")];
const port = 8443;
const origin = `https://localhost:${port}`;

const server = spawn("node",
    [path.join(here, "echo-server.mjs"), certPath, keyPath, String(port)], { stdio: ["ignore", "pipe", "inherit"] });

// Each check runs in the page, so it's the renderer's view that's tested.
const checks = {
    "document comes from the bundle": async () => {
        const r = await fetch("/");
        const html = await r.text();
        return { pass: r.headers.get("x-arcanum-source") === "bundle" && !html.includes("FROM SERVER") && document.title !== "FROM SERVER", detail: document.title };
    },
    "SPA route falls back to index.html": async () => {
        const r = await fetch("/chat/123");
        return { pass: r.headers.get("x-arcanum-source") === "bundle" && (await r.text()).includes('id="root"') };
    },
    "missing asset is a 404, not html": async () => {
        const r = await fetch("/assets/nope.js");
        return { pass: r.status === 404 };
    },
    "secure context + crypto.subtle": async () => ({
        pass: isSecureContext && typeof crypto.subtle?.generateKey === "function",
    }),
    "Set-Cookie (Strict + Lax, HttpOnly) is stored and sent back": async () => {
        await fetch("/api/set-cookie", { credentials: "include" });
        const e = await (await fetch("/api/echo", { credentials: "include" })).json();
        return { pass: /strict_c=s1/.test(e.cookie) && /lax_c=l1/.test(e.cookie), detail: e.cookie };
    },
    "HttpOnly cookies hidden from JS": async () => ({ pass: !document.cookie.includes("strict_c") }),
    "status codes pass through (401 for refresh logic)": async () => {
        const r = await fetch("/api/status?code=401", { credentials: "include" });
        return { pass: r.status === 401 };
    },
    "POST with 8 MiB binary body arrives intact": async () => {
        const data = new Uint8Array(8 * 1024 * 1024);
        for (let i = 0; i < data.length; i += 65536) crypto.getRandomValues(data.subarray(i, i + 65536));
        const want = [...new Uint8Array(await crypto.subtle.digest("SHA-256", data))].map(b => b.toString(16).padStart(2, "0")).join("");
        const e = await (await fetch("/api/upload", { method: "PUT", body: data, credentials: "include" })).json();
        return { pass: e.bytes === data.length && e.sha256 === want && /strict_c/.test(e.cookie), detail: `${e.bytes} bytes` };
    },
    "FormData (multipart) upload": async () => {
        const fd = new FormData();
        fd.append("file", new Blob([new Uint8Array(300_000)]), "a.bin");
        const e = await (await fetch("/api/upload", { method: "POST", body: fd, credentials: "include" })).json();
        return { pass: e.bytes > 300_000 && e.contentType?.startsWith("multipart/form-data; boundary="), detail: e.contentType };
    },
    "WebSocket handshake carries the cookies": async () => {
        const msg = await new Promise((resolve, reject) => {
            const ws = new WebSocket(`wss://${location.host}/hubs/ws`);
            ws.onmessage = ev => resolve(JSON.parse(ev.data));
            ws.onerror = () => reject(new Error("ws error"));
            setTimeout(() => reject(new Error("ws timeout")), 5000);
        });
        return { pass: /strict_c=s1/.test(msg.cookie ?? ""), detail: msg.cookie };
    },
};

// No top-level await: Electron only emits "ready" once the ESM entry module
// has finished evaluating, so awaiting whenReady() up there deadlocks.
void main();

async function main() {
let failed = 0;
try {
    await new Promise(resolve => server.stdout.once("data", resolve));
    await app.whenReady();
    installInterception(session.defaultSession, () => origin, path.join(here, "..", "client"));
    await session.defaultSession.clearStorageData();

    const win = new BrowserWindow({ show: false, webPreferences: { contextIsolation: true, sandbox: true } });
    await win.loadURL(origin + "/");

    for (const [name, fn] of Object.entries(checks)) {
        let result;
        try {
            result = await win.webContents.executeJavaScript(`(${fn.toString()})()`);
        } catch (err) {
            result = { pass: false, detail: String(err) };
        }
        if (!result.pass) failed++;
        console.log(`${result.pass ? "PASS" : "FAIL"}  ${name}${result.detail ? `  [${result.detail}]` : ""}`);
    }
} finally {
    server.kill();
    console.log(failed ? `\n${failed} check(s) failed` : "\nall checks passed");
    app.exit(failed ? 1 : 0);
}
}
