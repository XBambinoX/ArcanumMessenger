import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useDecryptedMediaUrl, type KeyedChat } from "../lib/useDecryptedMedia";
import { useLanguage } from "../lib/language";
import { MEDIA_VIEWER_TRANSLATIONS, type MediaViewerTranslation } from "../lib/chatWindowTranslations";
import type { MediaAsset } from "../types/messenger";
import styles from "./MediaViewer.module.css";

export interface MediaViewerItem {
    // The message it belongs to.
    id: string;
    media: MediaAsset;
    createdAt: string;
    senderName?: string;
    caption?: string;
}

interface MediaViewerProps {
    chat: KeyedChat;
    // Oldest first, like the chat itself.
    items: MediaViewerItem[];
    currentId: string;
    onNavigate: (id: string) => void;
    onClose: () => void;
    // The first item is close: load older ones, if there are any.
    onNearStart?: () => void;
}

const MAX_ZOOM = 8;
const CLICK_ZOOM = 2.5;
const WHEEL_SPEED = 0.0015;
// How far a pointer may wander and still count as a click.
const CLICK_SLOP = 5;
const SWIPE_DISTANCE = 60;
const NEAR_START = 2;

interface View {
    zoom: number;
    x: number;
    y: number;
}
const FITTED: View = { zoom: 1, x: 0, y: 0 };

// Photos and videos of a chat, full-window, one at a time. Rendered into
// <body>, above every panel, and only one file is ever loaded by it.
export default function MediaViewer({ chat, items, currentId, onNavigate, onClose, onNearStart }: MediaViewerProps) {
    const tr = MEDIA_VIEWER_TRANSLATIONS[useLanguage()];
    const rootRef = useRef<HTMLDivElement | null>(null);
    const [saveUrl, setSaveUrl] = useState<{ id: string; url: string } | null>(null);

    const index = items.findIndex((item) => item.id === currentId);
    const item = index === -1 ? null : items[index];
    const previous = index > 0 ? items[index - 1] : null;
    const next = index !== -1 && index < items.length - 1 ? items[index + 1] : null;

    const goPrevious = () => previous && onNavigate(previous.id);
    const goNext = () => next && onNavigate(next.id);

    // Deleted while it was open.
    useEffect(() => {
        if (!item) onClose();
    }, [item, onClose]);

    useEffect(() => {
        if (index !== -1 && index < NEAR_START) onNearStart?.();
        // Asked once per step and per page that came in, not on every render.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentId, items.length]);

    // Keys go to the viewer while it's open, and back to where they went
    // before - usually the message field - once it closes.
    useEffect(() => {
        const before = document.activeElement;
        rootRef.current?.focus();
        return () => {
            if (before instanceof HTMLElement) before.focus({ preventScroll: true });
        };
    }, []);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            // A focused video seeks with the arrows itself.
            const inVideo = e.target instanceof HTMLVideoElement;
            if (e.key === "Escape") onClose();
            else if (e.key === "ArrowLeft" && !inVideo) goPrevious();
            else if (e.key === "ArrowRight" && !inVideo) goNext();
            else return;
            e.preventDefault();
            e.stopPropagation();
        };
        document.addEventListener("keydown", handleKeyDown, true);
        return () => document.removeEventListener("keydown", handleKeyDown, true);
    });

    if (!item) return null;

    const url = saveUrl?.id === item.id ? saveUrl.url : null;

    return createPortal(
        <div
            ref={rootRef}
            className={styles.root}
            role="dialog"
            aria-modal="true"
            aria-label={tr.title}
            tabIndex={-1}
            // A portal's events still reach the React parents: a click in
            // here must not count as one on the chat or panel underneath.
            onClick={(e) => e.stopPropagation()}
        >
            <header className={styles.header}>
                <div className={styles.about}>
                    {item.senderName && <span className={styles.sender}>{item.senderName}</span>}
                    <span className={styles.date}>
                        {new Date(item.createdAt).toLocaleString([], {
                            day: "numeric", month: "long", hour: "2-digit", minute: "2-digit",
                        })}
                    </span>
                </div>
                {items.length > 1 && <span className={styles.counter}>{index + 1} / {items.length}</span>}
                <a
                    className={`${styles.button} ${url ? "" : styles.disabled}`}
                    href={url ?? undefined}
                    download={item.media.fileName}
                    aria-label={tr.save}
                    title={tr.save}
                    aria-disabled={!url}
                >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M12 4v11M7 11l5 5 5-5M5 20h14" />
                    </svg>
                </a>
                <button type="button" className={styles.button} onClick={onClose} aria-label={tr.close} title={tr.close}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                        <path d="M6 6l12 12M18 6L6 18" />
                    </svg>
                </button>
            </header>

            <Stage
                key={item.id}
                chat={chat}
                media={item.media}
                tr={tr}
                onReady={(readyUrl) => setSaveUrl({ id: item.id, url: readyUrl })}
                onClose={onClose}
                onPrevious={goPrevious}
                onNext={goNext}
            />

            {previous && (
                <button type="button" className={`${styles.button} ${styles.arrow} ${styles.previous}`} onClick={goPrevious} aria-label={tr.previous}>
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M15 5l-7 7 7 7" />
                    </svg>
                </button>
            )}
            {next && (
                <button type="button" className={`${styles.button} ${styles.arrow} ${styles.next}`} onClick={goNext} aria-label={tr.next}>
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M9 5l7 7-7 7" />
                    </svg>
                </button>
            )}

            {item.caption && <p className={styles.caption}>{item.caption}</p>}
        </div>,
        document.body,
    );
}

