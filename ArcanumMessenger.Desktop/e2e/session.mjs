// End-to-end check of how the app holds on to its session, against the
// stand-in API in e2e/mock-api.mjs: a server that is down for a moment
// mustn't sign anyone out, a crash right after a refresh mustn't either,
// and a session the server ended does sign out. `npm run e2e` runs it after
// run.mjs. Needs the installer's certificate, which this machine trusts
// (~/.arcanum/certs), and a password store for the kept identity (KWallet,
// GNOME Keyring); skipped without them.
import { spawn } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { attach, sleep, waitFor } from "./cdp.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const electron = path.join(root, "node_modules", ".bin", "electron");
const certs = ["arcanum-lan.crt", "arcanum-lan.key"].map(f => path.join(os.homedir(), ".arcanum", "certs", f));
const [apiPort, controlPort, pagePort, mainPort] = [8446, 8447, 9343, 9344];
const server = `https://localhost:${apiPort}`;
const tmp = mkdtempSync(path.join(os.tmpdir(), "arcanum-session-"));
const userData = path.join(tmp, "profile");
const identityFile = path.join(userData, "identity");

let failed = 0;
const report = (name, ok, detail = "") => {
    if (!ok) failed++;
    console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : `  [${detail}]`}`);
};

// A real P-256 keypair: the kept identity is imported as one on restore.
const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const identity = JSON.stringify({
    privateKeyPkcs8: privateKey.export({ type: "pkcs8", format: "der" }).toString("base64"),
    publicKeyRaw: publicKey.export({ type: "spki", format: "der" }).subarray(-65).toString("base64"),
});

let app, page, main, mock;
const control = async (query = "") => (await fetch(`http://127.0.0.1:${controlPort}/?${query}`)).json();
const launch = async () => {
    app = spawn(electron, [`--inspect=${mainPort}`, root, `--user-data-dir=${userData}`, `--remote-debugging-port=${pagePort}`],
        { stdio: "ignore", env: { ...process.env, ARCANUM_SERVER: server } });
    [page, main] = await attach(pagePort, mainPort, url => url.startsWith(server));
};
const pathname = () => page.evaluate("location.pathname");
const at = (where, ms) => waitFor(page, `location.pathname === ${JSON.stringify(where)}`, ms);
// The unlock screen is the only one in the messenger with a password field.
const unlockAsked = () => page.evaluate(`!!document.querySelector("input[type=password]")`);
// AuthContext renews the cookies when the window shows; this is that.
const refreshNow = () => page.evaluate(`document.dispatchEvent(new Event("visibilitychange")), true`);
const kept = () => existsSync(identityFile);

try {
    if (!certs.every(existsSync)) {
        console.log("SKIP  session checks  [no installer certificate in ~/.arcanum/certs]");
        process.exit(0);
    }
    mock = spawn("node", [path.join(root, "e2e", "mock-api.mjs"), ...certs, String(apiPort), String(controlPort),
        JSON.parse(identity).publicKeyRaw], { stdio: "ignore" });
    await sleep(500);
    await launch();
    const backend = await main.evaluate(`require("electron").safeStorage.getSelectedStorageBackend()`);
    if (backend === "basic_text" || backend === "unknown") {
        console.log(`SKIP  session checks  [no password store: ${backend}]`);
    } else {
        report("no session: the start screen", !!await at("/welcome"), await pathname());
        // As if unlocked in an earlier run.
        await page.evaluate(`window.arcanumDesktop.identity.save(${JSON.stringify(identity)}), true`);
        await sleep(300);

        // Started while the proxy answers 502: the access token has run
        // out and the refresh can't get through.
        await control("refresh=502&reset=1");
        await main.evaluate(`require("electron").BrowserWindow.getAllWindows()[0].webContents.reload(), true`);
        report("started while the server answers 502: the error page", !!await at("/error"), await pathname());
        await sleep(3000);
        const asked = (await control()).hits["/api/auth/me"] ?? 0;
        report("...asked once, not reloading over and over", asked <= 2, `/api/auth/me ${asked}x in 3 s`);
        report("...and the kept identity stays", kept());

        await control("refresh=grant");
        await page.evaluate(`[...document.querySelectorAll("button")].find(b => b.textContent === "Try again").click(), true`);
        report("Try again with the server back: the chats", !!await at("/app"), await pathname());
        await sleep(1000);
        report("...with nothing to unlock", !await unlockAsked());

        await control("refresh=502&expired=1");
        await refreshNow();
        await sleep(1500);
        report("a refresh hits a 502 while in the chats: still there", await pathname() === "/app" && !await unlockAsked(), await pathname());
        report("...and the kept identity stays", kept());

        // A refresh, then a crash before Chromium's own 30 s cookie write.
        const before = (await control("refresh=rotate&expired=1")).token;
        await refreshNow();
        for (let i = 0; i < 25 && (await control()).token === before; i++) await sleep(200);
        const newest = (await control()).token;
        await sleep(500);
        const pid = await main.evaluate("process.pid");
        const exited = new Promise(r => app.once("exit", r));
        process.kill(pid, "SIGKILL");
        await exited;
        await sleep(500);
        const db = new DatabaseSync(path.join(userData, "Cookies"), { readOnly: true });
        const onDisk = db.prepare("SELECT value FROM cookies WHERE host_key = 'localhost' AND name = 'refresh_token'").get()?.value;
        db.close();
        report("a refresh writes the new token to disk at once", newest !== before && onDisk === newest, `on disk ${onDisk}, newest ${newest}`);

        await control("expired=1");
        await launch();
        report("started again after the crash: the chats", !!await at("/app"), await pathname());
        await sleep(1000);
        report("...with nothing to unlock", !await unlockAsked());

        await control("refresh=401");
        await refreshNow();
        report("the server ends the session: signed out", !!await at("/login"), await pathname());
        report("...and the kept identity is gone", !kept());
    }
    page.close();
    main.close();
} catch (e) {
    failed++;
    console.log(`FAIL  ${e.message}`);
} finally {
    app?.kill();
    mock?.kill();
    await sleep(300);
    rmSync(tmp, { recursive: true, force: true });
    console.log(failed ? `\n${failed} session check(s) failed` : "\nall session checks passed");
    process.exit(failed ? 1 : 0);
}
