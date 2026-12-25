import { useEffect, useRef, useState } from "react";
import type { MediaAsset } from "../types/messenger";
import { deleteMedia, uploadMedia, uploadMediaThumbnail } from "../api/media";
import { abortChunkedUpload, clearChunkedUploadResumeState, CHUNK_THRESHOLD, uploadMediaChunked } from "../api/chunkedUpload";
import { getChatKey } from "./chatCrypto";
import { extractVideoFirstFrame } from "./mediaMetadata";

// The files picked or pasted for the next message. Each is uploaded,
// encrypted, as soon as it's added - a few at a time, so a hundred photos
// don't all sit in memory being encrypted at once - and gets a small
// preview made from the file itself, one at a time, never the full-size
// picture decoded for a 64 px tile.

export interface Attachment {
    key: string;
    file: File;
    status: "queued" | "uploading" | "ready" | "failed";
    // How much of a big file (uploaded in chunks) is up, 0 to 1.
    progress: number | null;
    // Set once uploaded, under the file's real name - the server only has
    // it encrypted.
    media: MediaAsset | null;
    // An object URL of a small JPEG: the image, or a video's first frame.
    preview: string | null;
}

interface KeyedChat {
    id: string;
    wrappedChatKey: string | null;
}

const PARALLEL_UPLOADS = 3;
// Twice a 64 px tile, give or take the picture's shape.
const PREVIEW_WIDTH = 160;

async function smallPicture(source: Blob): Promise<string | null> {
    try {
        const bitmap = await createImageBitmap(source, { resizeWidth: PREVIEW_WIDTH, resizeQuality: "medium" });
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
        canvas.getContext("2d")?.drawImage(bitmap, 0, 0);
        bitmap.close();
        return URL.createObjectURL(await canvas.convertToBlob({ type: "image/jpeg", quality: 0.8 }));
    } catch {
        return null; // a format this browser can't decode - the tile shows a file icon
    }
}

export function useAttachments(chat: KeyedChat) {
    const [attachments, setAttachments] = useState<Attachment[]>([]);
    const chatRef = useRef(chat);
    chatRef.current = chat;
    // What's in the list right now, for work that finishes after an
    // attachment was removed (or the chat closed) to notice that.
    const current = useRef<Attachment[]>([]);
    current.current = attachments;
    const started = useRef(new Set<string>());
    const controllers = useRef(new Map<string, AbortController>());
    const chunkedSessions = useRef(new Map<string, string>());
    // A video's first frame, kept from its preview for its thumbnail upload.
    const frames = useRef(new Map<string, Blob>());
    const previewQueue = useRef<Promise<void>>(Promise.resolve());

    const patch = (key: string, change: Partial<Attachment>) =>
        setAttachments((prev) => prev.map((a) => (a.key === key ? { ...a, ...change } : a)));
    const isListed = (key: string) => current.current.some((a) => a.key === key);

    const makePreview = (key: string, file: File) => {
        previewQueue.current = previewQueue.current.then(async () => {
            if (!isListed(key)) return;
            let source: Blob | null = null;
            if (file.type.startsWith("image/")) source = file;
            else if (file.type.startsWith("video/")) {
                source = await extractVideoFirstFrame(file);
                if (source) frames.current.set(key, source);
            }
            const preview = source ? await smallPicture(source) : null;
            if (!preview) return;
            if (isListed(key)) patch(key, { preview });
            else URL.revokeObjectURL(preview);
        });
    };

    const upload = async (attachment: Attachment) => {
        const { key, file } = attachment;
        patch(key, { status: "uploading", progress: null });
        const chatKey = await getChatKey(chatRef.current);
        if (!chatKey) {
            patch(key, { status: "failed" });
            return;
        }
        const chatId = chatRef.current.id;
        const controller = new AbortController();
        controllers.current.set(key, controller);
        try {
            const media = file.size >= CHUNK_THRESHOLD
                ? await uploadMediaChunked(
                    file, chatKey, chatId,
                    (loaded, total) => patch(key, { progress: total > 0 ? loaded / total : null }),
                    controller.signal,
                    (sessionId) => chunkedSessions.current.set(key, sessionId),
                )
                : await uploadMedia(file, chatKey, chatId, controller.signal);
            if (!media) {
                patch(key, { status: "failed" });
                return;
            }
            let hasThumbnail = media.hasThumbnail;
            if (file.type.startsWith("video/")) {
                const frame = frames.current.get(key) ?? await extractVideoFirstFrame(file);
                if (frame) hasThumbnail = await uploadMediaThumbnail(media.id, frame, chatKey, chatId) || hasThumbnail;
            }
            if (!isListed(key)) {
                deleteMedia(media.id); // removed while it was going up
                return;
            }
            patch(key, { status: "ready", progress: null, media: { ...media, fileName: file.name, hasThumbnail } });
        } catch (err) {
            // Aborted: it was removed, and remove() has tidied up already.
            if (!(err instanceof DOMException && err.name === "AbortError")) patch(key, { status: "failed" });
        } finally {
            controllers.current.delete(key);
            chunkedSessions.current.delete(key);
            frames.current.delete(key);
        }
    };

    // Starts the next queued uploads whenever a slot is free.
    useEffect(() => {
        const running = attachments.filter((a) => a.status === "uploading").length;
        const next = attachments
            .filter((a) => a.status === "queued" && !started.current.has(a.key))
            .slice(0, Math.max(0, PARALLEL_UPLOADS - running));
        for (const a of next) {
            started.current.add(a.key);
            void upload(a);
        }
    });

    // Leaving the chat drops what wasn't sent, here and on the server.
    useEffect(() => () => {
        for (const a of current.current) discard(a);
    }, []);

    // Stops an attachment's upload, or deletes what's already up.
    function discard(a: Attachment) {
        controllers.current.get(a.key)?.abort();
        const session = chunkedSessions.current.get(a.key);
        if (session) {
            abortChunkedUpload(session);
            clearChunkedUploadResumeState(a.file);
        }
        if (a.media) deleteMedia(a.media.id);
        if (a.preview) URL.revokeObjectURL(a.preview);
        started.current.delete(a.key);
    }

    const add = (files: File[]) => {
        const added = files.map((file): Attachment => ({
            key: crypto.randomUUID(), file, status: "queued", progress: null, media: null, preview: null,
        }));
        current.current = [...current.current, ...added];
        setAttachments((prev) => [...prev, ...added]);
        for (const a of added) makePreview(a.key, a.file);
    };

    const remove = (key: string) => {
        const a = current.current.find((x) => x.key === key);
        if (!a) return;
        current.current = current.current.filter((x) => x.key !== key);
        discard(a);
        setAttachments((prev) => prev.filter((x) => x.key !== key));
    };

    const removeAll = () => {
        for (const a of current.current) discard(a);
        current.current = [];
        setAttachments([]);
    };

    const retry = (key: string) => {
        started.current.delete(key);
        patch(key, { status: "queued", progress: null });
    };

    // Hands the uploaded media over for sending and empties the list,
    // keeping the media on the server.
    const take = (): MediaAsset[] => {
        const media = current.current.flatMap((a) => (a.media ? [a.media] : []));
        for (const a of current.current) {
            if (a.preview) URL.revokeObjectURL(a.preview);
            started.current.delete(a.key);
        }
        current.current = [];
        setAttachments([]);
        return media;
    };

    return { attachments, add, remove, removeAll, retry, take };
}
