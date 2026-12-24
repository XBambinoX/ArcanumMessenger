import { apiFetch } from "../lib/apiFetch";

// A signed-in device of this account (Contracts/Auth/Session).
export interface DeviceSession {
    id: string;
    // The User-Agent it signed in with - see lib/deviceLabel.ts.
    deviceName: string | null;
    lastUsedAt: string;
    isCurrent: boolean;
}

// null when the list couldn't be had.
export async function getSessions(): Promise<DeviceSession[] | null> {
    try {
        const res = await apiFetch("/api/sessions");
        if (!res.ok) return null;
        return ((await res.json()) as { sessions: DeviceSession[] }).sessions;
    } catch {
        return null;
    }
}

// Signs that device out - at once if it's online, else at its next refresh.
// false when it was already gone; the list is worth asking for again then.
export async function endSession(id: string): Promise<boolean> {
    try {
        return (await apiFetch(`/api/sessions/${encodeURIComponent(id)}`, { method: "DELETE" })).ok;
    } catch {
        return false;
    }
}

export async function endOtherSessions(): Promise<boolean> {
    try {
        return (await apiFetch("/api/sessions/end-others", { method: "POST" })).ok;
    } catch {
        return false;
    }
}
