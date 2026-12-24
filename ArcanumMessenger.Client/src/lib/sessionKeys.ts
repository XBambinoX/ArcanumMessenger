import { importPrivateKeyPkcs8 } from "../crypto/ecdh";
import { toBase64, fromBase64 } from "../crypto/encoding";
import { forgetMyUserId } from "./currentUser";

/**
 * Holds this device's unwrapped E2EE identity keypair for the tab's
 * lifetime. Backed by sessionStorage (not localStorage) so a page refresh
 * doesn't force a fresh login just to keep reading messages, but it's still
 * gone the moment the tab closes - nothing here is ever sent anywhere, and
 * logging out clears it explicitly too.
 *
 * The desktop app also keeps a copy between runs, encrypted with the
 * system's password store (KWallet, GNOME Keyring), so starting it again
 * doesn't ask for the password - see restoreKept(). Logging out, or the
 * session ending, drops that copy too.
 */

const STORAGE_KEY = "arcanum:e2ee:identity:v1";

interface StoredIdentity {
    privateKeyPkcs8: string;
    publicKeyRaw: string;
}

let cachedPrivateKey: CryptoKey | null = null;
let cachedPublicKeyRaw: Uint8Array | null = null;

export function setIdentity(privateKeyPkcs8: Uint8Array, publicKeyRaw: Uint8Array, privateKey?: CryptoKey): void {
    const stored: StoredIdentity = {
        privateKeyPkcs8: toBase64(privateKeyPkcs8),
        publicKeyRaw: toBase64(publicKeyRaw),
    };
    remember(stored, publicKeyRaw, privateKey);
    window.arcanumDesktop?.identity.save(JSON.stringify(stored));
}

// Signing out, or the session ending: what this tab knew about the account
// goes, its user id included, so the next one to sign in starts clean.
export function clearIdentity(): void {
    sessionStorage.removeItem(STORAGE_KEY);
    cachedPrivateKey = null;
    cachedPublicKeyRaw = null;
    forgetMyUserId();
    forgetKept();
}

// Desktop app only: drops the copy kept between runs.
export function forgetKept(): void {
    window.arcanumDesktop?.identity.forget();
}

// Desktop app only, right after a cookie-based auto-login: brings back the
// identity kept from the last run, so there's nothing to unlock. Only if
// it's still the signed-in account's - accountPublicKey() asks the server
// for that account's current public key. One that isn't (another account,
// or keys replaced since) is dropped; if the server couldn't be asked, it
// stays for the next run and the unlock screen shows this time.
export async function restoreKept(accountPublicKey: () => Promise<string | null>): Promise<void> {
    if (!window.arcanumDesktop || hasIdentity()) return;
    const stored = parse(await window.arcanumDesktop.identity.load());
    if (!stored) return;

    let current: string | null;
    try {
        current = await accountPublicKey();
    } catch {
        return;
    }

    try {
        const publicKeyRaw = fromBase64(stored.publicKeyRaw);
        if (current === null || !sameBytes(fromBase64(current), publicKeyRaw)) throw new Error("not this account's identity");
        const privateKey = await importPrivateKeyPkcs8(fromBase64(stored.privateKeyPkcs8));
        remember(stored, publicKeyRaw, privateKey);
    } catch {
        forgetKept();
    }
}

export async function getPrivateKey(): Promise<CryptoKey | null> {
    if (cachedPrivateKey) return cachedPrivateKey;
    const stored = readStorage();
    if (!stored) return null;
    cachedPrivateKey = await importPrivateKeyPkcs8(fromBase64(stored.privateKeyPkcs8));
    return cachedPrivateKey;
}

// Cheap sync check for whether this tab has an E2EE identity at all - used
// right after a cookie-based auto-login (no password entry, so setIdentity
// never ran) to tell that apart from a real, usable session.
export function hasIdentity(): boolean {
    return cachedPrivateKey !== null || readStorage() !== null;
}

export function getPublicKeyRaw(): Uint8Array | null {
    if (cachedPublicKeyRaw) return cachedPublicKeyRaw;
    const stored = readStorage();
    if (!stored) return null;
    cachedPublicKeyRaw = fromBase64(stored.publicKeyRaw);
    return cachedPublicKeyRaw;
}

function remember(stored: StoredIdentity, publicKeyRaw: Uint8Array, privateKey?: CryptoKey): void {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
    cachedPublicKeyRaw = publicKeyRaw;
    cachedPrivateKey = privateKey ?? null;
}

function readStorage(): StoredIdentity | null {
    return parse(sessionStorage.getItem(STORAGE_KEY));
}

function parse(raw: string | null): StoredIdentity | null {
    if (!raw) return null;
    try {
        const stored = JSON.parse(raw) as Partial<StoredIdentity> | null;
        return typeof stored?.privateKeyPkcs8 === "string" && typeof stored.publicKeyRaw === "string"
            ? { privateKeyPkcs8: stored.privateKeyPkcs8, publicKeyRaw: stored.publicKeyRaw }
            : null;
    } catch {
        return null;
    }
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
    return a.length === b.length && a.every((byte, i) => byte === b[i]);
}
