// End-to-end check of the real app (dist/main.js), driven over the Chrome
// DevTools Protocol, with a throwaway profile:
//   npm run build:client && npm run e2e
// Needs an Arcanum server at E2E_SERVER (default https://localhost) that
// this machine trusts. The tray checks need a desktop with a tray (KDE) and
// are skipped without one. Prints one line per check; exits 0 if all pass.
import { execFile, execFileSync, spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const server = process.env.E2E_SERVER ?? "https://localhost";
const serverHost = new URL(server).host;
const electron = path.join(root, "node_modules", ".bin", "electron");
const port = 9333;     // the page, over Chrome's DevTools protocol
const mainPort = 9334; // the main process, over Node's inspector

if (!existsSync(path.join(root, "client", "setup.html"))) {
    console.error("No client build - run npm run build:client first");
    process.exit(1);
}

const tmp = mkdtempSync(path.join(os.tmpdir(), "arcanum-e2e-"));
const userData = path.join(tmp, "profile");
const sleep = ms => new Promise(r => setTimeout(r, ms));
let failed = 0;
const report = (name, ok, detail = "") => {
    if (!ok) failed++;
    console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  [${detail}]` : ""}`);
};
const skip = (name, why) => console.log(`SKIP  ${name}  [${why}]`);

// ── test servers ──────────────────────────────────────────────────────────
// 8443: trusted cert, answers like a non-Arcanum server. 8445: trusted, an
// Arcanum one speaking a protocol from the future. 8444: a certificate
// nobody trusts.
const servers = [];
const echo = (args) => servers.push(spawn("node", [path.join(root, "spike", "echo-server.mjs"), ...args], { stdio: "ignore" }));
const trusted = [path.join(os.homedir(), ".arcanum", "certs", "arcanum-lan.crt"), path.join(os.homedir(), ".arcanum", "certs", "arcanum-lan.key")];
const haveTrusted = trusted.every(existsSync);
if (haveTrusted) {
    echo([...trusted, "8443"]);
    echo([...trusted, "8445", "2"]);
}
let haveUntrusted = false;
try {
    const [crt, key] = [path.join(tmp, "untrusted.crt"), path.join(tmp, "untrusted.key")];
    execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", key, "-out", crt,
        "-days", "1", "-subj", "/CN=localhost", "-addext", "subjectAltName=DNS:localhost"], { stdio: "ignore" });
    echo([crt, key, "8444"]);
    haveUntrusted = true;
} catch { /* no openssl */ }

// ── driving the app ───────────────────────────────────────────────────────
let app;
function launch(extraEnv = {}) {
    app = spawn(electron, [`--inspect=${mainPort}`, root, `--user-data-dir=${userData}`, `--remote-debugging-port=${port}`],
        { stdio: "ignore", env: { ...process.env, ARCANUM_SERVER: "", ...extraEnv } });
    return attach();
}

// Resolves to [page, main]: one evaluator for the page, one for the main
// process (where require("electron") works, as in a DevTools console).
async function attach() {
    for (let i = 0; i < 75; i++) {
        await sleep(200);
        try {
            const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === "page");
            const [main] = await (await fetch(`http://127.0.0.1:${mainPort}/json/list`)).json();
            if (page && main) return Promise.all([connect(page.webSocketDebuggerUrl), connect(main.webSocketDebuggerUrl, true)]);
        } catch { /* not up yet */ }
    }
    throw new Error("the app didn't come up");
}

// Every call gives up after 5 s, and at once if the app goes away, so a
// check can fail but never hang the run.
function connect(url, consoleApi = false) {
    const ws = new WebSocket(url);
    let id = 0;
    const pending = new Map();
    ws.onmessage = ev => {
        const msg = JSON.parse(ev.data);
        pending.get(msg.id)?.(msg);
        pending.delete(msg.id);
    };
    ws.onclose = () => { for (const done of pending.values()) done({}); pending.clear(); };
    const send = (method, params = {}) => new Promise(resolve => {
        const n = ++id;
        const timer = setTimeout(() => { pending.delete(n); resolve({}); }, 5000);
        pending.set(n, msg => { clearTimeout(timer); resolve(msg); });
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ id: n, method, params }));
        else pending.get(n)({});
    });
    const evaluate = async expr => (await send("Runtime.evaluate",
        { expression: expr, awaitPromise: true, returnByValue: true, includeCommandLineAPI: consoleApi })).result?.result?.value;
    return new Promise(resolve => { ws.onopen = () => resolve({ evaluate, close: () => ws.close() }); });
}

async function waitFor(cdp, expr, ms = 15000) {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(150)) {
        try { const v = await cdp.evaluate(expr); if (v) return v; } catch { /* navigating */ }
    }
    return null;
}

const typeAndConnect = value => `(() => {
    const input = document.querySelector("input");
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, ${JSON.stringify(value)});
    input.dispatchEvent(new Event("input", { bubbles: true }));
    setTimeout(() => document.querySelector("button[type=submit]").click(), 50);
    return true;
})()`;
const find = text => `[...document.querySelectorAll("button, a")].find(b => b.textContent === ${JSON.stringify(text)})`;
const click = text => `${find(text)}?.click() ?? true`;
const alertText = `document.querySelector("[role=alert]")?.textContent`;

