import assert from "node:assert/strict";
import { test } from "node:test";
import { parseServerOrigin, routeRequest } from "./routing.js";

const origin = "https://chat.example.org";
const route = (u: string) => routeRequest(new URL(u), origin);

test("api and hub paths go to the server", () => {
    assert.deepEqual(route(`${origin}/api/auth/refresh`), { kind: "server" });
    assert.deepEqual(route(`${origin}/hubs/chat/negotiate?x=1`), { kind: "server" });
    assert.deepEqual(route(`${origin}/api`), { kind: "server" });
});

test("other origins go to the network untouched", () => {
    assert.deepEqual(route("https://example.com/index.html"), { kind: "server" });
    assert.deepEqual(route("https://chat.example.org:8443/"), { kind: "server" });
});

test("client paths come from the bundle", () => {
    assert.deepEqual(route(`${origin}/`), { kind: "client", file: "index.html", spaFallback: true });
    assert.deepEqual(route(`${origin}/assets/index-abc.js`), { kind: "client", file: "assets/index-abc.js", spaFallback: false });
    assert.deepEqual(route(`${origin}/app`), { kind: "client", file: "app", spaFallback: true });
});

test("lookalike prefixes are not server paths", () => {
    assert.equal(route(`${origin}/apiary`).kind, "client");
    assert.equal(route(`${origin}/hubspot.js`).kind, "client");
});

test("traversal cannot leave the client root", () => {
    for (const p of ["/../../etc/passwd", "/%2e%2e/%2e%2e/etc/passwd", "/assets/..%2f..%2fsecret"]) {
        const r = route(origin + p);
        assert.equal(r.kind, "client");
        if (r.kind === "client") assert.ok(!r.file.startsWith("..") && !r.file.startsWith("/"), r.file);
    }
});

test("server origin must be plain https", () => {
    assert.equal(parseServerOrigin("https://chat.example.org/some/path"), "https://chat.example.org");
    assert.equal(parseServerOrigin("https://localhost:8443"), "https://localhost:8443");
    assert.equal(parseServerOrigin("http://chat.example.org"), null);
    assert.equal(parseServerOrigin("https://user:pw@chat.example.org"), null);
    assert.equal(parseServerOrigin("not a url"), null);
    assert.equal(parseServerOrigin(undefined), null);
});
