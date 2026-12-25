import type { ReactNode } from "react";
import type { Attachment } from "../lib/useAttachments";
import type { ChatWindowTranslation } from "../lib/chatWindowTranslations";
import { formatFileSize } from "../lib/fileSize";
import styles from "./AttachmentTray.module.css";

// What's attached to the draft, above the message field. One file is a
// single row with its name; more are small tiles in a box that scrolls
// past two rows, so even hundreds never push the chat off the screen.

interface AttachmentTrayProps {
    attachments: Attachment[];
    onRemove: (key: string) => void;
    onRemoveAll: () => void;
    onRetry: (key: string) => void;
    tr: ChatWindowTranslation;
    // Shown in the single-file row - "Send as GIF" for a video.
    extra?: ReactNode;
}

const FileIcon = () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <path d="M14 2v6h6" />
    </svg>
);

const CrossIcon = ({ size = 14 }: { size?: number }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
        <path d="M18 6L6 18M6 6l12 12" />
    </svg>
);

function extension(name: string): string {
    const dot = name.lastIndexOf(".");
    return dot > 0 && name.length - dot <= 6 ? name.slice(dot + 1).toUpperCase() : "";
}

// The picture or icon, with how its upload is going on top.
function Tile({ attachment, onRemove, onRetry, tr, compact }: {
    attachment: Attachment;
    onRemove: () => void;
    onRetry: () => void;
    tr: ChatWindowTranslation;
    compact?: boolean;
}) {
    const { file, status, progress, preview } = attachment;
    const ext = extension(file.name);
    return (
        <div className={`${styles.tile} ${compact ? styles.tileCompact : ""}`} title={`${file.name} · ${formatFileSize(file.size)}`}>
            {preview ? (
                <img className={styles.preview} src={preview} alt="" />
            ) : (
                <span className={styles.fileFace}>
                    <FileIcon />
                    {!compact && ext && <span className={styles.ext}>{ext}</span>}
                </span>
            )}
            {status === "queued" && <span className={styles.dim} />}
            {status === "uploading" && (
                <span className={styles.dim}>
                    <span
                        className={styles.progress}
                        style={progress !== null ? { "--progress": `${Math.round(progress * 100)}%` } as React.CSSProperties : undefined}
                        data-indeterminate={progress === null || undefined}
                    />
                </span>
            )}
            {status === "failed" && (
                <button type="button" className={styles.failed} onClick={onRetry} aria-label={tr.retryUploadAria} title={tr.retryUploadAria}>
                    ↻
                </button>
            )}
            {!compact && (
                <button type="button" className={styles.removeTile} onClick={onRemove} aria-label={tr.removeAttachmentAria}>
                    <CrossIcon size={10} />
                </button>
            )}
        </div>
    );
}

export default function AttachmentTray({ attachments, onRemove, onRemoveAll, onRetry, tr, extra }: AttachmentTrayProps) {
    if (attachments.length === 0) return null;

    if (attachments.length === 1) {
        const [only] = attachments;
        return (
            <div className={styles.single}>
                <Tile attachment={only} onRemove={() => onRemove(only.key)} onRetry={() => onRetry(only.key)} tr={tr} compact />
                <span className={styles.singleText}>
                    <span className={styles.name}>{only.file.name}</span>
                    <span className={styles.size}>{formatFileSize(only.file.size)}</span>
                </span>
                {extra}
                <button type="button" className={styles.removeOne} onClick={() => onRemove(only.key)} aria-label={tr.removeAttachmentAria}>
                    <CrossIcon />
                </button>
            </div>
        );
    }

    const total = attachments.reduce((sum, a) => sum + a.file.size, 0);
    const done = attachments.filter((a) => a.status === "ready").length;
    return (
        <div className={styles.tray}>
            <div className={styles.header}>
                <span className={styles.count}>{tr.attachmentCount(attachments.length)}</span>
                <span className={styles.size}>{formatFileSize(total)}</span>
                {done < attachments.length && (
                    <span className={styles.uploaded}>{tr.attachmentsUploaded(done, attachments.length)}</span>
                )}
                <button type="button" className={styles.removeAll} onClick={onRemoveAll}>
                    {tr.removeAllAttachments}
                </button>
            </div>
            <div className={styles.grid}>
                {attachments.map((a) => (
                    <Tile key={a.key} attachment={a} onRemove={() => onRemove(a.key)} onRetry={() => onRetry(a.key)} tr={tr} />
                ))}
            </div>
        </div>
    );
}