interface StageProps {
    chat: KeyedChat;
    media: MediaAsset;
    tr: MediaViewerTranslation;
    onReady: (url: string) => void;
    onClose: () => void;
    onPrevious: () => void;
    onNext: () => void;
}

function Stage({ chat, media, tr, onReady, onClose, onPrevious, onNext }: StageProps) {
    const [progress, setProgress] = useState(0);
    const { url, status, start } = useDecryptedMediaUrl(chat, media, false, setProgress);
    const [unsupported, setUnsupported] = useState(false);
    const isVideo = media.mimeType.startsWith("video/");

    useEffect(() => {
        start();
        // Once per file: the parent gives each its own Stage.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const onReadyRef = useRef(onReady);
    useEffect(() => {
        if (url) onReadyRef.current(url);
    }, [url]);

    const closeOnBackdrop = (e: React.MouseEvent) => {
        if (e.target === e.currentTarget) onClose();
    };

    if (status === "error" || unsupported) {
        return (
            <div className={styles.stage} onClick={closeOnBackdrop}>
                <div className={styles.message}>
                    <p>{unsupported ? tr.unsupported : tr.failed}</p>
                    {!unsupported && <button type="button" className={styles.retry} onClick={start}>{tr.retry}</button>}
                </div>
            </div>
        );
    }

    if (!url) {
        return (
            <div className={styles.stage} onClick={closeOnBackdrop}>
                <div className={styles.message}>
                    <span className={styles.spinner} />
                    {/* A small file is one chunk: it has no progress to show. */}
                    {progress > 0 && progress < 1 && <p>{Math.round(progress * 100)}%</p>}
                </div>
            </div>
        );
    }

    if (isVideo) {
        const gif = media.kind === "gif";
        return (
            <div className={styles.stage} onClick={closeOnBackdrop}>
                <video
                    className={styles.media}
                    src={url}
                    controls={!gif}
                    loop={gif}
                    muted={gif}
                    autoPlay
                    playsInline
                    onError={() => setUnsupported(true)}
                />
            </div>
        );
    }

    return (
        <ZoomableImage
            url={url}
            alt={media.fileName}
            onError={() => setUnsupported(true)}
            onClose={onClose}
            onPrevious={onPrevious}
            onNext={onNext}
        />
    );
}

interface ZoomableImageProps {
    url: string;
    alt: string;
    onError: () => void;
    onClose: () => void;
    onPrevious: () => void;
    onNext: () => void;
}

// Wheel or pinch zooms where the pointer is, a click zooms in and back out,
// dragging moves a zoomed photo. Unzoomed, a swipe goes to the next one and
// a swipe down closes, on touch screens.
function ZoomableImage({ url, alt, onError, onClose, onPrevious, onNext }: ZoomableImageProps) {
    const stageRef = useRef<HTMLDivElement | null>(null);
    const imageRef = useRef<HTMLImageElement | null>(null);
    const viewRef = useRef<View>(FITTED);
    const [zoomed, setZoomed] = useState(false);
    const pointers = useRef(new Map<number, { x: number; y: number }>());
    const gesture = useRef({ startX: 0, startY: 0, moved: false, pinched: false, onImage: false });

    // Written straight to the element: a drag is dozens of these a second.
    const show = (view: View) => {
        const stage = stageRef.current;
        const image = imageRef.current;
        if (!stage || !image) return;
        const zoom = Math.min(MAX_ZOOM, Math.max(1, view.zoom));
        // Never past the photo's own edge.
        const spareX = Math.max(0, (image.offsetWidth * zoom - stage.clientWidth) / 2);
        const spareY = Math.max(0, (image.offsetHeight * zoom - stage.clientHeight) / 2);
        const x = Math.min(spareX, Math.max(-spareX, view.x));
        const y = Math.min(spareY, Math.max(-spareY, view.y));
        viewRef.current = { zoom, x, y };
        image.style.transform = `translate(${x}px, ${y}px) scale(${zoom})`;
        setZoomed(zoom > 1);
    };

    // Changes the zoom so that the spot at clientX/Y stays under the pointer.
    const zoomAt = (zoom: number, clientX: number, clientY: number) => {
        const box = stageRef.current?.getBoundingClientRect();
        if (!box) return;
        const target = Math.min(MAX_ZOOM, Math.max(1, zoom));
        const px = clientX - box.left - box.width / 2;
        const py = clientY - box.top - box.height / 2;
        const { zoom: from, x, y } = viewRef.current;
        show({ zoom: target, x: px - (px - x) * (target / from), y: py - (py - y) * (target / from) });
    };

    const zoomAtRef = useRef(zoomAt);
    const showRef = useRef(show);
    useLayoutEffect(() => {
        zoomAtRef.current = zoomAt;
        showRef.current = show;
    });
    useEffect(() => {
        const stage = stageRef.current;
        if (!stage) return;
        // Not onWheel: React's listener is passive, and Ctrl+wheel (a
        // touchpad pinch) would zoom the whole page along.
        const handleWheel = (e: WheelEvent) => {
            e.preventDefault();
            const lines = e.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1;
            const speed = e.ctrlKey ? WHEEL_SPEED * 6 : WHEEL_SPEED;
            zoomAtRef.current(viewRef.current.zoom * Math.exp(-e.deltaY * lines * speed), e.clientX, e.clientY);
        };
        const handleResize = () => showRef.current(viewRef.current);
        stage.addEventListener("wheel", handleWheel, { passive: false });
        window.addEventListener("resize", handleResize);
        return () => {
            stage.removeEventListener("wheel", handleWheel);
            window.removeEventListener("resize", handleResize);
        };
    }, []);

    const handlePointerDown = (e: React.PointerEvent) => {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        stageRef.current?.setPointerCapture(e.pointerId);
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pointers.current.size === 1) {
            gesture.current = {
                startX: e.clientX, startY: e.clientY, moved: false, pinched: false,
                onImage: e.target === imageRef.current,
            };
        } else {
            gesture.current.pinched = true;
        }
    };

    const handlePointerMove = (e: React.PointerEvent) => {
        const last = pointers.current.get(e.pointerId);
        if (!last) return;
        const now = { x: e.clientX, y: e.clientY };

        if (pointers.current.size === 2) {
            const other = [...pointers.current].find(([id]) => id !== e.pointerId)![1];
            const before = Math.hypot(last.x - other.x, last.y - other.y);
            const after = Math.hypot(now.x - other.x, now.y - other.y);
            if (before > 0) {
                zoomAt(viewRef.current.zoom * (after / before), (now.x + other.x) / 2, (now.y + other.y) / 2);
            }
        } else {
            const { startX, startY } = gesture.current;
            if (Math.hypot(now.x - startX, now.y - startY) > CLICK_SLOP) gesture.current.moved = true;
            if (gesture.current.moved && viewRef.current.zoom > 1) {
                const view = viewRef.current;
                show({ ...view, x: view.x + now.x - last.x, y: view.y + now.y - last.y });
            }
        }
        pointers.current.set(e.pointerId, now);
    };

    const handlePointerUp = (e: React.PointerEvent) => {
        if (!pointers.current.delete(e.pointerId) || pointers.current.size > 0) return;
        const { startX, startY, moved, pinched, onImage } = gesture.current;
        if (pinched) return;

        if (!moved) {
            if (!onImage) onClose();
            else if (viewRef.current.zoom > 1) show(FITTED);
            else zoomAt(CLICK_ZOOM, e.clientX, e.clientY);
            return;
        }
        if (e.pointerType === "mouse" || viewRef.current.zoom > 1) return;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        if (Math.abs(dx) > SWIPE_DISTANCE && Math.abs(dx) > Math.abs(dy)) (dx > 0 ? onPrevious : onNext)();
        else if (dy > SWIPE_DISTANCE * 1.5 && dy > Math.abs(dx)) onClose();
    };

    return (
        <div
            ref={stageRef}
            className={`${styles.stage} ${styles.gestures}`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={(e) => pointers.current.delete(e.pointerId)}
        >
            <img
                ref={imageRef}
                className={`${styles.media} ${zoomed ? styles.zoomed : styles.fitted}`}
                src={url}
                alt={alt}
                draggable={false}
                onError={onError}
            />
        </div>
    );
}
