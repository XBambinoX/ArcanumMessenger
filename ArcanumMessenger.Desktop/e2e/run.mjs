// End-to-end check of the real app (dist/main.js), driven over the Chrome
// DevTools Protocol, with a throwaway profile:
//   npm run build:client && npm run e2e
// Needs an Arcanum server at E2E_SERVER (default https://localhost) that
// this machine trusts. The tray checks need a desktop with a tray (KDE) and
// are skipped without one. Prints one line per check; exits 0 if all pass.
import { execFile, execFileSync, spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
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
    // Chromium's stand-in camera and microphone (a test pattern and a beep):
    // the checks never open this machine's real ones.
    app = spawn(electron, [`--inspect=${mainPort}`, root, `--user-data-dir=${userData}`, `--remote-debugging-port=${port}`,
        "--use-fake-device-for-media-stream"],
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
    return new Promise(resolve => { ws.onopen = () => resolve({ send, evaluate, close: () => ws.close() }); });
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

// The tray as the desktop sees it: the tooltip of the StatusNotifierItem
// that process `pid` put there (an everyday Arcanum may be in the tray too).
// undefined: no tray on this desktop; null: no item from that process.
function dbus(...args) {
    return new Promise(resolve => execFile("dbus-send", ["--session", "--print-reply", ...args], { timeout: 3000 },
        (err, stdout) => resolve(err ? null : stdout)));
}
async function trayTooltip(pid) {
    const list = await dbus("--dest=org.kde.StatusNotifierWatcher", "/StatusNotifierWatcher",
        "org.freedesktop.DBus.Properties.Get", "string:org.kde.StatusNotifierWatcher", "string:RegisteredStatusNotifierItems");
    if (!list) return undefined;
    for (const [, item] of list.matchAll(/string "([^"]+)"/g)) {
        const slash = item.indexOf("/");
        const [dest, objPath] = slash > 0 ? [item.slice(0, slash), item.slice(slash)] : [item, "/StatusNotifierItem"];
        const owner = await dbus("--dest=org.freedesktop.DBus", "/org/freedesktop/DBus",
            "org.freedesktop.DBus.GetConnectionUnixProcessID", `string:${dest}`);
        if (!owner?.includes(`uint32 ${pid}`)) continue;
        return await dbus(`--dest=${dest}`, objPath, "org.freedesktop.DBus.Properties.Get",
            "string:org.kde.StatusNotifierItem", "string:ToolTip");
    }
    return null;
}

// ── the checks ────────────────────────────────────────────────────────────
try {
    let [cdp, main] = await launch();
    // Input sent from the main process: what the DevTools protocol sends
    // goes straight to the page, past the app's key, wheel and right-click
    // handlers.
    const input = event => main.evaluate(`require("electron").BrowserWindow.getAllWindows()[0].webContents
        .sendInputEvent(${JSON.stringify(event)}), true`);
    const url = await waitFor(cdp, `document.querySelector("input") && location.href`);
    report("first run opens the server screen", url === "app://setup/", url);
    const setupMedia = await cdp.evaluate(`navigator.mediaDevices.getUserMedia({ audio: true }).then(() => "granted", e => e.name)`);
    report("the server screen gets no microphone", setupMedia === "NotAllowedError", setupMedia);

    // Right-click menus. popup() records the menu instead of showing it.
    await main.evaluate(`require("electron").Menu.prototype.popup = function () { globalThis.__menu = this; }, true`);
    const rightClick = async selector => {
        await main.evaluate("globalThis.__menu = null");
        const at = JSON.parse(await cdp.evaluate(`JSON.stringify((r => ({ x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) }))(document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect()))`));
        for (const type of ["mouseDown", "mouseUp"]) await input({ type, ...at, button: "right", clickCount: 1 });
        await sleep(400);
        return main.evaluate(`globalThis.__menu?.items.map(i => i.type === "separator" ? "-" : i.label).join(" | ") ?? null`);
    };
    // In the system's language here, until EN is picked below.
    const fieldMenu = await rightClick("input");
    report("right-click in a text field: cut/copy/paste in the page's language",
        ["Cut | Copy | Paste | - | Select All", "Ausschneiden | Kopieren | Einfügen | - | Alles auswählen",
            "Вирізати | Копіювати | Вставити | - | Виділити все"].includes(fieldMenu), fieldMenu);
    // Typed text: what made Electron fetch a spellcheck dictionary.
    await cdp.evaluate(`document.querySelector("input").focus(), true`);
    await cdp.send("Input.insertText", { text: "Hallo Welt, dies ist ein Tesst mit Feehler" });
    await cdp.evaluate(click("EN"));
    await waitFor(cdp, `document.querySelector("button[type=submit]")?.textContent === "Connect"`);
    const englishMenu = await rightClick("input");
    report("...and follows the page to English", englishMenu === "Cut | Copy | Paste | - | Select All", englishMenu);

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
        const linkMenu = await rightClick("a");
        report("right-click on a link: copy link", linkMenu === "Copy Link", linkMenu);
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

    // Microphone and camera, as the messenger uses them: voice messages
    // (WAV through a ScriptProcessor), video notes (MediaRecorder), and the
    // microphone list in the settings.
    const media = await cdp.evaluate(`(async () => {
        const r = {};
        const before = await navigator.mediaDevices.enumerateDevices();
        r.labelsBefore = before.filter(d => d.kind === "audioinput").every(d => d.label !== "");
        r.permission = (await navigator.permissions.query({ name: "microphone" })).state;
        const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
        r.mic = mic.getAudioTracks().length;
        const ctx = new AudioContext({ sampleRate: 24000 });
        const proc = ctx.createScriptProcessor(4096, 1, 1);
        ctx.createMediaStreamSource(mic).connect(proc);
        proc.connect(ctx.destination);
        r.voiceSamples = await new Promise(res => {
            let peak = 0, n = 0;
            proc.onaudioprocess = e => { for (const v of e.inputBuffer.getChannelData(0)) peak = Math.max(peak, Math.abs(v)); if (++n === 5) res(peak > 0.01); };
            setTimeout(() => res("no audio callbacks"), 4000);
        });
        await ctx.close();
        mic.getTracks().forEach(t => t.stop());

        const cam = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: true });
        const video = document.createElement("video");
        video.muted = true;
        video.srcObject = cam;
        await video.play();
        await new Promise(res => setTimeout(res, 500));
        r.frame = video.videoWidth + "x" + video.videoHeight;
        const types = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/mp4"];
        r.recorderType = types.find(t => MediaRecorder.isTypeSupported(t)) ?? "none";
        const rec = new MediaRecorder(cam, { mimeType: r.recorderType });
        const chunks = [];
        rec.ondataavailable = e => chunks.push(e.data);
        const stopped = new Promise(res => { rec.onstop = res; });
        rec.start();
        await new Promise(res => setTimeout(res, 1000));
        rec.stop();
        await stopped;
        r.recorded = chunks.reduce((n, c) => n + c.size, 0);
        cam.getTracks().forEach(t => t.stop());
        const after = await navigator.mediaDevices.enumerateDevices();
        r.cameras = after.filter(d => d.kind === "videoinput").length;
        r.labelsAfter = after.every(d => d.label !== "");
        return JSON.stringify(r);
    })().catch(e => JSON.stringify({ error: e.name + ": " + e.message }))`);
    const m = JSON.parse(media ?? "{}");
    console.log(`      media: ${media}`);
    report("microphone and camera open for the messenger", m.mic === 1 && /^[1-9]\d*x[1-9]/.test(m.frame ?? ""), `mic tracks ${m.mic}, camera ${m.frame}`);
    report("voice messages hear the microphone", m.voiceSamples === true, String(m.voiceSamples));
    report("video notes record", m.recorded > 0, `${m.recorderType}, ${m.recorded} bytes in 1 s`);
    report("the settings can list microphones by name without opening one", m.labelsBefore === true, `permission ${m.permission}`);

    // Text size
    const zoomOf = () => main.evaluate(`Math.round(require("electron").BrowserWindow.getAllWindows()[0].webContents.getZoomFactor() * 100)`);
    const savedZoom = () => JSON.parse(readFileSync(path.join(userData, "config.json"), "utf8")).zoom;
    const ctrlKey = async key => {
        await input({ type: "keyDown", keyCode: key, modifiers: ["control"] });
        await input({ type: "keyUp", keyCode: key, modifiers: ["control"] });
        await sleep(300);
    };
    // Half a notch: sendInputEvent follows every wheel event with a
    // "scroll ended" one carrying the same notches, and Chromium zooms once
    // per whole notch - so 0.5 + 0.5 is one step, as one notch of a real
    // wheel is.
    const ctrlWheel = async notches => {
        await input({ type: "mouseWheel", x: 300, y: 300, deltaY: notches * 240, wheelTicksY: notches, canScroll: true, modifiers: ["control"] });
        await sleep(300);
    };
    await cdp.evaluate(`window.__zoom = []; window.arcanumDesktop.zoom.onChange(f => window.__zoom.push(f)); true`);
    await ctrlKey("=");
    report("Ctrl = makes the text bigger, and it's saved", await zoomOf() === 110 && savedZoom() === 1.1, `${await zoomOf()}%, saved ${savedZoom()}`);
    await ctrlKey("-");
    await ctrlKey("-");
    report("Ctrl - makes it smaller", await zoomOf() === 90, `${await zoomOf()}%`);
    await ctrlKey("0");
    report("Ctrl 0 goes back to 100%", await zoomOf() === 100 && savedZoom() === 1, `${await zoomOf()}%, saved ${savedZoom()}`);
    await cdp.evaluate(`window.arcanumDesktop.zoom.set(1.25), true`);
    await sleep(300);
    report("the settings slider's size applies", await zoomOf() === 125 && savedZoom() === 1.25, `${await zoomOf()}%`);
    await cdp.evaluate(`window.arcanumDesktop.zoom.set(1.3), true`);
    await sleep(300);
    report("a size between the stops is refused", await zoomOf() === 125, `${await zoomOf()}%`);
    await ctrlWheel(0.5);
    const wheeledUp = await zoomOf();
    await ctrlWheel(-0.5);
    report("Ctrl + mouse wheel zooms both ways", wheeledUp === 150 && await zoomOf() === 125, `${wheeledUp}% then ${await zoomOf()}%`);
    const heard = await cdp.evaluate(`window.__zoom.join(" ")`);
    report("the page hears every change (for the slider)", heard === "1.1 1 0.9 1 1.25 1.5 1.25", heard);
    await cdp.evaluate(click("Change"));
    await waitFor(cdp, `location.href === "app://setup/" && !!${find("Back")}`);
    report("the server screen has the same text size", await zoomOf() === 125, `${await zoomOf()}%`);
    await cdp.evaluate(click("Back"));
    await waitFor(cdp, `location.origin === ${JSON.stringify(server)} && !!document.querySelector("footer p")`);

    // The unlocked identity, kept between runs so a restart doesn't ask for
    // the password. A made-up one: this profile has no account.
    const identityFile = path.join(userData, "identity");
    const identity = JSON.stringify({ privateKeyPkcs8: "e2e-private-key", publicKeyRaw: "e2e-public-key" });
    const backend = await main.evaluate(`require("electron").safeStorage.getSelectedStorageBackend()`);
    const keeps = backend !== "basic_text" && backend !== "unknown";
    await cdp.evaluate(`window.arcanumDesktop.identity.save(${JSON.stringify(identity)}), true`);
    await sleep(300);
    if (!keeps) {
        report("no password store, so no identity is kept", !existsSync(identityFile), backend);
    } else {
        report(`the unlocked identity is kept, encrypted with the password store (${backend})`,
            existsSync(identityFile) && !readFileSync(identityFile).includes("e2e-private-key"));
        const decrypted = await main.evaluate(`require("electron").safeStorage.decryptString(require("fs").readFileSync(${JSON.stringify(identityFile)}))`);
        const kept = JSON.parse(decrypted ?? "{}");
        report("...for this server only", kept.server === server && kept.identity === identity, kept.server);
        report("...and the messenger reads it back", await cdp.evaluate(`window.arcanumDesktop.identity.load()`) === identity);
        await cdp.evaluate(click("Change"));
        await waitFor(cdp, `location.href === "app://setup/" && !!${find("Back")}`);
        report("the server screen can't read it", await cdp.evaluate(`window.arcanumDesktop.identity.load()`) === null);
        await cdp.evaluate(click("Back"));
        await waitFor(cdp, `location.origin === ${JSON.stringify(server)} && !!document.querySelector("footer p")`);
        report("the messenger, finding no session, forgets it",
            !!await waitFor(main, `!require("fs").existsSync(${JSON.stringify(identityFile)})`, 5000));
        // Once more, to read with the next run's key after the restart.
        await cdp.evaluate(`window.arcanumDesktop.identity.save(${JSON.stringify(identity)}), true`);
        await sleep(300);
        copyFileSync(identityFile, identityFile + ".e2e");
    }

    // Tray
    // Window size and state
    const winEval = expr => main.evaluate(`(w => ${expr})(require("electron").BrowserWindow.getAllWindows()[0])`);
    const savedWindow = () => JSON.parse(readFileSync(path.join(userData, "config.json"), "utf8")).window;
    await winEval("(w.setSize(1000, 700), true)");
    await sleep(1200);
    report("the window's size is remembered", savedWindow()?.width === 1000 && savedWindow()?.height === 700,
        JSON.stringify(savedWindow()));
    await winEval("(w.maximize(), true)");
    await sleep(1200);
    report("...and that it's maximized", savedWindow()?.maximized === true && savedWindow()?.width === 1000,
        JSON.stringify(savedWindow()));

    const mainPid = await main.evaluate("process.pid");
    const ourTray = () => trayTooltip(mainPid);
    const tray = await ourTray();
    if (tray === undefined) {
        skip("tray", "no StatusNotifierWatcher on this desktop");
    } else {
        report("tray icon registered with the desktop", tray?.includes("Arcanum Messenger"));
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
        // Listening from the start: it may be gone before the window is back.
        const secondExit = new Promise(r => second.once("exit", r));
        report("starting the app again brings the window back", !!await waitFor(cdp, `window.__visible === true`, 10000));
        report("...and the second copy steps aside", await Promise.race([secondExit.then(() => true), sleep(10000).then(() => false)]));
    }
    cdp.close();
    main.close();
    app.kill();
    await new Promise(r => app.once("exit", r));

    [cdp, main] = await launch();
    const restarted = await waitFor(cdp, `location.origin === ${JSON.stringify(server)} && location.pathname`);
    report("restart goes straight to the saved server", !!restarted, restarted);
    report("...with the text size it had", await zoomOf() === 125, `${await zoomOf()}%`);
    await waitFor(main, `require("electron").BrowserWindow.getAllWindows()[0]?.isMaximized()`, 5000);
    const reopened = JSON.parse(await winEval("JSON.stringify({ maximized: w.isMaximized(), restoreSize: w.getNormalBounds() })") ?? "{}");
    report("...maximized as it was left, keeping its size for un-maximizing", reopened.maximized === true
        && reopened.restoreSize?.width === 1000 && reopened.restoreSize?.height === 700, JSON.stringify(reopened));
    const dictionaries = existsSync(path.join(userData, "Dictionaries")) ? readdirSync(path.join(userData, "Dictionaries")) : [];
    report("no spellcheck dictionary was fetched", dictionaries.length === 0, dictionaries.join(", ") || "none");
    if (keeps) {
        const decrypted = await main.evaluate(`require("electron").safeStorage.decryptString(require("fs").readFileSync(${JSON.stringify(identityFile + ".e2e")}))`);
        report("...and it can still decrypt the identity kept by the last run", JSON.parse(decrypted ?? "{}").identity === identity);
    }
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
