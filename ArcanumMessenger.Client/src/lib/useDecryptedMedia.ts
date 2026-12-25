import { useEffect, useRef, useState } from "react";
import { getChatKey } from "./chatCrypto";
import { downloadAndDecryptMedia } from "./mediaDownload";

export interface KeyedChat {
    id: string;
    wrappedChatKey: string | null;
}

export interface DownloadableMedia {
    id: string;
    sizeBytes: number;
    mimeType: string;
}

export type DecryptStatus = "idle" | "loading" | "ready" | "error";

// One decrypted file, shared by everything on screen that shows it: a photo
// opened in the viewer is the very copy its bubble already has. It goes when
// the last user releases it - a download still under way is cancelled then,
// since a URL made afterwards would never be revoked and would keep the
// whole file in memory.
interface SharedFile {
    users: number;
    download: AbortController;
    url: Promise<string>;
    objectUrl: string | null;
    onProgress: Set<(loadedShare: number) => void>;
}

const sharedFiles = new Map<string, SharedFile>();

const fileKey = (chat: KeyedChat, media: DownloadableMedia) => `${chat.id}/${media.id}`;

function acquireFile(chat: KeyedChat, media: DownloadableMedia): SharedFile {
    const key = fileKey(chat, media);
    const existing = sharedFiles.get(key);
    if (existing) {
        existing.users += 1;
        return existing;
    }

    const download = new AbortController();
    const onProgress: SharedFile["onProgress"] = new Set();
    const decrypt = async () => {
        const chatKey = await getChatKey({ id: chat.id, wrappedChatKey: chat.wrappedChatKey });
        if (!chatKey) throw new Error("no chat key");
        return downloadAndDecryptMedia(chatKey, chat.id, media, (loaded, total) => {
            for (const report of onProgress) report(loaded / total);
        }, download.signal);
    };
    const file: SharedFile = {
        users: 1,
        download,
        onProgress,
        objectUrl: null,
        url: decrypt().then((blob) => {
            download.signal.throwIfAborted();
            file.objectUrl = URL.createObjectURL(blob);
            return file.objectUrl;
        }),
    };
    sharedFiles.set(key, file);
    // A failed one isn't handed out again: the next try starts afresh.
    file.url.catch(() => {
        if (sharedFiles.get(key) === file) sharedFiles.delete(key);
    });
    return file;
}

function releaseFile(key: string, file: SharedFile) {
    file.users -= 1;
    if (file.users > 0) return;
    if (sharedFiles.get(key) === file) sharedFiles.delete(key);
    file.download.abort();
    if (file.objectUrl) URL.revokeObjectURL(file.objectUrl);
}

// How far outside the visible part of the chat a photo starts loading -
// a couple of screens, so it's normally there before it's scrolled to.
const LOAD_AHEAD = "1500px";

// Decrypts a chat media asset into a local object URL, either by itself once
// it's about to come into view (photos/gifs - the caller puts placeholderRef
// on what it shows meanwhile) or on demand via the returned `start()` (video -
// only decrypt/download the (possibly huge) file once someone actually asks
// to watch it).
export function useDecryptedMediaUrl(
    chat: KeyedChat,
    media: DownloadableMedia,
    auto: boolean,
    onProgress?: (loadedShare: number) => void,
) {
    const [url, setUrl] = useState<string | null>(null);
    const [status, setStatus] = useState<DecryptStatus>("idle");
    const placeholderRef = useRef<HTMLDivElement | null>(null);
    // What this one holds of sharedFiles - null means start() may run.
    const heldRef = useRef<{ release: () => void } | null>(null);

    const start = () => {
        if (heldRef.current) return;
        const key = fileKey(chat, media);
        const file = acquireFile(chat, media);
        if (onProgress) file.onProgress.add(onProgress);
        const held = {
            release: () => {
                if (onProgress) file.onProgress.delete(onProgress);
                releaseFile(key, file);
            },
        };
        heldRef.current = held;
        setStatus("loading");

        file.url.then((objectUrl) => {
            if (heldRef.current !== held) return;
            setUrl(objectUrl);
            setStatus("ready");
        }, () => {
            if (heldRef.current !== held) return;
            // Letting go is what makes calling start() again - e.g. a tap on
            // the failed placeholder - actually retry instead of silently
            // no-op'ing, which is the whole point of exposing start().
            heldRef.current = null;
            held.release();
            setStatus("error");
        });
    };

    useEffect(() => {
        let observer: IntersectionObserver | null = null;
        if (auto && placeholderRef.current) {
            observer = new IntersectionObserver((entries) => {
                if (!entries.some((e) => e.isIntersecting)) return;
                observer?.disconnect();
                start();
                // scrollMargin is what reaches past the edge of the chat's
                // own scroll area; a browser without it loads on sight.
            }, { rootMargin: LOAD_AHEAD, scrollMargin: LOAD_AHEAD });
            observer.observe(placeholderRef.current);
        }
        return () => {
            observer?.disconnect();
            heldRef.current?.release();
            heldRef.current = null;
        };
        // Only re-run if the underlying asset actually changes - `start`
        // itself is stable enough for this (re-created each render, but
        // guarded by heldRef so it's a no-op past the first real call).
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [media.id]);

    return { url, status, start, placeholderRef };
}
