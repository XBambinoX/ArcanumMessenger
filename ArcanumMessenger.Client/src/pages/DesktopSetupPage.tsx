import { useEffect, useState, type FormEvent } from "react";
import DesktopShell from "../components/DesktopShell";
import styles from "../components/DesktopShell.module.css";
import { getLanguage, useLanguage } from "../lib/language";
import { getTheme } from "../lib/theme";
import { desktop, DESKTOP_RELEASES_URL, type ServerError } from "../lib/platform";
import { DESKTOP_TRANSLATIONS } from "../lib/desktopTranslations";

// The desktop app's server screen (app://setup, see setup.html): first run,
// "Change" on the start screen, or the saved server not answering at
// startup. The desktop app checks the address itself and, if it's an
// Arcanum server, saves it and opens the messenger there.
export default function DesktopSetupPage() {
    const tr = DESKTOP_TRANSLATIONS[useLanguage()].setup;
    const [address, setAddress] = useState("");
    const [current, setCurrent] = useState<string | null>(null);
    const [error, setError] = useState<ServerError | null>(null);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        void desktop?.setup.state().then(state => {
            if (state.current) {
                setCurrent(state.current);
                setAddress(displayAddress(state.current));
            }
            setError(state.error);
        });
    }, []);

    async function connect(e: FormEvent) {
        e.preventDefault();
        if (!desktop || busy) return;
        setBusy(true);
        setError(null);
        const result = await desktop.setup.connect(address, { language: getLanguage(), theme: getTheme() });
        // On success the window is already moving on to the messenger.
        if (!result.ok) {
            setError(result.error);
            setBusy(false);
        }
    }

    return (
        <DesktopShell hint={tr.hint}>
            <form className={styles.form} onSubmit={connect}>
                <input
                    className={`${styles.input} ${error ? styles.inputError : ""}`}
                    value={address}
                    onChange={e => { setAddress(e.target.value); setError(null); }}
                    placeholder={tr.placeholder}
                    spellCheck={false}
                    autoCapitalize="off"
                    autoComplete="url"
                    autoFocus
                    aria-invalid={error !== null}
                    aria-describedby={error ? "server-error" : undefined}
                />
                {error && <p id="server-error" className={styles.error} role="alert">{tr.errors[error]}</p>}
                {/* Opens in the system browser - the window never leaves Arcanum. */}
                {error === "app-outdated" && (
                    <a className={styles.errorAction} href={DESKTOP_RELEASES_URL} target="_blank" rel="noreferrer">
                        {tr.download}
                    </a>
                )}
                <button className={styles.primary} type="submit" disabled={busy || !address.trim()}>
                    {busy ? tr.connecting : tr.connect}
                </button>
                {current && !busy && (
                    <button className={styles.link} type="button" onClick={() => desktop?.setup.cancel()}>
                        {tr.back}
                    </button>
                )}
            </form>
        </DesktopShell>
    );
}

// "https://chat.example.org" -> "chat.example.org": https is the only
// option anyway, so the field shows what people would type.
function displayAddress(origin: string): string {
    return origin.replace(/^https:\/\//, "");
}
