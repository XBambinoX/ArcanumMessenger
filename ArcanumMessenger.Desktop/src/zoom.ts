// Text size: the window's zoom factor. The stops are a browser's own
// Ctrl +/− stops, so it steps the way zooming the web version does.
export const ZOOM_LEVELS: readonly number[] = [0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];
export const DEFAULT_ZOOM = 1;

export function isZoomLevel(value: unknown): value is number {
    return typeof value === "number" && ZOOM_LEVELS.includes(value);
}

// The next stop up or down from `current`, held at the ends of the range.
export function stepZoom(current: number, direction: 1 | -1): number {
    let nearest = 0;
    ZOOM_LEVELS.forEach((level, i) => {
        if (Math.abs(level - current) < Math.abs(ZOOM_LEVELS[nearest] - current)) nearest = i;
    });
    const next = Math.min(ZOOM_LEVELS.length - 1, Math.max(0, nearest + direction));
    return ZOOM_LEVELS[next];
}

export type ZoomKey = "in" | "out" | "reset";

interface KeyInput {
    type: string;
    key: string;
    control: boolean;
    alt: boolean;
}

// Ctrl with +, =, - or 0, the main row or the numpad. Goes by `key`, what
// the layout types, so the German + key works as itself. Ctrl+Alt is
// AltGr on many layouts, and numpad 0 without Num Lock is Insert
// (Ctrl+Insert copies): neither is zoom.
export function zoomKey(input: KeyInput): ZoomKey | null {
    if (input.type !== "keyDown" || !input.control || input.alt) return null;
    switch (input.key) {
        case "+":
        case "=":
            return "in";
        case "-":
            return "out";
        case "0":
            return "reset";
        default:
            return null;
    }
}