// The tray as the desktop sees it: our StatusNotifierItem's tooltip.
function dbus(...args) {
    return new Promise(resolve => execFile("dbus-send", ["--session", "--print-reply", ...args], { timeout: 3000 },
        (err, stdout) => resolve(err ? null : stdout)));
}
async function trayTooltips() {
    const list = await dbus("--dest=org.kde.StatusNotifierWatcher", "/StatusNotifierWatcher",
        "org.freedesktop.DBus.Properties.Get", "string:org.kde.StatusNotifierWatcher", "string:RegisteredStatusNotifierItems");
    if (!list) return null;
    const tips = [];
    for (const [, item] of list.matchAll(/string "([^"]+)"/g)) {
        const slash = item.indexOf("/");
        const [dest, objPath] = slash > 0 ? [item.slice(0, slash), item.slice(slash)] : [item, "/StatusNotifierItem"];
        const tip = await dbus(`--dest=${dest}`, objPath, "org.freedesktop.DBus.Properties.Get",
            "string:org.kde.StatusNotifierItem", "string:ToolTip");
        if (tip) tips.push(tip);
    }
    return tips;
}
const ourTray = async () => (await trayTooltips())?.find(t => t.includes("Arcanum Messenger")) ?? null;

// ── the checks ────────────────────────────────────────────────────────────
try {
    let [cdp, main] = await launch();
    const url = await waitFor(cdp, `document.querySelector("input") && location.href`);
    report("first run opens the server screen", url === "app://setup/", url);
    await cdp.evaluate(click("EN"));
    await waitFor(cdp, `document.querySelector("button[type=submit]")?.textContent === "Connect"`);

    const errors = [
        ["http://localhost", "https://", true],
        ["https://localhost:1", "Can't reach", true],
        ["localhost:8444", "certificate", haveUntrusted],
        ["localhost:8443", "isn't an Arcanum", haveTrusted],
        ["localhost:8445", "newer Arcanum", haveTrusted],
    ];
    for (const [input, want, possible] of errors) {
        if (!possible) { skip(`${input} -> error`, "no certificate for this test server"); continue; }
        await cdp.evaluate(typeAndConnect(input));
        const err = await waitFor(cdp, alertText);
        report(`${input} -> error`, err?.includes(want), err);
        await cdp.evaluate(typeAndConnect("")); // clears the error for the next one
    }
    if (haveTrusted) {
        await cdp.evaluate(typeAndConnect("localhost:8445"));
        await waitFor(cdp, alertText);
        const link = await cdp.evaluate(`document.querySelector("a")?.href`);
        report("outdated app -> download link", link?.includes("/releases/latest"), link);
    }

    await cdp.evaluate(typeAndConnect(server));
    const footer = await waitFor(cdp, `location.origin === ${JSON.stringify(server)} && document.querySelector("footer p")?.textContent`);
    report(`${serverHost} -> messenger start screen`, !!footer, footer);
    const buttons = await cdp.evaluate(`[...document.querySelectorAll("main button")].map(b => b.textContent).join(" / ")`);
    report("language picked on the server screen carries over", buttons === "Sign in / Create account", buttons);
    const config = JSON.parse(readFileSync(path.join(userData, "config.json"), "utf8"));
    report("server saved to config.json", config.server === server, JSON.stringify(config));

    await cdp.evaluate(click("Change"));
    report("Change -> server screen, prefilled, with Back", !!await waitFor(cdp,
        `location.href === "app://setup/" && document.querySelector("input")?.value === ${JSON.stringify(serverHost)} && !!${find("Back")}`));
    await cdp.evaluate(click("Back"));
    report("Back -> messenger again", !!await waitFor(cdp, `location.origin === ${JSON.stringify(server)} && !!document.querySelector("footer p")`));

    // Tray
    const tray = await ourTray();
    if (tray === null && (await trayTooltips()) === null) {
        skip("tray", "no StatusNotifierWatcher on this desktop");
    } else {
        report("tray icon registered with the desktop", !!tray);
        await cdp.evaluate(`window.arcanumDesktop.setUnreadCount(3), true`);
        await sleep(500);
        const badged = await ourTray();
        report("unread count reaches the tray", badged?.includes("Arcanum Messenger (3)"), badged?.match(/Arcanum Messenger[^"]*/)?.[0]);
        await cdp.evaluate(`window.arcanumDesktop.setUnreadCount(0), true`);

        await cdp.evaluate(`window.__visible = null; window.arcanumDesktop.onWindowVisibility(v => { window.__visible = v; }); true`);
        // What the title bar's close button does.
        await main.evaluate(`require("electron").BrowserWindow.getAllWindows()[0].close(), true`);
        report("closing the window hides it to the tray", await waitFor(cdp, `window.__visible === false`, 5000) !== null
            && app.exitCode === null);
        report("...and the page keeps running", (await cdp.evaluate(`location.origin`)) === server);

        const second = spawn(electron, [root, `--user-data-dir=${userData}`], { stdio: "ignore" });
        report("starting the app again brings the window back", !!await waitFor(cdp, `window.__visible === true`, 10000));
        await new Promise(r => second.once("exit", r));
    }
    cdp.close();
    main.close();
    app.kill();
    await new Promise(r => app.once("exit", r));

    [cdp, main] = await launch();
    const restarted = await waitFor(cdp, `location.origin === ${JSON.stringify(server)} && location.pathname`);
    report("restart goes straight to the saved server", !!restarted, restarted);
    cdp.close();
    main.close();
} finally {
    app?.kill();
    servers.forEach(s => s.kill());
    await sleep(300);
    rmSync(tmp, { recursive: true, force: true });
    console.log(failed ? `\n${failed} check(s) failed` : "\nall checks passed");
    process.exit(failed ? 1 : 0);
}
