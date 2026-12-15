import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync, existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { canKeep, forgetIdentity, loadIdentity, MAX_IDENTITY_LENGTH, saveIdentity, type Cipher } from "./identityStore.js";

// Stands in for safeStorage: reversible, but not plain text.
const cipher = (backend = "kwallet6", available = true): Cipher => ({
    isEncryptionAvailable: () => available,
    getSelectedStorageBackend: () => backend,
    encryptString: text => Buffer.from("enc:" + Buffer.from(text).toString("base64")),
    decryptString: data => {
        const s = data.toString();
        if (!s.startsWith("enc:")) throw new Error("not ours");
        return Buffer.from(s.slice(4), "base64").toString();
    },
});

const SERVER = "https://arcanum.example";
const IDENTITY = JSON.stringify({ privateKeyPkcs8: "cHJpdmF0ZQ==", publicKeyRaw: "cHVibGlj" });

function withDir(run: (file: string) => void) {
    const dir = mkdtempSync(path.join(os.tmpdir(), "arcanum-identity-"));
    try { run(path.join(dir, "profile", "identity")); } finally { rmSync(dir, { recursive: true, force: true }); }
}

test("an identity comes back on the next run, encrypted on disk and readable only by its owner", () => withDir(file => {
    assert.equal(saveIdentity(file, cipher(), SERVER, IDENTITY), true);
    assert.equal(loadIdentity(file, cipher(), SERVER), IDENTITY);
    assert.ok(!readFileSync(file).toString().includes("cHJpdmF0ZQ"));
    assert.equal(statSync(file).mode & 0o777, 0o600);
}));

test("it only comes back for the server it was unlocked on", () => withDir(file => {
    saveIdentity(file, cipher(), SERVER, IDENTITY);
    assert.equal(loadIdentity(file, cipher(), "https://other.example"), null);
}));

test("without a real password store nothing is kept", () => withDir(file => {
    assert.equal(canKeep(cipher("basic_text")), false);
    assert.equal(canKeep(cipher("unknown")), false);
    assert.equal(canKeep(cipher("kwallet6", false)), false);
    assert.equal(canKeep(cipher("gnome_libsecret")), true);
    assert.equal(saveIdentity(file, cipher("basic_text"), SERVER, IDENTITY), false);
    assert.ok(!existsSync(file));
    // Kept while there was one, then the password store went away.
    saveIdentity(file, cipher(), SERVER, IDENTITY);
    assert.equal(loadIdentity(file, cipher("basic_text"), SERVER), null);
}));

test("none kept, a damaged file or an odd size gives nothing", () => withDir(file => {
    assert.equal(loadIdentity(file, cipher(), SERVER), null);
    saveIdentity(file, cipher(), SERVER, IDENTITY);
    writeFileSync(file, "garbage");
    assert.equal(loadIdentity(file, cipher(), SERVER), null);
    writeFileSync(file, cipher().encryptString(JSON.stringify({ server: SERVER, identity: 42 })));
    assert.equal(loadIdentity(file, cipher(), SERVER), null);
    assert.equal(saveIdentity(file, cipher(), SERVER, ""), false);
    assert.equal(saveIdentity(file, cipher(), SERVER, "x".repeat(MAX_IDENTITY_LENGTH + 1)), false);
}));

test("forgetting removes it, also when there's nothing to remove", () => withDir(file => {
    saveIdentity(file, cipher(), SERVER, IDENTITY);
    forgetIdentity(file);
    assert.ok(!existsSync(file));
    assert.equal(loadIdentity(file, cipher(), SERVER), null);
    forgetIdentity(file);
}));
