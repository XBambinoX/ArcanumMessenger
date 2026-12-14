import type { ReactNode } from "react";
import styles from "./AuthBrand.module.css";
import { isDesktop } from "../lib/platform";

// The mark at the top of the sign-in, sign-up, recovery, 2FA and unlock
// screens. The web keeps each page's own logo box (passed in as children);
// the desktop app shows the start screen's mark instead, so the whole way
// in looks like one window - see desktopAuth.css for the rest of that look.
export default function AuthBrand({ children }: { children?: ReactNode }) {
    if (!isDesktop) return <>{children}</>;

    return (
        <div className={styles.brand}>
            <img src="/logo.svg" alt="" className={styles.logo} />
            <p className={styles.name}>Arcanum</p>
            <p className={styles.sub}>Messenger</p>
        </div>
    );
}
