import { readFile } from "node:fs/promises";
import path from "node:path";

const CONTENT_TYPES: Record<string, string> = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".webmanifest": "application/manifest+json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".webp": "image/webp",
    ".ico": "image/x-icon",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".wasm": "application/wasm",
    ".mp3": "audio/mpeg",
    ".ogg": "audio/ogg",
    ".wav": "audio/wav",
    ".txt": "text/plain; charset=utf-8",
};

// Marks responses that came from the bundle, so it's visible in devtools
// (and in the smoke test) which side answered.
export const SOURCE_HEADER = "x-arcanum-source";

export async function serveClientFile(root: string, file: string, spaFallback: boolean): Promise<Response> {
    const resolved = path.resolve(root, file);
    if (resolved !== root && !resolved.startsWith(root + path.sep)) {
        return new Response("Forbidden", { status: 403 });
    }

    try {
        return fileResponse(resolved, await readFile(resolved));
    } catch (err) {
        if (!isMissing(err)) throw err;
    }

    if (spaFallback) {
        const index = path.join(root, "index.html");
        return fileResponse(index, await readFile(index));
    }
    return new Response("Not found", { status: 404, headers: { [SOURCE_HEADER]: "bundle" } });
}

function fileResponse(file: string, body: Buffer): Response {
    return new Response(new Uint8Array(body), {
        status: 200,
        headers: {
            "content-type": CONTENT_TYPES[path.extname(file).toLowerCase()] ?? "application/octet-stream",
            "cache-control": "no-cache",
            [SOURCE_HEADER]: "bundle",
        },
    });
}

function isMissing(err: unknown): boolean {
    const code = (err as NodeJS.ErrnoException)?.code;
    return code === "ENOENT" || code === "EISDIR" || code === "ENOTDIR";
}
