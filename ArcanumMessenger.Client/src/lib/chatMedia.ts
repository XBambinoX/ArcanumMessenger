import { getChatMedia, type ChatMediaResult } from "../api/messages";
import { decryptText } from "./chatCrypto";
import type { MediaAsset } from "../types/messenger";
import type { KeyedChat } from "./useDecryptedMedia";

// A page of a chat's media, newest first, with readable file names - like
// everything else in a message, the server only has them encrypted.
export async function loadChatMediaPage(
    chat: KeyedChat,
    before?: string,
    kind?: "media" | "gif",
): Promise<ChatMediaResult> {
    const page = await getChatMedia(chat.id, before, kind);
    const items = await Promise.all(page.items.map(async (item) => ({
        ...item,
        media: { ...item.media, fileName: await decryptText(chat, item.media.fileName) },
    })));
    return { items, hasMore: page.hasMore };
}

// Whether there's something to look at in the MediaViewer.
export function isViewable(media: MediaAsset): boolean {
    return media.kind !== "file" && media.kind !== "audio";
}
