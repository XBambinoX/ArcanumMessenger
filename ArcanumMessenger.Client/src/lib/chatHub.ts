import * as signalR from "@microsoft/signalr";
import { refreshSession } from "../api/session";

// Waits between attempts to connect; the last one repeats for as long as it
// takes. SignalR's own default gives up after about 42 s, less than a
// server update or a laptop's sleep, and stays silent from then on.
const RETRY_DELAYS_MS = [0, 2_000, 5_000, 10_000, 15_000];

function retryDelay(attempt: number): number {
    return RETRY_DELAYS_MS[Math.min(attempt, RETRY_DELAYS_MS.length - 1)];
}

// The hub's requests don't go through apiFetch, so nothing else renews an
// access token that ran out while the connection was down. SignalR passes
// the status on only as part of the error's text.
function renewIfUnauthorized(error: unknown): void {
    if (String(error).includes("401")) void refreshSession();
}

export function createChatHubConnection(): signalR.HubConnection {
    return new signalR.HubConnectionBuilder()
        .withUrl("/hubs/chat")
        .withAutomaticReconnect({
            nextRetryDelayInMilliseconds: ({ previousRetryCount, retryReason }) => {
                renewIfUnauthorized(retryReason);
                return retryDelay(previousRetryCount);
            },
        })
        .build();
}

// Connects and stays connected until the returned function is called.
// onLive runs each time the connection comes up, the first time included:
// events sent while it was down are never sent again, so that's the moment
// to load whatever they would have said.
export function keepChatHubConnected(connection: signalR.HubConnection, onLive: () => void): () => void {
    let stopped = false;
    let attempt = 0;
    let timer: number | null = null;

    const start = () => {
        timer = null;
        connection.start().then(
            () => {
                attempt = 0;
                if (!stopped) onLive();
            },
            (error) => {
                if (stopped) return;
                renewIfUnauthorized(error);
                scheduleStart();
            },
        );
    };
    const scheduleStart = () => {
        attempt += 1;
        timer = window.setTimeout(start, retryDelay(attempt));
    };
    // Back in view or back online: no point in waiting out the delay.
    const startNow = () => {
        if (timer === null || document.visibilityState !== "visible") return;
        window.clearTimeout(timer);
        start();
    };

    connection.onreconnected(() => {
        if (!stopped) onLive();
    });
    // Only when the server closed it for good - a lost connection goes
    // through the automatic reconnect above instead.
    connection.onclose(() => {
        if (!stopped) scheduleStart();
    });
    document.addEventListener("visibilitychange", startNow);
    window.addEventListener("online", startNow);
    start();

    return () => {
        stopped = true;
        if (timer !== null) window.clearTimeout(timer);
        document.removeEventListener("visibilitychange", startNow);
        window.removeEventListener("online", startNow);
        void connection.stop();
    };
}
