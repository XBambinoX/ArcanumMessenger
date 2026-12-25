import type { ReactNode } from "react";
import styles from "./AlbumGrid.module.css";

// How an album's photos and videos are laid out: rows of equal tiles,
// fewer to a row at the top when the count doesn't split evenly. An album
// holds at most 10 (MessageService.MaxAlbumSize); anything past that,
// which only odd data could give, just carries on in rows of three.
const ROWS: Record<number, number[]> = {
    2: [2], 3: [1, 2], 4: [2, 2], 5: [2, 3], 6: [3, 3], 7: [3, 4], 8: [4, 4], 9: [3, 3, 3], 10: [3, 3, 4],
};

function rowSizes(count: number): number[] {
    if (ROWS[count]) return ROWS[count];
    const rows: number[] = [];
    for (let left = count; left > 0; left -= 3) rows.push(Math.min(3, left));
    return rows;
}

interface AlbumGridProps<T> {
    items: T[];
    itemKey: (item: T) => string;
    renderTile: (item: T) => ReactNode;
    tileProps?: (item: T) => React.HTMLAttributes<HTMLDivElement> & { id?: string; className?: string };
    children?: ReactNode;
}

export default function AlbumGrid<T>({ items, itemKey, renderTile, tileProps, children }: AlbumGridProps<T>) {
    const rows: T[][] = [];
    let start = 0;
    for (const size of rowSizes(items.length)) {
        rows.push(items.slice(start, start + size));
        start += size;
    }
    return (
        <div className={styles.album}>
            {rows.map((row, r) => (
                <div key={r} className={`${styles.row} ${row.length === 1 ? styles.rowSingle : ""}`}>
                    {row.map((item) => {
                        const { className, ...rest } = tileProps?.(item) ?? {};
                        return (
                            <div key={itemKey(item)} className={`${styles.tile} ${className ?? ""}`} {...rest}>
                                {renderTile(item)}
                            </div>
                        );
                    })}
                </div>
            ))}
            {children}
        </div>
    );
}
