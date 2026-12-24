import { apiFetch, refreshOnce } from "../lib/apiFetch";
import * as sessionKeys from "../lib/sessionKeys";

export async function checkSession(): Promise<{ success: boolean; userId?: string }> {
    const res = await apiFetch("/api/auth/me", { credentials: "include" });
    return res.json();
}

// What the server says about this tab's session, asked once at startup.
// Only a 401 is "signed-out": no answer, or a 502 from the proxy while the
// server restarts, says nothing about the session either way. Plain fetch,
// not apiFetch: apiFetch opens the error page itself, and at startup - its
// navigation isn't wired up until the routes render - that's a full page
// load, which asks again, and again.
export type SessionState = "signed-in" | "signed-out" | "unreachable";

export async function getSessionState(): Promise<SessionState> {
    try {
        let res = await fetch("/api/auth/me", { credentials: "include" });
        if (res.status === 401) {
            // The access token ran out - normal after a while closed.
            const refreshed = await refreshOnce();
            if (!refreshed.ok) return refreshed.status === 401 ? "signed-out" : "unreachable";
            res = await fetch("/api/auth/me", { credentials: "include" });
        }
        if (res.ok) return "signed-in";
        return res.status === 401 ? "signed-out" : "unreachable";
    } catch {
        return "unreachable";
    }
}

// Routed through apiFetch's own refreshOnce() rather than a separate
// fetch - this is called proactively (a keepalive timer, and a
// visibilitychange catch-up for when the timer got throttled in a
// backgrounded tab), and used to fire its own independent request that
// could race apiFetch's reactive 401-retry for the same single-use
// refresh-token cookie. Sharing the one guard makes that race
// impossible instead of just unlikely. true if the cookies were renewed;
// never throws - with no answer, the next try or the next request catches up.
export async function refreshSession(): Promise<boolean> {
    try {
        return (await refreshOnce()).ok;
    } catch {
        return false;
    }
}

export async function logout(): Promise<void> {
    try {
        await apiFetch("/api/auth/logout", {
            method: "POST",
            credentials: "include",
        });
    } finally {
        // Even if the server couldn't be told: this device is signing out.
        sessionKeys.clearIdentity();
    }
}
