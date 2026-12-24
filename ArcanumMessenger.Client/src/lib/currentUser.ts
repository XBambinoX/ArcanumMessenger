import { apiFetch } from "./apiFetch";

/**
 * The caller's own user id is needed client-side to seal a chat key for
 * "myself" alongside every other member - but nothing else in the app
 * tracks it, since the server resolves "isSelf"/"isOwn" flags itself.
 * Fetched once from the cheap, cookie-based /api/auth/me and kept in memory
 * until the account signs out here (see sessionKeys.clearIdentity): the
 * next one to sign in, without a page load in between, may be someone else.
 */

let request: Promise<string | null> | null = null;

export function getMyUserId(): Promise<string | null> {
    if (!request) {
        const current = apiFetch("/api/auth/me", { credentials: "include" })
            .then((res) => res.json() as Promise<{ userId?: string }>)
            .then(({ userId }) => userId ?? null);
        // A failed ask isn't kept: the next call asks again.
        current.catch(() => {
            if (request === current) request = null;
        });
        request = current;
    }
    return request;
}

export function forgetMyUserId(): void {
    request = null;
}
