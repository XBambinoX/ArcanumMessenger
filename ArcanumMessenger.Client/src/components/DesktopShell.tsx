import type { ReactNode } from "react";
import styles from "./DesktopShell.module.css";
import LanguageSwitcher from "./LanguageSwitcher";
import ThemeSwitcher from "./ThemeSwitcher";

// The desktop app's screens before sign-in (server screen, start screen):
// the mark up top, whatever the screen needs under it, language and theme
// at the bottom. Its stylesheet also carries the shared button/input looks.
export default function DesktopShell({ hint, footer, children }: {
    hint?: ReactNode;
    footer?: ReactNode;
    children: ReactNode;
}) {
    return (
        <div className={styles.root}>
            <main className={styles.center}>
                <img src="/logo.svg" alt="" className={styles.logo} />
                <h1 className={styles.name}>Arcanum</h1>
                <p className={styles.sub}>Messenger</p>
                {hint && <p className={styles.hint}>{hint}</p>}
                <div className={styles.body}>{children}</div>
            </main>

            <footer className={styles.footer}>
                {footer}
                <div className={styles.switchers}>
                    <LanguageSwitcher />
                    <ThemeSwitcher />
                </div>
            </footer>
        </div>
    );
}
