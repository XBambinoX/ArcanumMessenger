import assert from "node:assert/strict";
import { test } from "node:test";
import { checkServer, normalizeServerInput } from "./serverCheck.js";

test("bare hosts become https origins", () => {
    assert.deepEqual(normalizeServerInput("chat.example.org"), { ok: true, origin: "https://chat.example.org" });
    assert.deepEqual(normalizeServerInput("  192.168.1.5:8443 "), { ok: true, origin: "https://192.168.1.5:8443" });
    assert.deepEqual(normalizeServerInput("https://chat.example.org/app?x=1"), { ok: true, origin: "https://chat.example.org" });
    assert.deepEqual(normalizeServerInput("localhost"), { ok: true, origin: "https://localhost" });
});

test("Tailscale addresses: MagicDNS name and tailnet IPs", () => {
    assert.deepEqual(normalizeServerInput("archlinux-1.tailbc59b9.ts.net"), { ok: true, origin: "https://archlinux-1.tailbc59b9.ts.net" });
    assert.deepEqual(normalizeServerInput("https://archlinux-1.tailbc59b9.ts.net/"), { ok: true, origin: "https://archlinux-1.tailbc59b9.ts.net" });
    assert.deepEqual(normalizeServerInput("100.86.102.127"), { ok: true, origin: "https://100.86.102.127" });
    assert.deepEqual(normalizeServerInput("[fd7a:115c:a1e0::9d3b:6680]"), { ok: true, origin: "https://[fd7a:115c:a1e0::9d3b:6680]" });
});

test("http and junk are refused", () => {
    assert.deepEqual(normalizeServerInput("http://chat.example.org"), { ok: false, error: "insecure" });
    assert.deepEqual(normalizeServerInput(""), { ok: false, error: "invalid" });
    assert.deepEqual(normalizeServerInput("ftp://chat.example.org"), { ok: false, error: "invalid" });
    assert.deepEqual(normalizeServerInput("https://user:pw@chat.example.org"), { ok: false, error: "invalid" });
    assert.deepEqual(normalizeServerInput("not a host"), { ok: false, error: "invalid" });
});

type Reply = { status: number; body?: unknown } | Error;
const fakeFetch = (replies: Record<string, Reply>) => async (url: string) => {
    const r = replies[new URL(url).pathname];
    if (!r) throw new Error("net::ERR_CONNECTION_REFUSED");
    if (r instanceof Error) throw r;
    return { status: r.status, json: async () => r.body };
};

const origin = "https://chat.example.org";

test("an Arcanum server passes", async () => {
    const f = fakeFetch({ "/api/server": { status: 200, body: { name: "arcanum", protocol: 1 } } });
    assert.deepEqual(await checkServer(origin, f), { ok: true, origin });
});

test("protocol versions outside what the app understands are refused", async () => {
    const newer = fakeFetch({ "/api/server": { status: 200, body: { name: "arcanum", protocol: 2 } } });
    assert.deepEqual(await checkServer(origin, newer), { ok: false, error: "app-outdated" });
    const older = fakeFetch({ "/api/server": { status: 200, body: { name: "arcanum", protocol: 0 } } });
    assert.deepEqual(await checkServer(origin, older), { ok: false, error: "server-outdated" });
    const missing = fakeFetch({ "/api/server": { status: 200, body: { name: "arcanum" } } });
    assert.deepEqual(await checkServer(origin, missing), { ok: false, error: "not-arcanum" });
});

test("a server from before /api/server passes on the legacy probe", async () => {
    const f = fakeFetch({ "/api/server": { status: 404 }, "/api/auth/me": { status: 401 } });
    assert.deepEqual(await checkServer(origin, f), { ok: true, origin });
});

test("the legacy probe passes while signed in too: it sends no cookies", async () => {
    // A signed-in session gets 200 from /api/auth/me; only a request without
    // cookies gets the 401 the probe looks for.
    const signedIn = async (url: string, init: { credentials?: string }) =>
        ({ status: new URL(url).pathname === "/api/server" ? 404 : init.credentials === "omit" ? 401 : 200, json: async () => null });
    assert.deepEqual(await checkServer(origin, signedIn), { ok: true, origin });
});

test("other https servers are not Arcanum", async () => {
    assert.deepEqual(await checkServer(origin, fakeFetch({ "/api/server": { status: 200, body: { name: "x" } } })),
        { ok: false, error: "not-arcanum" });
    assert.deepEqual(await checkServer(origin, fakeFetch({ "/api/server": { status: 404 }, "/api/auth/me": { status: 404 } })),
        { ok: false, error: "not-arcanum" });
    assert.deepEqual(await checkServer(origin, fakeFetch({ "/api/server": { status: 200, body: "<html>" } })),
        { ok: false, error: "not-arcanum" });
});

test("network failures are told apart from certificate problems", async () => {
    const cert = fakeFetch({ "/api/server": new Error("net::ERR_CERT_AUTHORITY_INVALID") });
    assert.deepEqual(await checkServer(origin, cert), { ok: false, error: "certificate" });
    const dns = fakeFetch({ "/api/server": new Error("net::ERR_NAME_NOT_RESOLVED") });
    assert.deepEqual(await checkServer(origin, dns), { ok: false, error: "unreachable" });
    const timeout = fakeFetch({ "/api/server": Object.assign(new Error("The operation timed out"), { name: "TimeoutError" }) });
    assert.deepEqual(await checkServer(origin, timeout), { ok: false, error: "unreachable" });
});
