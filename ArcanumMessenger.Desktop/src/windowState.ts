// The window opens the way it was left: its size, whether it was
// maximized, and - where the desktop lets an app place its own window,
// which Wayland doesn't - where it was.

export interface WindowState {
    // The size it returns to when not maximized.
    width: number;
    height: number;
    x?: number;
    y?: number;
    maximized: boolean;
}

export interface Area {
    x: number;
    y: number;
    width: number;
    height: number;
}

export const DEFAULT_SIZE = { width: 1280, height: 820 };
export const MIN_SIZE = { width: 420, height: 560 };
const MAX_SIDE = 16384;

export function parseWindowState(raw: unknown): WindowState | undefined {
    if (typeof raw !== "object" || raw === null) return undefined;
    const r = raw as Record<string, unknown>;
    const int = (v: unknown) => (typeof v === "number" && Number.isInteger(v) ? v : undefined);
    const width = int(r.width);
    const height = int(r.height);
    if (width === undefined || height === undefined) return undefined;
    if (width < MIN_SIZE.width || height < MIN_SIZE.height || width > MAX_SIDE || height > MAX_SIDE) return undefined;

    const state: WindowState = { width, height, maximized: r.maximized === true };
    const x = int(r.x);
    const y = int(r.y);
    if (x !== undefined && y !== undefined) {
        state.x = x;
        state.y = y;
    }
    return state;
}

// The saved size, made to fit the biggest screen there is now; the saved
// place only if the window's top edge - the part to grab it by - would
// still be on one of the screens. Without a place, the window is centred.
export function initialBounds(state: WindowState | undefined, workAreas: Area[]): Area | Omit<Area, "x" | "y"> {
    let { width, height } = state ?? DEFAULT_SIZE;
    if (workAreas.length > 0) {
        width = Math.max(MIN_SIZE.width, Math.min(width, Math.max(...workAreas.map(a => a.width))));
        height = Math.max(MIN_SIZE.height, Math.min(height, Math.max(...workAreas.map(a => a.height))));
    }
    if (state?.x === undefined || state.y === undefined) return { width, height };

    const top = { x: state.x, y: state.y, width, height: 40 };
    const reachable = workAreas.some(a => {
        const w = Math.min(top.x + top.width, a.x + a.width) - Math.max(top.x, a.x);
        const h = Math.min(top.y + top.height, a.y + a.height) - Math.max(top.y, a.y);
        return w >= Math.min(100, width) && h >= 20;
    });
    return reachable ? { x: state.x, y: state.y, width, height } : { width, height };
}
