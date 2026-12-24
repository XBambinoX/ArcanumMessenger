// What the e2e scripts drive the app with: the page over Chrome's DevTools
// protocol, the main process over Node's inspector.

export const sleep = ms => new Promise(r => setTimeout(r, ms));

// Every call gives up after 5 s, and at once if the app goes away, so a
// check can fail but never hang the run. consoleApi: for the main process,
// where require("electron") works, as in a DevTools console.
export function connect(url, consoleApi = false) {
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

export async function waitFor(cdp, expr, ms = 15000) {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(150)) {
        try { const v = await cdp.evaluate(expr); if (v) return v; } catch { /* navigating */ }
    }
    return null;
}

// Resolves to [page, main] once the app is up: the first page whose URL
// passes pageFilter, and the main process.
export async function attach(pagePort, mainPort, pageFilter = () => true) {
    for (let i = 0; i < 75; i++) {
        await sleep(200);
        try {
            const page = (await (await fetch(`http://127.0.0.1:${pagePort}/json`)).json())
                .find(t => t.type === "page" && pageFilter(t.url));
            const [main] = await (await fetch(`http://127.0.0.1:${mainPort}/json/list`)).json();
            if (page && main) return Promise.all([connect(page.webSocketDebuggerUrl), connect(main.webSocketDebuggerUrl, true)]);
        } catch { /* not up yet */ }
    }
    throw new Error("the app didn't come up");
}
