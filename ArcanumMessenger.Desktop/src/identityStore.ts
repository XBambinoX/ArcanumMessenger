import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

// The messenger's unlocked E2EE identity, kept between runs so starting the
// app doesn't ask for the password every time. In a browser tab it lives in
// sessionStorage and dies with the tab; here it's encrypted with the
// system's password store (KWallet, GNOME Keyring) through safeStorage - the
// key that already encrypts the session cookie. With no password store
// there's nothing to encrypt it with, so nothing is kept and the messenger
// asks for the password as before.

// The part of Electron's safeStorage this needs.
export interface Cipher {
    isEncryptionAvailable(): boolean;
    // Linux only: "basic_text" is Chromium's built-in key, the same on every
    // machine - encryption in name only.
    getSelectedStorageBackend?(): string;
    encryptString(text: string): Buffer;
    decryptString(data: Buffer): string;
}

// A P-256 key and its public half in base64 fit in well under 1 KB.
export const MAX_IDENTITY_LENGTH = 8 * 1024;

export function canKeep(cipher: Cipher): boolean {
    if (!cipher.isEncryptionAvailable()) return false;
    const backend = cipher.getSelectedStorageBackend?.();
    return backend !== "basic_text" && backend !== "unknown";
}

// Only for the server it was unlocked on: the file names it, and loading
// for any other server gives nothing.
export function saveIdentity(file: string, cipher: Cipher, server: string, identity: string): boolean {
    if (identity.length === 0 || identity.length > MAX_IDENTITY_LENGTH || !canKeep(cipher)) return false;
    mkdirSync(path.dirname(file), { recursive: true });
    const tmp = file + ".tmp";
    writeFileSync(tmp, cipher.encryptString(JSON.stringify({ server, identity })), { mode: 0o600 });
    renameSync(tmp, file);
    return true;
}

export function loadIdentity(file: string, cipher: Cipher, server: string): string | null {
    if (!canKeep(cipher)) return null;
    try {
        const kept = JSON.parse(cipher.decryptString(readFileSync(file))) as unknown;
        if (typeof kept !== "object" || kept === null) return null;
        const { server: keptServer, identity } = kept as Record<string, unknown>;
        return keptServer === server && typeof identity === "string" ? identity : null;
    } catch {
        // None kept, or not decryptable any more - the password store's key
        // changed, or the file is damaged.
        return null;
    }
}

export function forgetIdentity(file: string) {
    rmSync(file, { force: true });
    rmSync(file + ".tmp", { force: true });
}
